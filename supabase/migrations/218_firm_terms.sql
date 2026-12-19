-- 218 · A firm accepts the pilot terms on screen, once, at its first login (founder 2026-12-19: no paper, no mail).
--
-- The OWNER accepts for the firm. Until then no login of that firm reads the summary, opens a society, sets one up or manages
-- staff: the two doors of the firm's own functions (_firm_user 214, _firm_owner 212) and the opening of a society ask
-- _firm_terms_ok(). A new version of the terms = a new current row in firm_terms; every firm is then asked again.
-- firm_terms_accepted keeps who, when, and the words themselves. Append-only: no API role can write it, nothing updates it,
-- and it has no foreign key, so it outlives the firm.
--
-- Down: 218_firm_terms_down.sql. Safe to run twice.
begin;
set local lock_timeout = '5s';

create table if not exists public.firm_terms (
  version    text primary key,
  text_hi    text not null,
  text_en    text not null,
  is_current boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index if not exists firm_terms_one_current on public.firm_terms ((true)) where is_current;

create table if not exists public.firm_terms_accepted (
  id        bigint generated always as identity primary key,
  at        timestamptz not null default now(),
  firm_id   uuid not null,
  firm_name text not null,
  version   text not null,
  by_name   text not null,
  by_email  text not null,
  text_hi   text not null,
  text_en   text not null,
  unique (firm_id, version)
);

do $$
declare t text;
begin
  foreach t in array array['firm_terms', 'firm_terms_accepted'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated, service_role', t);
    execute format('grant select on table public.%I to service_role', t);
  end loop;
end $$;

insert into public.firm_terms (version, text_hi, text_en, is_current)
select 'v1', 'इन शर्तों में
"Firm" का मतलब है वह CA, वकील, accountant या उनकी संस्था, जो समिति के खाते लिखती है या उनका ऑडिट करती है। अकेला काम करने वाला व्यक्ति भी Firm है। Firm का मालिक और staff, दोनों इन शर्तों से बँधे हैं।
"समिति" का मतलब है वह सहकारी समिति, जिसने Firm को अपने खातों में काम करने की अनुमति दी है। "हम" का मतलब है सहकार लेखा।

1. यह pilot इन शर्तों की मंज़ूरी के दिन से 60 दिन का है। इस दौरान Firm और उसकी pilot वाली समितियों से कोई शुल्क नहीं।
2. Pilot के बाद समिति अपना प्लान लेगी। बिल हमेशा समिति के नाम बनेगा, Firm के नाम नहीं। Firm समिति को कोई छूट देना चाहे तो अपनी फ़ीस में से दे।
3. हर समिति का डेटा उसी समिति का है। Firm उसे सिर्फ़ उस समिति के काम के लिए इस्तेमाल करेगी और किसी और को नहीं देगी।
4. समिति जब चाहे Firm को हटा सकती है। पहुँच उसी समय बंद होगी, और दर्ज किया काम समिति के पास रहेगा।
5. नई समिति बनाते समय Firm पदाधिकारी का अपना ईमेल देगी, Firm या उसके staff का नहीं।
6. हर व्यक्ति अपने login से काम करेगा। Password और 2FA कोड किसी को नहीं देगा। Staff के जाने पर मालिक उसका login उसी दिन बंद करेगा।
7. Firm एक ही समिति में लेखन और ऑडिट, दोनों काम नहीं करेगी।
8. इस pilot में Firm को समिति जोड़ने का कोई commission नहीं मिलेगा।
9. गलत समिति का डेटा दिखे या कोई सुरक्षा समस्या लगे, तो Firm उसी दिन support@sahakarlekha.com पर बताएगी।
10. यह परीक्षण वाली सुविधा है। सुरक्षा कारण से हम Firm की पहुँच तुरंत रोक सकते हैं। समिति का अपना login तब भी चलता रहेगा।

घोषणा
मैं Firm का मालिक हूँ, या उसकी ओर से ये शर्तें मंज़ूर करने का मुझे अधिकार है। मैं सरकारी कर्मचारी नहीं हूँ (जैसे सहकारिता निरीक्षक, सहायक रजिस्ट्रार, विभागीय ऑडिटर), और न किसी सरकारी कर्मचारी का प्रतिनिधि हूँ।', 'In these terms
"Firm" means the CA, advocate, accountant or their organisation that writes or audits the books of a society. A person working alone is also a Firm. The owner and the staff of the Firm are both bound by these terms.
"Society" means the co-operative society that has allowed the Firm to work in its books. "We" means SahakarLekha.

1. This pilot runs for 60 days from the day these terms are accepted. During it the Firm and its pilot societies pay nothing.
2. After the pilot the society takes its own plan. The bill is always in the name of the society, not the Firm. If the Firm wishes to give the society a discount, it gives it from its own fee.
3. The data of each society belongs to that society. The Firm will use it only for that society''s work and will give it to nobody else.
4. The society can remove the Firm at any time. Access ends at once, and the work entered stays with the society.
5. When setting up a new society, the Firm will give the office-bearer''s own email, not that of the Firm or its staff.
6. Each person works with their own login and gives the password and 2FA code to nobody. When a staff member leaves, the owner switches that login off the same day.
7. The Firm will not both write and audit the books of the same society.
8. In this pilot the Firm receives no commission for adding a society.
9. If the data of a wrong society appears, or there seems to be a security problem, the Firm will report it the same day to support@sahakarlekha.com.
10. This is a feature on trial. For a security reason we may stop the Firm''s access at once. The society''s own login keeps working.

Declaration
I am the owner of the Firm, or am authorised to accept these terms for it. I am not a government servant (such as a co-operative inspector, assistant registrar or departmental auditor), nor the representative of one.', not exists (select 1 from public.firm_terms t where t.is_current)
on conflict (version) do nothing;

create or replace function public._firm_terms_ok(p_firm_id uuid)
returns boolean language sql stable security definer
set search_path = '' as $fn$
  select not exists (select 1 from public.firm_terms t where t.is_current and not exists (select 1 from public.firm_terms_accepted a where a.firm_id = p_firm_id and a.version = t.version));
$fn$;
revoke execute on function public._firm_terms_ok(uuid) from public, anon, authenticated, service_role;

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
revoke execute on function public._firm_user() from public, anon, authenticated, service_role;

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
revoke execute on function public._firm_owner() from public, anon, authenticated, service_role;

create or replace function public._firm_open_needs_terms()
returns trigger language plpgsql security definer
set search_path = '' as $fn$
begin
  if not public._firm_terms_ok((select u.firm_id from public.firm_users u where u.id = new.firm_user_id)) then raise exception 'firm_terms' using errcode = 'PT403'; end if;
  return new;
end;
$fn$;
revoke execute on function public._firm_open_needs_terms() from public, anon, authenticated, service_role;
drop trigger if exists firm_open_needs_terms on public.firm_active_society;
create trigger firm_open_needs_terms before insert or update on public.firm_active_society for each row execute function public._firm_open_needs_terms();

-- The caller's firm user with 2FA passed, whether or not the terms are accepted and the switch is on.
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
revoke execute on function public._firm_signed_in() from public, anon, authenticated, service_role;

create or replace function public.firm_terms_read()
returns jsonb language plpgsql stable security definer
set search_path = '' as $fn$
declare u public.firm_users := public._firm_signed_in(); t public.firm_terms;
begin
  select * into t from public.firm_terms x where x.is_current;
  if t.version is null then return jsonb_build_object('ok', true, 'accepted', true); end if;
  return jsonb_build_object('ok', true, 'version', t.version, 'hi', t.text_hi, 'en', t.text_en, 'accepted', public._firm_terms_ok(u.firm_id),
    'by', (select a.by_name from public.firm_terms_accepted a where a.firm_id = u.firm_id and a.version = t.version),
    'at', (select a.at from public.firm_terms_accepted a where a.firm_id = u.firm_id and a.version = t.version));
end;
$fn$;

create or replace function public.firm_terms_accept(p_version text)
returns jsonb language plpgsql volatile security definer
set search_path = '' as $fn$
declare u public.firm_users := public._firm_signed_in();
begin
  if u.role <> 'owner' then return jsonb_build_object('ok', false, 'error', 'firm_not_owner'); end if;
  insert into public.firm_terms_accepted (firm_id, firm_name, version, by_name, by_email, text_hi, text_en)
  select f.id, f.name, t.version, u.name, u.email, t.text_hi, t.text_en from public.firms f, public.firm_terms t where f.id = u.firm_id and t.is_current and t.version = p_version
  on conflict (firm_id, version) do nothing;
  if not public._firm_terms_ok(u.firm_id) then return jsonb_build_object('ok', false, 'error', 'terms_changed'); end if;
  return jsonb_build_object('ok', true);
end;
$fn$;
revoke execute on function public.firm_terms_read() from public, anon, service_role;
revoke execute on function public.firm_terms_accept(text) from public, anon, service_role;
grant execute on function public.firm_terms_read(), public.firm_terms_accept(text) to authenticated;

notify pgrst, 'reload schema';

insert into public.app_migrations (version, name) values ('218', 'firm_terms') on conflict (version) do nothing;
commit;

-- VERIFY (expect: v1 | 0 | true | false | 1):
select (select version from public.firm_terms where is_current) as terms, (select count(*) from public.firm_terms_accepted) as accepted,
       has_function_privilege('authenticated', 'public.firm_terms_accept(text)', 'execute') as firm_can_call, has_function_privilege('anon', 'public.firm_terms_accept(text)', 'execute') as anon_can_call,
       (select count(*) from public.app_migrations where version = '218') as migration;
