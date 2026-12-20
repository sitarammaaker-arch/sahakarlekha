-- 222 · The platform owner's business page: /super-admin (founder 2026-12-20).
--
-- 1. admin_owner_board()  one read for the whole page: every society with its plan, entries by month, last entry, contact and the last
--    call made to it; enquiries and invoiced income by month; money waiting; whether the last online order was a Razorpay TEST
--    order. Counts and dates only: no voucher amount, no member, nothing of a society's books. The page does the arithmetic
--    (src/lib/owner/board.ts), so a demo society can be left out of every figure.
-- 2. admin_owner_counts() the three small numbers beside the menu.
-- 3. owner_society_marks  "this is a demo / practice society": out of every figure. Decided by the platform owner, not guessed.
-- 4. owner_followups      "I spoke to them": what came of it, and when to call again. One line per call, never changed.
--
-- Every function asks is_platform_admin() first (which also wants the admin's 2FA). Both tables are closed to every login.
-- Down: 222_owner_panel_down.sql. Safe to run twice.
begin;
set local lock_timeout = '5s';

create table if not exists public.owner_society_marks (
  society_id text primary key,
  is_demo    boolean not null,
  at         timestamptz not null default now(),
  by_email   text not null
);
alter table public.owner_society_marks enable row level security;
revoke all on table public.owner_society_marks from public, anon, authenticated, service_role;
grant select on table public.owner_society_marks to service_role;

create table if not exists public.owner_followups (
  id         uuid primary key default gen_random_uuid(),
  society_id text not null,
  at         timestamptz not null default now(),
  by_email   text not null,
  reason     text not null check (reason ~ '^[a-z_]{2,20}$'),
  result     text not null check (result in ('started', 'later', 'no_answer', 'not_interested')),
  note       text check (length(note) <= 300),
  next_on    date not null
);
create index if not exists owner_followups_society_idx on public.owner_followups (society_id, at desc);
alter table public.owner_followups enable row level security;
revoke all on table public.owner_followups from public, anon, authenticated, service_role;
grant select on table public.owner_followups to service_role;
-- No login can reach these tables; the firm delete guard (211) is there like on every table that names a society.
select public._firm_guard_table('owner_society_marks');
select public._firm_guard_table('owner_followups');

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
          -- societies.created_at (UTC without a zone) is the day of joining; the settings row has it only for a few
          'joined', coalesce(((o.created_at at time zone 'UTC') at time zone 'Asia/Kolkata')::date, (s.created_at at time zone 'Asia/Kolkata')::date),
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
        ) order by o.created_at desc nulls last, s.society_id)
        from public.society_settings s left join public.societies o on o.id::text = s.society_id left join va on va.society_id = s.society_id left join public.subscriptions b on b.society_id = s.society_id), '[]'::jsonb),
      'leads', coalesce((select jsonb_agg(d order by d) from (select (l.created_at at time zone 'Asia/Kolkata')::date as d from public.leads l) x where x.d >= v_from), '[]'::jsonb),
      'income', coalesce((select jsonb_agg(jsonb_build_object('on', i.invoice_date, 'paise', i.taxable_paise, 'society', i.society_id) order by i.invoice_date) from public.invoices i
                           where i.invoice_date >= least(v_from, make_date(extract(year from v_today)::int - case when extract(month from v_today) < 4 then 1 else 0 end, 4, 1))), '[]'::jsonb),
      'partnerDuePaise', coalesce((select sum(c.commission_paise) from public.partner_commissions c where c.status = 'pending' and c.payout_id is null), 0),
      'lastOrderTest', (select o.is_test from public.orders o where o.is_test is not null order by o.created_at desc limit 1),
      'lastOrderOn', (select (max(o.created_at) at time zone 'Asia/Kolkata')::date from public.orders o where o.is_test is not null)));
end;
$fn$;
revoke execute on function public.admin_owner_board() from public, anon;
grant execute on function public.admin_owner_board() to authenticated;

