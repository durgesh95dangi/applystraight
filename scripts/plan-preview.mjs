// Local only (npm run dev:plans): payments are on with the stand-in Dodo, and
// /__preview shows the site as a visitor, a Free account, a free trial account
// or a Premium account. No real payment, no Dodo key, no email. The three
// accounts live in this computer's local database. Only scripts/dev.mjs loads
// this file; the live site runs server/web-runtime.mjs.
import { randomBytes } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { FREE_TRIAL_ENDED_AT } from "../src/shared/premium-plans.ts";

const DAY = 86_400_000;
const VIEWS = {
  visitor: ["Visitor", "Not signed in"],
  free: ["Free account", "What every new account gets"],
  trial: ["Free trial", "Signed up just before the trial was removed"],
  premium: ["Premium", "A monthly plan that is active"],
};

export function planPreview({ pool, origin, productId }) {
  // New on every start, so nobody needs to know or store it.
  const password = randomBytes(24).toString("hex");

  async function prepare(view) {
    const email = `preview-${view}@example.test`;
    const signedUp =
      view === "trial"
        ? new Date(FREE_TRIAL_ENDED_AT.getTime() - 1000)
        : new Date(Date.now() - 30 * DAY);
    const { rows } = await pool.query(
      `insert into directapply_auth."user" (name, email, "emailVerified", role, "createdAt")
       values ($1, $2, true, 'user', $3)
       on conflict (email) do update set "createdAt" = excluded."createdAt"
       returning id`,
      [`Preview ${VIEWS[view][0]}`, email, signedUp],
    );
    const id = rows[0].id;
    await pool.query(
      `insert into directapply_auth.account ("userId", "accountId", "providerId", password)
       values ($1::uuid, $1::uuid::text, 'credential', $2)
       on conflict ("providerId", "accountId") do update set password = excluded.password`,
      [id, await hashPassword(password)],
    );
    await pool.query(
      `delete from public.customer_subscriptions where user_id = $1`,
      [id],
    );
    if (view === "premium")
      await pool.query(
        `insert into public.customer_subscriptions
           (user_id, mode, provider_customer_id, provider_subscription_id, product_id,
            status, current_period_end, started_at)
         values ($1, 'test', 'cus_preview', 'sub_preview', $2, 'active',
                 now() + interval '20 days', now() - interval '10 days')`,
        [id, productId],
      );
    return email;
  }

  const post = (path, body, cookie) =>
    fetch(origin + path, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin,
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify(body),
    });

  /** The cookies that make the browser this kind of person. */
  async function become(view, cookie) {
    if (view === "visitor")
      return (
        await post("/api/auth/sign-out", {}, cookie)
      ).headers.getSetCookie();
    const email = await prepare(view);
    const signedIn = await post("/api/auth/sign-in/email", { email, password });
    if (!signedIn.ok) throw new Error(`Sign-in answered ${signedIn.status}.`);
    const cookies = signedIn.headers.getSetCookie();
    // The questions are answered, so job pages open right away.
    const done = await post(
      "/api/customer/onboarding/complete",
      { open_to_any_role: true, open_to_any_location: true },
      cookies.map((item) => item.split(";")[0]).join("; "),
    );
    if (!done.ok) throw new Error(`Onboarding answered ${done.status}.`);
    return cookies;
  }

  const page = () => `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width"><title>Preview as</title>
<style>body{font:16px/1.5 system-ui;max-width:28rem;margin:3rem auto;padding:0 1rem;color:#052b1f}
button{display:block;width:100%;margin:.75rem 0;padding:.9rem 1rem;text-align:left;font:inherit;background:#fff;border:1px solid #052b1f;border-radius:4px;cursor:pointer}
button:hover{background:#a7e8bf}span{display:block;font-size:.875rem}</style>
<h1>See the site as</h1><p>Only on this computer. No real payments. It opens the newest job.</p>
<form method="post">${Object.entries(VIEWS)
    .map(
      ([view, [title, note]]) =>
        `<button name="view" value="${view}"><b>${title}</b><span>${note}</span></button>`,
    )
    .join("")}</form></html>`;

  return async function handle(req, res) {
    try {
      if (req.method !== "POST") {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        return res.end(page());
      }
      if (req.headers.origin && req.headers.origin !== origin)
        return res.writeHead(403).end();
      let raw = "";
      for await (const chunk of req) raw += chunk;
      const view = new URLSearchParams(raw).get("view");
      if (!Object.hasOwn(VIEWS, view ?? "")) return res.writeHead(400).end();
      const cookies = await become(view, req.headers.cookie);
      const jobs = await (await fetch(`${origin}/api/jobs`)).json();
      res.writeHead(303, {
        "Set-Cookie": cookies,
        Location: jobs.items?.[0] ? `/jobs/${jobs.items[0].slug}` : "/jobs",
      });
      res.end();
    } catch (error) {
      console.error("Preview:", error);
      res.writeHead(500, { "Content-Type": "text/plain" });
      res.end("The preview could not switch. See the terminal.");
    }
  };
}
