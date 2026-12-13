# server/customer/seo.ts

Server-rendered job/company metadata, canonical URLs and sitemap.

Source: [server/customer/seo.ts](../../server/customer/seo.ts). Snapshot SHA-256: `c8b43da7c3eef27ceb5c8f800133cbbed39b05d257e31fd06ebf273410ec432f`.

## Exports

- `isPublicSeoPath`
- `buildJobPostingJsonLd`
- `buildOrganizationJsonLd`
- `injectDocumentSeoHtml`
- `renderPublicSeoHtmlResponse`
- `renderDynamicSitemapResponse`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| isPublicSeoPath | 15 | `export function isPublicSeoPath(path: string): boolean` |
| escapeXml | 23 | `function escapeXml(raw: string): string` |
| escapeHtmlAttr | 32 | `function escapeHtmlAttr(raw: string): string` |
| safeJsonLd | 41 | `function safeJsonLd(payload: unknown): string` |
| buildJobPostingJsonLd | 68 | `export function buildJobPostingJsonLd( job: CustomerJobDetail, origin: string, ): Record&lt;string, unknown> \| null` |
| buildOrganizationJsonLd | 183 | `export function buildOrganizationJsonLd( company: CustomerCompanyProfile, origin: string, ): Record&lt;string, unknown>` |
| injectDocumentSeoHtml | 199 | `export function injectDocumentSeoHtml( baseHtml: string, meta: { title: string; description: string; canonicalUrl?: string; ogType?: "website" \| "article"; robots: string; jsonLd?: Record&lt;string, unknown> \| null; }, ): string` |
| renderPublicSeoHtmlResponse | 241 | `export async function renderPublicSeoHtmlResponse( pool: Pool, request: Request, path: string, origin: string, serveBaseHtml: (request: Request) => Promise&lt;Response>, ): Promise&lt;Response>` |
| xmlResponse | 385 | `function xmlResponse(xml: string, status = 200): Response` |
| buildStaticUrls | 395 | `function buildStaticUrls(origin: string): string[]` |
| renderDynamicSitemapResponse | 409 | `export async function renderDynamicSitemapResponse( pool: Pool, path: string, origin: string, ): Promise&lt;Response>` |

## Direct dependencies

- `pg`
- [src/shared/customer.ts](../../src/shared/customer.ts)
- [src/shared/customer-completion.ts](../../src/shared/customer-completion.ts)
- [server/customer/cache.ts](../../server/customer/cache.ts)
- [server/customer/companies-directory.ts](../../server/customer/companies-directory.ts)
- [server/customer/eligibility.ts](../../server/customer/eligibility.ts)
- [server/customer/job-detail.ts](../../server/customer/job-detail.ts)

## Importing modules

- [scripts/dev.mjs](../../scripts/dev.mjs)
- [scripts/verify-step15-completion.mjs](../../scripts/verify-step15-completion.mjs)
- [server/auth.ts](../../server/auth.ts)
- [server/web-runtime.mjs](../../server/web-runtime.mjs)
- [server/worker.ts](../../server/worker.ts)

## Literal SQL and API references

- `public.companies`
- `public.job_effective_values`
- `public.jobs`



## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
