-- All auth data lives in a private schema outside the public Data API.
create schema directapply_auth;
revoke all on schema directapply_auth from public;

create table directapply_auth."user" (
  id uuid primary key default gen_random_uuid(),
  name text not null, email text not null unique, "emailVerified" boolean not null default false,
  image text, "createdAt" timestamptz not null default now(), "updatedAt" timestamptz not null default now()
);
create table directapply_auth.account (
  id uuid primary key default gen_random_uuid(),
  "userId" uuid not null references directapply_auth."user"(id) on delete cascade,
  "accountId" text not null, "providerId" text not null,
  password text, "accessToken" text, "refreshToken" text, "idToken" text,
  "accessTokenExpiresAt" timestamptz, "refreshTokenExpiresAt" timestamptz, scope text,
  "createdAt" timestamptz not null default now(), "updatedAt" timestamptz not null default now(),
  unique ("providerId", "accountId")
);
create index on directapply_auth.account ("userId");
create table directapply_auth.session (
  id uuid primary key default gen_random_uuid(),
  "userId" uuid not null references directapply_auth."user"(id) on delete cascade,
  token text not null unique, "expiresAt" timestamptz not null, "ipAddress" text, "userAgent" text,
  "createdAt" timestamptz not null default now(), "updatedAt" timestamptz not null default now()
);
create index on directapply_auth.session ("userId");
create table directapply_auth.verification (
  id uuid primary key default gen_random_uuid(),
  identifier text not null, value text not null, "expiresAt" timestamptz not null,
  "createdAt" timestamptz not null default now(), "updatedAt" timestamptz not null default now()
);
create index on directapply_auth.verification (identifier);
create table directapply_auth."rateLimit" (
  id uuid primary key default gen_random_uuid(), key text unique not null, count integer not null, "lastRequest" bigint not null
);

-- Local PostgreSQL starts empty. The hosted project already has public.profiles.
create table if not exists public.profiles (id uuid primary key, created_at timestamptz not null default now());
do $$
begin
  if to_regclass('auth.users') is not null then
    lock table auth.users in share row exclusive mode;
    if exists (select 1 from auth.users) then
      raise exception 'Existing Supabase Auth accounts require an explicit identity migration before cutover.';
    end if;
    drop trigger if exists on_auth_user_created on auth.users;
  end if;
  if exists (select 1 from public.profiles) then
    raise exception 'Existing profiles require an explicit identity migration before cutover.';
  end if;
end $$;
drop policy if exists "Users can read their own profile" on public.profiles;
alter table public.profiles drop constraint if exists profiles_id_fkey;
alter table public.profiles add constraint profiles_better_auth_user_fk
  foreign key (id) references directapply_auth."user"(id) on delete cascade;
alter table public.profiles enable row level security;
revoke all on public.profiles from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname='authenticated') then revoke all on public.profiles from authenticated; end if;
  if exists (select 1 from pg_roles where rolname='anon') then revoke all on public.profiles from anon; end if;
end $$;
create function directapply_auth.create_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id) values (new.id);
  return new;
end $$;
revoke all on function directapply_auth.create_profile() from public;
create trigger directapply_profile after insert on directapply_auth."user"
for each row execute function directapply_auth.create_profile();

-- Group role used by the Worker database login. No access from browser roles.
do $$ begin
  if not exists (select 1 from pg_roles where rolname='directapply_server') then create role directapply_server nologin; end if;
end $$;
grant usage on schema directapply_auth, public to directapply_server;
grant select, insert, update, delete on all tables in schema directapply_auth to directapply_server;
grant select on public.profiles to directapply_server;
create policy directapply_server_read on public.profiles for select to directapply_server using (true);

create table directapply_auth.schema_migrations (version text primary key);
insert into directapply_auth.schema_migrations values ('better_auth_v1');
