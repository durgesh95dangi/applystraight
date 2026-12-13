import { createAuthClient } from "better-auth/react";
import { adminClient } from "better-auth/client/plugins";

export const authClient = createAuthClient({
  baseURL: window.location.origin,
  plugins: [adminClient()],
});

export function friendlyError(error: unknown) {
  const { code, status } = (error ?? {}) as { code?: string; status?: number };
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
