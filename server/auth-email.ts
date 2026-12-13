import type { AuthMail } from "./auth.ts";

/**
 * Branded verification and password-reset emails.
 *
 * Email apps ignore stylesheets and most modern CSS, so this uses tables and
 * inline styles only, with no images (many apps block them by default). Every
 * email also carries a plain-text copy for apps that do not show HTML.
 * Colours match the app theme (src/theme.css).
 */
const BRAND = "#2347e8";
const INK = "#1a1e28";
const MUTED = "#525763";
const PAGE = "#f6f8fa";
const LINE = "#dcdee4";
const FONT =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

/** Both links expire after this many minutes (see server/auth.ts). */
export const AUTH_LINK_MINUTES = 60;

/** Sign-in codes expire after this many minutes (see server/auth.ts). */
export const SIGN_IN_CODE_MINUTES = 10;

/**
 * The sign-in code email: the code and its expiry, nothing else. No links,
 * no buttons and no marketing, so it cannot be mistaken for anything but
 * the code the person just asked for.
 */
function renderCodeEmail(message: AuthMail) {
  const code = message.code ?? "";
  const expiry = `It expires in ${SIGN_IN_CODE_MINUTES} minutes.`;
  const ignore =
    "If you didn’t ask for this code, you can ignore this email. Nobody can sign in without it.";
  const text = [
    "Your ApplyStraight code",
    "",
    `Enter this code to continue: ${code}`,
    "",
    expiry,
    ignore,
    "",
    "ApplyStraight",
  ].join("\n");
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escapeHtml(message.subject)}</title>
</head>
<body style="margin:0;padding:0;background:${PAGE};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(`${code} is your ApplyStraight code. ${expiry}`)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${PAGE};">
<tr><td align="center" style="padding:32px 16px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:480px;">
    <tr><td style="padding:0 4px 16px;font-family:${FONT};font-size:18px;line-height:24px;color:${INK};">
      <span style="vertical-align:middle;font-weight:700;">Apply</span><span style="vertical-align:middle;">Straight</span>
    </td></tr>
    <tr><td style="background:#ffffff;border:1px solid ${LINE};border-radius:12px;padding:32px 28px;font-family:${FONT};">
      <h1 style="margin:0 0 12px;font-size:22px;line-height:28px;font-weight:700;color:${INK};">Your sign-in code</h1>
      <p style="margin:0 0 20px;font-size:15px;line-height:24px;color:${INK};">Enter this code on ApplyStraight to continue.</p>
      <p style="margin:0 0 20px;font-size:34px;line-height:40px;font-weight:700;letter-spacing:8px;color:${INK};font-family:Menlo,Consolas,monospace;">${escapeHtml(code)}</p>
      <p style="margin:0;font-size:13px;line-height:20px;color:${MUTED};">${escapeHtml(expiry)} ${escapeHtml(ignore)}</p>
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;
  return { subject: message.subject, text, html };
}

type Copy = {
  preview: string;
  heading: string;
  lead: string;
  button: string;
  ignore: string;
};

function copyFor(message: AuthMail): Copy {
  const hi = message.name ? `Hi ${message.name.split(" ")[0]}, ` : "";
  if (message.kind === "reset") {
    return {
      preview: "Choose a new password for your ApplyStraight account.",
      heading: "Reset your password",
      lead: `${hi}someone asked to reset the password for this account. If it was you, tap the button to choose a new one.`,
      button: "Choose a new password",
      ignore:
        "If you didn’t ask for this, you can ignore this email. Your password stays the same.",
    };
  }
  return {
    preview: "Confirm your email to start seeing jobs for your role.",
    heading: "Confirm your email",
    lead: `${hi}tap the button to confirm this is your email. Then sign in and see jobs for the role you want.`,
    button: "Confirm email",
    ignore:
      "If you didn’t create an ApplyStraight account, you can ignore this email.",
  };
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function renderAuthEmail(message: AuthMail): {
  subject: string;
  text: string;
  html: string;
} {
  if (message.kind === "code") return renderCodeEmail(message);
  const copy = copyFor(message);
  const expiry = `The link works for ${AUTH_LINK_MINUTES / 60} hour.`;
  const url = escapeHtml(message.url ?? "");

  const text = [
    copy.heading,
    "",
    copy.lead,
    "",
    `${copy.button}: ${message.url}`,
    "",
    expiry,
    copy.ignore,
    "",
    "ApplyStraight",
  ].join("\n");

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escapeHtml(message.subject)}</title>
</head>
<body style="margin:0;padding:0;background:${PAGE};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(copy.preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${PAGE};">
<tr><td align="center" style="padding:32px 16px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:480px;">
    <tr><td style="padding:0 4px 16px;font-family:${FONT};font-size:18px;line-height:24px;color:${INK};">
      <span style="display:inline-block;width:24px;height:24px;line-height:24px;border-radius:6px;background:${BRAND};color:#ffffff;text-align:center;font-size:14px;font-weight:700;vertical-align:middle;">&#8599;</span>
      <span style="vertical-align:middle;font-weight:700;">&nbsp;Apply</span><span style="vertical-align:middle;">Straight</span>
    </td></tr>
    <tr><td style="background:#ffffff;border:1px solid ${LINE};border-radius:12px;padding:32px 28px;font-family:${FONT};">
      <h1 style="margin:0 0 12px;font-size:22px;line-height:28px;font-weight:700;color:${INK};">${escapeHtml(copy.heading)}</h1>
      <p style="margin:0 0 24px;font-size:15px;line-height:24px;color:${INK};">${escapeHtml(copy.lead)}</p>
      <table role="presentation" cellpadding="0" cellspacing="0" border="0">
        <tr><td style="border-radius:8px;background:${BRAND};">
          <a href="${url}" target="_blank" style="display:inline-block;padding:12px 22px;font-family:${FONT};font-size:15px;line-height:20px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px;">${escapeHtml(copy.button)} &rarr;</a>
        </td></tr>
      </table>
      <p style="margin:24px 0 0;font-size:13px;line-height:20px;color:${MUTED};">${escapeHtml(expiry)} ${escapeHtml(copy.ignore)}</p>
      <p style="margin:20px 0 0;padding-top:16px;border-top:1px solid ${LINE};font-size:12px;line-height:18px;color:${MUTED};">Button not working? Copy this link into your browser:<br><a href="${url}" target="_blank" style="color:${BRAND};word-break:break-all;">${url}</a></p>
    </td></tr>
    <tr><td style="padding:16px 4px 0;font-family:${FONT};font-size:12px;line-height:18px;color:${MUTED};">
      You got this email because this address was used on ApplyStraight.
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;

  return { subject: message.subject, text, html };
}
