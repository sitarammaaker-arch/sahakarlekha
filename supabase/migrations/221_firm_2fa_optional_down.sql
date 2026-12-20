-- 221 down: a firm login always needs 2FA again. Whoever has none sets it up at the next login (after a cut-off, in a new login).
-- anon-exec: firm_staff_invite_accept — the mailed token is the only key (214).
begin;
set local lock_timeout = '5s';

create or replace function public._firm_session_society(p_email text, p_session text)
returns table (society_id text, role text)
language sql stable security definer
set search_path = '' as $fn$
  select l.society_id::text, public._firm_link_role(l.kind, l.setup_until, l.society_id)   -- 212
    from public.firm_active_society a
    join public.firm_users u         on u.id = a.firm_user_id
    join public.firms f              on f.id = u.firm_id
    join public.firm_society_links l on l.id = a.link_id and l.firm_id = f.id
   where a.session_id = p_session
     and u.email = p_email and u.is_active and u.mfa_enabled
     and f.status = 'active' and l.status = 'active'
     and (u.role = 'owner' or exists (select 1 from public.firm_staff_access s where s.firm_user_id = u.id and s.link_id = l.id))
     and exists (select 1 from public.mfa_verified_sessions v where v.session_id = p_session and v.email = p_email)
     and exists (select 1 from public.firm_access_switch w where w.enabled);
$fn$;

create or replace function public.firm_open_society(p_society_id text)
returns jsonb language plpgsql security definer
set search_path = '' as $fn$
declare
  v_email text := lower(nullif(auth.jwt() ->> 'email', ''));
  v_sess  text := nullif(auth.jwt() ->> 'session_id', '');
  v_user  uuid;
  v_link  uuid;
  v_kind  text;
  v_role  text;   -- 212: view only once a setup window has run out
begin
  if v_email is null or v_sess is null or public.jwt_mfa_pending() then raise exception 'firm_not_signed_in' using errcode = 'PT403'; end if;
  if not exists (select 1 from public.firm_access_switch w where w.enabled) then raise exception 'firm_access_off' using errcode = 'PT403'; end if;
  select u.id, l.id, l.kind, public._firm_link_role(l.kind, l.setup_until, l.society_id) into v_user, v_link, v_kind, v_role
    from public.firm_users u
    join public.firms f              on f.id = u.firm_id and f.status = 'active'
    join public.firm_society_links l on l.firm_id = f.id and l.status = 'active' and l.society_id::text = p_society_id
   where u.email = v_email and u.is_active and u.mfa_enabled
     and exists (select 1 from public.mfa_verified_sessions v where v.session_id = v_sess and v.email = v_email)
     and (u.role = 'owner' or exists (select 1 from public.firm_staff_access a where a.firm_user_id = u.id and a.link_id = l.id));
  if v_link is null then raise exception 'firm_no_access' using errcode = 'PT403'; end if;
  insert into public.firm_active_society as a (session_id, firm_user_id, link_id, opened_at) values (v_sess, v_user, v_link, now())
    on conflict (session_id) do update set firm_user_id = excluded.firm_user_id, link_id = excluded.link_id, opened_at = now();
  -- Sessions that no longer exist.
  if to_regclass('auth.sessions') is not null then
    execute 'delete from public.firm_active_society a where a.opened_at < now() - interval ''1 day''
               and not exists (select 1 from auth.sessions s where s.id::text = a.session_id)';
  end if;
  -- The society can see when an outside firm opened its books (name stamped by audit_log_stamp_actor).
  insert into public.audit_log (society_id, entity_type, entity_id, action, after, source)
  values (p_society_id, 'firm', v_link::text, 'open', jsonb_build_object('kind', v_kind), 'firm');
  return jsonb_build_object('societyId', p_society_id, 'role', v_role,
    'setup', v_role = 'accountant' and exists (select 1 from public.firm_society_links l where l.id = v_link and l.setup_until is not null));   -- 212
end;
$fn$;

