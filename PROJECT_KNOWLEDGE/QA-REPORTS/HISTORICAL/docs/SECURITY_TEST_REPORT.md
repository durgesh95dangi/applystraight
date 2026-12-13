# Historical document: docs/SECURITY_TEST_REPORT.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](SECURITY_TEST_REPORT.md.original.txt).

---

# Administrator security test results

3 December 2026 (Asia/Kolkata). Executed 2–3 December; structured evidence timestamps use UTC.

**Passed.** No unresolved P0/P1 security/integrity defect. Actual verified regular-user tests and controlled malicious/failure cases executed.

| Boundary               | Executed checks                                                                                                                      | Evidence                                      |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------- |
| Authentication         | Actual verification/login, reset/change password, logout/revocation, two-user profile isolation                                      | auth.spec.ts;4 targeted retests; final208     |
| Admin authorization    | Regular account denied ten admin API paths plus protected HTML and role escalation                                                   | live-security.json                            |
| Account administration | Suspension invalidates session; restoration works; final usable admin protected                                                      | live-security; admin-completion               |
| CSRF/injection/SSRF    | Trusted Origin, strict field allowlists, parameterized SQL, exact official provider hosts/paths, no redirects/endpoints/IP injection | companies/ats/job-management/admin-completion |
| XSS/CSV                | Description allowlist, React text escaping, hostile source HTML, formula-safe exports                                                | extraction/normalization/admin-completion     |
| Resources              | Auth/admin/extraction limits, durable global/provider caps, response/body/row/time bounds                                            | ats/extraction/ingestion/sync                 |
| DB/queue               | Restricted principals, source privacy, immutable audit, authorized confirmed task and active fenced native attempt                   | 34 sync and30 admin service groups            |
| Publication            | Effective valid fields, active company, source/visibility/review/duplicate restrictions                                              | job-management/sync/admin-completion          |
| Dependencies           | Audit completed with zero advisories                                                                                                 | commands/dependency-audit.log                 |

## Identity and evidence handling

Only dedicated isolated QA identities were created/verified, promoted through the trusted operator command, or suspended/restored. Existing development users were not changed. Credentials, database/worker keys, raw response bodies and raw traces stay outside the repository. Shared trace redacts cookies/auth/secret/token/receipt fields; login occurs outside the trace. Final evidence scan checks private credential values without printing them.

## Limits

Application QA is not an external penetration test. Hosted TLS/secrets/rotation, database connectivity/backups, WAF and external outage notification require deployment validation. MFA is deliberately deferred by the requested scope.
