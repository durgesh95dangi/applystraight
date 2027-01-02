# Permanent AI agent instructions

1. Read 00-START-HERE.md, this file, relevant technical chapters and current project status.
2. Inspect actual implementation before assuming a requirement is already satisfied. Source and verified runtime behavior determine details.
3. Trace the affected UI, route, API, validation, authorization, service, transaction, table and tests using the feature/source map.
4. Preserve existing working modules, stable identities, discovery timestamps, customer saved references, typed overrides and queue fencing.
5. Reuse shared services, database and UI primitives. Implement only authorized scope; do not replace the stack to fit an illustrative diagram.
6. Run meaningful affected checks, record exact observed results and update knowledge, manifest/status/changelog and diagrams in the same change.
7. Report failing/blocked/unexecuted checks honestly. Historical green results do not supersede a new failure; source presence is not deployed infrastructure.
8. Redesigns change the look only (Durga, 23 Dec 2026). Keep every word, list, plan, price and section of the public pages; add, remove or reword content only when Durga asks for that exact change. Before showing a redesign, run `node scripts/check-homepage-text.mjs`, read the text changes in `git diff` for the other pages, and list every difference for Durga.
9. One design system for the whole product (Durga, 24 Dec 2026). Use the shared components and tokens in [19-DESIGN-SYSTEM.md](19-DESIGN-SYSTEM.md) and check `/design-system` first. A filter, search box, table or button behaves the same on every page. Icons come only from `src/components/ui/icons.tsx`. A new component needs all its states and a phone layout before it is used.
10. Public pages speak as "we", the ApplyStraight team. Never name Durga or write "I" there; the name is only on Terms, Privacy and Refund (Durga, 24 Dec 2026). A visitor's own words (FAQ questions) are fine.

Never introduce duplicate authentication/databases/business logic, unnecessary AI/external dependencies, secret-bearing artifacts or weakened authorization. Never publish hidden/suppressed/restricted jobs or treat remote as worldwide without evidence. Destructive migrations, production rollback/data operations, purchases, DNS, hosted release and public launch require explicit authorization.

When documentation and code disagree, investigate and report the discrepancy. Do not silently change functionality during a documentation task, and do not silently edit requirements to make a defect disappear. Use the knowledge status vocabulary: implemented and verified, implemented but unverified, partially implemented, not implemented, deprecated, unknown.

Keep substantive knowledge inside PROJECT_KNOWLEDGE. Root README/AGENTS/CLAUDE and legacy paths are navigation entry points; operational code/config/migrations remain in their original required locations. Never copy real environment files, credentials, cookies, private customer rows or raw production responses into this folder.

Concurrent chats may share this checkout. Do not overwrite unrelated edits or terminate another run's services. Use isolated databases/ports and check source hashes when generating documentation from a changing tree.
