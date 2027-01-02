import type { Pool } from "pg";
import { AccessError } from "./security.ts";

// This server module depends on a narrow session-reader interface, so handlers
// and future server-side services can share it without recreating authentication.
type SessionReader = {
  api: {
    getSession: (input: {
      headers: Headers;
      query: { disableCookieCache: boolean; disableRefresh: boolean };
    }) => Promise<{ session: { id: string }; user: { id: string } } | null>;
  };
};

export type AuthenticatedUser = {
  id: string;
  name: string;
  email: string;
  role: "admin" | "user";
};

/**
 * Customers stay signed in for a year; an administrator who has not been here
 * for this many days signs in again. A session's updatedAt moves at most once
 * a day, when a visit renews it.
 */
const ADMIN_IDLE_DAYS = 7;
const IDLE_ADMIN = `u.role = 'admin' and s."updatedAt" < now() - interval '${ADMIN_IDLE_DAYS} days'`;

export function createAuthorization(auth: SessionReader, pool: Pool) {
  async function requireAuth(headers: Headers): Promise<AuthenticatedUser> {
    const session = await auth.api.getSession({
      headers,
      query: { disableCookieCache: true, disableRefresh: true },
    });
    if (!session) throw new AccessError(401, "Sign in required");

    // Read current role and session validity on EVERY protected request. This
    // also rejects expiry/revocation races after the Better Auth session read.
    const { rows } = await pool.query(
      `select u.id, u.name, u.email, u.role, u."emailVerified", u.banned, u."banExpires"
       from directapply_auth."user" u join directapply_auth.session s on s."userId" = u.id
       where s.id = $1 and u.id = $2 and s."expiresAt" > now() and s."impersonatedBy" is null
         and not (${IDLE_ADMIN})`,
      [session.session.id, session.user.id],
    );
    const user = rows[0];
    if (!user) throw new AccessError(401, "Sign in required");
    if (!user.emailVerified)
      throw new AccessError(403, "Email verification required", user.id);
    if (
      user.banned &&
      (!user.banExpires || new Date(user.banExpires) > new Date())
    )
      throw new AccessError(403, "Account access denied", user.id);
    return { id: user.id, name: user.name, email: user.email, role: user.role };
  }

  async function requireAdmin(headers: Headers): Promise<AuthenticatedUser> {
    const user = await requireAuth(headers);
    if (user.role !== "admin")
      throw new AccessError(403, "Administrator access required", user.id);
    return user;
  }

  async function endIdleAdminSessions(): Promise<void> {
    await pool.query(
      `delete from directapply_auth.session s using directapply_auth."user" u
        where u.id = s."userId" and ${IDLE_ADMIN}`,
    );
  }
  return { requireAuth, requireAdmin, endIdleAdminSessions };
}
