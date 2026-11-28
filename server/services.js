const interpret = require('./interpret');
async function remote(url, options) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw Error('Provider unavailable');
  return response.json();
}
function services(env) {
  const db = (query, method, body) => remote(env.SUPABASE_URL + '/rest/v1/tarot_orders' + query, {
    method, headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: 'Bearer ' + env.SUPABASE_SERVICE_ROLE_KEY,
      Prefer: 'return=representation', 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  const stripe = (path, form) => remote('https://api.stripe.com/v1/checkout/sessions' + path, {
    method: form ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + env.STRIPE_SECRET_KEY,
      'Content-Type': 'application/x-www-form-urlencoded' }, body: form
  });
  return {
    insert: row => db('', 'POST', row),
    get: async id => (await db('?id=eq.' + id, 'GET'))[0],
    update: async (row, changes) => (await db('?id=eq.' + row.id + '&revision=eq.' + row.revision, 'PATCH',
      { ...changes, revision: row.revision + 1 }))[0],
    checkout: (row, spread) => stripe('', new URLSearchParams({
      mode: 'payment', 'payment_method_types[0]': 'card', client_reference_id: row.id,
      'metadata[app]': 'parot-tarot', 'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': 'eur', 'line_items[0][price_data][unit_amount]': row.amount,
      'line_items[0][price_data][product_data][name]': spread.name,
      success_url: env.URL + '/?order=' + row.id + '&session_id={CHECKOUT_SESSION_ID}', cancel_url: env.URL + '/'
    })),
    session: id => stripe('/' + id),
    async read(payload) {
      const res = await interpret.handler({ httpMethod: 'POST', body: JSON.stringify(payload), headers: { 'x-nf-client-connection-ip': payload.order } });
      if (res.statusCode !== 200) throw Error('Reading unavailable');
      return JSON.parse(res.body).analysis;
    }
  };
}
module.exports = {services};
