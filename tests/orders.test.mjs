import test from 'node:test';
import assert from 'node:assert/strict';
import orders from '../server/orders.js';

for (const [spread, count, price] of [['single',1,400],['crossroads',3,1000],['past-present-future',3,1000],['celtic-cross',10,2500]]) {
  test(spread+' checkout, selection and recovery', async () => {
    let row, cookie, session, calls=0;
    const db = {
      insert: async data => {row={...data,picks:[],revision:0,paid:false};},
      checkout: async () => ({url:'checkout'}),
      get: async () => row,
      session: async () => session,
      update: async (snapshot,delta) => {
        if (row.revision !== snapshot.revision) return;
        row={...row,...delta,revision:row.revision+1};return row;
      },
      read: async payload => {
        if (++calls===1) throw Error('Simulated outage');
        assert.deepEqual(payload.cards.map(c=>c.id),row.picks.map(i=>row.deck[i].id));
        return {centralTheme:'Saved reflection'};
      }
    };
    const run=orders.api(db);
    const request=(action,fields={},auth=cookie)=>run({httpMethod:'POST',headers:{cookie:auth},body:JSON.stringify({order:row?.id,action,...fields})});
    const start=await request('start',{spread,price:1});
    cookie=start.headers['Set-Cookie'].split(';')[0];
    assert.equal(row.amount,price);
    assert.equal((await request('status',{},'')).statusCode,403);
    assert.equal((await request('pick',{slot:0,index:0})).statusCode,402);
    session={client_reference_id:row.id,metadata:{productId:'parot-'+spread,quantity:'1',ref:row.id},amount_total:1,currency:'eur',mode:'payment',status:'complete',payment_status:'paid'};
    assert.equal(await orders.fulfill(db,session),false);
    session.amount_total=price;
    session.metadata.productId='parot-other';
    assert.equal(await orders.fulfill(db,session),false);
    session.metadata.productId='parot-'+spread;
    assert.equal((await request('status',{session:'cs_test_abc'})).statusCode,200);
    assert.equal(await orders.fulfill(db,session),true);
    const first=await Promise.all([request('pick',{slot:0,index:0}), request('pick',{slot:1,index:0})]);
    assert.deepEqual(first.map(r=>r.statusCode).sort(),[200,409]);
    for(let i=1;i<count;i++) assert.equal((await request('pick',{slot:i+1,index:i})).statusCode,200);
    assert.equal((await request('pick',{slot:70,index:count})).statusCode,409);
    assert.equal((await request('read')).statusCode,503);
    const success=await request('read');
    assert.equal(success.statusCode,200);
    assert.equal((await request('read')).body,success.body);
    assert.equal(calls,2);
  });
}

test('Payzip verifies the existing session if the local Stripe key fails', async () => {
  const {services} = await import('../server/services.js');
  const originalFetch = globalThis.fetch;
  const id = 'cs_live_existing';
  let returnedId = id;
  globalThis.fetch = async (url, options) => {
    if (new URL(url).hostname === 'api.stripe.com') return new Response(null,{status:403});
    assert.equal(new URL(url).hostname,'payzip.netlify.app');
    assert.equal(new URL(url).searchParams.get('session_id'),id);
    assert.equal(options.headers,undefined);
    return Response.json({tarotSession:{id:returnedId}});
  };
  try {
    const service = services({STRIPE_READ_KEY:'test'});
    assert.deepEqual(await service.session(id),{id});
    returnedId = 'different';
    await assert.rejects(service.session(id),/verification unavailable/);
  } finally {globalThis.fetch = originalFetch;}
});
