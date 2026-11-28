const {api,reply} = require('../../server/orders');
const {services} = require('../../server/services');
exports.handler = event => {
  const missing = ['SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY','AI_API_KEY','AI_MODEL'].filter(k => !process.env[k]);
  if (!(process.env.STRIPE_READ_KEY || process.env.STRIPE_SECRET_KEY)) missing.push('STRIPE_READ_KEY');
  if (missing.length) {
    console.warn('Order configuration missing:', missing.join(', '));
    return reply(503,{error:'Checkout is awaiting configuration. Please try again later.'});
  }
  return api(services(process.env))(event);
};
