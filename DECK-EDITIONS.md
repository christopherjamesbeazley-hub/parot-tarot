# Publishing a special edition

The included Collector’s Edition opens in Deck Studio. To add a paid edition, place a small preview in the site and upload the sale archive to a private Supabase Storage bucket. Keep the archive outside the published site.

Create a Stripe checkout product in Payzip with a unique ID beginning with `parot-`, an amount in euro cents, and successUrl `https://parot-tarot-project.netlify.app/edition-download.html`. Use a standard one-time product without requiresTarotOrder. Set its cancelUrl to the studio page. Payzip appends the Stripe session reference on success.

In the tarot project's production functions environment, set `PAYZIP_EDITIONS` to a JSON array. Each entry needs the Payzip `id`, display `name`, integer `cents`, a public `preview` image path, and `objectPath` in the form `bucket/folder/edition.zip`. Set `EDITION_STORAGE_URL` to the Supabase project URL and `EDITION_STORAGE_KEY` to a server-only key authorised to sign reads of these objects. Redeploy and test checkout and delivery with the actual ZIP before announcing the edition. Keep sold editions available at the purchased price for returning buyers. Verified buyers receive a five-minute download link directly to storage.
