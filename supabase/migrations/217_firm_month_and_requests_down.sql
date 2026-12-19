-- 217 down: the summary goes back to 216's. The checklist ticks, the questions and their answers are DELETED: copy firm_requests
-- first if they matter. Photos added to an answer stay as voucher_attachments rows ("voucherId" like 'freq-%').
begin;
create or replace function public.firm_society_overview()
returns jsonb language plpgsql stable security definer
set search_path = '' as $fn$
declare
  u       public.firm_users := public._firm_user();
  -- the first moment of this month and of the five before it, newest first (IST, as vouchers."createdAt" keeps time: UTC)
  m       timestamp[] := array(select (((date_trunc('month', now() at time zone 'Asia/Kolkata') - make_interval(months => i)) at time zone 'Asia/Kolkata') at time zone 'UTC') from generate_series(0, 5) i order by i);
  v_month timestamp := m[1];
  v_today text := (now() at time zone 'Asia/Kolkata')::date::text;
begin
  return jsonb_build_object('societies', coalesce((
    select jsonb_agg(jsonb_build_object(
             'societyId', l.society_id, 'name', s.name, 'kind', l.kind, 'role', public._firm_link_role(l.kind, l.setup_until, l.society_id),
             'lastEntry', (v.last_at at time zone 'UTC' at time zone 'Asia/Kolkata')::date, 'monthEntries', v.month_n, 'pending', v.pending_n, 'objections', o.n,
             'plan', b.plan, 'planStatus', b.status, 'planEnd', b.period_end,
             -- 216: what the due dates depend on (yes / no only), the marks already made, six months of entry work
             'linkedOn', (l.approved_at at time zone 'Asia/Kolkata')::date,
             'state', coalesce(nullif(btrim(t.state), ''), nullif(btrim(s.state), '')), 'tan', coalesce(btrim(t.tan), '') <> '', 'gstin', coalesce(btrim(t.gstin), '') <> '',
             'employees', exists (select 1 from public.employees e where e.society_id::text = l.society_id::text and e.status = 'active' and not coalesce(e."isDeleted", false)),
             'months', v.months, 'filed', d.marks)
             order by v.last_at nulls first, s.name)
      from public.firm_society_links l
      join public.societies s on s.id = l.society_id
      left join public.subscriptions b on b.society_id = l.society_id::text
      cross join lateral (
        select max(x."createdAt") last_at, count(*) filter (where x."createdAt" >= v_month) month_n, count(*) filter (where x."approvalStatus" = 'pending') pending_n,
               jsonb_build_array(count(*) filter (where x."createdAt" >= m[6] and x."createdAt" < m[5]), count(*) filter (where x."createdAt" >= m[5] and x."createdAt" < m[4]),
                                 count(*) filter (where x."createdAt" >= m[4] and x."createdAt" < m[3]), count(*) filter (where x."createdAt" >= m[3] and x."createdAt" < m[2]),
                                 count(*) filter (where x."createdAt" >= m[2] and x."createdAt" < m[1]), count(*) filter (where x."createdAt" >= m[1])) months
          from public.vouchers x
         where x.society_id = l.society_id::text and x."isDeleted" is not true and x."approvalStatus" is distinct from 'rejected') v
      left join lateral (select x.state, x.tan, x.gstin from public.society_settings x where x.society_id::text = l.society_id::text limit 1) t on true
      cross join lateral (
        select coalesce(jsonb_agg(jsonb_build_object('item', c."itemId", 'by', c."filedBy", 'on', c."filedAt", 'undo', starts_with(c.id, 'firm:' || u.id || ':') and c."filedAt" = v_today)), '[]'::jsonb) marks
          from public.compliance_filings c where c.society_id = l.society_id::text and c."itemId" is not null) d
      cross join lateral (
        select count(*) n from public.audit_objections a
         where a.society_id = l.society_id::text and a."isDeleted" is not true and a.status is distinct from 'rectified') o
     where l.firm_id = u.firm_id and l.status = 'active'
       and (u.role = 'owner' or exists (select 1 from public.firm_staff_access a where a.firm_user_id = u.id and a.link_id = l.id))), '[]'::jsonb));
end;
$fn$;

drop function if exists public.firm_month_view(uuid, text);
drop function if exists public.firm_month_tick(uuid, text, text, boolean);
drop function if exists public.firm_request_list(uuid);
drop function if exists public.firm_request_add(uuid, text);
drop function if exists public.firm_request_close(uuid, uuid);
drop function if exists public.society_request_list();
drop function if exists public.society_request_answer(uuid, text);
drop function if exists public._firm_user_link(public.firm_users, uuid);
drop table if exists public.firm_requests;
drop table if exists public.firm_month_marks;
-- not valid: lines written by 217 stay in the record; only new ones are checked
alter table public.firm_log drop constraint if exists firm_log_action_check;
alter table public.firm_log add constraint firm_log_action_check check (action in ('invite', 'invite_cancel', 'joined', 'on', 'off', 'access_on', 'access_off', 'reset_2fa', 'filed', 'filed_undo')) not valid;
notify pgrst, 'reload schema';
delete from public.app_migrations where version = '217';
commit;
