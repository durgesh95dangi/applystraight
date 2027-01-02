# Deployment, hosting and recovery status

**No production deployment is verified.** The standalone entry `npm start` serves Vite's built assets and the shared API together using a core PostgreSQL URL. PostgreSQL and the background worker can run on that same server. Local runtime verification passes; see [single-server setup](STANDALONE-POSTGRESQL.md). The existing Cloudflare `server/worker.ts`/`wrangler.jsonc` packaging is optional. Both paths reuse private Better Auth/email/database configuration and the same domain services.

## Executable local and packaging commands

- npm ci and npm run dev: persistent private local PostgreSQL and Vite/shared API, mailbox 8025.
- npm run build: TypeScript and Vite production assets.
- npm run deploy:check: build plus Wrangler dry-run. Passed in Step 16; it does not contact an approved live deployment or prove hosted database/TLS operation.
- npm run test:worker: exact emitted Worker verification in isolated Miniflare/PostgreSQL; inspect current results before release.
- npm run db:migrate: trusted owner/operator DATABASE_URL; transactional ordered migrations and advisory migration lock. Test clean and upgrade paths and create a verified backup before approved hosted changes.
- npm run sync:worker / sync:scheduler / sync:health: private dedicated SYNC_DATABASE_URL and persistent Node host.
- npm start / npm run health: standalone Node frontend/API server and readiness probe; `npm run test:runtime` verifies the built application, migrations, live roles, public projection and dedicated worker/scheduler logins on disposable PostgreSQL.
- npm run db:provision: trusted owner connection plus private web/worker passwords creates restricted runtime logins after migrations; see the setup guide. Replays preserve existing passwords.

## Infrastructure that is absent or unverified

No Dockerfile, Compose stack, reverse-proxy configuration, persistent container volume, CI workflow or provisioned production host was found in the snapshot. Docker CLI was unavailable. Diagrams for those areas are explicitly proposals. Do not run invented docker compose commands from an illustration.

No successful database backup/restore drill, encrypted off-host backup destination, configured backup retention/delivery, production rollback rehearsal or tested external notification channel is established. PostgreSQL tools downloaded privately during Step 16 are not a backup implementation. A restore procedure cannot be claimed tested until the actual schema/data/roles and application startup are verified against a separate database.

## Approval and migration sequence

For an authorized future release: choose a compatible host and region using current measured capacity/prices; provision least-privilege database/web/worker logins; test TLS and network access; configure canonical HTTPS origin and verified email delivery; establish encrypted off-host backup and restore rehearsal; apply reviewed backward-compatible migrations; package versioned artifacts; deploy only after explicit approval; run production smoke checks and monitor heartbeats/queue/freshness/errors. Keep a previously working compatible artifact. Stop unsafe processing before recovery; do not assume schema downgrade is safe.

Moving hosting requires preserving PostgreSQL identity/history/overrides/customer state and queue semantics, copying only authorized secrets through a secure channel, selecting an API adapter that actually passes runtime tests, ensuring continuous worker support and retesting canonical URLs/cookies/mail/SEO. Route separation uses /admin and customer paths on the same origin; a separate admin subdomain/gateway is not currently verified.

## Production indexing and policy

server/customer/seo.ts handles canonical public documents and dynamic sitemaps (JobPosting data is off, see [Public pages](SEO-PUBLIC-PAGES.md)). Closed jobs keep a noindex page for 30 days, then return 410, and lose active markup ([Public pages](SEO-PUBLIC-PAGES.md)); private routes must not be indexed. Do not fabricate source publication/expiry dates, directApply=true, search-engine indexing or employer authorization. Google Search Console/sitemap submission and any approved Indexing API use are future operator actions, not completed setup.

Costs, backup RPO/RTO and synchronization capacity remain measurements/decisions to finish in Step 16. Do not quote historical price estimates as current committed expenditure. External source references are preserved where relevant; no infrastructure was purchased here.

## Single-server host: scraper-1 (12 December 2026)

First provisioned host, following [single-server setup](STANDALONE-POSTGRESQL.md). Google Compute Engine VM `scraper-1` (project `aicoverletter-214fe`, zone asia-south1-a, e2-medium, Ubuntu 24.04, external IP 34.100.170.249), intended origin `https://applystraight.com` (`www` redirects). SSH: user `deploy`, key-only, added as an instance-level key.

