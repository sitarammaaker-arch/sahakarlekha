-- 219 · A firm asks for its account on the website; the platform admin approves with one press (founder 2026-12-19).
--
-- 1. firm_apply() (public form /firm-apply) only writes a row in firm_applications. It says the same thing whether or not the email
--    is known, so nobody can test addresses with it.
-- 2. admin_firm_decide() makes the firm and sends the owner the link of 214 (firm_staff_invites, now with a role): same page, same
--    token rules, same mail job. The owner sets a password, then 2FA, then accepts the terms (218). No SQL by hand.
-- 3. The panel also stops or starts one firm, and turns the switch for all firms (firm_access_switch, 211) with a reason.
-- 4. PILOT TRIAL. The terms promise 60 free days from the firm's acceptance; a society's trial is 30. While a society on the trial
--    plan has a live link to a firm, its trial never ends before that firm's 60 days do. Held by a trigger on subscriptions, so
--    the reset at the office-bearer's joining (212) and the hourly expiry job (159) keep to it too. Paid plans are not touched.
--
-- anon-exec: firm_apply — the public form; validates, writes one row, returns no data.
-- anon-exec: firm_staff_invite_read — the mailed token is the only key (214).
-- anon-exec: firm_staff_invite_accept — the mailed token is the only key (214).
--
-- Down: 219_firm_applications_down.sql. Safe to run twice.
begin;
set local lock_timeout = '5s';

create table if not exists public.firm_applications (
  id          uuid primary key default gen_random_uuid(),
  at          timestamptz not null default now(),
  firm_name   text not null,
  kind        text not null check (kind in ('accountant', 'ca', 'advocate', 'other')),
  owner_name  text not null,
  email       text not null check (email = lower(btrim(email))),
  phone       text not null,
  place       text not null,
  societies   integer not null check (societies between 0 and 1000),
  status      text not null default 'new' check (status in ('new', 'approved', 'declined')),
  decided_at  timestamptz,
  decided_by  text,
  firm_id     uuid references public.firms(id) on delete set null
);
create unique index if not exists firm_applications_one_open on public.firm_applications (email) where status = 'new';
alter table public.firm_applications enable row level security;
revoke all on table public.firm_applications from public, anon, authenticated, service_role;
grant select on table public.firm_applications to service_role;

alter table public.firm_staff_invites add column if not exists role text not null default 'staff';
alter table public.firm_staff_invites drop constraint if exists firm_staff_invites_role_check;
alter table public.firm_staff_invites add constraint firm_staff_invites_role_check check (role in ('owner', 'staff'));

create or replace function public.firm_apply(p_firm_name text, p_kind text, p_owner_name text, p_email text, p_phone text, p_place text, p_societies integer)
returns jsonb language plpgsql volatile security definer
set search_path = '' as $fn$
declare
  v_firm  text := btrim(coalesce(p_firm_name, '')); v_owner text := btrim(coalesce(p_owner_name, '')); v_place text := btrim(coalesce(p_place, ''));
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_phone text := public._partner_norm_phone(p_phone);
begin
  -- These words are later put in a mail and shown to the admin: no links, no tags, no line breaks.
  if length(v_firm) not between 2 and 150 or length(v_owner) not between 2 and 100 or length(v_place) not between 2 and 100 or (v_firm || v_owner || v_place) ~* '(://|www\.|[[:cntrl:]<>])'
    then return jsonb_build_object('ok', false, 'error', 'apply_names'); end if;
  if coalesce(p_kind, '') not in ('accountant', 'ca', 'advocate', 'other') or p_societies is null or p_societies not between 0 and 1000 then return jsonb_build_object('ok', false, 'error', 'bad_request'); end if;
  if length(v_email) > 200 or v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then return jsonb_build_object('ok', false, 'error', 'apply_email'); end if;
  if v_phone is null then return jsonb_build_object('ok', false, 'error', 'apply_phone'); end if;
  if (select count(*) from public.firm_applications a where a.at > now() - interval '1 hour') >= 60 then return jsonb_build_object('ok', false, 'error', 'apply_busy'); end if;
  insert into public.firm_applications (firm_name, kind, owner_name, email, phone, place, societies) values (v_firm, p_kind, v_owner, v_email, v_phone, v_place, p_societies)
    on conflict (email) where status = 'new' do nothing;
  return jsonb_build_object('ok', true);
end;
$fn$;

