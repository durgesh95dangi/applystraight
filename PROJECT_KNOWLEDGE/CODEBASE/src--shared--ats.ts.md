# src/shared/ats.ts

Implementation module in src/shared.

Source: [src/shared/ats.ts](../../src/shared/ats.ts). Snapshot SHA-256: `dacfeb63a976b4e4ccc8993d63b91f480381a97b76f8af8fe88fecf28df07ab0`.

## Exports

- `atsProviderIds`
- `Provider`
- `leverPageSize`
- `atsRegionIds`
- `ApiRegion`
- `ConnectionStatus`
- `BoardConfig`
- `BoardInput`
- `ConnectionResult`
- `CompanyBoard`
- `BoardSummary`
- `BoardList`
- `AtsError`
- `ProviderAdapter`
- `providers`
- `boardConfig`
- `apiEndpoint`
- `officialBoardUrl`
- `Detection`
- `detectBoard`
- `validateBoard`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| objectValue | 133 | `function objectValue(value: unknown): Record&lt;string, unknown> \| null` |
| arrayField | 138 | `function arrayField(value: unknown, key: string)` |
| jobsArray | 143 | `function jobsArray(value: unknown)` |
| validJobs | 146 | `function validJobs( jobs: unknown[] \| null, valid: (job: Record&lt;string, unknown>) => boolean, )` |
| isValidBoardIdentifier | 502 | `function isValidBoardIdentifier( provider: Provider, adapter: ProviderAdapter, id: string, ): boolean` |
| boardConfig | 524 | `export function boardConfig(raw: unknown): BoardConfig` |
| apiEndpoint | 562 | `export function apiEndpoint(raw: unknown)` |
| officialBoardUrl | 567 | `export function officialBoardUrl(raw: unknown)` |
| detectSubdomainBoard | 583 | `function detectSubdomainBoard(url: URL, segments: string[]): Detection \| null` |
| detectBoard | 674 | `export function detectBoard(raw: string): Detection` |
| validateBoard | 852 | `export function validateBoard( raw: unknown, partial = false, ): { data: Partial&lt;BoardInput>; expectedVersion?: number }` |

## Direct dependencies

- [src/shared/oracle-careers.ts](../../src/shared/oracle-careers.ts)
- [src/shared/sap-boards.ts](../../src/shared/sap-boards.ts)

## Importing modules

- [scripts/qa-ats.mjs](../../scripts/qa-ats.mjs)
- [scripts/verify-intelligence.mjs](../../scripts/verify-intelligence.mjs)
- [scripts/verify-providers.mjs](../../scripts/verify-providers.mjs)
- [scripts/verify-sync.mjs](../../scripts/verify-sync.mjs)
- [server/ats/career-discovery.ts](../../server/ats/career-discovery.ts)
- [server/ats/extraction/bamboohr.ts](../../server/ats/extraction/bamboohr.ts)
- [server/ats/extraction/engine.ts](../../server/ats/extraction/engine.ts)
- [server/ats/extraction/lever.ts](../../server/ats/extraction/lever.ts)
- [server/ats/extraction/service.ts](../../server/ats/extraction/service.ts)
- [server/ats/extraction/smartrecruiters.ts](../../server/ats/extraction/smartrecruiters.ts)
- [server/ats/extraction/types.ts](../../server/ats/extraction/types.ts)
- [server/ats/receipt.ts](../../server/ats/receipt.ts)
- [server/ats/repository.ts](../../server/ats/repository.ts)
- [server/ats/service.ts](../../server/ats/service.ts)
- [server/ats/tester.ts](../../server/ats/tester.ts)
- [server/auth.ts](../../server/auth.ts)
- [server/companies/repository.ts](../../server/companies/repository.ts)
- [server/imports/csv.ts](../../server/imports/csv.ts)
- [server/jobs/management-queries.ts](../../server/jobs/management-queries.ts)
- [server/jobs/runs.ts](../../server/jobs/runs.ts)
- [server/jobs/service.ts](../../server/jobs/service.ts)
- [server/sync/repository.ts](../../server/sync/repository.ts)
- [server/sync/service.ts](../../server/sync/service.ts)
- [src/admin/AdministrationPages.tsx](../../src/admin/AdministrationPages.tsx)
- [src/admin/ats/BoardForm.tsx](../../src/admin/ats/BoardForm.tsx)
- [src/admin/ats/BoardWorkspace.tsx](../../src/admin/ats/BoardWorkspace.tsx)
- [src/admin/ats/ExtractionDialog.tsx](../../src/admin/ats/ExtractionDialog.tsx)
- [src/admin/companies/CompanyFilters.tsx](../../src/admin/companies/CompanyFilters.tsx)
- [src/admin/Dashboard.tsx](../../src/admin/Dashboard.tsx)
- [src/admin/jobs/DuplicateReview.tsx](../../src/admin/jobs/DuplicateReview.tsx)
- [src/admin/jobs/Ingestion.tsx](../../src/admin/jobs/Ingestion.tsx)
- [src/admin/jobs/JobFilters.tsx](../../src/admin/jobs/JobFilters.tsx)
- [src/admin/SynchronizationPage.tsx](../../src/admin/SynchronizationPage.tsx)
- [src/shared/extraction.ts](../../src/shared/extraction.ts)
- [tests/ats.spec.ts](../../tests/ats.spec.ts)
- [tests/career-sources.spec.ts](../../tests/career-sources.spec.ts)
- [tests/ingestion.spec.ts](../../tests/ingestion.spec.ts)
- [tests/providers.spec.ts](../../tests/providers.spec.ts)
- [tests/providers.spec.ts](../../tests/providers.spec.ts)
- [tests/qa-phase-4-6.spec.ts](../../tests/qa-phase-4-6.spec.ts)

## Literal SQL and API references



- `/api/offers/`

## Validation and errors

`validJobs`, `isValidBoardIdentifier`, `validateBoard`

Error identifiers: INVALID_BOARD_URL, INVALID_COMPANY, INVALID_CONFIG, INVALID_ENABLED, INVALID_IDENTIFIER, INVALID_INPUT, INVALID_NAME, INVALID_REGION, INVALID_VERSION
