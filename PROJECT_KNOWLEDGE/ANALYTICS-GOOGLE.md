# Google Analytics and Tag Manager

Added 22 December 2026. Code: [public/google-tag.js](../public/google-tag.js), loaded by [index.html](../index.html) (customer app) and [marketing-site/index.html](../marketing-site/index.html) (homepage).

- IDs (public, in the file): Analytics stream `G-FRMW4Q0909` (applystraight.com), Tag Manager container `GTM-W6R6WKFP`.
- Only the container is loaded. Google already serves the Analytics stream inside it (checked 22 December 2026), so there is no separate `gtag/js` download. **Don't add another Google tag for `G-FRMW4Q0909` in Tag Manager**, or page views may count twice.
- Page views on in-app route changes rely on the stream's Enhanced measurement setting "Page changes based on browser history events". Don't send `page_view` by hand as well.
- Runs only on `applystraight.com`. On a local server open a page with `?ga_test=1` to turn it on for that tab; those views reach the real Analytics stream (see Reports > Realtime), so use it only for a quick check. Tests never load it.
- Never loads on `/admin`, on addresses carrying an email `token`, or in a browser where an admin signed in to the customer app (`localStorage` `as-google-off`, set in [src/lib/analytics.ts](../src/lib/analytics.ts)).
- Consent defaults deny ad storage, ad user data and ad personalisation, and Google signals are off, matching the privacy page. Analytics storage is granted.
- `public/_headers` (Cloudflare path) CSP allows Google's hosts. The Node runtime sends no CSP on pages.
- No consent banner yet; add one before targeting EU/UK visitors.
