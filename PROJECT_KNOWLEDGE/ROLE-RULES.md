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

Off unless `ROLE_AI_CLASSIFIER=on`. Asked once per job; the answer is cached with a hash of the title + first 500 description characters and only re-asked if they change. A rule match always wins over AI. By hand: `npm run roles:ai -- --limit 200`.

Provider (30 Dec 2026, Durga: "can we use Ollama" and "Remove the Google one and its logic"): **Ollama on our own server**, no key, no daily limit, nothing sent outside. The Google Gemini step was removed; the Claude API stays available with `ROLE_AI_PROVIDER=claude` and `ANTHROPIC_API_KEY`.

- Server: Ollama 0.40.26, CPU-only build (CUDA, ROCm, Vulkan and MLX libraries left out, 90 MB) in `/opt/ollama`, service `ollama` (`/etc/systemd/system/ollama.service`), listening on `127.0.0.1:11434` only, models in `/var/lib/ollama/models`, `Nice=10`, `MemoryMax=3G`, one request at a time. Models: `qwen2.5:1.5b` (Apache 2.0, about 1 GB, chat) and `all-minilm` (45 MB, embeddings). `ROLE_AI_MODEL`, `ROLE_AI_EMBED_MODEL`, `OLLAMA_URL` override them; `ROLE_AI_THREADS` (default 1) keeps the second processor free for scans.
- How it decides (`createOllamaClassifier`): the embedding model finds the closest enabled role to the cleaned title (or the roles the title rules tied on). If its closeness is below `ROLE_AI_MIN_SIMILARITY` (default 0.55) the job stays unmatched without asking. Otherwise the chat model answers only yes or no: "is this the same occupation?". The role is set only on a yes. Tested 30 Dec 2026 on 25 random real jobs waiting for a role plus 5 tech titles: asking the model to pick from a list forced delivery drivers, store managers and sales jobs into tech roles; the yes/no check gave 0 wrong roles, mapped 3 of the 5 tech titles and left the rest in review. About 7 seconds a job on the 2-processor server. Most jobs waiting for a role are not tech or design jobs at all, so "none" is the right answer for them.
- When it runs (Durga: scanning and mapping "should go parallelly"): `startRoleAiLoop` runs in the daily sync worker beside the scans, one job at a time, newest first. Jobs first seen in the last 24 hours are mapped at any hour, a minute or so after a scan finds them; older jobs only in `ROLE_AI_BACKLOG_HOURS` (default `0-7`, India time). An advisory lock keeps it to one process; if Ollama is down it pauses 5 minutes and tries again.
An AI role is the job's role: with no Job Intelligence primary role, `refreshEffectiveJobs` uses `job_role_tags.role_id` where `match_source='ai'`, so `normalized_role_id` is set, the "No classified role" review reason clears at once (the AI loop and `roles:ai` refresh those jobs right away) and the job auto-publishes at its board's next scan. Admin overrides still win.

New roles: when no role fits, the job suggests a role named after its cleaned title (the part before any store number, street or place, so "Delivery Driver (08942) 789 E. Main st" is "Delivery Driver"), and the model writes a one-sentence definition once per name. These go to `public.role_suggestions` (same name ignoring case and punctuation shares one row with a job count and up to 5 example titles; status open, created or dismissed). Roles are never created automatically; an administrator creates the role in Job Intelligence. List them with `npm run roles:suggestions`, or in the admin under Job Intelligence, "AI roles" (`GET /api/admin/intelligence/ai-roles`): the suggestions with a Dismiss button, and the latest 100 jobs whose role was set by the AI. A suggestion is marked created once a role with the same name exists. Since 30 Dec 2026 each open suggestion has a Review button: the Add role form filled in from the AI, with Approve (creates the role and adds its name and example titles as job titles) and Reject (dismissed).

Scope (Durga, 29 Dec 2026: "it should be only use for role mapping and job which needs to review for now"): the AI is asked only for jobs that are in review (`job_effective_values.needs_review`) and have no role, and it only maps roles. It changes nothing else on a job.

