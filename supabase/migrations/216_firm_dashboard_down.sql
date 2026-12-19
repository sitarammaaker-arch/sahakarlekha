-- 216 down: the summary goes back to 214's. Marks already set stay: they are the society's record. firm_log keeps its lines.
begin;
drop function if exists public.firm_mark_filed(uuid, text, boolean);
-- not valid: lines written by 216 stay in the record; only new ones are checked
alter table public.firm_log drop constraint if exists firm_log_action_check;
alter table public.firm_log add constraint firm_log_action_check check (action in ('invite', 'invite_cancel', 'joined', 'on', 'off', 'access_on', 'access_off', 'reset_2fa')) not valid;

create or replace function public.firm_society_overview()
returns jsonb language plpgsql stable security definer
set search_path = '' as $fn$
declare
  u       public.firm_users := public._firm_user();
  v_month timestamp := (date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata') at time zone 'UTC';
begin
  return jsonb_build_object('societies', coalesce((
    select jsonb_agg(jsonb_build_object(
             'societyId', l.society_id, 'name', s.name, 'kind', l.kind, 'role', public._firm_link_role(l.kind, l.setup_until, l.society_id),
             'lastEntry', (v.last_at at time zone 'UTC' at time zone 'Asia/Kolkata')::date, 'monthEntries', v.month_n, 'pending', v.pending_n, 'objections', o.n,
             'plan', b.plan, 'planStatus', b.status, 'planEnd', b.period_end)
             order by v.last_at nulls first, s.name)
      from public.firm_society_links l
      join public.societies s on s.id = l.society_id
      left join public.subscriptions b on b.society_id = l.society_id::text
      cross join lateral (
        select max(x."createdAt") last_at, count(*) filter (where x."createdAt" >= v_month) month_n, count(*) filter (where x."approvalStatus" = 'pending') pending_n
          from public.vouchers x
         where x.society_id = l.society_id::text and x."isDeleted" is not true and x."approvalStatus" is distinct from 'rejected') v
      cross join lateral (
        select count(*) n from public.audit_objections a
         where a.society_id = l.society_id::text and a."isDeleted" is not true and a.status is distinct from 'rectified') o
     where l.firm_id = u.firm_id and l.status = 'active'
       and (u.role = 'owner' or exists (select 1 from public.firm_staff_access a where a.firm_user_id = u.id and a.link_id = l.id))), '[]'::jsonb));
end;
$fn$;

notify pgrst, 'reload schema';
delete from public.app_migrations where version = '216';
commit;
