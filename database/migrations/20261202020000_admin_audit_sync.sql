-- Retain significant synchronization activity in append-only audit history,
-- independently from the operational sync_events retention policy.
create function directapply_auth.audit_sync_operation() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.event in ('sync.enqueued','sync.cancel','sync.retry','sync.approve','sync.priority','task.completed','task.failed','task.retry_scheduled','worker.started','worker.stopped') then
  insert into directapply_auth.security_audit_log(event,outcome,actor_id,target_id,actor_type,entity_type,new_values,correlation_id)
  values(new.event,case when new.event='task.failed' then 'failure' else 'success' end,new.actor_id,new.run_id,case when new.actor_id is null then 'system' else 'administrator' end,'synchronization',jsonb_build_object('code',new.code,'run_id',new.run_id),new.run_id);
 end if;
 return new;
end $$;
revoke all on function directapply_auth.audit_sync_operation() from public;
create trigger audit_sync_operation after insert on public.sync_events for each row execute function directapply_auth.audit_sync_operation();
insert into directapply_auth.schema_migrations values('admin_audit_sync_v2');
