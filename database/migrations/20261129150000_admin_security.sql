-- Extend the existing Better Auth schema. Existing identities and profiles remain intact.
alter table directapply_auth."user"
  add column role text not null default 'user' check (role in ('admin', 'user')),
  add column banned boolean not null default false,
  add column "banReason" text,
  add column "banExpires" timestamptz;
alter table directapply_auth.session add column "impersonatedBy" text;

create table directapply_auth.security_audit_log (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  event text not null check (length(event) between 1 and 80),
  outcome text not null check (outcome in ('success', 'denied', 'failure')),
  actor_id uuid,
  target_id uuid,
  database_actor text not null default session_user,
  old_role text,
  new_role text
);
create index security_audit_created_at on directapply_auth.security_audit_log (created_at);
alter table directapply_auth.security_audit_log enable row level security;
revoke all on directapply_auth.security_audit_log from public;
grant insert (event, outcome, actor_id, target_id) on directapply_auth.security_audit_log to directapply_server;
create policy audit_server_insert on directapply_auth.security_audit_log
  for insert to directapply_server with check (true);

-- Only a separately trusted operator may assign roles. Never grant this group
-- to the application's database login.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'directapply_role_manager') then
    create role directapply_role_manager nologin;
  end if;
end $$;
grant directapply_role_manager to current_user;
grant usage on schema directapply_auth to directapply_role_manager;
grant select on directapply_auth."user" to directapply_role_manager;
grant update (role, "updatedAt") on directapply_auth."user" to directapply_role_manager;

create function directapply_auth.guard_user_role() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (tg_op = 'INSERT' and new.role <> 'user')
     or (tg_op = 'UPDATE' and new.role is distinct from old.role) then
    if not pg_has_role(current_user, 'directapply_role_manager', 'MEMBER') then
      raise exception 'Role assignment requires a trusted operator' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
revoke all on function directapply_auth.guard_user_role() from public;
create trigger guard_directapply_role before insert or update on directapply_auth."user"
  for each row execute function directapply_auth.guard_user_role();

-- Revocation and the audit record commit atomically with the role change,
-- including manual SQL changes made by an authorized operator.
create function directapply_auth.audit_role_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from directapply_auth.session where "userId" = new.id;
  insert into directapply_auth.security_audit_log
    (event, outcome, target_id, old_role, new_role)
    values ('role.changed', 'success', new.id, old.role, new.role);
  return new;
end $$;
revoke all on function directapply_auth.audit_role_change() from public;
create trigger audit_directapply_role after update of role on directapply_auth."user"
  for each row when (old.role is distinct from new.role)
  execute function directapply_auth.audit_role_change();

-- New auth fields are server-only; existing browser denial remains in force.
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on directapply_auth.security_audit_log from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on directapply_auth.security_audit_log from authenticated;
  end if;
end $$;

insert into directapply_auth.schema_migrations values ('admin_security_v1');
