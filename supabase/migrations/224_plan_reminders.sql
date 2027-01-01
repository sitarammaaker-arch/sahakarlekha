--
-- 224 · Emails before a trial / free period / plan ends (founder 2027-01-01).
--
-- WHY: the only notice was inside the app. A society that does not open it learns that new entries are paused after the fact.
-- HOW: enqueue_plan_reminders(day), once a day by pg_cron (04:00 UTC = 9:30 AM IST), queues 'plan_reminder' rows in
--   notification_outbox; send-worker sends them. To every active admin and secretary (who may buy a plan) with a VERIFIED
--   email. Stages, in days before the last day:
--     trial 7, 2 · legacy (free period) 60, 30, 15, 3 · paid plan 30, 15, 3
--     every plan: once after the last day, and once 2 days before new entries pause (grace = 7 days, 159 / 184).
--   One email per society + end date + stage + person. A missed day is caught up (the stage stays open until the next one);
--   a renewed or extended period has a new end date, so its stages start afresh. No period_end, or expired → nothing.
--   An unverified address gets no row at all, so once it is verified the current stage still goes out.
-- The payload has names, the plan and dates; no amount.
--
-- BEFORE this migration: npx supabase functions deploy send-worker --no-verify-jwt (the old worker does not know the template).
-- Down: 224_plan_reminders_down.sql. Safe to run twice.
begin;
set local lock_timeout = '5s';

create or replace function public.enqueue_plan_reminders(p_today date default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_today date := coalesce(p_today, (now() at time zone 'Asia/Kolkata')::date);
  v_key   text;
  v_n     integer := 0;
  r       record;
begin
  for r in
    with d as (
      select s.society_id, s.plan, (s.period_end at time zone 'Asia/Kolkata')::date as last_day
        from public.subscriptions s
       where s.period_end is not null and s.status <> 'expired'),
    st as (
      select d.*, d.last_day - v_today as days_left,
             case
               when d.last_day - v_today >= 0 then (
                 select min(x) from unnest(case d.plan
                   when 'trial'  then array[7, 2]
                   when 'legacy' then array[60, 30, 15, 3]
                   else array[30, 15, 3] end) x
                  where x >= d.last_day - v_today)
               when d.last_day - v_today >= -4 then -1
               when d.last_day - v_today >= -6 then -5
             end as stage
        from d)
    select st.*, p.email, p.name
      from st
      join lateral (
        select distinct on (lower(trim(u.email))) lower(trim(u.email)) as email, u.name
          from public.society_users u
         where u.society_id::text = st.society_id and u.is_active and u.role in ('admin', 'secretary')
           and exists (select 1 from public.email_verifications v
                        where v.email = lower(trim(u.email)) and v.verified_at is not null)
         order by lower(trim(u.email)), u.created_at) p on true
     where st.stage is not null
  loop
    v_key := 'plan_reminder:' || r.society_id || ':' || r.last_day || ':' || r.stage || ':' || r.email;
    continue when exists (select 1 from public.notification_outbox o where o.idempotency_key = v_key);
    perform public.enqueue_notification(
      r.society_id, 'plan_reminder', r.email,
      jsonb_strip_nulls(jsonb_build_object(
        'name', r.name, 'society_name', public.notify_society_name(r.society_id), 'plan', r.plan,
        'last_day', r.last_day, 'days_left', r.days_left, 'pause_day', r.last_day + 7)),
      v_key);
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$fn$;
revoke execute on function public.enqueue_plan_reminders(date) from public, anon, authenticated;
grant execute on function public.enqueue_plan_reminders(date) to service_role;

do $cron$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if exists (select 1 from cron.job where jobname = 'plan-reminders-daily') then
      perform cron.unschedule('plan-reminders-daily');
    end if;
    perform cron.schedule('plan-reminders-daily', '0 4 * * *', 'select public.enqueue_plan_reminders()');
  end if;
end $cron$;

insert into public.app_migrations (version, name) values ('224', 'plan_reminders')
  on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

-- VERIFY (expect: fn = 1 | anon_exec = false | job = 1 | mig = 1):
select (select count(*) from pg_proc where proname = 'enqueue_plan_reminders') as fn,
       has_function_privilege('anon', 'public.enqueue_plan_reminders(date)', 'execute') as anon_exec,
       (select count(*) from cron.job where jobname = 'plan-reminders-daily' and active) as job,
       (select count(*) from public.app_migrations where version = '224') as mig;
