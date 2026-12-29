# Google Analytics and Tag Manager

Added 22 December 2026. Code: [public/google-tag.js](../public/google-tag.js), loaded by [index.html](../index.html) (customer app) and [marketing-site/index.html](../marketing-site/index.html) (homepage).

- IDs (public, in the file): Analytics stream `G-FRMW4Q0909` (applystraight.com), Tag Manager container `GTM-W6R6WKFP`.
- Only the container is loaded. Google already serves the Analytics stream inside it (checked 22 December 2026), so there is no separate `gtag/js` download. **Don't add another Google tag for `G-FRMW4Q0909` in Tag Manager**, or page views may count twice.
- Page views on in-app route changes rely on the stream's Enhanced measurement setting "Page changes based on browser history events". Don't send `page_view` by hand as well.
- Runs only on `applystraight.com`. On a local server open a page with `?ga_test=1` to turn it on for that tab; those views reach the real Analytics stream (see Reports > Realtime), so use it only for a quick check. Tests never load it.
- Never loads on `/admin`, on addresses carrying an email `token`, or in a browser where an admin signed in to the customer app (`localStorage` `as-google-off`, set in [src/lib/analytics.ts](../src/lib/analytics.ts)).
- Consent defaults deny ad storage, ad user data and ad personalisation, and Google signals are off, matching the privacy page. Analytics storage is granted, because the tag only loads after a yes (below).
- `public/_headers` (Cloudflare path) CSP allows Google's hosts. The Node runtime sends no CSP on pages.

## The cookie question (23 December 2026, no longer shown by itself from 29 December 2026)

Code: [public/consent.js](../public/consent.js), loaded by the app, the homepage and the public pages (`server/customer/seo-html.ts`).

- Durga had the cookie banner removed on 29 December 2026. The question opens only with the button on `/privacy`. Neither Google Analytics nor PostHog loads, or saves anything, without a yes, so from the release with this change both see almost no visitors: only people who said yes before. How to measure without the banner is Durga's to decide.
- The answer is in `localStorage` `as-consent` (`yes` or `no`). A yes sends the window event `as-consent`, which starts both tools without a reload.
- "Change my cookie choice" on `/privacy` opens the question again (event `as-consent-open`). Changing yes to no deletes the `_ga` and `ph_` cookies and reloads the page.
- Never shown on `/admin`. To test locally: open `/privacy`, press "Change my cookie choice" and answer. To test Google too: `/privacy?ga_test=1`.
- The box no longer adds space under the page. The old space was the empty band under the footer.
- Not covered by the question: the sign-up funnel in our own database, which uses a random id (`applystraight.aid`).
- Test: `tests/consent.spec.ts`.
