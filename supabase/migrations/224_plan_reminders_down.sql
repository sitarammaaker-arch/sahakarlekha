-- Undo 224 · plan reminder emails. Rows already queued still go out; to stop them first:
--   delete from public.notification_outbox where template_key = 'plan_reminder' and status = 'pending';
begin;
do $cron$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if exists (select 1 from cron.job where jobname = 'plan-reminders-daily') then
      perform cron.unschedule('plan-reminders-daily');
    end if;
  end if;
end $cron$;
drop function if exists public.enqueue_plan_reminders(date);
delete from public.app_migrations where version = '224';
commit;
notify pgrst, 'reload schema';
