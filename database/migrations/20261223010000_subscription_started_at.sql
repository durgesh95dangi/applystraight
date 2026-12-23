-- When the account's first plan started (server/billing/dodo.ts). There is one
-- row per account, so a later checkout that fails overwrites the status of a
-- plan that did run; this keeps the difference. Null: no plan ever started,
-- so the $1 first week is still open. Only adds a column: the release before
-- this one keeps working without knowing it.
alter table public.customer_subscriptions add column started_at timestamptz;

-- Dodo uses "failed" only for a subscription that could not be created; a
-- failed renewal is "on_hold" or "past_due".
update public.customer_subscriptions
   set started_at = created_at
 where status not in ('failed', 'pending');

insert into directapply_auth.schema_migrations values ('subscription_started_at_v1');
