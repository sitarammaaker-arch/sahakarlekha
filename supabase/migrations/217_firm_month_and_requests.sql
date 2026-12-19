-- 217 · The firm's month-closing checklist, and asking the society for an answer or a paper (founder 2026-12-19).
--
-- CHECKLIST. firm_month_view() works out three things itself for one society and one month: vouchers still waiting for
--   approval, whether the trial balance tallies, and which bank accounts have a saved reconciliation up to the month's end.
--   The trial balance difference uses the screen's own rule (lib/reports/trialBalance.ts, RULE 2): openings of ledgers +
--   Dr − Cr of every counted voucher up to that day. It returns a difference, never a balance.
--   Three things only a person can know (bills entered, cash counted, figures looked at) are ticked by the firm and kept in
--   firm_month_marks. Nothing here locks a month or changes the books.
-- ASKING. firm_requests: one line from the firm, one answer from the society. The society may add photos: they are ordinary
--   voucher_attachments rows with "voucherId" = 'freq-<request id>', so the bucket, the policies, the storage limit and
--   the backup of 207/208 cover them. A firm sees the files only with the society open, as with every file (211).
--
-- Both tables are closed to every API role; all access is through the functions below. They hang on the LINK: a firm that is
-- removed loses them, and one that is linked again starts empty.
--
-- Down: 217_firm_month_and_requests_down.sql. Safe to run twice.
begin;
set local lock_timeout = '5s';

create table if not exists public.firm_month_marks (
  link_id    uuid not null references public.firm_society_links(id) on delete cascade,
  month      text not null check (month ~ '^20[0-9]{2}-(0[1-9]|1[0-2])$'),
  item       text not null check (item in ('bills', 'cash', 'review', 'done')),
  by_name    text not null,
  by_email   text not null,
  at         timestamptz not null default now(),
  primary key (link_id, month, item)
);

create table if not exists public.firm_requests (
  id          uuid primary key default gen_random_uuid(),
  link_id     uuid not null references public.firm_society_links(id) on delete cascade,
  society_id  uuid not null references public.societies(id) on delete cascade,
  body        text not null check (length(body) between 3 and 500),
  asked_by    text not null,
  asked_email text not null,
  asked_at    timestamptz not null default now(),
  status      text not null default 'open' check (status in ('open', 'answered', 'closed')),
  answer      text check (length(answer) <= 1000),
  answered_by text,
  answered_at timestamptz,
  closed_by   text,
  closed_at   timestamptz
);
create index if not exists idx_firm_requests_society on public.firm_requests (society_id, status);
create index if not exists idx_firm_requests_link on public.firm_requests (link_id, status);
select public._firm_guard_table('firm_requests');

do $$
declare t text;
begin
  foreach t in array array['firm_month_marks', 'firm_requests'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated, service_role', t);
    execute format('grant select on table public.%I to service_role', t);
  end loop;
end $$;

alter table public.firm_log drop constraint if exists firm_log_action_check;
alter table public.firm_log add constraint firm_log_action_check check (action in ('invite', 'invite_cancel', 'joined', 'on', 'off', 'access_on', 'access_off', 'reset_2fa', 'filed', 'filed_undo', 'month_tick', 'month_untick', 'asked', 'ask_closed'));

-- The live link through which this firm user may work in this society, or nothing. Locked, so that a removal waits.
create or replace function public._firm_user_link(p_user public.firm_users, p_society_id uuid)
returns public.firm_society_links language sql volatile security definer
set search_path = '' as $fn$
  select l from public.firm_society_links l
   where l.firm_id = p_user.firm_id and l.society_id = p_society_id and l.status = 'active'
     and (p_user.role = 'owner' or exists (select 1 from public.firm_staff_access a where a.firm_user_id = p_user.id and a.link_id = l.id))
   for share of l;
$fn$;
revoke execute on function public._firm_user_link(public.firm_users, uuid) from public, anon, authenticated, service_role;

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
             'months', v.months, 'filed', d.marks,
             -- 217: what the firm asked the society for, and the last month the firm finished
             'asked', w.asked, 'answered', w.answered, 'doneMonth', (select max(k.month) from public.firm_month_marks k where k.link_id = l.id and k.item = 'done'))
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
        select count(*) filter (where x.status = 'open') asked, count(*) filter (where x.status = 'answered') answered from public.firm_requests x where x.link_id = l.id) w
      cross join lateral (
        select count(*) n from public.audit_objections a
         where a.society_id = l.society_id::text and a."isDeleted" is not true and a.status is distinct from 'rectified') o
     where l.firm_id = u.firm_id and l.status = 'active'
       and (u.role = 'owner' or exists (select 1 from public.firm_staff_access a where a.firm_user_id = u.id and a.link_id = l.id))), '[]'::jsonb));
