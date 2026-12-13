# tests/normalization-integration.spec.ts

Executable regression specification or fixture.

Source: [tests/normalization-integration.spec.ts](../../tests/normalization-integration.spec.ts). Snapshot SHA-256: `dc8b82fa3ffc10cead01fe17fdb0d90bd94fe2b9322e1f902f37f876b3318cfa`.

## Exports

No named exports; inspect default export/top-level entry point.

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| account | 31 | `async function account(context: BrowserContext, role = "admin")` |
| get | 54 | `request: APIRequestContext` |
| post | 58 | `request: APIRequestContext, path: string, data: unknown` |

## Direct dependencies

- [tests/qa-env.ts](../../tests/qa-env.ts)
- [tests/helpers/select.ts](../../tests/helpers/select.ts)
- `@playwright/test`
- `node:crypto`
- `pg`
- [server/normalization/seed-db.ts](../../server/normalization/seed-db.ts)
- [src/shared/normalization.ts](../../src/shared/normalization.ts)

## Importing modules

No static importer found; may be an entry point, test or dynamically loaded module.

## Literal SQL and API references

- `directapply_auth.rateLimit`
- `directapply_auth.security_audit_log`
- `directapply_auth.user`
- `public.job_categories`
- `public.jobs`
- `public.normalization_rule_versions`
- `public.normalization_rules`

- `/api/admin/boards`
- `/api/admin/companies`
- `/api/admin/normalization`
- `/api/admin/normalization/configuration`
- `/api/auth/sign-in/email`
- `/api/auth/sign-up/email`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
