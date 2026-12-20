-- 223 · The day a society joined, read right on the owner's pages (founder 2026-12-20).
--
-- WHY: nine societies carry one and the same created_at, 2026-09-28 17:54:19, to the microsecond: the column was filled for them
--   in one go, long after they had joined. So September showed 9 new societies and August none. And the Societies page read the
--   settings row, which has no date at all for most.
-- HOW: _society_joined_at(id): societies.created_at (UTC without a zone), else the settings row. A stamp that several societies
--   share exactly was filled in one go; there the society's first login account tells the day (registration makes the two
--   together: for every other society they agree to the minute). Nothing stored is changed.
-- Used by admin_owner_board() (222) and get_all_societies().
--
-- Down: 223_society_joined_at_down.sql. Safe to run twice.
begin;
set local lock_timeout = '5s';

create or replace function public._society_joined_at(p_society_id text)
returns timestamptz language sql stable security definer
set search_path = '' as $fn$
  select case
      when o.created_at is null then (select s.created_at from public.society_settings s where s.society_id = p_society_id limit 1)
      when exists (select 1 from public.societies x where x.created_at = o.created_at and x.id <> o.id)
        then least(o.created_at at time zone 'UTC', (select min(a.created_at) from public.society_users u join auth.users a on lower(a.email) = lower(u.email) where u.society_id::text = p_society_id))
      else o.created_at at time zone 'UTC' end
    from (select p_society_id as id) q left join public.societies o on o.id::text = q.id;
$fn$;
revoke execute on function public._society_joined_at(text) from public, anon, authenticated, service_role;

create or replace function public.admin_owner_board()
returns jsonb language plpgsql stable security definer
set search_path = '' as $fn$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_from  date := (date_trunc('month', v_today) - interval '5 months')::date;   -- this month and the five before
begin
  if not public.is_platform_admin() then raise exception 'not_platform_admin' using errcode = '42501'; end if;
  return (
    with v as (   -- "createdAt" is UTC without a zone
      select x.society_id, ((x."createdAt" at time zone 'UTC') at time zone 'Asia/Kolkata')::date as d, count(*) as n
        from public.vouchers x where x."createdAt" is not null group by 1, 2),
    vm as (select v.society_id, to_char(v.d, 'YYYY-MM') as m, sum(v.n) as n from v where v.d >= v_from group by 1, 2),
    va as (select v.society_id, min(v.d) as first_on, max(v.d) as last_on, sum(v.n) as n,
                  sum(v.n) filter (where v.d > v_today - 30) as n30, sum(v.n) filter (where v.d > v_today - 60 and v.d <= v_today - 30) as p30,
                  (select jsonb_object_agg(vm.m, vm.n) from vm where vm.society_id = v.society_id) as months
             from v group by v.society_id)
    select jsonb_build_object('ok', true, 'today', v_today,
      'societies', coalesce((select jsonb_agg(jsonb_build_object(
          'id', s.society_id, 'name', s.name, 'nameHi', s."nameHi", 'type', s."societyType", 'state', s.state, 'district', s.district,
          'joined', (public._society_joined_at(s.society_id) at time zone 'Asia/Kolkata')::date,   -- 223
          'demo', coalesce((select k.is_demo from public.owner_society_marks k where k.society_id = s.society_id), false),
          'phone', coalesce(public._partner_norm_phone(s.phone), public._partner_norm_phone(o.phone)),
          'contact', (select jsonb_build_object('name', u.name, 'email', u.email) from public.society_users u where u.society_id::text = s.society_id and u.is_active
                       order by (u.role = 'admin') desc, u.email limit 1),
          'plan', b.plan, 'status', b.status, 'endsOn', (b.period_end at time zone 'Asia/Kolkata')::date,
          'firstEntry', va.first_on, 'lastEntry', va.last_on, 'entries', coalesce(va.n, 0), 'entries30', coalesce(va.n30, 0), 'before30', coalesce(va.p30, 0), 'months', coalesce(va.months, '{}'::jsonb),
          'paid', exists (select 1 from public.invoices i where i.society_id = s.society_id),
          -- a live order nobody finished, with no paid one after it; is_test null = made before 133, cannot be told, left out
          'unpaid', (select jsonb_build_object('on', (q.created_at at time zone 'Asia/Kolkata')::date, 'plan', q.plan) from public.orders q
                      where q.society_id = s.society_id and q.is_test = false and q.status <> 'paid' and q.created_at > now() - interval '60 days'
                        and not exists (select 1 from public.orders p where p.society_id = q.society_id and p.status = 'paid' and p.is_test = false and p.updated_at > q.created_at)
                      order by q.created_at desc limit 1),
          'call', (select jsonb_build_object('on', (f.at at time zone 'Asia/Kolkata')::date, 'result', f.result, 'note', f.note, 'nextOn', f.next_on)
                     from public.owner_followups f where f.society_id = s.society_id order by f.at desc, f.id limit 1)
        ) order by public._society_joined_at(s.society_id) desc nulls last, s.society_id)
        from public.society_settings s left join public.societies o on o.id::text = s.society_id left join va on va.society_id = s.society_id left join public.subscriptions b on b.society_id = s.society_id), '[]'::jsonb),
      'leads', coalesce((select jsonb_agg(d order by d) from (select (l.created_at at time zone 'Asia/Kolkata')::date as d from public.leads l) x where x.d >= v_from), '[]'::jsonb),
      'income', coalesce((select jsonb_agg(jsonb_build_object('on', i.invoice_date, 'paise', i.taxable_paise, 'society', i.society_id) order by i.invoice_date) from public.invoices i
                           where i.invoice_date >= least(v_from, make_date(extract(year from v_today)::int - case when extract(month from v_today) < 4 then 1 else 0 end, 4, 1))), '[]'::jsonb),
      'partnerDuePaise', coalesce((select sum(c.commission_paise) from public.partner_commissions c where c.status = 'pending' and c.payout_id is null), 0),
      'lastOrderTest', (select o.is_test from public.orders o where o.is_test is not null order by o.created_at desc limit 1),
      'lastOrderOn', (select (max(o.created_at) at time zone 'Asia/Kolkata')::date from public.orders o where o.is_test is not null)));
end;
$fn$;

create or replace function public.get_all_societies()
 RETURNS TABLE(id text, name text, registration_no text, society_type text, district text, state text, plan text, trial_ends_at date, plan_expires_at date, is_locked boolean, subscription_notes text, created_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
begin
  if not is_platform_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  return query
    select
      ss.society_id, ss.name, ss."registrationNo", ss."societyType",
      ss.district, ss.state, ss.plan,
      ss.trial_ends_at::date, ss.plan_expires_at::date,
      ss.is_locked, ss.subscription_notes, public._society_joined_at(ss.society_id)   -- 223
    from society_settings ss
    order by public._society_joined_at(ss.society_id) desc nulls last;
end;
$function$;
revoke execute on function public.admin_owner_board() from public, anon;
grant execute on function public.admin_owner_board() to authenticated;
revoke execute on function public.get_all_societies() from public, anon;
grant execute on function public.get_all_societies() to authenticated;

insert into public.app_migrations (version, name) values ('223', 'society_joined_at')
  on conflict (version) do nothing;

commit;

-- VERIFY (read-only): expect without_date = 0, on_one_moment = 0, migration = 1.
select
  (select count(*) from public.society_settings s where public._society_joined_at(s.society_id) is null) as without_date,
  (select count(*) from (select 1 from public.society_settings s group by public._society_joined_at(s.society_id) having count(*) > 1) x) as on_one_moment,
  (select count(*) from public.app_migrations where version = '223') as migration;
