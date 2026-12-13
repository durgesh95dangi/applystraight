# Historical document: docs/PERFORMANCE_TEST_REPORT.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](PERFORMANCE_TEST_REPORT.md.original.txt).

---

# Measured performance and capacity

3 December 2026 (Asia/Kolkata). Executed 2–3 December; structured evidence timestamps use UTC.

Node v24.19.0, actual production services and disposable PostgreSQL. Synthetic scale fixtures are separate from live ATS evidence. RSS measures the benchmark Node process, excluding PostgreSQL/browser. Local wall-clock timings do not certify hosted SLA.

## Stored job profiles

| Stored jobs | New rows | Ingestion | Rows/s | Peak RSS | List/search/filter/page                    | Six concurrent |
| ----------- | -------- | --------- | ------ | -------- | ------------------------------------------ | -------------- |
| 10000       | 10000    | 24.84s    | 403    | 364.9MiB | 47.73ms / 110.27ms / 107.13ms / 40.39ms    | 279ms          |
| 50000       | 40000    | 53.16s    | 752    | 375.5MiB | 384.55ms / 512.12ms / 1439.71ms / 289.28ms | 1042ms         |
| 100000      | 50000    | 175.50s   | 285    | 380.1MiB | 571.77ms / 762.13ms / 3650.17ms / 509.46ms | 1481ms         |

One disposable database grows10k→50k→100k; increments are10k/40k/50k. Production normalization/ingestion, constraints and queries actually execute. Query timings are on each resulting total dataset. Six parallel queries are a separate workload. Full run 270.41s. [evidence](../../../../qa/evidence/final-admin/load-benchmark.json)

At100k, combined filter3,650.17ms, list571.77ms, search762.13ms, pagination509.46ms; peak RSS380.1MiB. This capacity boundary needs tuning and a hosted SLO before production traffic. No correctness loss or unbounded allocation occurred within these profiles.

## CSV/background import

| CSV rows | Total   | Processed/created/failed | Companies/s | Queries | Peak RSS |
| -------- | ------- | ------------------------ | ----------- | ------- | -------- |
| 100      | 0.509s  | 100/100/0                | 247         | 1895    | 108.2MiB |
| 500      | 1.600s  | 500/500/0                | 328         | 9095    | 130.3MiB |
| 1000     | 3.032s  | 1000/1000/0              | 345         | 18100   | 158.8MiB |
| 5000     | 22.465s | 5000/5000/0              | 228         | 90152   | 223.5MiB |
| 10000    | 34.356s | 10000/10000/0            | 301         | 180185  | 252.9MiB |

Actual parser/validation/dedup/database/queue code processed100/500/1k/5k/10k rows with zero failures. Detailed parse/validation/duplicate/database/queue/query/RSS measurements: [evidence](../../../../qa/evidence/final-admin/csv-benchmark.json). These synthetic imports do not load employer APIs.

## Actual browser/provider timings

Journey route samples:45, min403ms, max1055ms. [evidence](../../../../qa/evidence/final-admin/page-performance.json). Includes navigation and UI readiness, not network-only laboratory timing.

| Live board | Preview total | Bytes   | Requests |
| ---------- | ------------- | ------- | -------- |
| Cloudflare | 2745ms        | 9698597 | 1        |
| Spotify    | 3251ms        | 973651  | 1        |
| Notion     | 1199ms        | 3365907 | 1        |
| Prima      | 1163ms        | 1037532 | 1        |

Provider limits remained enabled; bounded retries handle transient network failure without replacing actual responses. No long-duration soak, percentile latency, hosted cold-start/CPU or production PostgreSQL plan certification is claimed.
