# QA Report — Phase 15 & Standalone Core PostgreSQL Completion

**Date:** 9 December 2026 (Asia/Kolkata)  
**Local MVP & Single-Server Decision:** **GO** (Step 15 customer completion, core PostgreSQL independence, and single-server `npm start` Node runtime verified locally; hosted server deployment, DNS/TLS, real mail delivery, and off-host backup/restore remain operator release steps).

## 1. Executive Summary
Completed Step 15 (public job details `/jobs/:slug`, canonical redirects, closed `410` / restricted `404` separation, persistent `saved_jobs` with PostgreSQL RLS, guest save deferral, company directory `/companies` & profiles `/companies/:slug`, outbound `apply_clicked` tracking, customer/guest `job_reports` + admin triage, HTML SEO + `JobPosting` / `Organization` JSON-LD, and dynamic partitioned XML sitemaps) alongside full Supabase-to-PostgreSQL & single-server self-hosting completion (`npm start` via `server/web-runtime.mjs` + core PostgreSQL URL + `pg-boss` worker).

## 2. Observed Verification Results

| Suite / Check | Result | Scope & Evidence |
| --- | --- | --- |
| `npm run db:check` (`scripts/check-postgres-independence.mjs`) | **PASS** (`0` provider deps) | Checked 285 source files, 3 env files, 23 SQL hashes, 22 active migrations in `database/migrations/` |
| `npm run lint` (`ui:check`, `eslint`, `check-design-tokens`, `tsc --noEmit`, `prettier`) | **PASS** (`0` violations) | 43 Admin / 70 Application components, 26 shared UI families, zero design-token or type/format issues |
| `npm run deploy:check` | **PASS** | Vite production bundle + Wrangler dry-run (`Total Upload: 3464.29 KiB / gzip: 704.99 KiB`) |
| `npm run test:runtime` (`scripts/verify-production-runtime.mjs`) | **PASS (`17/17` checks)** | Built SPA assets + API + core PostgreSQL via `npm start`, static asset security headers (`X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`), Step 15 job detail SEO (`200` / `301`), `/sitemap.xml`, `apply-click` (`202`), `job_reports` (`201`), onboarding, `saved_jobs`, `DATABASE_URL_FILE` & `SYNC_DATABASE_URL_FILE` on worker/health CLI |
| `npm run test:sync` (`scripts/verify-sync.mjs`) | **PASS (`34` checks)** | Dedicated non-owner `directapply_worker` role scheduling, queue fencing, retries, child-crash native recovery, and retention |
| `npm run test:customer` (`scripts/verify-customer.mjs`) | **PASS (`7/7` groups)** | Idempotent customer migrations, onboarding persistence, RLS owner isolation, public projections |
| `npm run test:worker` (`scripts/test-worker.mjs`) | **PASS** | Emitted Cloudflare Worker + Miniflare runtime across admin extraction/ingestion + Step 15 job details, companies, saved jobs, clicks, reports, and SEO/sitemaps |
| `scripts/verify-step15-completion.mjs` | **PASS** | Idempotency, canonical `301`, closed `410` / restricted `404`, strict `JobPosting` JSON-LD omission, dynamic sitemap partitioning, RLS saved-jobs isolation, reports lifecycle, `1k–100k` benchmarks |
| Customer & Project Playwright E2E (`customer.spec.ts`, `customer-discovery.spec.ts`, `customer-completion.spec.ts`, `project.spec.ts`) | **PASS (`20/20`)** | Desktop Chrome + Pixel 7 mobile emulation; resolves `QA-003` mobile search race (`0` failures) |
| Non-customer Playwright Regression Run (20 admin/auth/security specs) | **PASS (`249` passed, `9` skipped)** | Executed across Desktop Chrome + Pixel 7 mobile (`9` expected desktop-only skips, `0` failures) |
| Knowledge & Diagram Validation (`PROJECT_KNOWLEDGE/TOOLS/validate.mjs`) | **PASS (`CONDITIONAL GO`)** | All `57/57` Mermaid diagrams rendered and validated cleanly (`0` findings) |

## 3. PostgreSQL `1k–100k` Scale Benchmarks (`scripts/verify-step15-completion.mjs`)

| Jobs | Companies | Job Detail (`ms`) | Company Dir (`ms`) | Company Profile (`ms`) | Saved List (`ms`) | Save/Unsave (`ms`) | Sitemap Root (`ms`) | Sitemap Shard (`ms`) |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1,000 | 1,000 | `309.80` | `70.85` | `11.24` | `14.06` | `18.57` | `55.41` | `35.30` |
| 10,000 | 1,000 | `413.73` | `110.31` | `47.99` | `19.30` | `21.03` | `91.32` | `209.12` |
| 50,000 | 1,000 | `347.27` | `223.15` | `77.18` | `10.95` | `7.91` | `137.27` | `282.65` |
| 100,000 | 1,000 | `819.14` | `410.84` | `144.07` | `10.70` | `18.65` | `280.32` | `898.07` |

## 4. Defects Fixed During Verification
1. **Saved Jobs `UPDATE` Privilege Error under `directapply_server`:** `saveJob` in `server/customer/saved-jobs.ts` originally used `ON CONFLICT (user_id, job_id) DO UPDATE`, requiring ungranted `UPDATE` privilege under least-privilege role `directapply_server`. Changed to `ON CONFLICT DO NOTHING` + fallback `SELECT`, preserving minimal `SELECT, INSERT, DELETE` grants and original `saved_at` timestamps.
2. **Duplicate Responsive `Apply directly` Links (`< 1024px`):** Aligned `JobDetailPage.tsx` sidebar card (`hidden lg:block`) and sticky bottom action bar (`lg:hidden`) so every viewport `320px–1920px` displays one `Apply directly` control.
3. **`QA-003` Mobile Guest Search Race (`ExplorePage.tsx`):** Prevented native Chromium `Escape` clearing of `<input type="search">` when dismissing suggestions and switched external URL sync to `prevUrlQRef`, eliminating active-typing overwrites before form submission.
4. **Unified `_FILE` Secret & PostgreSQL URL Validation (`server/runtime-config.mjs`):** Added shared `postgresUrlConfiguration` across `migrate.mjs`, `provision-runtime-logins.mjs`, `sync-worker.mjs`, `sync-health.mjs`, `seed-intelligence.mjs`, and `admin-role.mjs`, plus security headers on static files in `server/web-runtime.mjs`.
5. **Deterministic Crash Recovery Timing (`verify-sync-edges.mjs`):** Reset `pg-boss` `monitor_claim_on`/`monitor_on` before `supervise("board-sync")` in the sub-10s child-crash recovery test so immediate supervision reliably executes queue timeout expiry.
