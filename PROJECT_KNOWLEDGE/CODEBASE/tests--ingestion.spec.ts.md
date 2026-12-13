# tests/ingestion.spec.ts

Executable regression specification or fixture.

Source: [tests/ingestion.spec.ts](../../tests/ingestion.spec.ts). Snapshot SHA-256: `d783147b9112438609415c6d9d350787bb82862afe971d30abe2a11186c4e92a`.

## Exports

No named exports; inspect default export/top-level entry point.

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| account | 48 | `async function account(context: BrowserContext, role = "admin")` |
| setup | 71 | `async function setup( context: BrowserContext, identifier = "preview-ingestion-" + randomUUID(), )` |
| source | 114 | `function source( board: CompanyBoard, external = "1", extra: Partial&lt;NormalizationInput> = {}, ): NormalizationInput` |
| importDirect | 147 | `async function importDirect( board: CompanyBoard, actor: string, inputs: NormalizationInput[], normalizer?: Normalizer, )` |
| rows | 172 | `async function rows(board: CompanyBoard)` |
| post | 180 | `request: APIRequestContext, path: string, data: unknown` |
| call | 250 | `dry: boolean` |
| toggle | 276 | `async function toggle(id: string, enabled: boolean)` |
| request | 1088 | `` |
| examplePosting | 1118 | `function examplePosting(id: number, revision = "original")` |
| exampleImporter | 1132 | `function exampleImporter(board: CompanyBoard, actor: string)` |
| import | 1149 | `async import(next: ReturnType&lt;typeof examplePosting>[])` |

## Direct dependencies

- [tests/fixtures/providers.ts](../../tests/fixtures/providers.ts)
- [tests/qa-env.ts](../../tests/qa-env.ts)
- `@playwright/test`
- `node:crypto`
- `pg`
- [server/ats/repository.ts](../../server/ats/repository.ts)
- [server/jobs/repository.ts](../../server/jobs/repository.ts)
- [server/jobs/runs.ts](../../server/jobs/runs.ts)
- [server/normalization/repository.ts](../../server/normalization/repository.ts)
- [server/jobs/service.ts](../../server/jobs/service.ts)
- [server/security.ts](../../server/security.ts)
- [server/normalization/engine.ts](../../server/normalization/engine.ts)
- [server/normalization/seeds.ts](../../server/normalization/seeds.ts)
- [server/jobs/content.ts](../../server/jobs/content.ts)
- [src/shared/normalization.ts](../../src/shared/normalization.ts)
- [src/shared/ats.ts](../../src/shared/ats.ts)
- [src/shared/jobs.ts](../../src/shared/jobs.ts)

## Importing modules

No static importer found; may be an entry point, test or dynamically loaded module.

## Literal SQL and API references

- `directapply_auth.job_source_payloads`
- `directapply_auth.rateLimit`
- `directapply_auth.user`
- `public.job_departments`
- `public.job_ingestion_runs`
- `public.job_locations`
- `public.job_salary_ranges`
- `public.jobs`
- `public.qa_ingestion_failure`

- `/api/admin/boards/`
- `/api/admin/companies`
- `/api/admin/dashboard`
- `/api/admin/ingestion/previews/`
- `/api/admin/ingestions?board_id=`
- `/api/admin/intelligence`
- `/api/admin/jobs`
- `/api/admin/jobs?company_id=`
- `/api/admin/jobs?sort=title;drop%20table%20jobs`
- `/api/admin/normalization/extractions/`
- `/api/auth/sign-in/email`
- `/api/auth/sign-up/email`

## Validation and errors



Error identifiers: INGESTION_CONCURRENCY_LIMIT, INTERACTIVE_LIMIT, PROVIDER_RATE_LIMIT, STALE_VERSION