end;
$fn$;
revoke execute on function public.firm_society_overview() from public, anon, service_role;
grant execute on function public.firm_society_overview() to authenticated;

-- ── the month ────────────────────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.firm_month_view(p_society_id uuid, p_month text)
returns jsonb language plpgsql volatile security definer
set search_path = '' as $fn$
declare
  u       public.firm_users := public._firm_user();
  l       public.firm_society_links;
  v_this  text := to_char(now() at time zone 'Asia/Kolkata', 'YYYY-MM');
  v_end   text;
  s       text := p_society_id::text;
  v_pend  bigint;
  v_open  numeric;
  v_legs  numeric;
  v_banks jsonb;
begin
  if coalesce(p_month, '') !~ '^20[0-9]{2}-(0[1-9]|1[0-2])$' or p_month > v_this then return jsonb_build_object('ok', false, 'error', 'bad_request'); end if;
  l := public._firm_user_link(u, p_society_id);
  if l.id is null then return jsonb_build_object('ok', false, 'error', 'society_gone'); end if;
  v_end := (to_date(p_month || '-01', 'YYYY-MM-DD') + interval '1 month' - interval '1 day')::date::text;

  select count(*) into v_pend from public.vouchers v
   where v.society_id = s and v."isDeleted" is not true and v."approvalStatus" = 'pending' and v.date <= v_end;

  select coalesce(sum(case when a."openingBalanceType" = 'debit' then 1 when a."openingBalanceType" = 'credit' then -1 else 0 end * round(coalesce(a."openingBalance", 0), 2)), 0)
    into v_open from public.accounts a where a.society_id = s and a."isGroup" is not true;
  -- a voucher without lines is one Dr and one Cr of the same amount, unless one side is missing
  select coalesce(sum(case when jsonb_typeof(v.lines) = 'array' and jsonb_array_length(v.lines) > 0
      then (select coalesce(sum(case when x ->> 'type' = 'Dr' then 1 else -1 end * round(coalesce(nullif(x ->> 'amount', '')::numeric, 0), 2)), 0) from jsonb_array_elements(v.lines) x)
      else (case when coalesce(v."debitAccountId", '') <> '' and v.amount > 0 then round(v.amount, 2) else 0 end) - (case when coalesce(v."creditAccountId", '') <> '' and v.amount > 0 then round(v.amount, 2) else 0 end) end), 0)
    into v_legs from public.vouchers v
   where v.society_id = s and v."isDeleted" is not true and coalesce(v."approvalStatus", '') not in ('pending', 'rejected') and v.date <= v_end;

  -- Bank accounts as the app knows them (3302 and the ledgers under it), only those that were ever used.
  select coalesce(jsonb_agg(jsonb_build_object('name', b.name, 'ok', b.upto is not null) order by b.name), '[]'::jsonb) into v_banks from (
    select a.name, (select max(r."asOfDate") from public.bank_reconciliations r
                     where r.society_id = s and r."bankAccountId" = a.id and r."isReconciled" and r."isDeleted" is not true and r."asOfDate" >= v_end) upto
      from public.accounts a
     where a.society_id = s and a."isGroup" is not true and (a.id = '3302' or a."parentId" = '3302')
       and (coalesce(a."openingBalance", 0) <> 0 or exists (select 1 from public.vouchers v where v.society_id = s and v."isDeleted" is not true and v.date <= v_end
              and (v."debitAccountId" = a.id or v."creditAccountId" = a.id or v.lines @> jsonb_build_array(jsonb_build_object('accountId', a.id)))))) b;

  return jsonb_build_object('ok', true, 'month', p_month, 'pending', v_pend, 'difference', abs(round(v_open + v_legs, 2)), 'banks', v_banks,
    'marks', coalesce((select jsonb_agg(jsonb_build_object('item', k.item, 'by', k.by_name, 'at', k.at)) from public.firm_month_marks k where k.link_id = l.id and k.month = p_month), '[]'::jsonb));
end;
$fn$;

create or replace function public.firm_month_tick(p_society_id uuid, p_month text, p_item text, p_on boolean)
returns jsonb language plpgsql volatile security definer
set search_path = '' as $fn$
declare
  u public.firm_users := public._firm_user();
  l public.firm_society_links;
