# Historical document: ADMIN_USER_GUIDE.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](ADMIN_USER_GUIDE.md.original.txt).

---

# Administrator user guide

## Job Intelligence

The sidebar contains Overview, Job Categories, Role Families, Job Roles, Skills Library, Classification Rules, Classification Review, Classification Tester and Import and Export. Role details contain seven tabs; manage aliases, related roles and skills there. Advanced rules use validated JSON with documented conditions/actions. Use the tester before activating new matching behavior.

Review ambiguous jobs, select the primary role first, correct skills when needed and record a reason. Global aliases are created only when explicitly selected. Jobs detail pages link back to their classification review. Manual corrections survive scraping; an explicit release returns a Step 13 correction to automatic processing.

Overview can preview and launch a background backfill, showing progress and queue failures. Related-role changes affect future feed eligibility without reclassifying jobs. CSV imports require preview and confirmation; valid rows can succeed independently of invalid rows. Coverage is distinct from accuracy. [Complete operation, limits and deployment guide](../docs/STEP_13_IMPLEMENTATION.md).

Sign in at `/admin/login` using a verified administrator account. Existing local development credentials are kept outside the repository. Passwords cannot be retrieved from the database; use the existing password-reset flow. The trusted `npm run admin:role` operator command remains the route for role grants/revocations. There is no public administrator signup, role escalation, impersonation, MFA or customer feature in Step 12.

## Desktop list controls

Companies and Jobs keep search and sorting above the table. **Filters** opens a right-side panel with grouped fields. Changes take effect when you select **Apply filters**; closing the panel or pressing Escape discards unapplied changes. **Clear all** inside the panel clears its draft fields. Applied filters appear as removable chips; the outside **Clear all filters** action also clears search. Applied settings remain in the URL for refresh and back navigation. Page size is in the table footer.

Select companies to reveal their action bar. Choose an action, then **Review action**. Synchronization frequency offers hourly, six-hour, twice-daily, daily and custom intervals. Twice daily means every 12 hours, with the existing scheduling delay. Changes affecting more than ten companies require explicit confirmation. Review individual successes/failures after applying; exports remain scoped to the selected companies.

Changing frequency does not enable recurring imports. Use **Enable recurring synchronization**, then ensure the global scheduler is unpaused in Synchronization → Settings. The dashboard distinguishes paused scheduling from worker health. Local and QA apps display an environment badge in the header.

| Workspace        | Available work                                                                                                            |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Dashboard        | Live company/job/sync counts, saved system health, quality, recent company/extraction/admin activity and shortcuts        |
| Companies        | Search/filter/paginate, create/edit, activate/deactivate, bounded selected actions and exports                            |
| Import companies | Template, upload, mapping, validation, exclusions, confirmation, persistent progress/history and retry                    |
| ATS Integrations | Greenhouse, Lever global/EU and Ashby configuration, verification, extraction, normalization and imports                  |
| Jobs             | Permanent records, effective values, overrides, visibility, publication and duplicate review                              |
| Normalization    | Dictionaries, versioned rules, roles/categories, Playground and review                                                    |
| Synchronization  | Board/global scheduling, run details, queue, retries, cancellation, anomaly approval and worker controls                  |
| Monitoring       | Database, providers, queue, workers/scheduler, freshness, quality, imports and operational alerts                         |
| Users            | Search/filter/paginate, details, suspend/restore and revoke sessions with a reason                                        |
| Audit Logs       | Filtered/paginated append-only events with actor, entity, time, safe changed values, reason and correlation               |
| Settings         | General, import limits, monitoring, in-app notifications, retention, account and links to authoritative ATS/sync controls |

Suspension revokes active sessions immediately. Restoration permits a fresh login but does not resurrect revoked sessions. The final usable verified administrator is protected at the database level against suspension, deletion, verification removal and demotion, including trusted SQL. Role changes remain a trusted operator operation.

Company actions above ten selected companies require confirmation. The selection ceiling is 50 companies and 100 total ATS boards. Review per-company outcomes. Import and verification processing continue after closing the browser while an independent worker is running. A globally paused scheduler does not disable explicit queued import or Sync Now work.

For exports, open Settings → Authorized data exports or the selected companies/import results links. Downloads contain allowlisted company/board fields, failed/partial synchronization results or quality-review job fields. General exports exclude passwords, tokens, raw ATS payloads and internal notes. Import-result downloads reproduce the original uploaded columns, which may contain private internal notes; they remain administrator-only. Spreadsheet formulas are neutralized. Exports and administrative mutations are authorized on the server and audited.

Local development: `npm run dev`, then `npm run sync:local` in a separate process. Check `npm run sync:local:health`. Hosted operations require private runtime configuration and a supervised Node worker; closing the terminal that owns a foreground worker stops processing.

Details: [imports](BULK_COMPANY_IMPORT.md), [monitoring](MONITORING_ARCHITECTURE.md), [alerts](OPERATIONAL_ALERTS.md), [security](SECURITY.md) and [final admin QA](../../QA-REPORTS/HISTORICAL/docs/FINAL_ADMIN_QA_REPORT.md).
