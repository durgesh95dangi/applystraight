import { createAuthClient } from "better-auth/react";
import { adminClient, emailOTPClient } from "better-auth/client/plugins";

export const authClient = createAuthClient({
  // No window while the pricing and policy pages are prerendered.
  baseURL: typeof window === "undefined" ? undefined : window.location.origin,
  plugins: [adminClient(), emailOTPClient()],
});

export type AuthOptions = {
  google: boolean;
  code_resend_seconds: number;
  code_minutes: number;
};

/** Which sign-in buttons the server offers. */
export async function fetchAuthOptions(): Promise<AuthOptions> {
  const fallback = { google: false, code_resend_seconds: 60, code_minutes: 10 };
  try {
    const response = await fetch("/api/auth-options", {
      credentials: "same-origin",
    });
    return response.ok ? { ...fallback, ...(await response.json()) } : fallback;
  } catch {
    return fallback;
  }
}

export function friendlyError(error: unknown) {
  const { code, status, message } = (error ?? {}) as {
    code?: string;
    status?: number;
    message?: string;
  };
  // Code sign-in limits carry their own plain message from the server.
  if (code === "RESEND_TOO_SOON" || code === "RATE_LIMITED")
    return message ?? "Too many codes were sent. Please try again later.";
  if (code === "INVALID_EMAIL") return "Enter a valid email address.";
  if (code === "EMAIL_NOT_VERIFIED")
    return "Please verify your email before signing in. You can resend your verification below.";
  if (code === "INVALID_EMAIL_OR_PASSWORD")
    return "The email or password is incorrect.";
  if (code === "INVALID_PASSWORD")
    return "Your current password is incorrect. Please try again.";
  if (code === "INVALID_TOKEN" || code === "TOKEN_EXPIRED")
    return "This link is invalid or expired. Please request a new link.";
  if (status === 429) return "Too many requests. Please try again later.";
  if (status === 503)
    return "Authentication is temporarily unavailable. Please try again later.";
  if (
    error instanceof TypeError ||
    (error instanceof Error && /fetch|network/i.test(error.message))
  )
    return "We could not connect. Check your connection and try again.";
  return "We could not complete that request. Please try again or request a fresh email link.";
}

export function signedInHome(
  user: { role?: string | null } | null | undefined,
) {
  // Signed-in job seekers land on the jobs page, the same place "/" sends them.
  return user?.role === "admin" ? "/admin/dashboard" : "/explore";
}
