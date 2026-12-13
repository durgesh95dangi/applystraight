# public.onboarding_events

Sign-up and onboarding funnel events (13 December 2026), so a count per event shows where people leave. Written by `POST /api/events` (browser events) and by the email-code send hook in [server/auth.ts](../../server/auth.ts) (`code_sent`). First-party only; no third-party analytics script.

RLS: **true**. Written by hand from the migration, not generated from a migrated database.

## Columns

| Name | Type | Nullable | Default |
| --- | --- | --- | --- |
| id | uuid | false | gen_random_uuid() |
| event_name | text | false | — |
| user_id | uuid | true | — |
| anonymous_id | text | true | — |
| properties | jsonb | false | '{}'::jsonb |
| created_at | timestamp with time zone | false | now() |

`anonymous_id` is a random id the browser keeps in local storage (`applystraight.aid`) until sign-in; it is not derived from the email, IP or device. Events after sign-in carry both ids, which joins the funnel across the sign-in step.

## Events and properties

The allowed properties per event are fixed in [src/shared/onboarding-events.ts](../../src/shared/onboarding-events.ts); unknown properties are dropped and unknown events refused. No email address or code is stored.

| Event | Fired when | Properties |
| --- | --- | --- |
| signup_viewed | Sign-up or sign-in screen opens | source (direct, job_link), page (signup, login) |
| signup_method_chosen | Send code or Continue with Google pressed | method (email, google) |
| code_sent | Server sends a code (server-only) | is_resend |
| code_verified | Correct code entered | attempts, seconds_since_sent |
| code_failed | Wrong, expired or locked code | reason (invalid_code, expired, too_many_attempts, rate_limited) |
| google_completed | Allowed, not yet sent: Google sign-in is untested | is_new_user |
| name_completed | Name saved | — |
| role_viewed | Role screen opens | — |
| role_selected | Role saved | via (chip, search, free_text), role (≤ 60 chars) |
| preferences_viewed | Preferences screen opens | — |
| preferences_completed | Show my jobs pressed | locations_count, work_modes, level |
| preferences_skipped | Skip for now pressed | — |
| first_results_viewed | Explore's matches load after onboarding (`?welcome=1`) | result_count, used_fallback |
| job_apply_clicked | Apply pressed on an Explore card (signed in) | job_id, position_in_list |

Unmatched role names for the weekly review: `select properties->>'role', count(*) from public.onboarding_events where event_name = 'role_selected' and properties->>'via' = 'free_text' group by 1 order by 2 desc`.

## Constraints and deletion behavior

```sql
CHECK (event_name in (…the 14 events above…));
CHECK (anonymous_id is null or anonymous_id ~ '^[A-Za-z0-9-]{8,64}$');
CHECK (jsonb_typeof(properties) = 'object' and octet_length(properties::text) <= 2048);
FOREIGN KEY (user_id) REFERENCES directapply_auth."user"(id) ON DELETE SET NULL;
```

## Indexes

```sql
CREATE INDEX onboarding_events_recent_idx ON public.onboarding_events (created_at desc, event_name);
```

## Policies

`directapply_server` may select and insert; `public`, `anon` and `authenticated` have no access.

## Migration references

- [database/migrations/20261213010000_onboarding_events.sql](../../database/migrations/20261213010000_onboarding_events.sql) (`onboarding_events_v1` in scripts/migrate.mjs)

## Referencing modules

- [server/customer/onboarding-events.ts](../../server/customer/onboarding-events.ts)
- [server/auth.ts](../../server/auth.ts)

## Retention

No automatic deletion is configured. Decide a retention period before launch; rows hold no email or code, but `user_id` links events to an account until the account is deleted.
