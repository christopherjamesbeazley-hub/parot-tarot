# Prototype implementation and next steps

1. Completed: add four priced spreads, server-created checkout sessions, and a private order cookie.
2. Completed: verify paid Stripe sessions, store draws in Supabase, resume selections, and cache the API interpretation. Handle duplicate notifications, simultaneous picks and provider retries.
3. Completed: provide a loopback demo and run the automated suites and simulated HTTP purchase journeys.
4. Next: run database/orders.sql in a staging Supabase project. Configure SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, STRIPE_SECRET_KEY (test mode), AI_PROVIDER, AI_MODEL and AI_API_KEY for Netlify Functions. Set AI_BASE_URL only for a compatible custom endpoint. URL must resolve to the canonical HTTPS site used to start checkout.
5. Deploy this branch to a staging Netlify site. Register the site's /.netlify/functions/stripe-webhook in Stripe test mode for checkout.session.completed. Set STRIPE_WEBHOOK_SECRET to that endpoint's signing secret and redeploy.
6. Complete a test checkout in each spread, including cancellation, refresh partway through, two tabs and a model timeout. Check Stripe totals, stored picks and the displayed model output. Review the ten-card readout for completeness and tone.
7. Confirm pricing and approve live activation separately. Configure live Stripe credentials and the live webhook signing secret for the production deployment.
