const interpret = require('./interpret');
async function remote(url, options) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(10000) });
  if (!response.ok) {
    console.warn('Order dependency failed', new URL(url).hostname, options.method || 'GET', response.status);
    throw Error('Provider unavailable');
  }
  return response.json();
}
function services(env) {
  const db = (query, method, body) => remote(env.SUPABASE_URL + '/rest/v1/tarot_orders' + query, {
    method, headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: 'Bearer ' + env.SUPABASE_SERVICE_ROLE_KEY,
      Prefer: 'return=representation', 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  return {
    freeAccessToken: id => require('node:crypto').createHmac('sha256', env.SUPABASE_SERVICE_ROLE_KEY).update('free-order-cookie/' + id).digest('hex'),
    insertFreeOnce: row => remote(env.SUPABASE_URL + '/rest/v1/tarot_orders?on_conflict=id', {
      method:'POST', headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY, Authorization:'Bearer ' + env.SUPABASE_SERVICE_ROLE_KEY,
        Prefer:'resolution=ignore-duplicates,return=representation', 'Content-Type':'application/json'}, body:JSON.stringify(row)
    }),
    async sendCode(email) {
      await remote(env.SUPABASE_URL + '/auth/v1/otp', {method:'POST',
        headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,'Content-Type':'application/json'}, body:JSON.stringify({email,create_user:true})});
    },
    async verifyCode(email, token) {
      const response = await fetch(env.SUPABASE_URL + '/auth/v1/verify', {method:'POST', signal:AbortSignal.timeout(10000),
        headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,'Content-Type':'application/json'},body:JSON.stringify({email,token,type:'email'})});
      if (response.status === 400 || response.status === 403 || response.status === 422) return false;
      if (!response.ok) throw Error('Verification unavailable');
      const {user} = await response.json();
      return Boolean(user?.email_confirmed_at && user.email?.toLowerCase() === email);
    },
    insert: row => db('', 'POST', row),
    get: async id => (await db('?id=eq.' + id, 'GET'))[0],
    update: async (row, changes) => (await db('?id=eq.' + row.id + '&revision=eq.' + row.revision, 'PATCH',
      { ...changes, revision: row.revision + 1 }))[0],
    checkout(row) {
      const url = new URL('/api/checkout', env.PAYZIP_ORIGIN || 'https://payzip.netlify.app');
      url.search = new URLSearchParams({product:'parot-' + row.spread, provider:'stripe', ref:row.id});
      return {url:url.href};
    },
    async session(id) {
      const key = env.STRIPE_READ_KEY || env.STRIPE_SECRET_KEY;
      if (key) {
        try {
          return await remote('https://api.stripe.com/v1/checkout/sessions/' + encodeURIComponent(id),
            {headers:{Authorization:'Bearer ' + key}});
        } catch { /* Payzip can independently verify the session it created. */ }
      }
      const url = new URL('/api/status', env.PAYZIP_ORIGIN || 'https://payzip.netlify.app');
      url.searchParams.set('session_id', id);
      const summary = await remote(url.href, {redirect:'error'});
      if (summary.tarotSession?.id !== id) throw Error('Payment verification unavailable');
      return summary.tarotSession;
    },
    async read(payload) {
      const res = await interpret.handler({ httpMethod: 'POST', body: JSON.stringify(payload), headers: { 'x-nf-client-connection-ip': payload.order } });
      if (res.statusCode !== 200) throw Error('Reading unavailable');
      return JSON.parse(res.body).analysis;
    }
  };
}
module.exports = {services};
