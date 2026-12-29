# Role rules: one stored role per job

Added 13 December 2026. Goal: a job only shows for a role when its title really is that role (no Graphic Designer jobs for a Product Designer).

## Where things live

| Piece | File |
| --- | --- |
| Editable include/exclude terms, role groups, adjacent roles | `server/roles/role-rules.config.ts` |
| Title cleanup and rule matching | `server/roles/title-tagging.ts` |
| Saving tags, stale re-tagging, backfill report, samples, flagged titles | `server/roles/repository.ts` |
| Optional AI classification for unclear titles | `server/roles/ai-classifier.ts` |
| Role scope used by `/explore` and recommendations | `server/roles/scope.ts` |
| "Not relevant" flags | `server/roles/flags.ts` |
| Tables `job_role_tags`, `job_relevance_flags` | `database/migrations/20261213030000_job_role_tags.sql` |
| CLI | `scripts/role-tags.mjs` (`npm run roles:backfill`, `roles:ai`, `roles:flags`) |
| Unit tests | `server/roles/title-tagging.test.ts` (`npm run test:roles`) |
| DB check | `scripts/verify-role-tags.mjs` (needs an empty scratch `DATABASE_URL`) |

The existing role list (`job_roles`, aliases, categories) and the old classifier (`server/intelligence/engine.ts`, `jobs.normalized_role_id`) are kept. Role tags live in a separate table so the guarded `public.jobs` write triggers are untouched.

## How a title is tagged

1. **Clean**: decode entities, drop requisition codes (`R-102345`, `#4411`), split on ` - `, `|`, `@`, `:`, `,`, ` / ` and drop trailing fragments that are places, remote/hybrid, gender markers, contract words or seniority only. Seniority words (senior, sr, lead, principal, staff, II, III, level 2, ...) are removed except in protected phrases (lead generation, staff nurse, ...).
2. **Exclude first**: if any exclude term of a role appears, that role is out, even if an include term matches.
3. **Include**: the longest include term wins. Ties between roles of different groups give `multiple`; inside one group the role whose own name equals the term wins.
4. Result: `rule_status` = `matched`, `multiple` or `none`; `role_id` and `match_source` = `rule`, `ai` or `none`.

Roles in the config file are curated. Enabled roles in the DB that are not in the file use their name and aliases as include terms (no excludes).

## When tagging runs

- At ingestion (`ingestChunk` in `server/jobs/repository.ts`) and on manual admin job create/update.
- The worker's `retain()` step re-tags up to 500 active jobs whose tag is missing or was made by older rules (`rules_version` = hash of the config + taxonomy version), so editing the config file re-tags jobs on its own.
- Full backfill: `npm run roles:backfill -- --local --out outputs/role-tags-backfill.md` (prints count per role, jobs with no role, jobs with more than one, and random samples per role; `--samples 20`). Nothing is deleted.

## Groups and adjacent roles

- `roleGroups`: roles shown together by default. `product-design` = Product, UI/UX, UX, UI and Interaction Designer.
- `adjacentRoles`: opt-in only. Product Designer → Visual Designer. On `/explore` a switch "Also show Visual Designer jobs" adds `adjacent=1` to the URL. Enabled `role_relationships` rows (weight ≥ 70) also count as adjacent, but only when the switch is on.

## AI for unclear titles

Off unless `ROLE_AI_CLASSIFIER=on` and the provider's key is set. Sends title + first 500 characters of the description, gets back one role id or `none` (structured output). Asked once per job; the answer is cached with a hash of the input and only re-asked if the title or description changes. Runs 20 jobs per worker cycle, or `npm run roles:ai -- --limit 200`. A rule match always wins over AI.

Providers (29 Dec 2026, Durga: "add gemini flash for now", free tier, no Groq backup yet):

- `ROLE_AI_PROVIDER=gemini` with `GEMINI_API_KEY` (a free Google AI Studio key). Default model `gemini-flash-latest` (Google's alias for its current Flash model; `ROLE_AI_MODEL` overrides it). 20 jobs per request; at most `ROLE_AI_DAILY_REQUESTS` requests in 24 hours (default 500, under the free limit; counted from `job_role_tags.ai_classified_at`, one timestamp per request). A 429 (free limit reached) stops the run quietly and the next cycle tries again; those jobs stay in review. On the free tier Google may use the titles sent to improve its models; titles are public job data with no personal data.
- Otherwise (`ROLE_AI_PROVIDER` unset) the Claude API with `ANTHROPIC_API_KEY`, default `claude-opus-5-5`, one job per request.

Keys live only in the server's private env file, never in the repository or chat. To save the Gemini key on live: `ssh -t scraper-1 sudo bash /opt/directapply/current/scripts/deploy/set-gemini-key.sh` (reads the key without showing it, writes `/etc/directapply/worker.env` with a dated backup, restarts both sync workers). Then clear the backlog with `npm run roles:ai -- --limit 3500` from `/opt/directapply/current` with the worker env loaded, or let the worker take 20 a cycle.

An AI role is the job's role: with no Job Intelligence primary role, `refreshEffectiveJobs` uses `job_role_tags.role_id` where `match_source='ai'`, so `normalized_role_id` is set, the "No classified role" review reason clears at once (the worker and `roles:ai` refresh those jobs right away) and the job auto-publishes at its board's next scan. Admin overrides still win.

New roles: when no role fits and the title is a real, common kind of job, Gemini also returns a short role name and a one-sentence definition. These go to `public.role_suggestions` (same name ignoring case and punctuation shares one row with a job count and up to 5 example titles; status open, created or dismissed). Roles are never created automatically; an administrator creates the role in Job Intelligence. List them with `npm run roles:suggestions`, or in the admin under Job Intelligence, "AI roles" (`GET /api/admin/intelligence/ai-roles`): the suggestions with a Dismiss button, and the latest 100 jobs whose role was set by the AI. A suggestion is marked created once a role with the same name exists.

Scope (Durga, 29 Dec 2026: "it should be only use for role mapping and job which needs to review for now"): the AI is asked only for jobs that are in review (`job_effective_values.needs_review`) and have no role, and it only maps roles. It changes nothing else on a job.

## Not relevant

Job cards have a "Not relevant" button for signed-in users (`POST/DELETE /api/customer/jobs/:uuid/not-relevant`), saved as (user, job, role) in `job_relevance_flags`. Admin: Intelligence → "Marked not relevant" (`GET /api/admin/intelligence/relevance-flags`), or `npm run roles:flags`. Use the most-flagged titles to add exclude terms.

## Editing rules

Edit `server/roles/role-rules.config.ts`, run `npm run test:roles`, then `npm run roles:backfill -- --local` (or let the worker catch up). Add a test case for any title you fix.

## Known limits

- "UI/UX Designer II" is tagged UI/UX Designer, which is in the Product Designer group, so it shows for Product Designer users.
- Custom role text typed in onboarding only matches if it maps to a known role; there is no raw title search any more.
- Job counts on role suggestions and "similar jobs" on the job page still use the old `normalized_role_id`.
