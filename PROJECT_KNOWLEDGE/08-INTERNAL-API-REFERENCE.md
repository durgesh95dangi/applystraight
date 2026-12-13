# Internal API reference

There are no Next.js server actions. Request dispatch is explicit in server/auth.ts and domain service factories. This catalog expands the actual parameterized route families; it does not create extra routes. Better Auth's installed endpoints are indexed separately.

[OpenAPI](API-EXAMPLES/openapi.json) · [Operation records](API-EXAMPLES/endpoints.json) · [Source condition inventory](DATABASE-REFERENCE/source-inventory.json).

## Shared contract

Administrator APIs require a current verified administrator session; mutating calls require exact Origin. Private customer APIs require a current verified account and ownership-scoped repository operations. Guest session inspection is intentionally public. HTTPS cookie attributes and actual paths come from Better Auth. Send Content-Type application/json except the raw CSV upload. Responses vary by operation; do not treat the OpenAPI's descriptive schemas as a substitute for executable validators.

Validation, query keys, error codes, frontend callers, tests and literal SQL references are included in each operation's JSON record. Keys collected at service scope can apply only to a subset of its endpoints. Version conflicts commonly return 409; authorization uses 401/403; unknown routes 404; bounds/rate failures use handler-specific codes. Pagination differs: company/admin tables use page/page_size; classification uses page/25; recommendations use opaque cursor/limit.

## Operations