create or replace function public.firm_my_societies()
returns table (society_id text, society_name text, kind text)
language sql stable security definer
set search_path = '' as $fn$
  select l.society_id::text, s.name, l.kind
    from public.firm_users u
    join public.firms f              on f.id = u.firm_id and f.status = 'active'
    join public.firm_society_links l on l.firm_id = f.id and l.status = 'active'
    join public.societies s          on s.id = l.society_id
   where u.email = lower(auth.jwt() ->> 'email') and u.is_active and u.mfa_enabled and not public.jwt_mfa_pending()
     and (u.role = 'owner' or exists (select 1 from public.firm_staff_access a where a.firm_user_id = u.id and a.link_id = l.id))
     and exists (select 1 from public.firm_access_switch w where w.enabled)
   order by s.name, l.society_id;
$fn$;

create or replace function public.firm_my_status()
returns jsonb language sql stable security definer
set search_path = '' as $fn$
  select jsonb_build_object(
           'name', u.name, 'email', u.email, 'role', u.role, 'firmName', f.name, 'firmKind', f.kind,
           'mfaEnabled', u.mfa_enabled, 'mfaPending', public.jwt_mfa_pending(),
           'active', u.is_active and f.status = 'active',
           'accessOn', exists (select 1 from public.firm_access_switch w where w.enabled),
           'open', case when public.jwt_mfa_pending() then null else (
              select jsonb_build_object('societyId', o.society_id, 'role', o.role,
                  'setup', o.role = 'accountant' and exists (select 1 from public.firm_active_society a join public.firm_society_links l on l.id = a.link_id   -- 212
                                                              where a.session_id = auth.jwt() ->> 'session_id' and l.setup_until is not null),
                                        'societyName', (select s.name from public.societies s where s.id::text = o.society_id))
                from public._firm_session_society(u.email, auth.jwt() ->> 'session_id') o) end)
    from public.firm_users u join public.firms f on f.id = u.firm_id
   where u.email = lower(auth.jwt() ->> 'email');
$fn$;

create or replace function public._firm_user()
returns public.firm_users language plpgsql stable security definer
set search_path = '' as $fn$
declare v_email text := lower(nullif(auth.jwt() ->> 'email', '')); u public.firm_users;
begin
  if not public.jwt_is_firm() or v_email is null or public.jwt_mfa_pending() then raise exception 'firm_not_signed_in' using errcode = 'PT403'; end if;
  if not exists (select 1 from public.firm_access_switch w where w.enabled) then raise exception 'firm_access_off' using errcode = 'PT403'; end if;
  select x.* into u from public.firm_users x join public.firms f on f.id = x.firm_id and f.status = 'active'
   where x.email = v_email and x.is_active and x.mfa_enabled
     and exists (select 1 from public.mfa_verified_sessions v where v.session_id = auth.jwt() ->> 'session_id' and v.email = v_email);
  if u.id is null then raise exception 'firm_not_signed_in' using errcode = 'PT403'; end if;
  if not public._firm_terms_ok(u.firm_id) then raise exception 'firm_terms' using errcode = 'PT403'; end if;   -- 218
  return u;
end;
$fn$;

create or replace function public._firm_owner()
returns public.firm_users language plpgsql stable security definer
set search_path = '' as $fn$
declare v_email text := lower(nullif(auth.jwt() ->> 'email', '')); u public.firm_users;
begin
  if not public.jwt_is_firm() or v_email is null or public.jwt_mfa_pending() then raise exception 'firm_not_signed_in' using errcode = 'PT403'; end if;
  if not exists (select 1 from public.firm_access_switch w where w.enabled) then raise exception 'firm_access_off' using errcode = 'PT403'; end if;
  select x.* into u from public.firm_users x join public.firms f on f.id = x.firm_id and f.status = 'active'
   where x.email = v_email and x.is_active and x.mfa_enabled and x.role = 'owner'
     and exists (select 1 from public.mfa_verified_sessions v where v.session_id = auth.jwt() ->> 'session_id' and v.email = v_email);
  if u.id is null then raise exception 'firm_not_owner' using errcode = 'PT403'; end if;
  if not public._firm_terms_ok(u.firm_id) then raise exception 'firm_terms' using errcode = 'PT403'; end if;   -- 218
  return u;
end;
$fn$;