begin
  if p_on is null or coalesce(p_item, '') not in ('bills', 'cash', 'review', 'done') or coalesce(p_month, '') !~ '^20[0-9]{2}-(0[1-9]|1[0-2])$'
     or p_month > to_char(now() at time zone 'Asia/Kolkata', 'YYYY-MM') then return jsonb_build_object('ok', false, 'error', 'bad_request'); end if;
  l := public._firm_user_link(u, p_society_id);
  if l.id is null then return jsonb_build_object('ok', false, 'error', 'society_gone'); end if;
  if public._firm_link_role(l.kind, l.setup_until, l.society_id) <> 'accountant' then return jsonb_build_object('ok', false, 'error', 'mark_not_writer'); end if;
  if p_on then
    if p_item = 'done' and (select count(*) from public.firm_month_marks k where k.link_id = l.id and k.month = p_month and k.item <> 'done') < 3 then
      return jsonb_build_object('ok', false, 'error', 'month_not_ready');
    end if;
    insert into public.firm_month_marks (link_id, month, item, by_name, by_email) values (l.id, p_month, p_item, u.name, u.email) on conflict do nothing;
  else   -- the firm's own working note, not a record of the society. A month with an open point is not finished.
    delete from public.firm_month_marks k where k.link_id = l.id and k.month = p_month and k.item in (p_item, 'done');
  end if;
  perform public._firm_note(u, case when p_on then 'month_tick' else 'month_untick' end, p_society_id::text, p_month || ' ' || p_item);
  return jsonb_build_object('ok', true);
end;
$fn$;

-- ── asking: the firm's side ──────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.firm_request_list(p_society_id uuid)
returns jsonb language plpgsql volatile security definer
set search_path = '' as $fn$
declare
  u public.firm_users := public._firm_user();
  l public.firm_society_links := public._firm_user_link(u, p_society_id);
begin
  if l.id is null then return jsonb_build_object('ok', false, 'error', 'society_gone'); end if;
  return jsonb_build_object('ok', true, 'requests', coalesce((
    select jsonb_agg(jsonb_build_object('id', x.id, 'body', x.body, 'askedBy', x.asked_by, 'askedAt', x.asked_at, 'status', x.status, 'answer', x.answer,
             'answeredBy', x.answered_by, 'answeredAt', x.answered_at,
             'files', (select count(*) from public.voucher_attachments a where a.society_id = x.society_id::text and a."voucherId" = 'freq-' || x.id and not a."isDeleted")) order by x.asked_at desc)
      from (select * from public.firm_requests q where q.link_id = l.id order by q.asked_at desc limit 100) x), '[]'::jsonb));
end;
$fn$;

create or replace function public.firm_request_add(p_society_id uuid, p_body text)
returns jsonb language plpgsql volatile security definer
set search_path = '' as $fn$
declare
  u public.firm_users := public._firm_user();
  l public.firm_society_links := public._firm_user_link(u, p_society_id);
  v_body text := btrim(regexp_replace(coalesce(p_body, ''), '[[:space:]]+', ' ', 'g'));
  v_id uuid;
begin
  if l.id is null then return jsonb_build_object('ok', false, 'error', 'society_gone'); end if;
  -- no links: the society should never have to wonder whether to press one
  if length(v_body) not between 3 and 500 or v_body ~* '(://|www\.|[[:cntrl:]<>])' then return jsonb_build_object('ok', false, 'error', 'request_text'); end if;
  if not exists (select 1 from public.society_users x where x.society_id = p_society_id and x.is_active) then return jsonb_build_object('ok', false, 'error', 'request_nobody'); end if;
  perform pg_advisory_xact_lock(hashtextextended('freq:' || l.id, 0));
  if (select count(*) from public.firm_requests x where x.link_id = l.id and x.status <> 'closed') >= 30 then return jsonb_build_object('ok', false, 'error', 'request_limit'); end if;
  insert into public.firm_requests (link_id, society_id, body, asked_by, asked_email) values (l.id, p_society_id, v_body, u.name, u.email) returning id into v_id;
  perform public._firm_note(u, 'asked', p_society_id::text, v_id::text);
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$fn$;

-- "Received", or taken back before an answer came. The line and its answer stay.
create or replace function public.firm_request_close(p_society_id uuid, p_id uuid)
returns jsonb language plpgsql volatile security definer
set search_path = '' as $fn$
declare
  u public.firm_users := public._firm_user();
  l public.firm_society_links := public._firm_user_link(u, p_society_id);
begin
  if l.id is null then return jsonb_build_object('ok', false, 'error', 'society_gone'); end if;
  update public.firm_requests x set status = 'closed', closed_by = u.name, closed_at = now() where x.id = p_id and x.link_id = l.id and x.status <> 'closed';
  if not found then return jsonb_build_object('ok', false, 'error', 'request_gone'); end if;
  perform public._firm_note(u, 'ask_closed', p_society_id::text, p_id::text);
  return jsonb_build_object('ok', true);
end;
$fn$;

