# tests/providers.spec.ts

Executable regression specification or fixture.

Source: [tests/providers.spec.ts](../../tests/providers.spec.ts). Snapshot SHA-256: `4f61d1212216c4fd4995e9600df4026119fbc2c04e2085cb872c8cccd305a4d8`.

## Exports

No named exports; inspect default export/top-level entry point.

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| source | 52 | `provider: Provider, region: "global" \| "eu" = "global"` |
| account | 387 | `async function account(context: BrowserContext, role = "admin")` |
| seedExistingLeverJobs | 411 | `async function seedExistingLeverJobs( actor: string, b: CompanyBoard, postings: ReturnType&lt;typeof leverPosting>[], )` |
| factory | 439 | `provider: "lever" \| "ashby", b: any` |
| ingest | 453 | `async function ingest(provider: "lever" \| "ashby", b: any)` |
| controlled | 613 | `async function controlled(value: unknown, status = 200)` |
| post | 721 | `request: APIRequestContext, path: string, data: unknown` |
| setup | 723 | `async function setup(context: BrowserContext)` |
| board | 744 | `async function board( request: APIRequestContext, company: string, provider: Provider, )` |

## Direct dependencies

- [tests/qa-env.ts](../../tests/qa-env.ts)
- `@playwright/test`
- `node:crypto`
- `pg`
- [server/ats/extraction/engine.ts](../../server/ats/extraction/engine.ts)
- [server/jobs/admission.ts](../../server/jobs/admission.ts)
- [server/ats/extraction/ashby.ts](../../server/ats/extraction/ashby.ts)
- [src/shared/ats.ts](../../src/shared/ats.ts)
- [server/normalization/engine.ts](../../server/normalization/engine.ts)
- [server/normalization/seeds.ts](../../server/normalization/seeds.ts)
- [server/jobs/service.ts](../../server/jobs/service.ts)
- [server/ats/extraction/preview.ts](../../server/ats/extraction/preview.ts)
- [server/jobs/content.ts](../../server/jobs/content.ts)
- [tests/fixtures/providers.ts](../../tests/fixtures/providers.ts)
- [server/jobs/repository.ts](../../server/jobs/repository.ts)
- [server/intelligence/repository.ts](../../server/intelligence/repository.ts)
- [server/jobs/runs.ts](../../server/jobs/runs.ts)
- [server/normalization/repository.ts](../../server/normalization/repository.ts)
- [src/shared/ats.ts](../../src/shared/ats.ts)

## Importing modules

No static importer found; may be an entry point, test or dynamically loaded module.

## Literal SQL and API references

- `directapply_auth.rateLimit`
- `directapply_auth.user`

- `/api/admin/boards`
- `/api/admin/boards/`
- `/api/admin/companies`
- `/api/admin/jobs`
- `/api/admin/jobs/`
- `/api/admin/jobs/duplicates/`
- `/api/admin/jobs/duplicates?company_id=`
- `/api/admin/jobs/statistics?company_id=`
- `/api/admin/jobs?`
- `/api/admin/jobs?company_id=`
- `/api/auth/sign-in/email`
- `/api/auth/sign-up/email`

## Validation and errors



Error identifiers: PROVIDER_RATE_LIMIT
