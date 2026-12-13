# System architecture

The browser is a React 19 client booted by src/main.tsx and routed by React Router. Vite builds static assets. App.tsx selects landing/auth/account, administrator and customer application trees. AdminLayout and CustomerLayout share owned UI primitives and theme tokens but have different navigation, density and session behavior.

The backend is a set of Fetch Request/Response services composed by server/auth.ts createApi. `npm start` uses server/web-runtime.mjs to serve built Vite assets and those services together, with a core PostgreSQL URL. Its standalone runtime smoke check is verified locally, including restricted database logins and background worker startup. Cloudflare's server/worker.ts remains an optional adapter supplying PostgreSQL, email transport and ASSETS. Local scripts/dev.mjs supplies the same API behind Vite and a local mailbox. See [single-server operation](STANDALONE-POSTGRESQL.md); public hosting is not yet deployed or verified.

There are no Next.js server components, app-router files or server actions. Kysely is used as Better Auth's PostgreSQL dialect; business repositories chiefly use parameterized pg queries rather than an assumed schema ORM.

PostgreSQL holds identity, private source payloads, normalized/effective data, customer state, operational history and the pg-boss queue. Independent Node processes poll schedules, claim durable tasks and reuse the shared extraction/normalization/storage code. They are distinct from Cloudflare request workers and do not run persistently inside a web invocation.

## Boundaries

1. Browser inputs, provider content and external URLs are untrusted.
2. The shared API enforces live sessions, roles, Origin and validation; repositories enforce ownership/versioning and transactions.
3. Provider HTTP is restricted to approved HTTPS hosts with bounded responses and blocked redirects.
4. Public discovery returns explicit safe projections, not raw database rows or administrator notes.
5. Owner/migration, web and background worker privileges are distinct.
6. Email sending keys and database credentials remain private runtime configuration.

See [security](16-AUTHENTICATION-SECURITY.md), [data flow](10-COMPLETE-DATA-FLOW.md), [workers](17-WORKERS-SYNCHRONIZATION.md) and [deployment](21-DEPLOYMENT-INFRASTRUCTURE.md).


```mermaid
flowchart TB
 subgraph Browser
 admin["Administrator React UI"]:::ui
 customer["Customer React UI"]:::ui
 end
 admin --> api["createApi - shared request dispatch"]:::service
 customer --> api
 api --> auth["Better Auth and live authorization"]:::service
 api --> services["Companies - jobs - search - matching"]:::service
 auth --> db[(Shared PostgreSQL)]:::db
 services --> db
 scheduler["Node scheduler"]:::worker --> db
 queue["pg-boss durable queue"]:::worker <--> db
 worker["Node sync - operations - classification"]:::worker <--> queue
 worker --> adapters["Shared extraction and normalization"]:::service
 adapters --> ats["Public ATS APIs"]:::external
 adapters --> db
 classDef ui fill:#e7f0ff,stroke:#4d7ec4,color:#111;
 classDef service fill:#f0e8fc,stroke:#8d72ab,color:#111;
 classDef external fill:#fff0e1,stroke:#bc8650,color:#111;
 classDef db fill:#e4f3e8,stroke:#62a47c,color:#111;
 classDef worker fill:#fff4d5,stroke:#c2a45b,color:#111;
 classDef error fill:#fbe7e7,stroke:#bd6b6b,color:#111;
 classDef infra fill:#eceff2,stroke:#87929d,color:#111;
```
