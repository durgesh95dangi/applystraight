-- Premium subscriptions through Dodo Payments (server/billing/dodo.ts).
-- One row per customer and payment mode, so test-mode purchases never count
-- as Premium once the site switches to live mode. Rows are written only by
-- the signed webhook and read by the customer who owns them (RLS).

create table public.customer_subscriptions (
  user_id uuid not null references directapply_auth."user"(id) on delete cascade,
  mode text not null check (mode in ('test', 'live')),
  provider text not null default 'dodo' check (provider = 'dodo'),
  provider_customer_id text check (provider_customer_id is null or length(provider_customer_id) <= 200),
  provider_subscription_id text not null check (length(provider_subscription_id) between 1 and 200),
  product_id text check (product_id is null or length(product_id) <= 200),
  status text not null check (
    status in ('pending', 'active', 'on_hold', 'paused', 'cancelled', 'failed', 'expired', 'past_due')
  ),
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  last_event_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, mode),
  unique (mode, provider_subscription_id)
);

-- Each signed webhook delivery is handled once (Dodo retries up to 8 times).
create table public.billing_webhook_events (
  webhook_id text primary key check (length(webhook_id) between 1 and 200),
  mode text not null check (mode in ('test', 'live')),
  event_type text not null check (length(event_type) <= 100),
  received_at timestamptz not null default now()
);

alter table public.customer_subscriptions enable row level security;
revoke all on public.customer_subscriptions from public;
revoke all on public.billing_webhook_events from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on public.customer_subscriptions from anon;
    revoke all on public.billing_webhook_events from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on public.customer_subscriptions from authenticated;
    revoke all on public.billing_webhook_events from authenticated;
  end if;
end $$;

grant select, insert, update on public.customer_subscriptions to directapply_server;
create policy customer_subscriptions_owner_isolation on public.customer_subscriptions
  for all to directapply_server
  using (user_id = nullif(current_setting('directapply.customer_id', true), '')::uuid)
  with check (user_id = nullif(current_setting('directapply.customer_id', true), '')::uuid);

-- Delete lets a failed delivery be retried by Dodo.
grant select, insert, delete on public.billing_webhook_events to directapply_server;

insert into directapply_auth.schema_migrations values ('billing_subscriptions_v1');