-- ── asking: the society's side ───────────────────────────────────────────────────────────────────────────────────────
-- For anyone of the society, and for a firm that has it open (its own lines only). No society id is taken from outside.
create or replace function public.society_request_list()
returns jsonb language plpgsql stable security definer
set search_path = '' as $fn$
declare
  v_sid  text := public.get_current_society_id();
  v_firm uuid;
begin
  if v_sid is null then return jsonb_build_object('ok', false, 'error', 'request_not_yours'); end if;
  if public.jwt_is_firm() then select x.firm_id into v_firm from public.firm_users x where x.email = lower(auth.jwt() ->> 'email'); end if;
  return jsonb_build_object('ok', true, 'canAnswer', not public.jwt_is_firm() and public.jwt_can_write(), 'requests', coalesce((
    select jsonb_agg(jsonb_build_object('id', x.id, 'firm', x.firm, 'body', x.body, 'askedBy', x.asked_by, 'askedAt', x.asked_at, 'status', x.status,
             'answer', x.answer, 'answeredBy', x.answered_by, 'answeredAt', x.answered_at) order by x.status = 'closed', x.status = 'answered', x.asked_at desc)
      from (select q.*, f.name firm from public.firm_requests q
              join public.firm_society_links l on l.id = q.link_id and l.status = 'active' join public.firms f on f.id = l.firm_id
             where q.society_id::text = v_sid and (not public.jwt_is_firm() or l.firm_id = v_firm)
             order by q.status = 'closed', q.asked_at desc limit 100) x), '[]'::jsonb));
end;
$fn$;

create or replace function public.society_request_answer(p_id uuid, p_answer text)
returns jsonb language plpgsql volatile security definer
set search_path = '' as $fn$
declare
  v_sid  text := public.get_current_society_id();
  v_text text := btrim(coalesce(p_answer, ''));
  v_name text;
begin
  if public.jwt_is_firm() or v_sid is null or not public.jwt_can_write() then return jsonb_build_object('ok', false, 'error', 'request_not_yours'); end if;
  select x.name into v_name from public.society_users x where x.society_id::text = v_sid and lower(x.email) = lower(auth.jwt() ->> 'email') and x.is_active limit 1;
  if length(v_text) > 1000 then return jsonb_build_object('ok', false, 'error', 'answer_long'); end if;
  if v_text = '' and not exists (select 1 from public.voucher_attachments a where a.society_id = v_sid and a."voucherId" = 'freq-' || p_id and not a."isDeleted") then
    return jsonb_build_object('ok', false, 'error', 'answer_empty');
  end if;
  update public.firm_requests q set status = 'answered', answer = nullif(v_text, ''), answered_by = coalesce(v_name, 'समिति'), answered_at = now()
   where q.id = p_id and q.society_id::text = v_sid and q.status <> 'closed'
     and exists (select 1 from public.firm_society_links l where l.id = q.link_id and l.status = 'active');
  if not found then return jsonb_build_object('ok', false, 'error', 'request_gone'); end if;
  return jsonb_build_object('ok', true);
end;
$fn$;

revoke execute on function public.firm_month_view(uuid, text) from public, anon, service_role;
revoke execute on function public.firm_month_tick(uuid, text, text, boolean) from public, anon, service_role;
revoke execute on function public.firm_request_list(uuid) from public, anon, service_role;
revoke execute on function public.firm_request_add(uuid, text) from public, anon, service_role;
revoke execute on function public.firm_request_close(uuid, uuid) from public, anon, service_role;
revoke execute on function public.society_request_list() from public, anon, service_role;
revoke execute on function public.society_request_answer(uuid, text) from public, anon, service_role;
grant execute on function public.firm_month_view(uuid, text), public.firm_month_tick(uuid, text, text, boolean), public.firm_request_list(uuid), public.firm_request_add(uuid, text),
  public.firm_request_close(uuid, uuid), public.society_request_list(), public.society_request_answer(uuid, text) to authenticated;

notify pgrst, 'reload schema';

insert into public.app_migrations (version, name) values ('217', 'firm_month_and_requests') on conflict (version) do nothing;
commit;

-- VERIFY (expect: 2 | 7 | 0 | true | 1):
select (select count(*) from pg_tables where schemaname = 'public' and tablename in ('firm_month_marks', 'firm_requests')) as new_tables,
       (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('firm_month_view', 'firm_month_tick', 'firm_request_list', 'firm_request_add', 'firm_request_close', 'society_request_list', 'society_request_answer')) as new_functions,
       (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'firm\_month\_%' or p.proname like '%\_request\_%') and has_function_privilege('anon', p.oid, 'execute') and p.prosecdef) as anon_can_call,
       (select prosrc like '%doneMonth%' from pg_proc where oid = 'public.firm_society_overview()'::regprocedure) as overview_new,
       (select count(*) from public.app_migrations where version = '217') as migration;