| Method | Path | Purpose | Handler | Input / result |
| --- | --- | --- | --- | --- |
| GET | `/api/admin/session` | Inspect current administrator identity | [server/auth.ts](../server/auth.ts) | No request body → Handler's Response.json result |
| GET | `/api/profile` | Legacy authenticated profile projection | [server/auth.ts](../server/auth.ts) | None → {id,created_at} or 404 |
| GET | `/api/admin/dashboard` | Aggregate current database counts | [server/companies.ts](../server/companies.ts) | No request body → Handler's Response.json result |
| GET | `/api/admin/companies` | List/create companies | [server/companies.ts](../server/companies.ts) | POST: validateCompany input and optional sync_schedule → GET paginated list; POST company (201) |
| POST | `/api/admin/companies` | List/create companies | [server/companies.ts](../server/companies.ts) | POST: validateCompany input and optional sync_schedule → GET paginated list; POST company (201) |
| GET | `/api/admin/companies/{id}` | Inspect/update a company | [server/companies.ts](../server/companies.ts) | PATCH: validated fields with expected_version → Handler's Response.json result |
| PATCH | `/api/admin/companies/{id}` | Inspect/update a company | [server/companies.ts](../server/companies.ts) | PATCH: validated fields with expected_version → Handler's Response.json result |
| GET | `/api/admin/companies/{id}/sync` | Company schedule/read/update or enqueue all eligible boards | [server/sync/service.ts](../server/sync/service.ts) | PATCH schedule; POST company Sync Now body → Handler's Response.json result |
| PATCH | `/api/admin/companies/{id}/sync` | Company schedule/read/update or enqueue all eligible boards | [server/sync/service.ts](../server/sync/service.ts) | PATCH schedule; POST company Sync Now body → Handler's Response.json result |
| POST | `/api/admin/companies/{id}/sync` | Company schedule/read/update or enqueue all eligible boards | [server/sync/service.ts](../server/sync/service.ts) | PATCH schedule; POST company Sync Now body → Handler's Response.json result |
| GET | `/api/admin/boards` | List/create ATS boards | [server/ats/service.ts](../server/ats/service.ts) | POST: validated board config plus connection receipt where required → Handler's Response.json result |
| POST | `/api/admin/boards` | List/create ATS boards | [server/ats/service.ts](../server/ats/service.ts) | POST: validated board config plus connection receipt where required → Handler's Response.json result |
| GET | `/api/admin/boards/{id}` | Inspect/update board config | [server/ats/service.ts](../server/ats/service.ts) | PATCH validated fields/version → Handler's Response.json result |
| PATCH | `/api/admin/boards/{id}` | Inspect/update board config | [server/ats/service.ts](../server/ats/service.ts) | PATCH validated fields/version → Handler's Response.json result |
| POST | `/api/admin/ats/test` | Preview candidate ATS connection | [server/ats/service.ts](../server/ats/service.ts) | Provider/identifier/region candidate input → Handler's Response.json result |
| POST | `/api/admin/boards/{id}/test` | Board test | [server/ats/service.ts](../server/ats/service.ts) | Current expected_version; extract accepts only that field → Handler's Response.json result |
| POST | `/api/admin/boards/{id}/extract` | Board extract | [server/ats/service.ts](../server/ats/service.ts) | Current expected_version; extract accepts only that field → Handler's Response.json result |
| GET | `/api/admin/boards/{id}/sync` | Board sync summary; mutation must use company endpoint | [server/sync/service.ts](../server/sync/service.ts) | No request body → Handler's Response.json result |
| POST | `/api/admin/boards/{id}/import` | Fetch/normalize/store actual board jobs | [server/jobs/service.ts](../server/jobs/service.ts) | {expected_version:number} → Handler's Response.json result |
| POST | `/api/admin/ingestion/previews/{id}` | Import private normalized preview | [server/jobs/service.ts](../server/jobs/service.ts) | {expected_normalization_version:number} → Handler's Response.json result |
| GET | `/api/admin/ingestions` | List permanent ingestion runs | [server/jobs/service.ts](../server/jobs/service.ts) | No request body → Handler's Response.json result |
| GET | `/api/admin/ingestions/{id}` | Inspect ingestion run and outcomes | [server/jobs/service.ts](../server/jobs/service.ts) | No request body → Handler's Response.json result |
| GET | `/api/admin/jobs` | List jobs/create manual record | [server/jobs/management-service.ts](../server/jobs/management-service.ts) | POST: company_id,input,selections,visibility_status,internal_notes; management-validation.ts → Handler's Response.json result |
| POST | `/api/admin/jobs` | List jobs/create manual record | [server/jobs/management-service.ts](../server/jobs/management-service.ts) | POST: company_id,input,selections,visibility_status,internal_notes; management-validation.ts → Handler's Response.json result |
| GET | `/api/admin/jobs/{id}` | Effective job detail/manual edit | [server/jobs/management-service.ts](../server/jobs/management-service.ts) | PATCH manual fields plus expected_version → Handler's Response.json result |
| PATCH | `/api/admin/jobs/{id}` | Effective job detail/manual edit | [server/jobs/management-service.ts](../server/jobs/management-service.ts) | PATCH manual fields plus expected_version → Handler's Response.json result |
| GET | `/api/admin/jobs/{id}/source` | Inspect source; source is administrator-private | [server/jobs/management-service.ts](../server/jobs/management-service.ts) | No request body → Handler's Response.json result |
| GET | `/api/admin/jobs/{id}/activity` | Inspect activity; source is administrator-private | [server/jobs/management-service.ts](../server/jobs/management-service.ts) | No request body → Handler's Response.json result |
| GET | `/api/admin/jobs/{id}/overrides` | Inspect overrides; source is administrator-private | [server/jobs/management-service.ts](../server/jobs/management-service.ts) | No request body → Handler's Response.json result |
| GET | `/api/admin/jobs/statistics` | Job statistics | [server/jobs/management-service.ts](../server/jobs/management-service.ts) | No request body → Handler's Response.json result |
| GET | `/api/admin/jobs/duplicates` | Job duplicates | [server/jobs/management-service.ts](../server/jobs/management-service.ts) | No request body → Handler's Response.json result |
| GET | `/api/admin/jobs/reports` | Job reports | [server/jobs/management-service.ts](../server/jobs/management-service.ts) | No request body → Handler's Response.json result |
| POST | `/api/admin/jobs/normalize` | Manual normalize | [server/jobs/management-service.ts](../server/jobs/management-service.ts) | Manual normalization input → Handler's Response.json result |
| POST | `/api/admin/jobs/bulk` | Manual bulk | [server/jobs/management-service.ts](../server/jobs/management-service.ts) | {jobs:[{id,expected_version}],action,reason}; 1–50 unique records → Handler's Response.json result |
| POST | `/api/admin/jobs/{id}/actions` | Publish/unpublish/hide/restore/close/reopen/re-normalize | [server/jobs/management-service.ts](../server/jobs/management-service.ts) | {expected_version,action,reason} → Handler's Response.json result |
| POST | `/api/admin/jobs/{id}/overrides` | Save typed effective overrides | [server/jobs/management-service.ts](../server/jobs/management-service.ts) | management-validation.ts override input → Handler's Response.json result |
| POST | `/api/admin/jobs/{id}/overrides/{overrideId}` | Resolve/remove protected override | [server/jobs/management-service.ts](../server/jobs/management-service.ts) | Versioned decision and reason → Handler's Response.json result |
| POST | `/api/admin/jobs/{id}/reviews/{issueId}` | Review job quality issue | [server/jobs/management-service.ts](../server/jobs/management-service.ts) | Versioned review decision → Handler's Response.json result |
| POST | `/api/admin/jobs/duplicates/{id}` | Confirm/reject/restore duplicate decision | [server/jobs/management-service.ts](../server/jobs/management-service.ts) | duplicate-management.ts decision schema → Handler's Response.json result |
| POST | `/api/admin/jobs/reports/{id}/actions` | Review customer report | [server/jobs/management-service.ts](../server/jobs/management-service.ts) | management-reports.ts action/reason/version schema → Handler's Response.json result |
| GET | `/api/admin/normalization/configuration` | Get versioned taxonomy and normalization rules | [server/normalization/service.ts](../server/normalization/service.ts) | No request body → Handler's Response.json result |
| GET | `/api/admin/normalization/versions/{version}` | Get historical rule version | [server/normalization/service.ts](../server/normalization/service.ts) | No request body → Handler's Response.json result |
| POST | `/api/admin/normalization/categories` | Create normalization categories | [server/normalization/service.ts](../server/normalization/service.ts) | Versioned rules.ts record validator → Handler's Response.json result |
| PATCH | `/api/admin/normalization/categories/{id}` | Edit normalization categories | [server/normalization/service.ts](../server/normalization/service.ts) | Versioned record validator → Handler's Response.json result |
| POST | `/api/admin/normalization/roles` | Create normalization roles | [server/normalization/service.ts](../server/normalization/service.ts) | Versioned rules.ts record validator → Handler's Response.json result |
| PATCH | `/api/admin/normalization/roles/{id}` | Edit normalization roles | [server/normalization/service.ts](../server/normalization/service.ts) | Versioned record validator → Handler's Response.json result |
| POST | `/api/admin/normalization/rules` | Create normalization rules | [server/normalization/service.ts](../server/normalization/service.ts) | Versioned rules.ts record validator → Handler's Response.json result |
| PATCH | `/api/admin/normalization/rules/{id}` | Edit normalization rules | [server/normalization/service.ts](../server/normalization/service.ts) | Versioned record validator → Handler's Response.json result |
| POST | `/api/admin/normalization/rules/test` | Preview rule/playground/extraction normalization | [server/normalization/service.ts](../server/normalization/service.ts) | Validated test input; private preview ownership → Handler's Response.json result |
| POST | `/api/admin/normalization/playground` | Preview rule/playground/extraction normalization | [server/normalization/service.ts](../server/normalization/service.ts) | Validated test input; private preview ownership → Handler's Response.json result |
| POST | `/api/admin/normalization/extractions/{id}` | Preview rule/playground/extraction normalization | [server/normalization/service.ts](../server/normalization/service.ts) | Validated test input; private preview ownership → Handler's Response.json result |
| GET | `/api/admin/sync` | Queue/history overview | [server/sync/service.ts](../server/sync/service.ts) | No request body → Handler's Response.json result |
| POST | `/api/admin/sync/providers/{provider}/run` | Queue all enabled, connected boards for an ATS provider at active companies | [server/sync/service.ts](../server/sync/service.ts) | No body; provider is a supported ATS path value → {boards,companies,events} (202); 409 when no eligible boards exist |
| GET | `/api/admin/sync/{id}` | Run detail and observations | [server/sync/service.ts](../server/sync/service.ts) | No request body → Handler's Response.json result |
| POST | `/api/admin/sync/{id}/cancel` | Queue cancel | [server/sync/service.ts](../server/sync/service.ts) | {reason:string} → Handler's Response.json result |
| POST | `/api/admin/sync/{id}/retry` | Queue retry | [server/sync/service.ts](../server/sync/service.ts) | {reason:string} → Handler's Response.json result |
| POST | `/api/admin/sync/{id}/approve` | Queue approve | [server/sync/service.ts](../server/sync/service.ts) | {reason:string} → Handler's Response.json result |
| POST | `/api/admin/sync/{id}/priority` | Queue priority | [server/sync/service.ts](../server/sync/service.ts) | {priority:number} → Handler's Response.json result |
| GET | `/api/admin/company-imports` | History/upload CSV | [server/admin/service.ts](../server/admin/service.ts) | POST: raw CSV bytes, Content-Type and URL-encoded X-Filename; configurable byte bound → POST {id} (201); GET history |
| POST | `/api/admin/company-imports` | History/upload CSV | [server/admin/service.ts](../server/admin/service.ts) | POST: raw CSV bytes, Content-Type and URL-encoded X-Filename; configurable byte bound → POST {id} (201); GET history |
| GET | `/api/admin/company-imports/template` | CSV template | [server/admin/service.ts](../server/admin/service.ts) | None → CSV download |
| GET | `/api/admin/company-imports/{id}` | Batch rows and validation results | [server/admin/service.ts](../server/admin/service.ts) | No request body → Handler's Response.json result |
| GET | `/api/admin/company-imports/{id}/export` | Export batch results | [server/admin/service.ts](../server/admin/service.ts) | None → CSV download |
| POST | `/api/admin/company-imports/{id}/validate` | CSV batch validate | [server/admin/service.ts](../server/admin/service.ts) | {mapping} → Handler's Response.json result |
| POST | `/api/admin/company-imports/{id}/confirm` | CSV batch confirm | [server/admin/service.ts](../server/admin/service.ts) | {preferences,version} → Handler's Response.json result |
| POST | `/api/admin/company-imports/{id}/exclude` | CSV batch exclude | [server/admin/service.ts](../server/admin/service.ts) | {row_ids,excluded} → Handler's Response.json result |
| POST | `/api/admin/company-imports/{id}/cancel` | CSV batch cancel | [server/admin/service.ts](../server/admin/service.ts) | {} → Handler's Response.json result |
| POST | `/api/admin/company-imports/{id}/retry` | CSV batch retry | [server/admin/service.ts](../server/admin/service.ts) | {} → Handler's Response.json result |
| POST | `/api/admin/company-imports/{id}/retry-connections` | CSV batch retry-connections | [server/admin/service.ts](../server/admin/service.ts) | {} → Handler's Response.json result |
| POST | `/api/admin/companies/bulk` | Bulk company action | [server/admin/service.ts](../server/admin/service.ts) | Validated batch operation → Handler's Response.json result |
| GET | `/api/admin/monitoring` | Inspect monitoring | [server/admin/service.ts](../server/admin/service.ts) | No request body → Handler's Response.json result |
| GET | `/api/admin/monitoring/alerts` | Inspect monitoring/alerts | [server/admin/service.ts](../server/admin/service.ts) | No request body → Handler's Response.json result |
| GET | `/api/admin/users` | Inspect users | [server/admin/service.ts](../server/admin/service.ts) | No request body → Handler's Response.json result |
| GET | `/api/admin/audit-logs` | Inspect audit-logs | [server/admin/service.ts](../server/admin/service.ts) | No request body → Handler's Response.json result |
| POST | `/api/admin/monitoring/refresh` | Queue/refresh monitoring snapshot | [server/admin/service.ts](../server/admin/service.ts) | {} → Handler's Response.json result |
| POST | `/api/admin/monitoring/alerts/{id}` | Acknowledge/resolve in-app operational alert | [server/admin/service.ts](../server/admin/service.ts) | Action/reason; see recordInput → Handler's Response.json result |
| GET | `/api/admin/users/{id}` | Inspect authorized account detail | [server/admin/service.ts](../server/admin/service.ts) | No request body → Handler's Response.json result |
| POST | `/api/admin/users/{id}/actions` | Versioned user management action | [server/admin/service.ts](../server/admin/service.ts) | Validated action/reason; protects final usable administrator → Handler's Response.json result |
| GET | `/api/admin/settings` | Read/update administrator settings | [server/admin/service.ts](../server/admin/service.ts) | PATCH: src/shared/admin.ts adminInput; version required → Handler's Response.json result |
| PATCH | `/api/admin/settings` | Read/update administrator settings | [server/admin/service.ts](../server/admin/service.ts) | PATCH: src/shared/admin.ts adminInput; version required → Handler's Response.json result |
| GET | `/api/admin/exports/companies` | Export companies | [server/admin/service.ts](../server/admin/service.ts) | None → Sanitized CSV |
| GET | `/api/admin/exports/boards` | Export boards | [server/admin/service.ts](../server/admin/service.ts) | None → Sanitized CSV |
| GET | `/api/admin/exports/synchronization` | Export synchronization | [server/admin/service.ts](../server/admin/service.ts) | None → Sanitized CSV |
| GET | `/api/admin/exports/quality` | Export quality | [server/admin/service.ts](../server/admin/service.ts) | None → Sanitized CSV |
| GET | `/api/admin/intelligence/categories` | List/create categories | [server/intelligence/service.ts](../server/intelligence/service.ts) | POST intelligenceFields[kind] with expected_version → Handler's Response.json result |
| POST | `/api/admin/intelligence/categories` | List/create categories | [server/intelligence/service.ts](../server/intelligence/service.ts) | POST intelligenceFields[kind] with expected_version → Handler's Response.json result |
| GET | `/api/admin/intelligence/categories/{id}` | Inspect/edit/remove categories | [server/intelligence/service.ts](../server/intelligence/service.ts) | PATCH/DELETE expected_version and allowed fields → Handler's Response.json result |
| PATCH | `/api/admin/intelligence/categories/{id}` | Inspect/edit/remove categories | [server/intelligence/service.ts](../server/intelligence/service.ts) | PATCH/DELETE expected_version and allowed fields → Handler's Response.json result |
| DELETE | `/api/admin/intelligence/categories/{id}` | Inspect/edit/remove categories | [server/intelligence/service.ts](../server/intelligence/service.ts) | PATCH/DELETE expected_version and allowed fields → Handler's Response.json result |
| GET | `/api/admin/intelligence/export/categories` | CSV export categories | [server/intelligence/service.ts](../server/intelligence/service.ts) | None → CSV download |
| GET | `/api/admin/intelligence/template/categories` | CSV template categories | [server/intelligence/service.ts](../server/intelligence/service.ts) | None → CSV download |
| POST | `/api/admin/intelligence/import/categories` | CSV preview/confirm categories | [server/intelligence/service.ts](../server/intelligence/service.ts) | {csv,preview:boolean,expected_version} → Handler's Response.json result |
| GET | `/api/admin/intelligence/families` | List/create families | [server/intelligence/service.ts](../server/intelligence/service.ts) | POST intelligenceFields[kind] with expected_version → Handler's Response.json result |
| POST | `/api/admin/intelligence/families` | List/create families | [server/intelligence/service.ts](../server/intelligence/service.ts) | POST intelligenceFields[kind] with expected_version → Handler's Response.json result |
| GET | `/api/admin/intelligence/families/{id}` | Inspect/edit/remove families | [server/intelligence/service.ts](../server/intelligence/service.ts) | PATCH/DELETE expected_version and allowed fields → Handler's Response.json result |
| PATCH | `/api/admin/intelligence/families/{id}` | Inspect/edit/remove families | [server/intelligence/service.ts](../server/intelligence/service.ts) | PATCH/DELETE expected_version and allowed fields → Handler's Response.json result |
| DELETE | `/api/admin/intelligence/families/{id}` | Inspect/edit/remove families | [server/intelligence/service.ts](../server/intelligence/service.ts) | PATCH/DELETE expected_version and allowed fields → Handler's Response.json result |
| GET | `/api/admin/intelligence/export/families` | CSV export families | [server/intelligence/service.ts](../server/intelligence/service.ts) | None → CSV download |
| GET | `/api/admin/intelligence/template/families` | CSV template families | [server/intelligence/service.ts](../server/intelligence/service.ts) | None → CSV download |
| POST | `/api/admin/intelligence/import/families` | CSV preview/confirm families | [server/intelligence/service.ts](../server/intelligence/service.ts) | {csv,preview:boolean,expected_version} → Handler's Response.json result |
| GET | `/api/admin/intelligence/roles` | List/create roles | [server/intelligence/service.ts](../server/intelligence/service.ts) | POST intelligenceFields[kind] with expected_version → Handler's Response.json result |
| POST | `/api/admin/intelligence/roles` | List/create roles | [server/intelligence/service.ts](../server/intelligence/service.ts) | POST intelligenceFields[kind] with expected_version → Handler's Response.json result |
| GET | `/api/admin/intelligence/roles/{id}` | Inspect/edit/remove roles | [server/intelligence/service.ts](../server/intelligence/service.ts) | PATCH/DELETE expected_version and allowed fields → Handler's Response.json result |
| PATCH | `/api/admin/intelligence/roles/{id}` | Inspect/edit/remove roles | [server/intelligence/service.ts](../server/intelligence/service.ts) | PATCH/DELETE expected_version and allowed fields → Handler's Response.json result |
| DELETE | `/api/admin/intelligence/roles/{id}` | Inspect/edit/remove roles | [server/intelligence/service.ts](../server/intelligence/service.ts) | PATCH/DELETE expected_version and allowed fields → Handler's Response.json result |
| GET | `/api/admin/intelligence/export/roles` | CSV export roles | [server/intelligence/service.ts](../server/intelligence/service.ts) | None → CSV download |
| GET | `/api/admin/intelligence/template/roles` | CSV template roles | [server/intelligence/service.ts](../server/intelligence/service.ts) | None → CSV download |
| POST | `/api/admin/intelligence/import/roles` | CSV preview/confirm roles | [server/intelligence/service.ts](../server/intelligence/service.ts) | {csv,preview:boolean,expected_version} → Handler's Response.json result |
| GET | `/api/admin/intelligence/aliases` | List/create aliases | [server/intelligence/service.ts](../server/intelligence/service.ts) | POST intelligenceFields[kind] with expected_version → Handler's Response.json result |
| POST | `/api/admin/intelligence/aliases` | List/create aliases | [server/intelligence/service.ts](../server/intelligence/service.ts) | POST intelligenceFields[kind] with expected_version → Handler's Response.json result |
| GET | `/api/admin/intelligence/aliases/{id}` | Inspect/edit/remove aliases | [server/intelligence/service.ts](../server/intelligence/service.ts) | PATCH/DELETE expected_version and allowed fields → Handler's Response.json result |
| PATCH | `/api/admin/intelligence/aliases/{id}` | Inspect/edit/remove aliases | [server/intelligence/service.ts](../server/intelligence/service.ts) | PATCH/DELETE expected_version and allowed fields → Handler's Response.json result |
| DELETE | `/api/admin/intelligence/aliases/{id}` | Inspect/edit/remove aliases | [server/intelligence/service.ts](../server/intelligence/service.ts) | PATCH/DELETE expected_version and allowed fields → Handler's Response.json result |
| GET | `/api/admin/intelligence/export/aliases` | CSV export aliases | [server/intelligence/service.ts](../server/intelligence/service.ts) | None → CSV download |
| GET | `/api/admin/intelligence/template/aliases` | CSV template aliases | [server/intelligence/service.ts](../server/intelligence/service.ts) | None → CSV download |
| POST | `/api/admin/intelligence/import/aliases` | CSV preview/confirm aliases | [server/intelligence/service.ts](../server/intelligence/service.ts) | {csv,preview:boolean,expected_version} → Handler's Response.json result |
| GET | `/api/admin/intelligence/relationships` | List/create relationships | [server/intelligence/service.ts](../server/intelligence/service.ts) | POST intelligenceFields[kind] with expected_version → Handler's Response.json result |
| POST | `/api/admin/intelligence/relationships` | List/create relationships | [server/intelligence/service.ts](../server/intelligence/service.ts) | POST intelligenceFields[kind] with expected_version → Handler's Response.json result |
| GET | `/api/admin/intelligence/relationships/{id}` | Inspect/edit/remove relationships | [server/intelligence/service.ts](../server/intelligence/service.ts) | PATCH/DELETE expected_version and allowed fields → Handler's Response.json result |
| PATCH | `/api/admin/intelligence/relationships/{id}` | Inspect/edit/remove relationships | [server/intelligence/service.ts](../server/intelligence/service.ts) | PATCH/DELETE expected_version and allowed fields → Handler's Response.json result |
| DELETE | `/api/admin/intelligence/relationships/{id}` | Inspect/edit/remove relationships | [server/intelligence/service.ts](../server/intelligence/service.ts) | PATCH/DELETE expected_version and allowed fields → Handler's Response.json result |
| GET | `/api/admin/intelligence/export/relationships` | CSV export relationships | [server/intelligence/service.ts](../server/intelligence/service.ts) | None → CSV download |
| GET | `/api/admin/intelligence/template/relationships` | CSV template relationships | [server/intelligence/service.ts](../server/intelligence/service.ts) | None → CSV download |
| POST | `/api/admin/intelligence/import/relationships` | CSV preview/confirm relationships | [server/intelligence/service.ts](../server/intelligence/service.ts) | {csv,preview:boolean,expected_version} → Handler's Response.json result |
| GET | `/api/admin/intelligence/skill_categories` | List/create skill_categories | [server/intelligence/service.ts](../server/intelligence/service.ts) | POST intelligenceFields[kind] with expected_version → Handler's Response.json result |
| POST | `/api/admin/intelligence/skill_categories` | List/create skill_categories | [server/intelligence/service.ts](../server/intelligence/service.ts) | POST intelligenceFields[kind] with expected_version → Handler's Response.json result |
| GET | `/api/admin/intelligence/skill_categories/{id}` | Inspect/edit/remove skill_categories | [server/intelligence/service.ts](../server/intelligence/service.ts) | PATCH/DELETE expected_version and allowed fields → Handler's Response.json result |
| PATCH | `/api/admin/intelligence/skill_categories/{id}` | Inspect/edit/remove skill_categories | [server/intelligence/service.ts](../server/intelligence/service.ts) | PATCH/DELETE expected_version and allowed fields → Handler's Response.json result |
| DELETE | `/api/admin/intelligence/skill_categories/{id}` | Inspect/edit/remove skill_categories | [server/intelligence/service.ts](../server/intelligence/service.ts) | PATCH/DELETE expected_version and allowed fields → Handler's Response.json result |
| GET | `/api/admin/intelligence/export/skill_categories` | CSV export skill_categories | [server/intelligence/service.ts](../server/intelligence/service.ts) | None → CSV download |
| GET | `/api/admin/intelligence/template/skill_categories` | CSV template skill_categories | [server/intelligence/service.ts](../server/intelligence/service.ts) | None → CSV download |
| POST | `/api/admin/intelligence/import/skill_categories` | CSV preview/confirm skill_categories | [server/intelligence/service.ts](../server/intelligence/service.ts) | {csv,preview:boolean,expected_version} → Handler's Response.json result |
| GET | `/api/admin/intelligence/skills` | List/create skills | [server/intelligence/service.ts](../server/intelligence/service.ts) | POST intelligenceFields[kind] with expected_version → Handler's Response.json result |
| POST | `/api/admin/intelligence/skills` | List/create skills | [server/intelligence/service.ts](../server/intelligence/service.ts) | POST intelligenceFields[kind] with expected_version → Handler's Response.json result |
| GET | `/api/admin/intelligence/skills/{id}` | Inspect/edit/remove skills | [server/intelligence/service.ts](../server/intelligence/service.ts) | PATCH/DELETE expected_version and allowed fields → Handler's Response.json result |
| PATCH | `/api/admin/intelligence/skills/{id}` | Inspect/edit/remove skills | [server/intelligence/service.ts](../server/intelligence/service.ts) | PATCH/DELETE expected_version and allowed fields → Handler's Response.json result |
| DELETE | `/api/admin/intelligence/skills/{id}` | Inspect/edit/remove skills | [server/intelligence/service.ts](../server/intelligence/service.ts) | PATCH/DELETE expected_version and allowed fields → Handler's Response.json result |
| GET | `/api/admin/intelligence/export/skills` | CSV export skills | [server/intelligence/service.ts](../server/intelligence/service.ts) | None → CSV download |
| GET | `/api/admin/intelligence/template/skills` | CSV template skills | [server/intelligence/service.ts](../server/intelligence/service.ts) | None → CSV download |
| POST | `/api/admin/intelligence/import/skills` | CSV preview/confirm skills | [server/intelligence/service.ts](../server/intelligence/service.ts) | {csv,preview:boolean,expected_version} → Handler's Response.json result |
| GET | `/api/admin/intelligence/skill_aliases` | List/create skill_aliases | [server/intelligence/service.ts](../server/intelligence/service.ts) | POST intelligenceFields[kind] with expected_version → Handler's Response.json result |
| POST | `/api/admin/intelligence/skill_aliases` | List/create skill_aliases | [server/intelligence/service.ts](../server/intelligence/service.ts) | POST intelligenceFields[kind] with expected_version → Handler's Response.json result |
| GET | `/api/admin/intelligence/skill_aliases/{id}` | Inspect/edit/remove skill_aliases | [server/intelligence/service.ts](../server/intelligence/service.ts) | PATCH/DELETE expected_version and allowed fields → Handler's Response.json result |
| PATCH | `/api/admin/intelligence/skill_aliases/{id}` | Inspect/edit/remove skill_aliases | [server/intelligence/service.ts](../server/intelligence/service.ts) | PATCH/DELETE expected_version and allowed fields → Handler's Response.json result |
| DELETE | `/api/admin/intelligence/skill_aliases/{id}` | Inspect/edit/remove skill_aliases | [server/intelligence/service.ts](../server/intelligence/service.ts) | PATCH/DELETE expected_version and allowed fields → Handler's Response.json result |
| GET | `/api/admin/intelligence/export/skill_aliases` | CSV export skill_aliases | [server/intelligence/service.ts](../server/intelligence/service.ts) | None → CSV download |
| GET | `/api/admin/intelligence/template/skill_aliases` | CSV template skill_aliases | [server/intelligence/service.ts](../server/intelligence/service.ts) | None → CSV download |
| POST | `/api/admin/intelligence/import/skill_aliases` | CSV preview/confirm skill_aliases | [server/intelligence/service.ts](../server/intelligence/service.ts) | {csv,preview:boolean,expected_version} → Handler's Response.json result |
| GET | `/api/admin/intelligence/role_skills` | List/create role_skills | [server/intelligence/service.ts](../server/intelligence/service.ts) | POST intelligenceFields[kind] with expected_version → Handler's Response.json result |
| POST | `/api/admin/intelligence/role_skills` | List/create role_skills | [server/intelligence/service.ts](../server/intelligence/service.ts) | POST intelligenceFields[kind] with expected_version → Handler's Response.json result |
| GET | `/api/admin/intelligence/role_skills/{id}` | Inspect/edit/remove role_skills | [server/intelligence/service.ts](../server/intelligence/service.ts) | PATCH/DELETE expected_version and allowed fields → Handler's Response.json result |
| PATCH | `/api/admin/intelligence/role_skills/{id}` | Inspect/edit/remove role_skills | [server/intelligence/service.ts](../server/intelligence/service.ts) | PATCH/DELETE expected_version and allowed fields → Handler's Response.json result |
| DELETE | `/api/admin/intelligence/role_skills/{id}` | Inspect/edit/remove role_skills | [server/intelligence/service.ts](../server/intelligence/service.ts) | PATCH/DELETE expected_version and allowed fields → Handler's Response.json result |
| GET | `/api/admin/intelligence/export/role_skills` | CSV export role_skills | [server/intelligence/service.ts](../server/intelligence/service.ts) | None → CSV download |
| GET | `/api/admin/intelligence/template/role_skills` | CSV template role_skills | [server/intelligence/service.ts](../server/intelligence/service.ts) | None → CSV download |
| POST | `/api/admin/intelligence/import/role_skills` | CSV preview/confirm role_skills | [server/intelligence/service.ts](../server/intelligence/service.ts) | {csv,preview:boolean,expected_version} → Handler's Response.json result |
| GET | `/api/admin/intelligence/rules` | List/create rules | [server/intelligence/service.ts](../server/intelligence/service.ts) | POST intelligenceFields[kind] with expected_version → Handler's Response.json result |
| POST | `/api/admin/intelligence/rules` | List/create rules | [server/intelligence/service.ts](../server/intelligence/service.ts) | POST intelligenceFields[kind] with expected_version → Handler's Response.json result |
| GET | `/api/admin/intelligence/rules/{id}` | Inspect/edit/remove rules | [server/intelligence/service.ts](../server/intelligence/service.ts) | PATCH/DELETE expected_version and allowed fields → Handler's Response.json result |
| PATCH | `/api/admin/intelligence/rules/{id}` | Inspect/edit/remove rules | [server/intelligence/service.ts](../server/intelligence/service.ts) | PATCH/DELETE expected_version and allowed fields → Handler's Response.json result |
| DELETE | `/api/admin/intelligence/rules/{id}` | Inspect/edit/remove rules | [server/intelligence/service.ts](../server/intelligence/service.ts) | PATCH/DELETE expected_version and allowed fields → Handler's Response.json result |
| GET | `/api/admin/intelligence/export/rules` | CSV export rules | [server/intelligence/service.ts](../server/intelligence/service.ts) | None → CSV download |
| GET | `/api/admin/intelligence/template/rules` | CSV template rules | [server/intelligence/service.ts](../server/intelligence/service.ts) | None → CSV download |
| POST | `/api/admin/intelligence/import/rules` | CSV preview/confirm rules | [server/intelligence/service.ts](../server/intelligence/service.ts) | {csv,preview:boolean,expected_version} → Handler's Response.json result |
| POST | `/api/admin/intelligence/roles/{id}/merge` | Merge stable identities and move associations | [server/intelligence/service.ts](../server/intelligence/service.ts) | {target_id,expected_version} → Handler's Response.json result |
| POST | `/api/admin/intelligence/skills/{id}/merge` | Merge stable identities and move associations | [server/intelligence/service.ts](../server/intelligence/service.ts) | {target_id,expected_version} → Handler's Response.json result |
| GET | `/api/admin/intelligence` | Classification configuration, monitoring or review read | [server/intelligence/service.ts](../server/intelligence/service.ts) | No request body → Handler's Response.json result |
| GET | `/api/admin/intelligence/overview` | Classification configuration, monitoring or review read | [server/intelligence/service.ts](../server/intelligence/service.ts) | No request body → Handler's Response.json result |
| GET | `/api/admin/intelligence/configuration` | Classification configuration, monitoring or review read | [server/intelligence/service.ts](../server/intelligence/service.ts) | No request body → Handler's Response.json result |
| GET | `/api/admin/intelligence/review` | Classification configuration, monitoring or review read | [server/intelligence/service.ts](../server/intelligence/service.ts) | No request body → Handler's Response.json result |
| GET | `/api/admin/intelligence/batches` | Classification configuration, monitoring or review read | [server/intelligence/service.ts](../server/intelligence/service.ts) | No request body → Handler's Response.json result |
| GET | `/api/admin/intelligence/activity` | Classification configuration, monitoring or review read | [server/intelligence/service.ts](../server/intelligence/service.ts) | No request body → Handler's Response.json result |
| GET | `/api/admin/intelligence/job/{id}` | Classification configuration, monitoring or review read | [server/intelligence/service.ts](../server/intelligence/service.ts) | No request body → Handler's Response.json result |
| GET | `/api/admin/intelligence/matching` | Classification configuration, monitoring or review read | [server/intelligence/service.ts](../server/intelligence/service.ts) | No request body → Handler's Response.json result |
| POST | `/api/admin/intelligence/test` | Classification test | [server/intelligence/service.ts](../server/intelligence/service.ts) | classificationInput/intelligenceFields or operation-specific validated body → Handler's Response.json result |
| POST | `/api/admin/intelligence/matching-preview` | Classification matching-preview | [server/intelligence/service.ts](../server/intelligence/service.ts) | classificationInput/intelligenceFields or operation-specific validated body → Handler's Response.json result |
| POST | `/api/admin/intelligence/impact` | Classification impact | [server/intelligence/service.ts](../server/intelligence/service.ts) | classificationInput/intelligenceFields or operation-specific validated body → Handler's Response.json result |
| POST | `/api/admin/intelligence/backfill` | Classification backfill | [server/intelligence/service.ts](../server/intelligence/service.ts) | classificationInput/intelligenceFields or operation-specific validated body → Handler's Response.json result |
| POST | `/api/admin/intelligence/reprocess` | Classification reprocess | [server/intelligence/service.ts](../server/intelligence/service.ts) | classificationInput/intelligenceFields or operation-specific validated body → Handler's Response.json result |
| POST | `/api/admin/intelligence/override` | Classification override | [server/intelligence/service.ts](../server/intelligence/service.ts) | classificationInput/intelligenceFields or operation-specific validated body → Handler's Response.json result |
| POST | `/api/admin/intelligence/approve` | Classification approve | [server/intelligence/service.ts](../server/intelligence/service.ts) | classificationInput/intelligenceFields or operation-specific validated body → Handler's Response.json result |
| POST | `/api/admin/intelligence/release-override` | Classification release-override | [server/intelligence/service.ts](../server/intelligence/service.ts) | classificationInput/intelligenceFields or operation-specific validated body → Handler's Response.json result |
| PATCH | `/api/admin/intelligence/settings` | Versioned classification/matching configuration | [server/intelligence/service.ts](../server/intelligence/service.ts) | {configuration\|weights,expected_version} → Handler's Response.json result |
| PATCH | `/api/admin/intelligence/matching` | Versioned classification/matching configuration | [server/intelligence/service.ts](../server/intelligence/service.ts) | {configuration\|weights,expected_version} → Handler's Response.json result |
| GET | `/api/jobs` | Public jobs | [server/customer/public-service.ts](../server/customer/public-service.ts) | None → Typed public projection; closed job detail can return 410 |
| GET | `/api/jobs/recent` | Public jobs/recent | [server/customer/public-service.ts](../server/customer/public-service.ts) | None → Typed public projection; closed job detail can return 410 |
| GET | `/api/jobs/suggestions` | Public jobs/suggestions | [server/customer/public-service.ts](../server/customer/public-service.ts) | None → Typed public projection; closed job detail can return 410 |
| GET | `/api/jobs/filters` | Public jobs/filters | [server/customer/public-service.ts](../server/customer/public-service.ts) | None → Typed public projection; closed job detail can return 410 |
| GET | `/api/jobs/{slug}` | Public jobs/{slug} | [server/customer/public-service.ts](../server/customer/public-service.ts) | None → Typed public projection; closed job detail can return 410 |
| GET | `/api/companies` | Public companies | [server/customer/public-service.ts](../server/customer/public-service.ts) | None → Typed public projection; closed job detail can return 410 |
| GET | `/api/companies/{slug}` | Public companies/{slug} | [server/customer/public-service.ts](../server/customer/public-service.ts) | None → Typed public projection; closed job detail can return 410 |
| GET | `/api/companies/{slug}/jobs` | Public companies/{slug}/jobs | [server/customer/public-service.ts](../server/customer/public-service.ts) | None → Typed public projection; closed job detail can return 410 |
| POST | `/api/jobs/{id}/apply-click` | Record outbound click, not a completed application | [server/customer/public-service.ts](../server/customer/public-service.ts) | Validated source context → Handler's Response.json result |
| POST | `/api/jobs/{id}/report` | Submit controlled listing report | [server/customer/public-service.ts](../server/customer/public-service.ts) | Validated reason/description; bounded guest/user reporting → Handler's Response.json result |
| GET | `/api/customer/session` | Guest-safe session state | [server/customer/service.ts](../server/customer/service.ts) | None → {authenticated:false} for guests; safe state for valid accounts |
| GET | `/api/customer/profile` | Own profile/full state | [server/customer/service.ts](../server/customer/service.ts) | PATCH validateProfileUpdate → Handler's Response.json result |
| PATCH | `/api/customer/profile` | Own profile/full state | [server/customer/service.ts](../server/customer/service.ts) | PATCH validateProfileUpdate → Handler's Response.json result |
| GET | `/api/customer/preferences` | Own preference state | [server/customer/service.ts](../server/customer/service.ts) | PUT validatePreferencesUpdate → Handler's Response.json result |
| PUT | `/api/customer/preferences` | Own preference state | [server/customer/service.ts](../server/customer/service.ts) | PUT validatePreferencesUpdate → Handler's Response.json result |
| GET | `/api/customer/onboarding` | Resume/save own onboarding | [server/customer/service.ts](../server/customer/service.ts) | PATCH validatePreferencesUpdate with progress → Handler's Response.json result |
| PATCH | `/api/customer/onboarding` | Resume/save own onboarding | [server/customer/service.ts](../server/customer/service.ts) | PATCH validatePreferencesUpdate with progress → Handler's Response.json result |
| POST | `/api/customer/onboarding/complete` | Complete validated preferences | [server/customer/service.ts](../server/customer/service.ts) | Optional validated preferences body → Handler's Response.json result |
| GET | `/api/customer/jobs/recommended` | Own jobs/recommended | [server/customer/service.ts](../server/customer/service.ts) | No request body → Handler's Response.json result |
| GET | `/api/customer/taxonomy/roles` | Own taxonomy/roles | [server/customer/service.ts](../server/customer/service.ts) | No request body → Handler's Response.json result |
| GET | `/api/customer/taxonomy/locations` | Own taxonomy/locations | [server/customer/service.ts](../server/customer/service.ts) | No request body → Handler's Response.json result |
| GET | `/api/customer/account` | Own account | [server/customer/service.ts](../server/customer/service.ts) | No request body → Handler's Response.json result |

## Auth library and unsupported calls

Built-in Better Auth endpoints live under /api/auth. The installed Admin plugin registers endpoints, but both shared dispatch and the before hook deliberately block its administrator account operations. Registration cannot choose a role. Operator role assignment uses scripts/admin-role.mjs; application user administration uses /api/admin/users instead. A registered library endpoint can therefore be intentionally forbidden or unavailable without its required configuration.

The endpoint registry snapshot and limitations are in [auth registry](API-EXAMPLES/better-auth-registry.json). Server actions: **none**.
