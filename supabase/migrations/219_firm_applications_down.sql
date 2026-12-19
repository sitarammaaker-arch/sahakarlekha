-- 219 down: firms are made by SQL again (firm_admin_create). The applications are DELETED. A trial already extended keeps its date.
-- An owner who was invited but has not joined yet loses the link: make the login by hand (firm_admin_add_user).
begin;
drop trigger if exists firm_pilot_trial on public.subscriptions;
drop trigger if exists firm_pilot_touch on public.firm_society_links;
drop trigger if exists firm_pilot_touch on public.firm_terms_accepted;
drop function if exists public._firm_pilot_trial();
drop function if exists public._firm_pilot_touch();
drop function if exists public._firm_pilot_end(text);
drop function if exists public.admin_firm_board();
drop function if exists public.admin_firm_decide(uuid, boolean);
drop function if exists public.admin_firm_resend(uuid);
drop function if exists public.admin_firm_set_active(uuid, boolean);
drop function if exists public.admin_firm_switch(boolean, text);
drop function if exists public._firm_invite_owner(uuid, text, text);
drop function if exists public.firm_apply(text, text, text, text, text, text, integer);
create or replace function public.firm_staff_invite_read(p_token text)
returns jsonb language sql stable security definer
set search_path = '' as $fn$
  select jsonb_build_object('firmName', f.name, 'firmKind', f.kind, 'name', i.name, 'email', i.email)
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
  insert into public.firm_users (firm_id, email, name, role) values (i.firm_id, i.email, v_name, 'staff');
  insert into public.firm_log (firm_id, by_email, action, target) values (i.firm_id, i.email, 'joined', i.email);
  return jsonb_build_object('ok', true, 'email', i.email);
end;
$fn$;

do $$ begin
  if exists (select 1 from information_schema.columns c where c.table_schema = 'public' and c.table_name = 'firm_staff_invites' and c.column_name = 'role') then
    delete from public.firm_staff_invites i where i.role = 'owner';
  end if;
end $$;
alter table public.firm_staff_invites drop column if exists role;
drop table if exists public.firm_applications;
notify pgrst, 'reload schema';
delete from public.app_migrations where version = '219';
commit;
