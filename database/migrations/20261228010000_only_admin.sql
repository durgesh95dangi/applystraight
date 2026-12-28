-- Only one account can be the administrator (Durga, 28 Dec 2026). The email is
-- kept in this table, not in the code. While the table is empty (development,
-- tests) nothing changes. Set it once, as the database owner:
--   insert into directapply_auth.only_admin(email) values ('admin@example.com');
-- To move to another email: update the row, give the new account the role,
-- then take the role from the old one.

create table directapply_auth.only_admin (
  -- One row at most.
  only_row boolean primary key default true check (only_row),
  email text not null check (email = lower(btrim(email)) and email like '%_@_%'),
  updated_at timestamptz not null default now()
);
alter table directapply_auth.only_admin enable row level security;
revoke all on directapply_auth.only_admin from public;
do $$
declare name text;
begin
  -- The website's and workers' logins can neither read nor change it.
  for name in select rolname from pg_roles
    where rolname in ('anon', 'authenticated', 'directapply_server', 'directapply_worker', 'directapply_role_manager')
  loop
    execute format('revoke all on directapply_auth.only_admin from %I', name);
  end loop;
end $$;

create function directapply_auth.guard_only_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
declare allowed text;
begin
  select o.email into allowed from directapply_auth.only_admin o;
  if allowed is not null and lower(new.email) <> allowed then
    raise exception 'Only the configured email can be an administrator'
      using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function directapply_auth.guard_only_admin() from public;

create trigger guard_only_admin_insert before insert on directapply_auth."user"
  for each row when (new.role = 'admin')
  execute function directapply_auth.guard_only_admin();
-- Becoming an administrator, or an administrator's email changing. Other
-- edits of an administrator who is being replaced still work.
create trigger guard_only_admin_update before update on directapply_auth."user"
  for each row when (
    new.role = 'admin'
    and (old.role is distinct from new.role or old.email is distinct from new.email)
  )
  execute function directapply_auth.guard_only_admin();

insert into directapply_auth.schema_migrations values ('only_admin_v1');
