-- 30 Dec 2026: keep ApplyStraight to tech jobs without missing any.
-- Durga: "if we catch a job with a non-technical title ... we should not store
-- it" and "I don't want to miss any tech job just because of some error".
--
-- public.title_tech_checks holds one answer per listing title (title_key, as
-- in public.job_listings): is this an IT or digital tech job? A title that
-- matches no import-enabled role is still imported when it has a clear tech
-- word (server/roles/tech-title.ts) or when this table says it is tech. The
-- AI answers for new titles; an administrator can change any answer under
-- Job Intelligence, AI roles. Nothing is deleted: a title the AI calls not
-- tech stays in public.job_listings, and titles with a tech-looking word are
-- listed for the administrator as possibly missed.
create table if not exists public.title_tech_checks(
  title_key text primary key check (length(title_key) between 1 and 500),
  title text not null check (length(title) between 1 and 500),
  -- techSignal(): strong (clear tech word), weak (maybe tech), none.
  signal text not null check (signal in ('strong', 'weak', 'none')),
  -- Imported or not. Strong: always; weak: the AI's answer; none: never by
  -- itself (the AI says yes to many non-tech titles without a tech word, so
  -- a yes there only lists the title for the administrator).
  is_tech boolean not null,
  ai_says_tech boolean,
  source text not null check (source in ('rule', 'ai', 'admin')),
  model text,
  decided_by uuid references directapply_auth."user"(id) on delete set null,
  checked_at timestamptz not null default clock_timestamp()
);
create index if not exists title_tech_checks_tech on public.title_tech_checks(title_key) where is_tech;
create index if not exists title_tech_checks_missed on public.title_tech_checks(checked_at desc)
  where source = 'ai' and not is_tech and (signal = 'weak' or ai_says_tech);
alter table public.title_tech_checks enable row level security;
grant select, insert, update on public.title_tech_checks to directapply_server, directapply_worker;
drop policy if exists title_tech_checks_backend on public.title_tech_checks;
create policy title_tech_checks_backend on public.title_tech_checks to directapply_server, directapply_worker using (true) with check (true);

-- New open titles first, for the AI title check.
create index if not exists job_listings_open_new on public.job_listings(first_seen_at desc) where closed_at is null;

-- Durga, 30 Dec 2026: "construction is not technical job". The one import
-- role in Construction is turned off for import (it stays a role, so stored
-- jobs keep it). Old values are saved in public.job_roles_flags_backup, batch
-- 'migration_tech_title_checks_v1'. Undo by setting import_enabled back.
insert into public.job_roles_flags_backup(batch, id, name, category_id, is_enabled, onboarding_enabled, import_enabled)
select 'migration_tech_title_checks_v1', r.id, r.name, r.category_id, r.is_enabled, r.onboarding_enabled, r.import_enabled
  from public.job_roles r
 where r.id = 'infrastructure-commissioning-manager' and r.import_enabled
on conflict do nothing;
alter table public.job_roles disable trigger user;
update public.job_roles r
   set import_enabled = false,
       updated_at = greatest(clock_timestamp(), r.updated_at + interval '1 microsecond')
 where r.id = 'infrastructure-commissioning-manager' and r.import_enabled;
alter table public.job_roles enable trigger user;
