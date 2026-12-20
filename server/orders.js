const {randomUUID, randomBytes, randomInt, createHash} = require('node:crypto');
const {cards} = require('../data/cards.json');
const {spreads} = require('../data/spreads.json');
const hash = value => createHash('sha256').update(value).digest('hex');
const reply = (statusCode, data, headers = {}) => ({statusCode, headers: {'Content-Type':'application/json','Cache-Control':'no-store', ...headers}, body:JSON.stringify(data)});
function view(row) {
  return {amountCents: row.amount, spread: row.spread, question: row.question, picks: row.picks.map(slot => ({slot, ...row.deck[slot]})), analysis:row.analysis};
}
async function fulfill(db, session) {
  if (!/^[a-f0-9-]{36}$/.test(session.client_reference_id || '')) return false;
  const row = await db.get(session.client_reference_id);
  if (!row) return false;
  const legacy = session.metadata?.app === 'parot-tarot';
  const matchingProduct = session.metadata?.productId === 'parot-' + row.spread &&
    session.metadata.quantity === '1' && session.metadata.ref === row.id;
  if ((!legacy && !matchingProduct) || session.mode !== 'payment' || session.status !== 'complete' || session.payment_status !== 'paid' ||
      session.currency !== 'eur' || session.amount_total !== row.amount) return false;
  return row.paid || Boolean(await db.update(row,{paid:true})) || (await db.get(row.id)).paid;
}
function api(db) {
  return async event => {
    if (event.httpMethod !== 'POST') return reply(405,{error:'Use POST.'});
    if ((event.body || '').length > 4000) return reply(413,{error:'Request too large.'});
    let b;
    try { b = JSON.parse(event.body); if (!b || typeof b !== 'object') throw Error(); } catch {return reply(400,{error:'Invalid request.'});}
    try {
      if (b.action === 'start') {
        const spread = spreads.find(s => s.id === b.spread);
        if (!spread) return reply(400,{error:'Unknown reading.'});
        const token = randomBytes(32).toString('hex');
        const deck = cards.map(c => ({id:c.id, reversed:b.reversals === true && Boolean(randomInt(2))}));
        for (let i = deck.length-1; i>0; i--) { const j=randomInt(i+1); [deck[i],deck[j]]=[deck[j],deck[i]]; }
        const row = {id:randomUUID(), owner_hash:hash(token), spread:spread.id, amount:spread.priceEur*100,
          question:String(b.question || '').slice(0,500), deck};
        await db.insert(row);
        const session = await db.checkout(row,spread);
        return reply(200,{url:session.url},{'Set-Cookie':'tarot_'+row.id+'='+token+'; HttpOnly; SameSite=Lax; Path=/; Secure; Max-Age=2592000'});
      }
      if (!/^[a-f0-9-]{36}$/.test(b.order || '')) return reply(400,{error:'Invalid order.'});
      let row = await db.get(b.order);
      const cookie = (event.headers?.cookie || '').split(';').map(x=>x.trim()).find(x=>x.startsWith('tarot_'+b.order+'='));
      if (!row || !cookie || hash(cookie.split('=')[1]) !== row.owner_hash) return reply(403,{error:'Use the browser used for checkout.'});
      if (!row.paid && /^cs_(test_|live_)?[A-Za-z0-9]+$/.test(b.session || '')) {
        const session = await db.session(b.session);
        if (session.client_reference_id === row.id && await fulfill(db,session)) row = await db.get(row.id);
      }
      if (!row.paid) return reply(402,{error:'Payment is pending. Refresh to check again.'});
      const spread = spreads.find(s=>s.id === row.spread);
      if (b.action === 'status') return reply(200,view(row));
      if (b.action === 'pick') {
        if (!Number.isInteger(b.slot) || !row.deck[b.slot] || b.index !== row.picks.length ||
            row.picks.includes(b.slot) || row.picks.length >= spread.positions.length) return reply(409,{error:'Your draw has changed. Refresh to resume.'});
        const saved = await db.update(row,{picks:[...row.picks,b.slot]});
        return saved ? reply(200,view(saved)) : reply(409,{error:'Refresh to resume your saved draw.'});
      }
      if (b.action !== 'read' || row.picks.length !== spread.positions.length) return reply(400,{error:'Complete the draw first.'});
      if (row.analysis) return reply(200,view(row));
      if (row.lease_until > Date.now()) return reply(409,{error:'Your reading is being composed. Try again shortly.'});
      const locked = await db.update(row,{lease_until:Date.now()+90000});
      if (!locked) return reply(409,{error:'Reading in progress. Try again shortly.'});
      try {
        const analysis = await db.read({order:row.id, spread:row.spread, question:row.question,
          cards:row.picks.map((slot,i)=>({...row.deck[slot],position:spread.positions[i].key}))});
        const saved = await db.update(locked,{analysis,lease_until:0});
        if (!saved) throw Error();
        return reply(200,view(saved));
      } catch (err) {
        await db.update(locked,{lease_until:0});
        if (err.readingFailure) return err.readingFailure;
        throw err;
      }
    } catch {return reply(503,{error:'Service unavailable. Retry with the same order.'});}
  };
}
module.exports={api,fulfill,reply};
