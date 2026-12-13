# Technical decisions and preserved constraints

Historical rationale is only asserted where source/documents establish it. Entries explicitly marked inferred describe a maintenance interpretation, not a fabricated original developer conversation. There is no available Git commit history to attribute decisions to authors.

| ID | Decision | Evidence/context | Rationale and alternative | Consequence |
| --- | --- | --- | --- | --- |
| ADR-001 | Preserve React/Vite, not assumed Next.js | Existing package, entry points and working route trees | Framework replacement would require a separate authorized migration | Next.js remains an illustrative/historical plan, not an implemented selection |
| ADR-002 | One PostgreSQL system | Identity, jobs, search and durable queue already share transactions/constraints | Inferred rationale: fewer services and stable relational integrity | Operate owner/web/worker privileges separately |
| ADR-003 | Reuse Better Auth and current live role checks | server/auth.ts and authorization.ts | Avoid duplicate credentials/session systems; honor revocation | Email delivery and secure origin configuration remain release gates |
| ADR-004 | Separate UI surfaces in a shared codebase | AdminApp and CustomerApp with shared owned primitives | Inferred rationale: tailored UX without duplicating domain logic | Separate layout does not replace server authorization |
| ADR-005 | Use public provider adapters and conservative normalization | providers registry and Normalizer | Preserve unknowns/provenance and shared downstream contracts | Provider terms and fields can change; verify actual ownership |
| ADR-006 | Stable jobs plus reversible duplicate/editorial state | Repository/effective/duplicate-management and migrations | Protect bookmarks, discovery dates and administrator corrections | More relational state; test ingestion and lifecycle together |
| ADR-007 | Persistent pg-boss and independent Node processing | Queue construction and worker implementations | Reliable retry, fencing and scheduling outside HTTP request lifetime | Requires persistent host and connection/capacity budgets |
| ADR-008 | PostgreSQL deterministic search/matching | search.ts, matching.ts, indexed effective projection | Inferred rationale: explainable bounded ranking without extra paid services | Need measured query plans and explicit unknown/geo handling |
| ADR-009 | Single editable theme and owned shared UI | theme.css, UI primitives and strict audits | Consistent appearance/behavior and maintainable token changes | Feature CSS must remain token-based; audit exclusions are narrow |
| ADR-010 | Hosted deployment is a separate approved operation | Existing DEPLOYMENT history and explicit Step 16 restrictions | Avoid exposing unverified services or incurring unauthorized costs | Docker/CI/backup design is still incomplete |
| ADR-011 | Core PostgreSQL and one-host Node frontend/API | Explicit user request on 9 December 2026; npm start and standalone runtime verification | Remove reliance on a Supabase subscription and separate frontend hosting; preserve existing services and database identities | PostgreSQL, web and worker may share a machine with separate privileges; Cloudflare adapter remains optional; see STANDALONE-POSTGRESQL.md |

Keep these decisions unless the user authorizes a scoped change backed by evidence. Replacing the stack, queue, identity model or publication invariants merely to match an illustration is not a routine documentation correction.
