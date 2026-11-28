const {createHmac,timingSafeEqual} = require('node:crypto');
const {fulfill,reply} = require('../../server/orders');
const {services} = require('../../server/services');
exports.handler = async event => {
  const key = process.env.STRIPE_WEBHOOK_SECRET;
  if (!key) return reply(503,{error:'Webhook is awaiting configuration.'});
  if (event.httpMethod !== 'POST') return reply(405,{error:'Use POST.'});
  const parts = (event.headers['stripe-signature'] || '').split(',');
  const t = parts.find(x=>x.startsWith('t='))?.slice(2);
  if (!/^\d+$/.test(t || '') || Math.abs(Date.now()/1000-Number(t))>300) return reply(400,{error:'Invalid timestamp.'});
  const raw = event.isBase64Encoded ? Buffer.from(event.body,'base64').toString() : event.body;
  const signature = createHmac('sha256',key).update(t+'.'+raw).digest();
  if (!parts.some(x=>/^v1=[0-9a-f]{64}$/.test(x) && timingSafeEqual(signature,Buffer.from(x.slice(3),'hex')))) return reply(400,{error:'Invalid signature.'});
  try {
    const e = JSON.parse(raw);
    if (['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(e.type)) await fulfill(services(process.env),e.data.object);
    return reply(200,{received:true});
  } catch {return reply(503,{error:'Retry delivery.'});}
};