create or replace function public.firm_staff_invite_read(p_token text)
returns jsonb language sql stable security definer
set search_path = '' as $fn$
  select jsonb_build_object('firmName', f.name, 'firmKind', f.kind, 'name', i.name, 'email', i.email, 'owner', i.role = 'owner')
    from public._firm_staff_invite_by(p_token) i join public.firms f on f.id = i.firm_id;
$fn$;

create or replace function public.firm_staff_invite_accept(p_token text, p_name text, p_password text)
returns jsonb language plpgsql security definer
set search_path = '' as $fn$
declare i public.firm_staff_invites := public._firm_staff_invite_by(p_token); v_name text := btrim(coalesce(p_name, '')); v_uid uuid := gen_random_uuid();
begin
  if i.id is null then return jsonb_build_object('ok', false, 'error', 'bad_link'); end if;
  if length(v_name) not between 2 and 100 or v_name ~* '(://|[[:cntrl:]<>])' then return jsonb_build_object('ok', false, 'error', 'staff_name'); end if;
  if length(coalesce(p_password, '')) < 6 then return jsonb_build_object('ok', false, 'error', 'password_short'); end if;
  if not public._firm_bearer_email_ok(i.email) then return jsonb_build_object('ok', false, 'error', 'staff_email'); end if;
  delete from public.firm_staff_invites x where x.id = i.id and x.token_hash = i.token_hash;
  if not found then return jsonb_build_object('ok', false, 'error', 'bad_link'); end if;   -- used or replaced a moment ago
  -- The login, as app_register_admin (094) makes it. The link reached this address, so it is confirmed.
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data,
    confirmation_token, recovery_token, email_change, email_change_token_new, email_change_token_current, phone_change, phone_change_token, reauthentication_token)
  values ('00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated', i.email, extensions.crypt(p_password, extensions.gen_salt('bf')), now(), now(), now(),
    jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')), jsonb_build_object('name', v_name), '', '', '', '', '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, created_at, updated_at)
  values (gen_random_uuid(), v_uid, v_uid::text, jsonb_build_object('sub', v_uid::text, 'email', i.email, 'email_verified', true, 'phone_verified', false), 'email', now(), now());
  insert into public.firm_users (firm_id, email, name, role) values (i.firm_id, i.email, v_name, i.role);
  insert into public.firm_log (firm_id, by_email, action, target) values (i.firm_id, i.email, 'joined', i.email);
  return jsonb_build_object('ok', true, 'email', i.email);
end;
$fn$;

-- ── the platform admin ───────────────────────────────────────────────────────────────────────────────────────────────
create or replace function public._firm_invite_owner(p_firm_id uuid, p_email text, p_name text)
returns void language plpgsql volatile security definer
set search_path = '' as $fn$
declare v_token text := encode(extensions.gen_random_bytes(24), 'hex'); v_id uuid; v_firm text;
begin
  insert into public.firm_staff_invites as i (firm_id, email, name, token_hash, expires_at, role)
  values (p_firm_id, p_email, p_name, encode(extensions.digest(v_token, 'sha256'), 'hex'), now() + interval '7 days', 'owner')
    on conflict (firm_id, email) do update set token_hash = excluded.token_hash, expires_at = excluded.expires_at, role = 'owner' returning i.id into v_id;
  delete from public.notification_outbox o where o.template_key = 'firm_staff_invite' and o.status = 'pending' and o.idempotency_key like 'firm_staff_invite:' || v_id::text || ':%';
  select f.name into v_firm from public.firms f where f.id = p_firm_id;
  perform public.enqueue_notification(null, 'firm_staff_invite', p_email, jsonb_build_object('token', v_token, 'name', p_name, 'firm_name', v_firm, 'by', 'सहकार लेखा', 'owner', true), 'firm_staff_invite:' || v_id::text || ':' || gen_random_uuid()::text);
end;
$fn$;
revoke execute on function public._firm_invite_owner(uuid, text, text) from public, anon, authenticated, service_role;

