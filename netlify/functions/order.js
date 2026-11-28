const {api,reply} = require('../../server/orders');
const {services} = require('../../server/services');
exports.handler = event => {
  if (!['SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY','STRIPE_SECRET_KEY','URL','AI_API_KEY','AI_MODEL'].every(k=>process.env[k]))
    return reply(503,{error:'Checkout is awaiting configuration.'});
  return api(services(process.env))(event);
};