create or replace function public.admin_owner_counts()
returns jsonb language plpgsql stable security definer
set search_path = '' as $fn$
begin
  if not public.is_platform_admin() then raise exception 'not_platform_admin' using errcode = '42501'; end if;
  return jsonb_build_object('ok', true,
    'firms', (select count(*) from public.firm_applications a where a.status = 'new'),
    'invoices', (select count(*) from public.orders o where o.status = 'paid' and o.is_test is distinct from true and not exists (select 1 from public.invoices i where i.order_id = o.id)),
    'feedback', (select count(*) from public.feedback f where f.status = 'new'));
end;
$fn$;
revoke execute on function public.admin_owner_counts() from public, anon;
grant execute on function public.admin_owner_counts() to authenticated;

create or replace function public.admin_owner_demo(p_society_id text, p_on boolean)
returns jsonb language plpgsql volatile security definer
set search_path = '' as $fn$
begin
  if not public.is_platform_admin() then raise exception 'not_platform_admin' using errcode = '42501'; end if;
  if p_on is null or not exists (select 1 from public.society_settings s where s.society_id = p_society_id) then return jsonb_build_object('ok', false, 'error', 'owner_society_gone'); end if;
  insert into public.owner_society_marks as m (society_id, is_demo, by_email) values (p_society_id, p_on, lower(auth.jwt() ->> 'email'))
    on conflict (society_id) do update set is_demo = excluded.is_demo, at = now(), by_email = excluded.by_email;
  return jsonb_build_object('ok', true);
end;
$fn$;
revoke execute on function public.admin_owner_demo(text, boolean) from public, anon;
grant execute on function public.admin_owner_demo(text, boolean) to authenticated;

create or replace function public.admin_owner_called(p_society_id text, p_reason text, p_result text, p_note text default null)
returns jsonb language plpgsql volatile security definer
set search_path = '' as $fn$
declare v_note text := nullif(btrim(coalesce(p_note, '')), ''); v_today date := (now() at time zone 'Asia/Kolkata')::date; v_next date;
begin
  if not public.is_platform_admin() then raise exception 'not_platform_admin' using errcode = '42501'; end if;
  if not exists (select 1 from public.society_settings s where s.society_id = p_society_id) then return jsonb_build_object('ok', false, 'error', 'owner_society_gone'); end if;
  if coalesce(p_reason, '') !~ '^[a-z_]{2,20}$' or length(coalesce(v_note, '')) > 300 then return jsonb_build_object('ok', false, 'error', 'bad_request'); end if;
  -- When the society may come back on the list.
  v_next := v_today + case p_result when 'no_answer' then 1 when 'later' then 7 when 'started' then 14 when 'not_interested' then 180 end;
  if v_next is null then return jsonb_build_object('ok', false, 'error', 'bad_request'); end if;
  insert into public.owner_followups (society_id, by_email, reason, result, note, next_on) values (p_society_id, lower(auth.jwt() ->> 'email'), p_reason, p_result, v_note, v_next);
  return jsonb_build_object('ok', true, 'nextOn', v_next);
end;
$fn$;
revoke execute on function public.admin_owner_called(text, text, text, text) from public, anon;
grant execute on function public.admin_owner_called(text, text, text, text) to authenticated;

insert into public.app_migrations (version, name) values ('222', 'owner_panel')
  on conflict (version) do nothing;

commit;

-- VERIFY (read-only): expect functions = 4, tables = 2, open_to_visitors = 0, migration = 1.
select
  (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('admin_owner_board', 'admin_owner_counts', 'admin_owner_demo', 'admin_owner_called')) as functions,
  (select count(*) from pg_class where relnamespace = 'public'::regnamespace and relname in ('owner_society_marks', 'owner_followups') and relrowsecurity) as tables,
  (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname like 'admin\_owner\_%' and has_function_privilege('anon', oid, 'EXECUTE')) as open_to_visitors,
  (select count(*) from public.app_migrations where version = '222') as migration;
