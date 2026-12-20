#!/usr/bin/env node
// 221 · a firm's 2FA is optional: without it the password is enough, with it the code is owed as before, and a cut-off ends
// old sessions of both kinds. Local database, rolled back.
//   node scripts/db-harness/harness.mjs apply supabase/migrations/221_firm_2fa_optional.sql && node scripts/db-harness/tests/h-221-firm-2fa-optional.mjs
import { randomUUID, createHmac } from 'node:crypto';
import { inRollback } from '../lib.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log(`  ✓ ${name}`); } else { fail++; console.log(`  ✗ ${name} ${extra}`); } };
const J = (v) => JSON.stringify(v)?.slice(0, 400);
const SECRET = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
const totp = (secret) => {
  let bits = ''; for (const ch of secret) bits += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(ch).toString(2).padStart(5, '0');
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2))), ctr = Buffer.alloc(8); ctr.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = createHmac('sha1', key).update(ctr).digest(), o = h[19] & 15; return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0');
};

await inRollback(async (tx) => {
  const q = async (sql, p) => (await tx.query(sql, p)).rows;
  const tag = randomUUID().slice(0, 8), mail = (n) => `${n}-${tag}@harness.test`;
  const sys = async (sql, p) => { await tx.asOwner(); await tx.query(`select set_config('request.headers', '', true)`); return q(sql, p); };
  const fresh = async (email, s) => (await sys(`select public.custom_access_token_hook($1::jsonb) r`, [JSON.stringify({ claims: { email, session_id: s, role: 'authenticated' } })]))[0].r.claims;
  const call = async (claims, sql, p, tab) => { await tx.as(claims); await tx.query(`select set_config('request.headers', $1, true)`, [JSON.stringify(tab ? { 'x-society-id': tab } : {})]); const r = await tx.attempt(`select ${sql} v`, p); return r.ok ? r.rows[0].v : { raised: r.error.message }; };
  /** A sign-in: the session is put one minute back, so a cut-off made now is after it. */
  const signIn = async (email, back = 1) => { const s = randomUUID(); await sys(`insert into auth.sessions (id, created_at) values ($1, now() - make_interval(mins => $2))`, [s, back]); return s; };
  const books = async (claims, tab) => { await tx.as(claims); await tx.query(`select set_config('request.headers', $1, true)`, [JSON.stringify({ 'x-society-id': tab })]); const r = await tx.attempt(`select society_id from public.society_settings`); return r.ok ? r.rows.length : r.error.message; };

  await q(`delete from public.firm_terms`); await q(`update public.firm_access_switch set enabled = true`);
  const [A, B] = [randomUUID(), randomUUID()], O = mail('owner'), T = mail('staff');
  for (const s of [A, B]) { await q(`insert into public.societies (id, name, registration_no, district, state) values ($1, 'H', $2, 'x', 'hr')`, [s, `H221-${s}`]); await q(`insert into public.society_settings (id, society_id, name, "financialYear") values ($1, $1, 'H', '2026-27') on conflict (id) do nothing`, [s]); }
  for (const e of [O, T]) await q(`insert into auth.users (id, email) values ($1, $2)`, [randomUUID(), e]);
  const firm = (await q(`insert into public.firms (name, kind, code) values ('CA', 'ca', $1) returning id`, [`F${tag}X`.toUpperCase()]))[0].id;
  const uid = {}; for (const [e, r] of [[O, 'owner'], [T, 'staff']]) uid[e] = (await q(`insert into public.firm_users (firm_id, email, name, role) values ($1, $2, 'x', $3) returning id`, [firm, e, r]))[0].id;
  const la = (await q(`insert into public.firm_society_links (firm_id, society_id, kind, approved_by) values ($1, $2, 'write', 'x') returning id`, [firm, A]))[0].id;
  await q(`insert into public.firm_society_links (firm_id, society_id, kind, approved_by) values ($1, $2, 'write', 'x')`, [firm, B]);
  await q(`insert into public.firm_staff_access (firm_user_id, link_id) values ($1, $2)`, [uid[T], la]);

  console.log('Without 2FA');
  const s1 = await signIn(O); let t = await fresh(O, s1);
  ok('the token owes no code and names no society', t.mfa_pending === false && String(t.firm_user) === 'true' && !t.firm_society_id && !t.user_role, J(t));
  let st = await call(t, 'public.firm_my_status()'); ok('the status says so', st.mfaEnabled === false && st.mfaPending === false && st.signInAgain === false, J(st));
  let r = await call(t, 'public.firm_society_overview()'); ok('the owner sees both societies', r.societies?.length === 2, J(r));
  r = await call(t, 'public.firm_open_society($1)', [A]); ok('opens one', r.role === 'accountant', J(r));
  t = await fresh(O, s1); ok('… and reads only its books', t.firm_society_id === A && await books(t, A) === 1, J(t)); ok('… not the other\'s', /firm_other_society_open/.test(await books(t, B)));
  r = await call(t, 'public.firm_staff_list()'); ok('the owner\'s list shows who has no 2FA', r.staff?.[0]?.mfa === false, J(r));
  const z1 = await signIn(T); let tz = await fresh(T, z1); r = await call(tz, 'public.firm_open_society($1)', [B]); ok('staff: not a society they were not given', r.raised === 'firm_no_access', J(r));
  r = await call(tz, 'public.firm_open_society($1)', [A]); ok('staff: the one they were given', r.role === 'accountant', J(r)); tz = await fresh(T, z1);
  const none = { ...t }; delete none.session_id; r = await call(none, 'public.firm_society_overview()'); ok('a token without a session: refused', /firm_not_signed_in/.test(r.raised ?? ''), J(r));
  await sys(`update public.firm_access_switch set enabled = false`); r = await call(t, 'public.firm_society_overview()'); ok('the switch for all firms still stops it', r.raised === 'firm_access_off', J(r)); ok('… and its books', /firm_access_ended/.test(await books(t, A))); await sys(`update public.firm_access_switch set enabled = true`);

  console.log('A cut-off');
  r = await call(t, 'public.firm_staff_set_active($1, false)', [uid[T]]); ok('switched off: out at once', r.ok === true && /firm_access_ended/.test(await books(tz, A)), J(r));
  await call(t, 'public.firm_staff_set_active($1, true)', [uid[T]]); r = await call(tz, 'public.firm_open_society($1)', [A]); ok('on again: the old browser stays out', r.raised === 'firm_no_access', J(r));
  tz = await fresh(T, z1); st = await call(tz, 'public.firm_my_status()'); ok('… also with a renewed token; it is told to sign in again', (await call(tz, 'public.firm_open_society($1)', [A])).raised === 'firm_no_access' && st.signInAgain === true, J(st));
  r = await call(tz, 'public.firm_mfa_enroll($1, $2)', [SECRET, totp(SECRET)]); ok('… and cannot set up its own 2FA', r.raised === 'firm_sign_in_again', J(r));
  const z2 = await signIn(T, -1); tz = await fresh(T, z2); r = await call(tz, 'public.firm_open_society($1)', [A]); ok('a new sign-in works', r.role === 'accountant', J(r));

  console.log('With 2FA');
  r = await call(tz, 'public.firm_mfa_enroll($1, $2)', [SECRET, totp(SECRET)]); ok('set up', r === true, J(r)); tz = await fresh(T, z2); ok('… and this browser goes on', tz.mfa_pending === false && await books(tz, A) === 1, J(tz));
  const z3 = await signIn(T, -2); const t3 = await fresh(T, z3); ok('the next sign-in owes the code', t3.mfa_pending === true);
  r = await call(t3, 'public.firm_open_society($1)', [A]); ok('… and opens nothing before it', r.raised === 'firm_not_signed_in', J(r));
  const forged = { ...t3, mfa_pending: false }; r = await call(forged, 'public.firm_open_society($1)', [A]); st = await call(forged, 'public.firm_my_status()'); ok('a token from before the set-up is stopped by the table', r.raised === 'firm_no_access' && st.mfaPending === true, J([r, st]));
  r = await call(t3, 'public.firm_mfa_disable($1)', [totp(SECRET)]); ok('a sign-in that owes the code cannot turn 2FA off', r === false, J(r));
  r = await call(tz, 'public.firm_mfa_disable($1)', ['000000']); ok('nor a wrong code', r === false && (await sys(`select mfa_enabled e from public.firm_users where id = $1`, [uid[T]]))[0].e === true, J(r));
  r = await call(tz, 'public.firm_mfa_disable($1)', [totp(SECRET)]); ok('a right code does', r === true && (await sys(`select (select count(*) from public.user_mfa where email = $1) + (select count(*) from public.mfa_verified_sessions where email = $1) n`, [T]))[0].n === '0', J(r));
  tz = await fresh(T, z2); ok('… and this browser goes on', tz.mfa_pending === false && await books(tz, A) === 1, J(tz));
  await sys(`update public.firm_users set mfa_enabled = true where id = $1`, [uid[T]]); await sys(`insert into public.mfa_verified_sessions (session_id, email) values ($1, $2)`, [z2, T]);
  r = await call(t, 'public.firm_staff_reset_2fa($1)', [uid[T]]); await sys(`update auth.sessions set created_at = now() - interval '1 minute' where id = $1`, [z2]);
  tz = await fresh(T, z2); ok('2FA removed by the owner: the lost phone\'s browser stays out', r.ok === true && (await call(tz, 'public.firm_open_society($1)', [A])).raised === 'firm_no_access', J(r));

  console.log('Others');
  const soc = { email: mail('adm'), role: 'authenticated', session_id: 'x', user_role: 'admin' };
  r = await call(soc, 'public.firm_mfa_disable($1)', [totp(SECRET)]); ok('a society login cannot use it', r === false, J(r));
  await sys(`insert into public.society_users (name, email, password, role, society_id, is_active, mfa_enabled) values ('x', $1, '', 'admin', $2, true, true)`, [mail('adm'), A]); ok('a society login with 2FA owes its code as before', (await fresh(mail('adm'), 's')).mfa_pending === true);
  const bad = []; for (const role of ['anon', 'authenticated', 'service_role']) { await tx.query(`set local role ${role}`); for (const f of [`public._firm_session_ok(null::public.firm_users, 'x')`, ...(role === 'anon' ? [`public.firm_mfa_disable('x')`] : [])]) { const x = await tx.attempt(`select ${f}`); if (x.ok || !/permission denied/.test(x.error.message)) bad.push(`${role} ${f}`); } await tx.asOwner(); } ok('the rule itself cannot be called', bad.length === 0, bad.join());
  await sys(`alter table public.firm_users rename column mfa_enabled to mfa_x`); t = await fresh(O, s1); ok('2FA state unreadable: a firm token owes a code and has no society', t.mfa_pending === true && !t.firm_society_id && !t.user_role, J(t)); ok('… a society login is not touched', (await fresh(mail('adm'), 's')).user_role === 'admin');
});
console.log(`221 firm 2FA optional: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