create or replace function public._firm_signed_in()
returns public.firm_users language plpgsql stable security definer
set search_path = '' as $fn$
declare v_email text := lower(nullif(auth.jwt() ->> 'email', '')); u public.firm_users;
begin
  if public.jwt_is_firm() and v_email is not null and not public.jwt_mfa_pending() then
    select x.* into u from public.firm_users x join public.firms f on f.id = x.firm_id and f.status = 'active'
     where x.email = v_email and x.is_active and x.mfa_enabled and exists (select 1 from public.mfa_verified_sessions v where v.session_id = auth.jwt() ->> 'session_id' and v.email = v_email);
  end if;
  if u.id is null then raise exception 'firm_not_signed_in' using errcode = 'PT403'; end if;
  return u;
end;
$fn$;

create or replace function public._firm_end_sessions(p_user public.firm_users)
returns void language sql security definer
set search_path = '' as $fn$
  delete from public.firm_active_society a where a.firm_user_id = p_user.id;
  delete from public.mfa_verified_sessions v where v.email = p_user.email;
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

create or replace function public.custom_access_token_hook(event jsonb)
returns jsonb language plpgsql stable security definer
set search_path = public as $fn$
declare
  claims jsonb;
  em text;
  r text;
  b text;
  pending boolean;
  fs text;   -- 211
  fr text;   -- 211
  is_firm boolean := false;   -- 211
begin
  claims := coalesce(event -> 'claims', '{}'::jsonb);
  em := lower(nullif(event #>> '{claims,email}', ''));
  begin
    if em is not null then
      select role, branch_id into r, b
        from public.society_users
       where lower(email) = em and is_active = true
       order by (role = 'admin') desc          -- prefer admin if a user has multiple rows
       limit 1;
      if r is not null then
        claims := jsonb_set(claims, '{user_role}', to_jsonb(r));
      end if;
      if nullif(b, '') is not null then
        claims := jsonb_set(claims, '{user_branch_id}', to_jsonb(b));
      end if;
    end if;
  exception when others then
    null;   -- role/branch claims are optional — never block token issuance for them
  end;
  -- 211: not a society user → maybe a FIRM user (an email is one or the other, never both). Its own block: whatever goes
  -- wrong here, a society login has already been decided above and is not touched. An error leaves a firm token with no
  -- society and no role, which every gate refuses.
  if r is null and em is not null then
    begin
      if exists (select 1 from public.firm_users fu where fu.email = em) then
        is_firm := true;
        claims := (claims - 'user_role' - 'user_branch_id' - 'firm_society_id') || jsonb_build_object('firm_user', true);
        select o.society_id, o.role into fs, fr from public._firm_session_society(em, nullif(event #>> '{claims,session_id}', '')) o;
        if fs is not null then
          claims := claims || jsonb_build_object('firm_society_id', fs, 'user_role', fr);
        end if;
      end if;
    exception when others then
      claims := claims - 'user_role' - 'user_branch_id' - 'firm_society_id';
    end;
  end if;
  -- 2FA state (085). Errors fail CLOSED: an unknown state is "pending", not "verified".
  begin
    -- 211: a firm login ALWAYS owes a code. Decided here, not inside _mfa_enrolled(): a fault in a firm table must never
    -- reach the 2FA answer of a society login.
    pending := em is not null and (is_firm or public._mfa_enrolled(em))
      and not exists (select 1 from public.mfa_verified_sessions v
                       where v.session_id = nullif(event #>> '{claims,session_id}', '') and v.email = em);
  exception when others then
    pending := em is not null;
  end;
  claims := jsonb_set(claims, '{mfa_pending}', to_jsonb(coalesce(pending, true)));
  return jsonb_set(event, '{claims}', claims);
end;
$fn$;

-- Who may call them: unchanged, said again beside the new bodies.
revoke execute on function public._firm_session_society(text, text) from public, anon, authenticated, service_role;
revoke execute on function public._firm_user() from public, anon, authenticated, service_role;
revoke execute on function public._firm_owner() from public, anon, authenticated, service_role;
revoke execute on function public._firm_signed_in() from public, anon, authenticated, service_role;
revoke execute on function public._firm_end_sessions(public.firm_users) from public, anon, authenticated, service_role;
revoke execute on function public.firm_open_society(text) from public, anon;
revoke execute on function public.firm_my_societies() from public, anon;
revoke execute on function public.firm_my_status() from public, anon;
revoke execute on function public.custom_access_token_hook(jsonb) from public, anon, authenticated;

drop function if exists public.firm_mfa_disable(text);
drop function if exists public._firm_session_ok(public.firm_users, text);
delete from public.app_migrations where version = '221';
commit;
