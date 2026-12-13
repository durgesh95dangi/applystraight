# server/ats/extraction/mapping.ts

Implementation module in server/ats/extraction.

Source: [server/ats/extraction/mapping.ts](../../server/ats/extraction/mapping.ts). Snapshot SHA-256: `189e3cbfda62e93b47f513ee15a8b0bec2bb916111e8944ab95d9dd14e06e7b5`.

## Exports

- `object`
- `string`
- `token`
- `escape`
- `baseJob`
- `field`
- `link`
- `description`
- `salaryRange`
- `pushLocation`
- `parseSourceTimestamp`
- `enrichConcurrently`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| object | 9 | `v: unknown` |
| string | 11 | `v: unknown` |
| token | 12 | `export function token(v: unknown)` |
| escape | 17 | `v: string` |
| baseJob | 25 | `export function baseJob( board: BoardSource, id: string, title: string, at: string, raw: SourceObject, ): ExtractedJob` |
| field | 63 | `export function field( job: ExtractedJob, target: keyof ExtractedJob, source: SourceObject, key: string, parse: (v: unknown) => unknown = string, )` |
| link | 85 | `export function link( job: ExtractedJob, target: "source_job_url" \| "apply_url", source: SourceObject, key: string, )` |
| description | 93 | `export function description(job: ExtractedJob, html: string \| null)` |
| salaryRange | 120 | `export function salaryRange( job: ExtractedJob, value: SourceObject, keys: { min: string; max: string; currency: string; period: string }, location: string \| null = null, )` |
| amount | 131 | `v: unknown` |
| pushLocation | 161 | `export function pushLocation( locations: string[], structured: NonNullable&lt;ExtractedJob["structured_locations"]>, input: { original?: string \| null; city?: string \| null; region?: string \| null; country?: string \| null; countryCode?: string \| null; }, )` |
| parseSourceTimestamp | 191 | `export function parseSourceTimestamp(value: unknown)` |
| enrichConcurrently | 196 | `export async function enrichConcurrently&lt;T>( items: T[], concurrency: number, context: EnrichContext, worker: (item: T) => Promise&lt;void>, )` |
| run | 203 | `async function run()` |

## Direct dependencies

- [server/normalization/description.ts](../../server/normalization/description.ts)
- [server/normalization/values.ts](../../server/normalization/values.ts)
- [server/ats/extraction/types.ts](../../server/ats/extraction/types.ts)

## Importing modules

- [server/ats/extraction/ashby.ts](../../server/ats/extraction/ashby.ts)
- [server/ats/extraction/bamboohr.ts](../../server/ats/extraction/bamboohr.ts)
- [server/ats/extraction/capgemini.ts](../../server/ats/extraction/capgemini.ts)
- [server/ats/extraction/lever.ts](../../server/ats/extraction/lever.ts)
- [server/ats/extraction/oracle.ts](../../server/ats/extraction/oracle.ts)
- [server/ats/extraction/recruitee.ts](../../server/ats/extraction/recruitee.ts)
- [server/ats/extraction/smartrecruiters.ts](../../server/ats/extraction/smartrecruiters.ts)
- [server/ats/extraction/successfactors.ts](../../server/ats/extraction/successfactors.ts)
- [server/ats/extraction/teamtailor.ts](../../server/ats/extraction/teamtailor.ts)
- [server/ats/extraction/workable.ts](../../server/ats/extraction/workable.ts)

## Literal SQL and API references





## Validation and errors

`parseSourceTimestamp`

Error identifiers: See delegated service/error types; no literal codes discovered.
