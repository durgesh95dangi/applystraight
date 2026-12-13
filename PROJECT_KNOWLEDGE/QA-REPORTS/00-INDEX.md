# QA evidence index

| Evidence | Scope and result |
| --- | --- |
| [Top 100 tech hiring company intake](TOP-100-TECH-HIRING-IMPORT.md) | 10 December: all 100 rows imported; 83 board records; connector, ownership, verification and scheduling boundaries |
| [Known issues](KNOWN-ISSUES.md) | Resolved/open checks, blocked items and release boundaries |
| [Phase 15 & Standalone Postgres QA](QA_REPORT_PHASE_15.md) | 9 December: Step 15 customer completion + standalone core PostgreSQL (`17/17` runtime, `20/20` customer/project E2E, `249` regression checks, `1k–100k` benchmarks) |
| [Design system audit](design-system-check.json) | Fresh source enforcement: 43 admin / 70 app components, zero violations, token check passed |
| [Diagram validation](../DIAGRAMS/validation.json) | 57 Mermaid sources parsed and rendered |
| [Actual screenshots](../SCREENSHOTS/00-INDEX.md) | Eight routes, synthetic isolated accounts |
| [Fresh API responses](../API-EXAMPLES/isolated-responses.json) | Anonymous public/denied-private fixture responses |
| [Step 16 regression](../../qa/step16/regression.json) | Historical 263 passed / 2 failed / 9 skipped; resolved in Phase 15 & subsequent full runs |
| [Company contract review](COMPANY-DETAIL-CONTRACT.md) / [focused regression](../../qa/company-detail-contract/regression.json) | 9 December: 10 passed across desktop/mobile, exact public projection and protected admin behavior |
| [Node smoke](../../qa/step16/production-runtime.json) | 9 December: 17 checks passed; same-server frontend/API, core PostgreSQL migrations, `_FILE` secrets, Step 15 SEO/saved/reports, restricted logins and worker/scheduler CLI |
| [Clean install](../../qa/step16/clean-install-command.json) | Successful isolated npm ci; build-script warning preserved in original evidence |
| [Production dependency audit](../../qa/step16/dependency-audit-production.json) | Recorded zero reported vulnerabilities; dated scan, not a permanent guarantee |
| [Historical reconciliation](historical-reconciliation-summary.json) | 40 public-job samples / 800 checks / zero recorded failures, earlier milestone |
| [Preserved reports](../HISTORY/00-INDEX.md) | All old root/docs Markdown preserved, labelled historical |
| [Handover simulation](FRESH-DEVELOPER-HANDOVER.md) | 34 questions with chapter-backed answers |

Binary/JSON test artifacts remain at their original operational evidence paths. Substantive explanatory reports are centralized here; historical raw artifacts are not newly asserted passes.
