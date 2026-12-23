/*
 * Google Tag Manager + Google Analytics 4, for the homepage and the customer
 * app. Loaded from index.html and marketing-site/index.html.
 * Docs: PROJECT_KNOWLEDGE/ANALYTICS-GOOGLE.md
 *
 * Runs only on applystraight.com, and only after the visitor said yes to the
 * cookie question (consent.js). On a local server it stays off unless the
 * page is opened with ?ga_test=1 (kept for that browser tab).
 */
(function () {
  var GTM_ID = "GTM-W6R6WKFP";
  var GA_ID = "G-FRMW4Q0909";
  var host = location.hostname;
  var live = host === "applystraight.com" || host === "www.applystraight.com";
  var local = host === "localhost" || host === "127.0.0.1";

  function stored(area, key) {
    try {
      return window[area].getItem(key);
    } catch (error) {
      return null;
    }
  }

  // Never the admin app, nor a browser where an admin signed in
  // (src/lib/analytics.ts sets the flag).
  function blocked() {
    return (
      /^\/admin(\/|$)/.test(location.pathname) ||
      stored("localStorage", "as-google-off") === "1"
    );
  }

  if (local && /[?&]ga_test=1(&|$)/.test(location.search)) {
    try {
      sessionStorage.setItem("as-ga-test", "1");
    } catch (error) {
      // Storage unavailable: the test covers this page only.
    }
  }
  var testing =
    local &&
    (/[?&]ga_test=1(&|$)/.test(location.search) ||
      stored("sessionStorage", "as-ga-test") === "1");

  if ((!live && !testing) || blocked()) return;
  // Email links carry a one-time token in the address: don't report it.
  if (/[?&#]token=/.test(location.search + location.hash)) return;

  if (stored("localStorage", "as-consent") === "yes") start();
  else window.addEventListener("as-consent", start, { once: true });

  function start() {
    if (blocked()) return;
    // Google checks this before each send, so it also covers moving to /admin
    // without a page reload.
    Object.defineProperty(window, "ga-disable-" + GA_ID, { get: blocked });

    window.dataLayer = window.dataLayer || [];
    window.gtag = function () {
      window.dataLayer.push(arguments);
    };
    // Measurement only: no advertising use, as the privacy page says.
    window.gtag("consent", "default", {
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
      analytics_storage: "granted",
    });
    window.gtag("js", new Date());
    // Page views on route changes come from Analytics' own "Page changes based
    // on browser history events" setting. Don't also send page_view by hand.
    window.gtag("config", GA_ID, { allow_google_signals: false });

    // The container already includes the Analytics stream, so gtag/js is not
    // loaded as well.
    var script = document.createElement("script");
    script.async = true;
    script.src = "https://www.googletagmanager.com/gtm.js?id=" + GTM_ID;
    document.head.appendChild(script);
  }
})();