After the AI sets a role, the companies of those jobs are scanned again soon (`company_sync_schedules.next_run_at`), so a job that now has everything it needs is published within minutes (publishing needs the scan's lease). The "Jobs the AI gave a role" table has an "Approve and publish" button for any that are still drafts; when something is missing, the button says what (Durga, 30 Dec 2026).

## Tech jobs only, never miss one

Durga, 30 Dec 2026: "if we catch a job with a non-technical title ... we should not store it" and "I don't want to miss any tech job just because of some error and bugs". IT, digital design, product and tech support count; construction and other non-IT engineering do not.

Before this, a new listing was imported only when its title matched an import role, and jobs the rules were unsure about were dropped. On live, 23 to 30 Dec: 1,570 new listings matched a tech role, 16,743 did not, and among those were real tech jobs (Senior Python Developer, DevSecOps Engineer, IT Support Engineer, Ingénieur Cybersécurité, Chinese LLM engineer titles).

Now (`server/jobs/admission.ts`, `server/roles/tech-title.ts`, `checkTechTitles` in `server/roles/ai-classifier.ts`):

1. A title that matches an import role is imported, as before. A job the rules are unsure about is imported when one of its candidate roles is an import role (it waits in review), instead of being dropped.
2. `techSignal(title)` sorts every other title, after removing accents: **strong** (a clear tech word in English, French, German, Spanish, Portuguese, Italian, Chinese, Japanese or Korean: software, developer, DevOps, cyber, IT support, SAP, UX, product manager...), **weak** (often tech, not always: engineer, data, systems, analyst, digital...), or **none**. A strong title is always imported.
3. The AI loop asks the local model "is this an IT or digital tech job?" for new open listing titles with no import role (last 7 days, weak titles first, about 3 seconds each). A weak title is imported on a yes. A title with no tech word is never imported by the AI alone: in a test on 380 live titles the 1.5B model said yes to recruiters and marketers, and no to some real software jobs, which is why the words come first. Answers are kept in `public.title_tech_checks` (one row per listing `title_key`). A title found tech has its companies scanned again soon.
4. "Possibly missed tech titles" (Job Intelligence, AI roles): weak titles the AI said no to, and no-word titles it said yes to. "This is tech" imports them at the company's next scan; "Not tech" keeps them out. An administrator's answer wins over the AI. Nothing is deleted: every title stays in `public.job_listings`.
5. `server/roles/tech-title.test.ts` holds 70 real tech titles that must stay strong, and runs in `npm run test:roles`, so a word-list change that would drop one fails the tests.

Old stored jobs: `scripts/hide-non-tech-jobs.ts` (dry run by default; `--apply --actor <admin email>`) hides open jobs with no import role and no tech word at all, saving their old state in `public.jobs_visibility_backup`; `--undo <batch>` restores them. It never hides a weak title. Run on live 30 Dec 2026 with Durga's yes: 15,327 jobs hidden, batch `hide_non_tech_2026-12-30`.

Import roles: `infrastructure-commissioning-manager` (Construction) stopped being imported (migration `20261230010000_tech_title_checks.sql`, old value in `job_roles_flags_backup`). Management Consultant stays an import role; it was kept on deliberately on 14 Dec 2026.

## Not relevant

Job cards have a "Not relevant" button for signed-in users (`POST/DELETE /api/customer/jobs/:uuid/not-relevant`), saved as (user, job, role) in `job_relevance_flags`. Admin: Intelligence → "Marked not relevant" (`GET /api/admin/intelligence/relevance-flags`), or `npm run roles:flags`. Use the most-flagged titles to add exclude terms.

## Editing rules

Edit `server/roles/role-rules.config.ts`, run `npm run test:roles`, then `npm run roles:backfill -- --local` (or let the worker catch up). Add a test case for any title you fix.

## Known limits

- "UI/UX Designer II" is tagged UI/UX Designer, which is in the Product Designer group, so it shows for Product Designer users.
- Custom role text typed in onboarding only matches if it maps to a known role; there is no raw title search any more.
- Job counts on role suggestions and "similar jobs" on the job page still use the old `normalized_role_id`.