create or replace function public.admin_firm_board()
returns jsonb language plpgsql stable security definer
set search_path = '' as $fn$
begin
  if not public.is_platform_admin() then raise exception 'not_platform_admin' using errcode = '42501'; end if;
  return jsonb_build_object('ok', true, 'switchOn', coalesce((select w.enabled from public.firm_access_switch w), false), 'switchNote', (select w.note from public.firm_access_switch w),
    'applications', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'at', a.at, 'firmName', a.firm_name, 'kind', a.kind, 'ownerName', a.owner_name, 'email', a.email, 'phone', a.phone, 'place', a.place, 'societies', a.societies, 'status', a.status,
        'emailFree', public._firm_bearer_email_ok(a.email)) order by a.status = 'new' desc, a.at desc) from (select * from public.firm_applications x order by x.status = 'new' desc, x.at desc limit 200) a where a.status <> 'approved'), '[]'::jsonb),
    'firms', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name, 'kind', f.kind, 'code', f.code, 'active', f.status = 'active', 'at', f.created_at,
        'owner', (select jsonb_build_object('name', u.name, 'email', u.email) from public.firm_users u where u.firm_id = f.id and u.role = 'owner' order by u.created_at limit 1),
        'invited', (select jsonb_build_object('name', i.name, 'email', i.email, 'expiresAt', i.expires_at) from public.firm_staff_invites i where i.firm_id = f.id and i.role = 'owner' limit 1),
        'termsAt', (select min(t.at) from public.firm_terms_accepted t where t.firm_id = f.id), 'staff', (select count(*) from public.firm_users u where u.firm_id = f.id and u.role = 'staff' and u.is_active),
        'societies', (select count(*) from public.firm_society_links l where l.firm_id = f.id and l.status = 'active')) order by f.created_at desc) from public.firms f), '[]'::jsonb));
end;
$fn$;

create or replace function public.admin_firm_decide(p_id uuid, p_approve boolean)
returns jsonb language plpgsql volatile security definer
set search_path = '' as $fn$
declare a public.firm_applications; v_firm uuid;
begin
  if not public.is_platform_admin() then raise exception 'not_platform_admin' using errcode = '42501'; end if;
  select * into a from public.firm_applications x where x.id = p_id and x.status = 'new' for update;
  if a.id is null or p_approve is null then return jsonb_build_object('ok', false, 'error', 'apply_gone'); end if;
  if p_approve then
    if not public._firm_bearer_email_ok(a.email) then return jsonb_build_object('ok', false, 'error', 'staff_email'); end if;
    insert into public.firms (name, kind) values (a.firm_name, a.kind) returning id into v_firm;
    perform public._firm_invite_owner(v_firm, a.email, a.owner_name);
  end if;
  update public.firm_applications x set status = case when p_approve then 'approved' else 'declined' end, decided_at = now(), decided_by = lower(auth.jwt() ->> 'email'), firm_id = v_firm where x.id = a.id;
  return jsonb_build_object('ok', true);
end;
$fn$;

-- Again to the same owner: the old link dies.
create or replace function public.admin_firm_resend(p_firm_id uuid)
returns jsonb language plpgsql volatile security definer
set search_path = '' as $fn$
declare i public.firm_staff_invites;
begin
  if not public.is_platform_admin() then raise exception 'not_platform_admin' using errcode = '42501'; end if;
  select * into i from public.firm_staff_invites x where x.firm_id = p_firm_id and x.role = 'owner' limit 1;
  if i.id is null then return jsonb_build_object('ok', false, 'error', 'apply_gone'); end if;
  perform public._firm_invite_owner(i.firm_id, i.email, i.name);
  return jsonb_build_object('ok', true);
end;
$fn$;

create or replace function public.admin_firm_set_active(p_firm_id uuid, p_on boolean)
returns jsonb language plpgsql volatile security definer
set search_path = '' as $fn$
begin
  if not public.is_platform_admin() then raise exception 'not_platform_admin' using errcode = '42501'; end if;
  update public.firms f set status = case when p_on then 'active' else 'suspended' end where f.id = p_firm_id and p_on is not null;
  if not found then return jsonb_build_object('ok', false, 'error', 'apply_gone'); end if;
  return jsonb_build_object('ok', true);
end;
$fn$;

create or replace function public.admin_firm_switch(p_on boolean, p_note text)
returns jsonb language plpgsql volatile security definer
set search_path = '' as $fn$
begin
  if not public.is_platform_admin() then raise exception 'not_platform_admin' using errcode = '42501'; end if;
  if p_on is null or length(btrim(coalesce(p_note, ''))) not between 3 and 200 then return jsonb_build_object('ok', false, 'error', 'switch_note'); end if;
  perform public.firm_access_set(p_on, btrim(p_note) || ' (' || lower(auth.jwt() ->> 'email') || ')');
  return jsonb_build_object('ok', true);
