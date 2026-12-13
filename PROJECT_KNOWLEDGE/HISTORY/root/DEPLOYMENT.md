# Historical document: DEPLOYMENT.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](DEPLOYMENT.md.original.txt).

---

# Runtime and deployment

The web application is the existing React/Vite client plus Cloudflare Worker API; it is not a newly introduced Next.js app. Preserve that established runtime. Local development uses `npm run dev`. `npm run build` creates production assets; `npm run deploy:check` packages a dry run. Actual hosted deployment remains Step 16 and was not performed as part of Step 11.

Apply trusted migrations with the owner `DATABASE_URL` through `npm run db:migrate`. Use a separate web login with the `directapply_server` group and a separate worker login with `directapply_worker`. Never reuse an owner connection for either production runtime. Queue migrations require schema/role creation by the trusted migration operator.

Web environment names: `DATABASE_URL`, `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM` (plus the existing Cloudflare database/assets bindings). Worker environment: `SYNC_DATABASE_URL`. Values belong in private runtime secrets; `.env.example` lists names without actual credentials. Use TLS and the database provider's certificate settings for hosted PostgreSQL.

Deploy the independent Node worker on a host supporting a continuous process and PostgreSQL connections. Start with `npm run sync:worker`; optionally separate `npm run sync:scheduler`. Do not assume the web serverless platform runs a continuous scheduler. No hosting provider has been selected or purchased.

Configure a service restart policy and a 240-second shutdown grace period. SIGTERM drains the current bounded cycle; force-kill recovers by queue expiry/retry. Monitor with `npm run sync:health`; unhealthy/missing heartbeats exit nonzero. All scheduling, concurrency and lifecycle controls are protected database settings applied on later cycles, without rebuilding client assets.

Migrations preserve existing companies, boards, accounts, jobs and overrides. Existing boards remain auto-disabled and global automation remains paused until reviewed activation. In the local development app, schema upgrade and worker startup must use its private local keys and preserve its persistent PostgreSQL directory. Do not reset that directory to restart the server.

Before a hosted release, provision the separate login, apply migrations, verify least-privilege grants/TLS, set secrets, size PostgreSQL connections (24 per worker process plus web capacity), review automatic board activation, run the health check and measure the actual host's resource limits. These are release-environment checks, not claims of a completed deployment.
