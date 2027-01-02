/**
 * The launch offer switch (Durga, 30 Dec 2026).
 *
 * true: everyone sees every job with all its details, and an account gets the
 * apply links free for some days, counted from its own sign-up, without a
 * card. After that the apply links ask for a plan (/pricing, Dodo checkout).
 *
 * false: no free trial, and guests and Free accounts see only the basics of a
 * job, as before 30 Dec 2026. Every screen, page text and server rule follows
 * the switch, and so do the tests. People who signed up during the offer must
 * keep their days: when turning it off, first read FREE_TRIAL_ENDED_AT in
 * premium-plans.ts.
 */
export const FREE_TRIAL_ON: boolean = true;

/**
 * The number of days is not in the code: the administrator sets it on
 * /admin/settings (server/customer/trial-days.ts). Texts made on the server
 * carry this slot and the server writes the number in when it sends the page.
 * The app reads the number from the page's <meta name="trial-days">.
 */
export const TRIAL_DAYS_SLOT = "{{trial_days}}";

/** For showing only: the slot on the server, the number in the browser. */
export const TRIAL_DAYS: string =
  typeof document === "undefined"
    ? TRIAL_DAYS_SLOT
    : (/^\d+$/.exec(
        document.querySelector<HTMLMetaElement>('meta[name="trial-days"]')
          ?.content ?? "",
      )?.[0] ?? "14");
export const TRIAL_TITLE = `Start ${TRIAL_DAYS}-day free trial`;
export const TRIAL_NOTE = "No credit card required";
export const TRIAL_OFFER = `${TRIAL_TITLE}, no credit card required`;
