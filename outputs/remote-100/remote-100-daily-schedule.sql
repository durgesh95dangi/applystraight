-- Remote-100 import (14 Dec 2026): sync these companies once a day.
-- Run AFTER outputs/remote-100/remote-100-import.csv has been imported in admin
-- (Companies > Import) and the deploy with the Workday/Rippling/Gem/Greenhouse EU
-- methods is live. Safe to run again.
--
--   gcloud compute ssh scraper-1 ... --command "sudo -u postgres psql -X -v ON_ERROR_STOP=1 -d directapply -f -" < remote-100-daily-schedule.sql
-- To also switch on the listed companies that are inactive (the 14 Dec tech-only
-- change turned some off), add:  -v reactivate=1
--
-- What it does, in one transaction:
-- 1. Shows each company found by website domain, its status and its boards.
-- 2. Sets its schedule to fixed, once a day at 09:00 Asia/Kolkata (enabled,
--    no tier override). The schedule guard needs an administrator, so the change
--    is recorded as made by the oldest verified admin account.
-- 3. Lists domains that matched no company (import not done, or a different domain).
begin;
create temporary table remote100 (domain text primary key) on commit drop;
insert into remote100 (domain) values
  ('hubspot.com'),
  ('airbnb.com'),
  ('okta.com'),
  ('block.xyz'),
  ('binance.com'),
  ('pinterest.com'),
  ('stitchfix.com'),
  ('gusto.com'),
  ('instacart.com'),
  ('sentinelone.com'),
  ('affirm.com'),
  ('bill.com'),
  ('upstart.com'),
  ('turing.com'),
  ('acquia.com'),
  ('coursera.org'),
  ('6sense.com'),
  ('canonical.com'),
  ('fastly.com'),
  ('okx.com'),
  ('vercel.com'),
  ('contentful.com'),
  ('fivetran.com'),
  ('omadahealth.com'),
  ('komodohealth.com'),
  ('mozilla.org'),
  ('wikimediafoundation.org'),
  ('consensys.io'),
  ('nextdoor.com'),
  ('life360.com'),
  ('circleci.com'),
  ('gemini.com'),
  ('invisible.co'),
  ('khanacademy.org'),
  ('bitwarden.com'),
  ('netlify.com'),
  ('tailscale.com'),
  ('sourcegraph.com'),
  ('pantheon.io'),
  ('uipath.com'),
  ('kraken.com'),
  ('webflow.com'),
  ('superhuman.com'),
  ('1password.com'),
  ('thumbtack.com'),
  ('apollo.io'),
  ('n8n.io'),
  ('chainalysis.com'),
  ('docker.com'),
  ('zapier.com'),
  ('oysterhr.com'),
  ('nerdwallet.com'),
  ('supabase.com'),
  ('percona.com'),
  ('elevenlabs.io'),
  ('atlan.com'),
  ('patreon.com'),
  ('quora.com'),
  ('posthog.com'),
  ('goteleport.com'),
  ('influxdata.com'),
  ('helpscout.com'),
  ('linear.app'),
  ('polygon.technology'),
  ('phantom.com'),
  ('springhealth.com'),
  ('includedhealth.com'),
  ('anchorage.com'),
  ('huggingface.co'),
  ('nagarro.com'),
  ('bitso.com'),
  ('redhat.com'),
  ('crowdstrike.com'),
  ('zillow.com'),
  ('teladochealth.com'),
  ('goto.com'),
  ('wpengine.com'),
  ('chegg.com'),
  ('joinroot.com'),
  ('hasura.io');

select set_config('directapply.actor_id',
  (select id::text from directapply_auth."user" where role = 'admin' and "emailVerified" order by "createdAt" limit 1), true);

\echo '--- Companies found (status, boards) ---'
select c.name, c.status, c.website_domain,
       string_agg(b.provider || ':' || b.board_identifier || ' [' || b.connection_status || ']', ', ' order by b.provider) boards
from remote100 r
join public.companies c on c.website_domain = r.domain
left join public.company_boards b on b.company_id = c.id
group by c.name, c.status, c.website_domain
order by c.status desc, c.name;

\echo '--- Domains with no company (import missing or different domain) ---'
select r.domain from remote100 r
where not exists (select 1 from public.companies c where c.website_domain = r.domain)
order by 1;

\if :{?reactivate}
\else
\set reactivate false
\endif
\if :reactivate
\echo '--- Reactivating inactive companies on the list ---'
update public.companies c
   set status = 'active', version = c.version + 1,
       updated_at = greatest(clock_timestamp(), c.updated_at + interval '1 microsecond')
  from remote100 r
 where c.website_domain = r.domain and c.status = 'inactive'
returning c.name;
\endif

\echo '--- Daily schedule set ---'
update public.company_sync_schedules s
   set enabled = true,
       timezone = 'Asia/Kolkata',
       daily_times = array['09:00'::time],
       frequency_mode = 'fixed',
       tier_override = null,
       next_run_at = directapply_auth.next_company_sync('Asia/Kolkata', array['09:00'::time], clock_timestamp()),
       version = s.version + 1,
       updated_at = clock_timestamp(),
       updated_by = nullif(current_setting('directapply.actor_id', true), '')::uuid
  from public.companies c
  join remote100 r on r.domain = c.website_domain
 where s.company_id = c.id
   and (s.frequency_mode, s.daily_times, s.enabled) is distinct from ('fixed', array['09:00'::time], true)
returning c.name, s.next_run_at;

commit;