end;
$fn$;

-- ── 60 days for the pilot's societies ────────────────────────────────────────────────────────────────────────────────
create or replace function public._firm_pilot_end(p_society_id text)
returns timestamptz language sql stable security definer
set search_path = '' as $fn$
  select max(t.first_at) + interval '60 days' from public.firm_society_links l
    join lateral (select min(a.at) first_at from public.firm_terms_accepted a where a.firm_id = l.firm_id) t on true
   where l.society_id::text = p_society_id and l.status = 'active';
$fn$;
revoke execute on function public._firm_pilot_end(text) from public, anon, authenticated, service_role;

create or replace function public._firm_pilot_trial()
returns trigger language plpgsql security definer
set search_path = '' as $fn$
declare v_end timestamptz;
begin
  if new.plan is distinct from 'trial' then return new; end if;
  v_end := public._firm_pilot_end(new.society_id);
  if v_end is null or v_end <= now() then return new; end if;
  if new.period_end is not null and new.period_end < v_end then new.period_end := v_end; end if;
  if new.status in ('grace', 'expired') and (new.period_end is null or new.period_end > now()) then new.status := 'trialing'; end if;
  return new;
end;
$fn$;
revoke execute on function public._firm_pilot_trial() from public, anon, authenticated, service_role;
drop trigger if exists firm_pilot_trial on public.subscriptions;
create trigger firm_pilot_trial before insert or update on public.subscriptions for each row execute function public._firm_pilot_trial();

-- A society joins a firm, or the firm accepts the terms: touch the trial row, and the trigger above does the rest.
create or replace function public._firm_pilot_touch()
returns trigger language plpgsql security definer
set search_path = '' as $fn$
begin
  update public.subscriptions s set updated_at = now()
   where s.plan = 'trial' and s.society_id in (select l.society_id::text from public.firm_society_links l where l.status = 'active' and l.firm_id = new.firm_id);
  return null;
end;
$fn$;
revoke execute on function public._firm_pilot_touch() from public, anon, authenticated, service_role;
drop trigger if exists firm_pilot_touch on public.firm_society_links;
create trigger firm_pilot_touch after insert or update of status, setup_until on public.firm_society_links for each row execute function public._firm_pilot_touch();
drop trigger if exists firm_pilot_touch on public.firm_terms_accepted;
create trigger firm_pilot_touch after insert on public.firm_terms_accepted for each row execute function public._firm_pilot_touch();

revoke execute on function public.firm_apply(text, text, text, text, text, text, integer) from public, service_role;
grant execute on function public.firm_apply(text, text, text, text, text, text, integer) to anon, authenticated;
revoke execute on function public.firm_staff_invite_read(text) from public, service_role;
revoke execute on function public.firm_staff_invite_accept(text, text, text) from public, service_role;
grant execute on function public.firm_staff_invite_read(text), public.firm_staff_invite_accept(text, text, text) to anon, authenticated;
revoke execute on function public.admin_firm_board() from public, anon, service_role;
revoke execute on function public.admin_firm_decide(uuid, boolean) from public, anon, service_role;
revoke execute on function public.admin_firm_resend(uuid) from public, anon, service_role;
revoke execute on function public.admin_firm_set_active(uuid, boolean) from public, anon, service_role;
revoke execute on function public.admin_firm_switch(boolean, text) from public, anon, service_role;
grant execute on function public.admin_firm_board(), public.admin_firm_decide(uuid, boolean), public.admin_firm_resend(uuid), public.admin_firm_set_active(uuid, boolean), public.admin_firm_switch(boolean, text) to authenticated;

notify pgrst, 'reload schema';

insert into public.app_migrations (version, name) values ('219', 'firm_applications') on conflict (version) do nothing;
commit;

-- VERIFY (expect: 0 | 5 | 0 | 3 | 1):
select (select count(*) from public.firm_applications) as applications,
       (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'admin\_firm\_%') as admin_functions,
       (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'admin\_firm\_%' and has_function_privilege('anon', p.oid, 'execute')) as anon_can_call_admin,
       (select count(*) from pg_trigger t where t.tgname in ('firm_pilot_trial', 'firm_pilot_touch')) as triggers,
       (select count(*) from public.app_migrations where version = '219') as migration;
