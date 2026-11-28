# Implementation trail

## 28 November 2026

Started from the published, priced tarot app. It supplied the illustrated 78-card deck, animated selection, four spreads and a model-response validator. Moved interpretation behind the order API so customers can request it only for a completed paid draw.

Implemented Stripe-hosted checkout with server-side pricing, a signed webhook and session lookup on return. Supabase stores the shuffled deck, committed card slots and final interpretation. Conditional writes protect competing selections. A timed generation lock permits retry after a provider failure.

Verified all four local demo journeys over HTTP from unpaid order to simulated checkout, card selection, readout and cached reopening. Automated order tests cover the four prices, missing ownership, unpaid access, incorrect amount, duplicate fulfillment, competing selections, extra draws, provider failure and cached retries.

The demo holds orders in memory until restart. Hosted adapters and the SQL migration await staging verification. A graphical Chromium test could not start because this workspace lacks the browser executable. No live charge, hosted deployment or model call was made.

Switched new hosted purchases to the Payzip gateway. Tarot confirms the order reference, exact spread product, quantity, currency, amount and paid session. Existing direct-checkout orders remain redeemable. The production callback uses https://parot-tarot-project.netlify.app/. Hosted verification is pending.

Checkout failure investigation: display progress and errors beside the clicked control, restore the button after browser Back, and log missing environment variable names in the order function. The production failure response was unavailable from the test workspace.