- Runtime: Node 24 (NodeSource apt), PostgreSQL 17 (apt.postgresql.org, matching the local development cluster) on loopback with `pg_trgm`, Caddy 2 for automatic Let's Encrypt TLS and reverse proxy to `127.0.0.1:3000`, 2 GB swap.
- Code: releases under `/opt/directapply/releases/<UTC timestamp>`, `/opt/directapply/current` symlink, owned by the non-login `directapply` account; built on the host with `npm ci && npm run build` (the build needs `marketing-site/`). Since 30 Dec 2026 (Durga: "keep one last one backup") `release.sh` keeps only the live release and the one it replaced, and removes older release folders and `/var/tmp/release-*.tar.gz` after a healthy switch; rebuild anything older from its `release-<id>` git tag. CPU priority (30 Dec 2026): directapply-web CPUWeight 300, both sync workers 100, ollama 10 with CPUQuota 60%, set with `systemctl set-property` (in `/etc/systemd/system.control/`).
- Database: `directapply` database; migrations and `provision-runtime-logins.mjs` run as the local `postgres` superuser over the Unix socket. Runtime uses only `directapply_web` / `directapply_sync`.
- Secrets: generated on the host into `/etc/directapply` (root-only password/auth files; `web.env`, `worker.env`, `email-from.env` readable by `directapply`). The email key is read from `/etc/directapply/resend-api-key` via `RESEND_API_KEY_FILE`. No secret values are stored in the repository.
- Services (systemd, enabled, restart always, verified to return after reboot): `directapply-sync` (`scripts/sync-worker.mjs`, worker + scheduler), `directapply-web` (`scripts/start-web.mjs`; `ConditionPathExists` on the email key file, so it stays stopped until that file exists), `caddy`, `postgresql`. `sudo directapply-status` prints service state plus sync/web health.
- Deploys (14 Dec): `scripts/deploy/release.sh` restarts `directapply-web`, then, once healthy, stops `directapply-sync`, ends any leftover `refresh_company_tiers` backend and starts the worker on the new release (`rollback.sh` does the same). Before this the worker kept old code across deploys, so new jobs got no role tag and role feeds went empty. The server runs `/opt/directapply/bin/release.sh` from the previous release, so a script change takes effect from the deploy after the one that ships it.
- Data: on the owner's instruction, the full local development database (companies, boards, jobs, settings, Better Auth identities and queue state) was copied with PostgreSQL 17 `pg_dump -Fc` over an SSH reverse tunnel and restored with 0 errors. Directapply roles were recreated without local passwords; `directapply_web`/`directapply_sync` were then set to the host-generated passwords and the dev-only `directapply_local_worker` set to NOLOGIN. Run `vacuumdb --analyze-only` after any restore. `refresh_company_tiers()` (run at worker start, then every 6 h, blocking the scheduler loop) took minutes because `min(first_seen_at)` per company had no usable index; migration `job_listings_company_seen_index_v1` adds `job_listings (company_id, first_seen_at)`. If a worker is stopped mid-refresh, terminate the orphaned backend before rerunning it, or the next run waits on its row locks.
- DNS (Spaceship): `@` and `www` A records → 34.100.170.249; existing Resend/Spacemail records untouched. Caddy holds Let's Encrypt certificates for both names; `www` redirects permanently to the apex.
- Email: Resend key and sender copied from the owner's local configuration on request, into `/etc/directapply/resend-api-key` and `email-from.env` (value quoted).
- Manual release from the owner's PC (while the GitHub `DEPLOY_SSH_KEY` secret is missing): `git archive --format=tar.gz HEAD` piped to `ssh scraper-1 "sudo -n /opt/directapply/bin/ssh-entry.sh 'deploy <UTC yyyyMMddHHmmss>-<12-char sha>'"`, then tag `release-<id>` and push the tag. Run `npm install`, not `npm ci`, locally while the dev server is running (Windows locks native modules). Each release is tagged `release-<id>` on GitHub.
- Disk (20 Dec 2026): the 29 GB root disk filled up (16 MB free) because every release folder is kept in full (~750 MB each with `node_modules`; 16 releases = 12 GB). The deploy then failed at its first step (`pg_dump: No space left on device`), before touching anything live. On Durga's approval the 13 oldest release folders were deleted, keeping the live release and the one before it (disk 100% → 64%). `release.sh` does not prune old releases yet; until it does, delete all but the newest two or three before a deploy when `df -h /` is above ~80%. Pre-deploy database dumps go to `/opt/directapply/db-backups` (~515 MB each, root-only) and also accumulate.
- Disk (29 Dec 2026, measured read-only): 93% used, 2.2 GB free. `/opt/directapply/db-backups` 6.4 GB (10 dumps, 0.6 to 0.8 GB each; `release.sh` keeps the 10 newest), four release folders 3.4 GB, database 7.5 GB of which `public.sync_observations` 3.2 GB. A deploy needs about 1.6 GB free for its dump and release folder. Cleaned the same day with Durga's yes: the 8 oldest dumps (copied to the PC first, SHA-256 checked, in `C:\Users\patel\ApplyStraight-backups\server-db-backups`), the 2 oldest release folders and the rows of `public.sync_observations` (no longer written). After the release of 29 Dec and the saved-field trim: 65% used, 10 GB free, database 4.1 GB.
- Disk (2 Jan 2027): 91% used, cleaned to 63% (11 GB free) with Durga's yes: the 7 dumps of 30 Dec (not copied anywhere), old syslog files, old journal files, npm and apt caches and a disabled google-cloud-cli snap. Limits set on the server: journal 500 MB (`/etc/systemd/journald.conf.d/size.conf`), `/var/log/syslog` rotated daily with 7 kept (`/etc/logrotate.d/directapply-syslog`; the old rsyslog config is in `/root/logrotate-rsyslog.bak-20270102`). `release.sh` keeps the 3 newest dumps instead of 10, from the deploy after the one that ships this.
- A long build can drop the SSH session (`client_loop: send disconnect`); the server-side `release.sh` keeps running and finishes on its own. Check `pgrep -af release.sh` and `readlink /opt/directapply/current` instead of re-running the deploy. On 24 Dec 2026 that was not true: after the drop the release ended at the build step without switching, and the same code then built fine. The old release stayed live. Safer way: `scp` the tarball to `/var/tmp`, check its SHA-256, then start `release.sh` on the server with `setsid nohup`, writing to `/var/tmp/release-<id>.log`, and read that log.
- 26 Dec 2026: after release `20261226141838-41b1ef90f8ea` the disk is 97% full (1.1 GB free), with 7 release folders (~825 MB each) and 10 database dumps. Free space before the next deploy. The backup step takes about 11 minutes.
- 27 Dec 2026: after release `20261227050112-b35d21abed02` the disk is 98% full (770 MB free), with 8 release folders and 10 database dumps. Later that day, with Durga's yes, the 6 release folders from 22 to 24 December were deleted (80% full, 5.7 GB free); the live release and the one of 26 December stay. Each deletion needs a new yes. The whole release took about 13 minutes.
- 28 Dec 2026: after release `20261228035257-ff7acaeb98b8` the disk is 86% full (4.2 GB free), with 3 release folders. Released with `scp`, a SHA-256 check and `setsid nohup` (see above).
- Not done: off-host backups and restore drill; the restored database's catch-up backlog drains at the configured per-provider concurrency.

## Local-only database operation

The current development setup connects directly to local PostgreSQL on loopback. Moving the active migration directory did not recreate or reset the existing cluster. A private pre-change custom-format PostgreSQL archive was validated with `pg_restore --list`, and the table-count inventory was captured under the user-local DirectApply migration-backups directory, outside the repository. Hosted production is still unverified and is outside this local-only change. See [local PostgreSQL independence](POSTGRESQL-INDEPENDENCE.md).

## Source backup (GitHub)

- Private repo: https://github.com/durgesh95dangi/applystraight (branch `main`). First pushed 13 Dec 2026.
- Ignored and never pushed: `.env` / `.env.*` (except `.env.example`), `node_modules/`, `dist/`, `.claude-backup/`. Secrets live only on scraper-1 in the release `.env`.
- Back up after each change: `git add -A`, `git commit`, `git push`.
- The empty public repo `durgesh95dangi/directapply` (created 29 Nov 2026) is not used. Don't push code there.
- Server: before the 13 Dec full sync, the old release source was saved to `/opt/directapply/src-backup-<timestamp>.tgz` on scraper-1.

