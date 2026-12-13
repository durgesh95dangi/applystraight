# Complete job data flow

The data path is shared by administrator ingestion and background synchronization. Public screens do not query ATS providers directly.

| Stage | Source and operation | Input → output | Persistence / failure boundary |
| --- | --- | --- | --- |
| Board identity | src/shared/ats.ts boardConfig / apiEndpoint | Verified provider/site/region → approved endpoint | company_boards; bad config rejected before HTTP |
| HTTP | server/ats/http.ts requestAtsJson | Bounded GET → validated JSON | No private keys required for supported public feeds; typed failure |
| Extraction | server/ats/extraction/engine.ts extractJobs and provider map | Provider fields → NormalizationInput plus summary/observed IDs | Completeness, invalid/excluded counts and warnings retained |
| Preview | server/normalization/temporary.ts; extraction/preview.ts | Actor-bound extraction → bounded expiring preview | Private temporary state; expiry or restart can require refetch |
| Normalize | server/normalization/engine.ts Normalizer.normalizeJob | Original fields + rule snapshot → NormalizedJob/provenance | Unknowns/warnings preserved; source dates not invented |
| Ingest | server/jobs/repository.ts createJobRepository | Stable source identity + normalized record → inserted/updated/unchanged job | Atomic child rows, payload and ingestion results; preserve UUID/discovery |
| Duplicate review | server/jobs/duplicate-management.ts createDuplicateManagement | Candidate + administrator decision → reversible canonical/suppression state | Source job identities retained |
| Effective values | server/jobs/effective.ts resolveEffectiveJob / refreshEffectiveJobs | Normalized source + active typed overrides → indexed effective projection | Overrides survive source refresh; sanitized description |
| Publication | server/jobs/management.ts createJobManagement; effective.ts validateJobForPublication | Versioned action → visibility and audit | Invalid title/URL/description/state cannot publish |
| Eligibility | server/customer/eligibility.ts CUSTOMER_ELIGIBLE_SQL | Active company and eligible job/projection → public candidate | Additional blocking-review and application URL checks |
| Job classification | server/intelligence/worker.ts createClassificationWorker; repository.ts processJob | Current admin role aliases/rules → versioned job_role_mappings and job_skills | Taxonomy version sweeps active stale jobs in bounded slices; protected manual overrides remain authoritative |
| Discovery | server/customer/search.ts searchPublicJobs; matching.ts getPersonalizedRecommendations | Onboarding role IDs + job_role_mappings + eligibility → safe ranked/paged cards | Public fields only; no raw payload or notes; matches refresh progressively as classification completes |
| UI | src/components/customer/JobCard.tsx; customer/JobDetailPage.tsx | Public projection → cards/full details | Missing/closed job gets appropriate unavailable state |
| Application | Official apply URL; recordJobApplyClick | Customer navigation → employer website and optional click event | Employer controls application; no auto-apply |

## Real record trace boundaries

[Historical provider traces](API-EXAMPLES/historical-provider-traces.json) contains at least one sanitized public sample for each available Greenhouse/Lever/Ashby company: external ID, extracted title/location, normalized values/provenance and historical verification time. [Historical source/database reconciliation](QA-REPORTS/historical-reconciliation-summary.json) preserves measured matching/count outcomes.

Raw provider response bodies remained in private QA capture storage outside this repository. This handover does not fabricate an original raw body, current database row, current public JSON or screenshot for an earlier job whose full lineage cannot be verified now. Use the source ID, board/company verification record and replay tools on a fresh isolated live-QA dataset to re-establish complete row-to-screen lineage. Synthetic empty screenshots are identified separately. This historical lineage limitation is explicit handover debt, not a passed end-to-end trace.


```mermaid
flowchart TB
 careers["Official career page identifies board"]:::external --> config["Verified board config"]:::service
 config --> ats["Public ATS API"]:::external
 ats --> extract["extractJobs and adapter validation"]:::service
 extract --> admission{"Known identity or both recent publication and enabled role match?"}
 admission -->|Yes| normal["Normalizer.normalizeJob"]:::service
 admission -->|No| excluded["Count as excluded"]:::service
 normal --> store["Idempotent transactional ingestion"]:::service
 store --> source[(jobs - locations - salaries - private payload)]:::db
 source --> effective["resolveEffectiveJob plus active overrides"]:::service
 effective --> publish["Publication and quality policy"]:::service
 publish --> eligible["Public eligibility"]:::service
 eligible --> search["Search and matching"]:::service
 search --> card["JobCard and JobDetailPage"]:::ui
 card --> employer["Official employer application"]:::external
 extract --> partial["Partial or failed snapshot - no missing-job closure"]:::error
 classDef ui fill:#e7f0ff,stroke:#4d7ec4,color:#111;
 classDef service fill:#f0e8fc,stroke:#8d72ab,color:#111;
 classDef external fill:#fff0e1,stroke:#bc8650,color:#111;
 classDef db fill:#e4f3e8,stroke:#62a47c,color:#111;
 classDef worker fill:#fff4d5,stroke:#c2a45b,color:#111;
 classDef error fill:#fbe7e7,stroke:#bd6b6b,color:#111;
 classDef infra fill:#eceff2,stroke:#87929d,color:#111;
```
