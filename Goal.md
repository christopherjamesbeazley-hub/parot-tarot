# Parot Tarot prototype goal

A customer chooses a spread, sees its euro price, pays once, selects face-down cards and receives an API interpretation of exactly those cards in position order. Returning to the purchase in the same browser restores the cards and completed reading.

| Spread | Cards | EUR |
|---|---:|---:|
| Single Card | 1 | 4 |
| Past–Present–Future | 3 | 10 |
| Crossroads | 3 | 10 |
| Celtic Cross | 10 | 25 |

The local acceptance environment simulates the payment and model providers. Hosted acceptance requires a successful Stripe test checkout, a stored Supabase order, and a real model response before enabling live payments.
