-- 216 · The firm's dashboard: due dates of every linked society, and the "filed" mark set from there (founder 2026-12-19).
--
-- 1. firm_society_overview() (214) also says, for each society: whether it has a TAN, a GSTIN and active employees (yes or no,
--    never the number itself), its state, the day the firm was linked, which due dates are marked filed, and how many
--    vouchers were entered in each of the last six months. The due dates themselves are worked out in the browser by
--    the society's own calendar engine (src/lib/complianceCalendar.ts), so both screens show the same dates (RULE 2).
--    Still no amount, no narration and no name of a member.
-- 2. firm_mark_filed() sets the society's own mark (compliance_filings) without opening the society. Only a firm that writes
--    the books, only for a society this login may open, not while the year is audit-locked (RULE 6).
--    A firm deletes nothing (211). The one thing it can take back is its OWN mark, by the same login, on the same day:
--    a wrong press would otherwise stop the society's reminder mails. Both are written to firm_log.
--
-- Down: 216_firm_dashboard_down.sql. Safe to run twice.
begin;
set local lock_timeout = '5s';

alter table public.firm_log drop constraint if exists firm_log_action_check;
alter table public.firm_log add constraint firm_log_action_check check (action in ('invite', 'invite_cancel', 'joined', 'on', 'off', 'access_on', 'access_off', 'reset_2fa', 'filed', 'filed_undo'));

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

-- as 214 left it, restated so this file stands on its own
revoke execute on function public.firm_society_overview() from public, anon, service_role;
grant execute on function public.firm_society_overview() to authenticated;

create or replace function public.firm_mark_filed(p_society_id uuid, p_item_id text, p_on boolean)
returns jsonb language plpgsql volatile security definer
set search_path = '' as $fn$
declare
  u       public.firm_users := public._firm_user();
  v_role  text;
  v_today text := (now() at time zone 'Asia/Kolkata')::date::text;
  v_n     integer;
begin
  -- the calendar's own ids: gstr3b-2026-11, 24q-q3-2026, audit-2026
  if p_society_id is null or p_on is null or coalesce(p_item_id, '') !~ '^((pf|esi|tds|gstr1|gstr3b)-20[0-9]{2}-(0[1-9]|1[0-2])|24q-q[1-4]-20[0-9]{2}|(itr|audit)-20[0-9]{2})$' then
    return jsonb_build_object('ok', false, 'error', 'bad_request');
  end if;
  select public._firm_link_role(l.kind, l.setup_until, l.society_id) into v_role
    from public.firm_society_links l
   where l.firm_id = u.firm_id and l.society_id = p_society_id and l.status = 'active'
     and (u.role = 'owner' or exists (select 1 from public.firm_staff_access a where a.firm_user_id = u.id and a.link_id = l.id))
     for share of l;
  if v_role is null then return jsonb_build_object('ok', false, 'error', 'society_gone'); end if;
  if v_role <> 'accountant' then return jsonb_build_object('ok', false, 'error', 'mark_not_writer'); end if;
  if exists (select 1 from public.society_settings t where t.society_id::text = p_society_id::text and t."fyLocked") then
    return jsonb_build_object('ok', false, 'error', 'fy_locked');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('filed:' || p_society_id || ':' || p_item_id, 0));   -- two presses make one mark

  if p_on then
    if exists (select 1 from public.compliance_filings c where c.society_id = p_society_id::text and c."itemId" = p_item_id) then
      return jsonb_build_object('ok', true, 'already', true);
    end if;
    insert into public.compliance_filings (id, society_id, "itemId", "filedAt", "filedBy")
    select 'firm:' || u.id || ':' || gen_random_uuid(), p_society_id::text, p_item_id, v_today, u.name || ' (' || f.name || ')' from public.firms f where f.id = u.firm_id;
  else
    delete from public.compliance_filings c
     where c.society_id = p_society_id::text and c."itemId" = p_item_id and starts_with(c.id, 'firm:' || u.id || ':') and c."filedAt" = v_today;
    get diagnostics v_n = row_count;
    if v_n = 0 then return jsonb_build_object('ok', false, 'error', 'mark_not_yours'); end if;
  end if;
  perform public._firm_note(u, case when p_on then 'filed' else 'filed_undo' end, p_society_id::text, p_item_id);
  return jsonb_build_object('ok', true);
end;
$fn$;
revoke execute on function public.firm_mark_filed(uuid, text, boolean) from public, anon, service_role;
grant execute on function public.firm_mark_filed(uuid, text, boolean) to authenticated;

notify pgrst, 'reload schema';

insert into public.app_migrations (version, name) values ('216', 'firm_dashboard') on conflict (version) do nothing;
commit;

-- VERIFY (expect: true | true | false | 1):
select (select prosrc like '%linkedOn%' from pg_proc where oid = 'public.firm_society_overview()'::regprocedure) as overview_new,
       has_function_privilege('authenticated', 'public.firm_mark_filed(uuid, text, boolean)', 'execute') as firm_can_call,
       has_function_privilege('anon', 'public.firm_mark_filed(uuid, text, boolean)', 'execute') as anon_can_call,
       (select count(*) from public.app_migrations where version = '216') as migration;
