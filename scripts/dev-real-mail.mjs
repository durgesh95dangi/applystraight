// Local development sends auth emails through Resend only.
//
// `npm run dev` reads RESEND_API_KEY and EMAIL_FROM from the environment or
// the project's .env and refuses to start without them, the same as the live
// server. Automated test and QA modes do not use this: they keep the captured
// local inbox (scripts/local-mail.mjs) because tests read links from it.
// Made-up addresses (example.test, example.com, …) are never sent, because
// bounces hurt the domain's sending reputation.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { renderAuthEmail } from "../server/auth-email.ts";

const FAKE_DOMAINS =
  /@(?:[^@]+\.)?(?:example\.(?:test|com|org|net)|test|invalid|localhost|local)$/i;

function readEnvFile(path) {
  const values = {};
  if (!existsSync(path)) return values;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
    if (!m) continue;
    values[m[1]] = m[2].trim().replace(/^(["'])(.*)\1$/, "$2");
  }
  return values;
}

function isReal(value) {
  return Boolean(value) && !/^YOUR_|<your/i.test(value);
}

/**
 * Google sign-in for local development, from the environment or .env.
 * Returns null (no Google button) unless both values are set. The Google
 * client must list http://127.0.0.1:5173/api/auth/callback/google as an
 * authorised redirect URI.
 */
export function googleConfig({ cwd = process.cwd() } = {}) {
  const env = readEnvFile(join(cwd, ".env"));
  const clientId = process.env.GOOGLE_CLIENT_ID ?? env.GOOGLE_CLIENT_ID;
  const clientSecret =
    process.env.GOOGLE_CLIENT_SECRET ?? env.GOOGLE_CLIENT_SECRET;
  return isReal(clientId) && isReal(clientSecret)
    ? { clientId, clientSecret }
    : null;
}

/**
 * Reads one setting from the environment, else the project's .env. Used for
 * the DODO_PAYMENTS_* settings (see server/billing/dodo.ts).
 */
export function envFileReader({ cwd = process.cwd() } = {}) {
  const env = readEnvFile(join(cwd, ".env"));
  return (name) => process.env[name] ?? env[name];
}

/** Returns the Resend send function and a line for the startup log. */
export function resendMail({ cwd = process.cwd() } = {}) {
  const env = readEnvFile(join(cwd, ".env"));
  const key = process.env.RESEND_API_KEY ?? env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM ?? env.EMAIL_FROM;
  if (!isReal(key) || !isReal(from))
    throw new Error(
      "Local development sends email through Resend. Set RESEND_API_KEY and EMAIL_FROM in .env (see .env.example).",
    );

  async function send(message) {
    if (FAKE_DOMAINS.test(message.to)) {
      console.log(`Email to a test address was not sent: ${message.to}`);
      return;
    }
    const email = renderAuthEmail(message);
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(15000),
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [message.to],
        subject: email.subject,
        text: email.text,
        html: email.html,
      }),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(
        `Resend did not send the email (HTTP ${response.status}): ${body.message ?? "no reason given"}`,
      );
    }
  }
  return { send, mode: `sent through Resend from ${from}` };
}
