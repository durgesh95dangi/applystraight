# Historical document: docs/ADMIN_SECURITY.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](ADMIN_SECURITY.md.original.txt).

---

# Administrator access and operations

Administrator access uses the existing Better Auth account and PostgreSQL database. Roles are `admin` and `user`. Public signup creates only users. There is no public administrator-registration endpoint, role-editing screen or browser-based account-management API.

## Local account inspection and assignment

1. Start the existing app with `npm run dev`. Register through the existing signup page if needed, verify the email using the local inbox and confirm you can sign in normally.
2. Inspect the exact existing account using its email. This command reads the local development database and prints its ID, name, email, verification state and current role. It does not change the role:

```sh
npm run admin:role -- --local --email your-email@example.com
```

3. Confirm that the displayed identity is yours. Copy its UUID, then run:

```sh
npm run admin:role -- --local --user-id YOUR_ACCOUNT_UUID --role admin --confirm-email your-email@example.com
```

The confirmation must match the stored email exactly. The script refuses to promote an unverified or actively banned account. Role changes revoke existing sessions and create an audit record in the same transaction. Sign in again at [local admin login](http://127.0.0.1:5173/admin/login); successful access opens `/admin/dashboard`.

The `--local` command connects to the database already started by `npm run dev`. It does not start a new database or create accounts. Local accounts are separate from hosted accounts.

## Hosted account assignment

The hosted `admin_security_v1` migration is applied. Use a private operator `DATABASE_URL` in the process environment or an ignored `.env` file, then run the same commands without `--local`:

```sh
npm run admin:role -- --email your-email@example.com
npm run admin:role -- --user-id YOUR_ACCOUNT_UUID --role admin --confirm-email your-email@example.com
```

Use the trusted database operator or a separate login that inherits `directapply_role_manager`. Keep those credentials out of the Worker. The Worker login must inherit only `directapply_server`, not `directapply_role_manager`, and must not be a database owner, superuser or RLS-bypass role.

The linked hosted database contained no Better Auth accounts when this change was applied. A hosted administrator must already exist in that database and have a verified email before assignment. No account was selected or promoted during implementation.

The inspection command reports whether it used local development or the `DATABASE_URL` target. Before a hosted operation, confirm that your private connection configuration identifies the intended project. Never paste connection strings, passwords, session cookies or auth secrets into logs or screenshots.

## Demotion and session revocation

To remove privileges, repeat inspection and use the user role:

```sh
npm run admin:role -- --local --user-id YOUR_ACCOUNT_UUID --role user --confirm-email your-email@example.com
```

Omit `--local` for the hosted database. Role changes immediately revoke all existing sessions. A subsequent admin API request returns 401 for the revoked session; after signing in as a regular user it returns 403. Manual role changes by an authorized database operator run through the same session-revocation and audit triggers.

The operator group can update role and updatedAt fields and inspect accounts. Grant it only to trusted maintenance identities, outside browser and ordinary application access.

## Server authorization contract

`createApi()` exposes bound `requireAuth(headers)` and `requireAdmin(headers)` utilities backed by `server/authorization.ts`. Future server-side callers can reuse `createAuthorization(auth, pool)` with the existing Better Auth instance. All private data access must go through the authorization boundary.

- `/admin/login` is public and uses existing Better Auth sign-in.
- Other `/admin` documents require a current administrator session on the server.
- `/api/admin/*` always authorizes before route dispatch. `GET /api/admin/session` currently returns only the administrator identity and access confirmation; other paths return 404 after authorization.
- `/api/auth/admin/*` requires authentication and the current admin role, then denies unused management operations. Better Auth hooks also deny these operations for direct server API callers.
- Ordinary account updates cannot write role or ban fields. The database separately rejects unauthorized role inserts and updates.

Unauthenticated APIs return 401. Authenticated non-admin users return 403. Signed-out document requests redirect to admin login. A valid role is read from PostgreSQL on each protected request, with cookie caching disabled and current session expiry checked.

There are no Next.js server actions in this repository. If introduced later, each action must call the server guard before reading or changing administrator data. A layout or middleware check alone is insufficient.

## Cookies origins and limits

The shared session uses HttpOnly, SameSite=Lax cookies and Secure over HTTPS. Loopback HTTP development uses non-Secure cookies. Seven-day expiry and daily refresh preserve existing account behavior. All protected responses use `Cache-Control: no-store`.

Set `BETTER_AUTH_URL` to the exact canonical HTTPS origin before release. Auth mutations require that Origin header even when called outside a browser. Better Auth's trusted-origin and CSRF checks remain enabled. Do not add wildcard trusted origins.

Database-backed limits apply per trusted IP: five sign-in attempts per ten seconds, ten signups per minute, and three resend/recovery email requests per minute. The production Worker relies on Cloudflare's connecting-IP header; the local adapter replaces caller-provided values with the socket address. Rate-limited responses include retry information.

## Audit history

The private `directapply_auth.security_audit_log` table records sign-in outcomes, sign-out, admin access/denial, blocked permission operations, origin rejection and role changes. It stores event/outcome, UUID references, timestamps and database operator identity. Role-change events include old/new roles.

Passwords, email addresses, raw bodies, headers and session tokens are excluded. Runtime privileges permit only insertion into the allowed application-event columns. Browser roles cannot read the table; the runtime cannot read, update or delete history. Inspect audit history using the trusted database operator. A role-change trigger records changes and session revocation atomically.

Audit persistence failures deny the affected request with a generic service-unavailable response. Configure retention, off-device monitoring and storage alerts as operational follow-up; unbounded audit volume can consume database storage.

## Migrations and verification

The forward migration `supabase/migrations/20261129150000_admin_security.sql` adds the official Admin plugin fields, two-role constraint, private audit table, trusted operator group and role-change triggers. It does not recreate authentication tables or profiles. `npm run db:migrate` applies ordered missing migrations in a transaction with an advisory lock; it can be rerun.

```sh
npm test
npm run test:worker
npm run typecheck
npm run lint
npm run deploy:check
```

The browser suite includes account, admin-security, foundation, project and defensive QA cases. See [QA report](../../QA-REPORTS/HISTORICAL/docs/QA_REPORT_PHASE_1_3.md) for current executed counts. The Workers-runtime check uses the emitted production bundle, isolated PostgreSQL on port 55435 and simulated Resend delivery. It does not access hosted accounts. Lint uses TypeScript unused-declaration checks and Prettier, without adding an ESLint dependency.

## Release scope and remaining limitations

Administrator MFA is not implemented, as explicitly requested. Administrators currently rely on verified email, password and session protection. The shared admin layout and navigation are implemented; customer discovery, company management, ATS integrations and job management remain deferred.

No public application deployment was performed. Before release, configure the dedicated restricted Worker login and private server bindings, deploy the tested code and verify real hosted email delivery, callbacks, administrator login and logout. Keep the existing Better Auth secret stable. The local test suite and Worker check do not establish real Resend delivery or a deployed site's TLS/domain configuration.
