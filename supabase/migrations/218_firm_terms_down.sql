-- 218 down: firms are no longer asked. The record of who accepted is DELETED: copy firm_terms_accepted first.
begin;
drop trigger if exists firm_open_needs_terms on public.firm_active_society;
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
  return u;
end;
$fn$;

drop function if exists public.firm_terms_read();
drop function if exists public.firm_terms_accept(text);
drop function if exists public._firm_open_needs_terms();
drop function if exists public._firm_signed_in();
drop function if exists public._firm_terms_ok(uuid);
drop table if exists public.firm_terms_accepted;
drop table if exists public.firm_terms;
notify pgrst, 'reload schema';
delete from public.app_migrations where version = '218';
commit;
