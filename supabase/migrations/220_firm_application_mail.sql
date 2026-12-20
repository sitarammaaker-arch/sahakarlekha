-- 220 · The platform admin gets a mail when a firm applies for an account (founder 2026-12-20).
--
-- WHY: 219 keeps the application in firm_applications, and nobody is told: the admin had to open /super-admin/firms to see it.
--
-- HOW: a trigger on firm_applications queues one mail per active platform admin. firm_apply() itself is not changed.
--   · A second press from the same email writes no row (219), so it sends no mail.
--   · The form is public and the platform may send 90 mails a day, so at most 10 of these mails go to one admin in 24 hours.
--     The tenth says so. Every application is in the panel in any case.
--   · The mail holds the firm, the applicant's name and the place. The phone and the email stay in the panel.
--   · Anything going wrong here is a warning: the application is saved.
--   · claim_outbox() (214) skips addresses that were never confirmed. Platform admins do not go through that step, so this
--     one template is let through; the trigger is the only writer of it and takes the address from platform_admins.
--
-- After this: merge, then  npx supabase functions deploy send-worker --no-verify-jwt  (the mail's words live there).
-- Down: 220_firm_application_mail_down.sql. Safe to run twice.
begin;
set local lock_timeout = '5s';

create or replace function public._firm_application_mail()
returns trigger language plpgsql security definer
set search_path = '' as $fn$
declare a record; v_sent integer; v_waiting integer;
begin
  begin
    select count(*) into v_waiting from public.firm_applications x where x.status = 'new';
    for a in select distinct lower(btrim(p.email)) as email from public.platform_admins p where p.is_active and coalesce(btrim(p.email), '') <> '' loop
      select count(*) into v_sent from public.notification_outbox o
        where o.template_key = 'firm_application' and o.recipient = a.email and o.created_at > now() - interval '24 hours';
      continue when v_sent >= 10;
      perform public.enqueue_notification(null, 'firm_application', a.email,
        jsonb_build_object('firm_name', new.firm_name, 'kind', new.kind, 'owner_name', new.owner_name, 'place', new.place, 'societies', new.societies,
          'waiting', v_waiting, 'last', v_sent = 9),
        'firm_application:' || new.id::text || ':' || a.email);
    end loop;
  exception when others then
    raise warning 'firm application mail skipped: %', sqlstate;
  end;
  return null;
end;
$fn$;
revoke execute on function public._firm_application_mail() from public, anon, authenticated, service_role;

drop trigger if exists firm_application_mail on public.firm_applications;
create trigger firm_application_mail after insert on public.firm_applications
  for each row when (new.status = 'new') execute function public._firm_application_mail();

-- As 214, with one more template let through.
create or replace function public.claim_outbox(p_limit integer default 20, p_daily_cap integer default 90)
returns setof public.notification_outbox
language plpgsql
security definer
set search_path = public
as $$
declare
  v_day_start timestamptz := date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
  v_room      integer;
begin
  update public.notification_outbox
     set status = 'failed', locked_until = null, last_error = coalesce(last_error, 'lease expired') || ' · gave up after 5 attempts'
   where status = 'sending' and locked_until < now() and attempts >= 5;

  update public.notification_outbox o
     set status = 'suppressed', last_error = 'suppressed: ' || s.reason
    from public.email_suppression s
   where o.status = 'pending' and o.channel = 'email' and o.recipient = s.email;

  -- Never send to an unproved address — except the emails that carry the proof link,
  -- and 220's notice, which goes only to addresses in platform_admins.
  update public.notification_outbox o
     set status = 'skipped', last_error = 'unverified recipient'
   where o.status = 'pending' and o.channel = 'email' and o.template_key not in ('email_verify', 'user_invite', 'firm_society_invite', 'firm_staff_invite', 'firm_application')
     and not exists (select 1 from public.email_verifications v
                      where v.email = o.recipient and v.verified_at is not null);

  select greatest(0, coalesce(p_daily_cap, 90) - count(*))::integer into v_room
    from public.notification_outbox
   where channel = 'email' and sent_at >= v_day_start;
  v_room := least(v_room, greatest(0, coalesce(p_limit, 20)));
  if v_room = 0 then return; end if;

  return query
  update public.notification_outbox o
     set status = 'sending', attempts = o.attempts + 1, locked_until = now() + interval '5 minutes'
   where o.id in (
     select id from public.notification_outbox
      where channel = 'email'
        and ((status = 'pending' and scheduled_at <= now())
          or (status = 'sending' and locked_until < now()))
      order by scheduled_at
      limit v_room
      for update skip locked)
  returning o.*;
end;
$$;
revoke execute on function public.claim_outbox(integer, integer) from public, anon, authenticated;
grant execute on function public.claim_outbox(integer, integer) to service_role;

insert into public.app_migrations (version, name) values ('220', 'firm_application_mail')
  on conflict (version) do nothing;

commit;

-- VERIFY (read-only): expect trigger_on = 1, admins = 1 or more, let_through = true, migration = 1.
select
  (select count(*) from pg_trigger where tgname = 'firm_application_mail' and tgrelid = 'public.firm_applications'::regclass and tgenabled = 'O') as trigger_on,
  (select count(*) from public.platform_admins where is_active) as admins,
  (select prosrc like '%''firm_application''%' from pg_proc where oid = 'public.claim_outbox(integer,integer)'::regprocedure) as let_through,
  (select count(*) from public.app_migrations where version = '220') as migration;
