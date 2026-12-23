import type { Pool } from "pg";

export class AccessError extends Error {
  status: 401 | 403;
  actorId?: string;
  constructor(status: 401 | 403, message: string, actorId?: string) {
    super(message);
    this.status = status;
    this.actorId = actorId;
  }
}

export type AuditEvent =
  | "auth.sign_in"
  | "auth.sign_out"
  | "auth.code_sent"
  | "auth.code_rate_limited"
  | "auth.password_set"
  | "admin.access"
  | "admin.denied"
  | "admin.operation_blocked"
  | "account.role_edit_blocked"
  | "request.origin_denied"
  | "ats.connection_preview"
  | "ats.companies_added"
  | "ats.extraction_started"
  | "ats.extraction_success"
  | "ats.extraction_partial"
  | "ats.extraction_failed";

export function createAudit(pool: Pool) {
  return async (
    event: AuditEvent,
    outcome: "success" | "denied" | "failure",
    actorId?: string,
    targetId?: string,
  ) => {
    // Never pass request bodies, headers, email addresses, passwords or tokens.
    await pool.query(
      "insert into directapply_auth.security_audit_log (event, outcome, actor_id,target_id) values ($1, $2, $3,$4)",
      [event, outcome, actorId ?? null, targetId ?? null],
    );
  };
}

export function requestPath(request: Request) {
  return (
    decodeURIComponent(new URL(request.url).pathname)
      .replace(/\/{2,}/g, "/")
      .replace(/\/$/, "") || "/"
  );
}

export function isAdminPath(path: string) {
  return path === "/admin" || path.startsWith("/admin/");
}

/** For screens that open but must stay out of search engines. */
export function noindexResponse(response: Response) {
  const result = new Response(response.body, response);
  result.headers.set("X-Robots-Tag", "noindex");
  return result;
}

export function secureResponse(response: Response) {
  const result = new Response(response.body, response);
  result.headers.set("Cache-Control", "no-store");
  result.headers.set("Vary", "Cookie");
  result.headers.set("X-Content-Type-Options", "nosniff");
  result.headers.set("X-Frame-Options", "DENY");
  result.headers.set("Referrer-Policy", "no-referrer");
  if (result.status === 429 && result.headers.has("X-Retry-After"))
    result.headers.set("Retry-After", result.headers.get("X-Retry-After")!);
  result.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()",
  );
  return result;
}
