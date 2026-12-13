-- Expose only the five latest extraction outcomes to the protected dashboard.
create function directapply_auth.recent_extractions()
returns table (id uuid, event text, created_at timestamptz, board_name text)
language sql stable security definer set search_path='' as $$
  select a.id,a.event,a.created_at,b.board_name
  from directapply_auth.security_audit_log a
  left join public.company_boards b on b.id=a.target_id
  where a.event in ('ats.extraction_success','ats.extraction_partial','ats.extraction_failed')
  order by a.created_at desc,a.id limit 5;
$$;
revoke all on function directapply_auth.recent_extractions() from public;
grant execute on function directapply_auth.recent_extractions() to directapply_server;
create index security_audit_extraction_activity on directapply_auth.security_audit_log(created_at desc,id)
  where event in ('ats.extraction_success','ats.extraction_partial','ats.extraction_failed');
insert into directapply_auth.schema_migrations values ('extraction_activity_v1');

