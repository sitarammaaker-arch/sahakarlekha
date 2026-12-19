#!/usr/bin/env node
// 218 · a firm accepts the terms on screen before anything else. Local throwaway database, rolled back.
//   node scripts/db-harness/harness.mjs apply supabase/migrations/218_firm_terms.sql && node scripts/db-harness/tests/h-218-firm-terms.mjs
import { randomUUID } from 'node:crypto';
import { inRollback } from '../lib.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log(`  ✓ ${name}`); } else { fail++; console.log(`  ✗ ${name} ${extra}`); } };
const J = (v) => JSON.stringify(v)?.slice(0, 300);

await inRollback(async (tx) => {
  const q = async (sql, p) => (await tx.query(sql, p)).rows;
  const tag = randomUUID().slice(0, 8), mail = (n) => `${n}-${tag}@harness.test`;
  const asOwner = async (sql, p) => { await tx.asOwner(); return q(sql, p); };
  const call = async (who, sql, p) => { await tx.as(who); await tx.query(`select set_config('request.headers', '{}', true)`); const r = await tx.attempt(`select ${sql} v`, p); return r.ok ? r.rows[0].v : { raised: r.error.message }; };
  const A = randomUUID();
  await q(`insert into public.societies (id, name, registration_no, district, state) values ($1, 'Harness', $2, 'x', 'hr')`, [A, `H218-${A}`]);
  await q(`insert into public.firm_access_switch (id, enabled, note) values (true, true, 'harness') on conflict (id) do update set enabled = true`);
  const F = mail('firm'), S = mail('staff');
  for (const e of [F, S]) await q(`insert into auth.users (id, email) values ($1, $2)`, [randomUUID(), e]);
  const code = (await q(`select public.firm_admin_create('CA Firm', 'ca', $1, 'Firm Owner') c`, [F]))[0].c;
  await q(`select public.firm_admin_add_user($1, $2, 'Asha')`, [code, S]);
  await q(`update public.firm_users set mfa_enabled = true where email = any($1)`, [[F, S]]);
  await q(`insert into public.firm_society_links (firm_id, society_id, kind, approved_by) select id, $2, 'write', 'x' from public.firms where code = $1`, [code, A]);
  await q(`insert into public.firm_staff_access (firm_user_id, link_id) select u.id, l.id from public.firm_users u join public.firm_society_links l on l.firm_id = u.firm_id where u.email = $1`, [S]);
  const signIn = async (email) => { const s = randomUUID(); await asOwner(`insert into auth.sessions (id, created_at) values ($1, clock_timestamp())`, [s]); await q(`insert into public.mfa_verified_sessions (session_id, email) values ($1, $2)`, [s, email]);
    return (await q(`select public.custom_access_token_hook($1::jsonb) r`, [JSON.stringify({ claims: { email, session_id: s, role: 'authenticated' } })]))[0].r.claims; };
  const fo = await signIn(F), st = await signIn(S);
  const doors = [['summary', 'public.firm_society_overview()', []], ['open a society', 'public.firm_open_society($1)', [A]], ['desk', 'public.firm_my_desk()', []], ['staff list', 'public.firm_staff_list()', []],
    ['mark a date', `public.firm_mark_filed($1, 'tds-2026-11', true)`, [A]], ['month', `public.firm_month_view($1, '2026-11')`, [A]], ['ask', `public.firm_request_add($1, 'बिल भेजें')`, [A]]];
  const shut = async (who) => { const out = []; for (const [n, sql, p] of doors) { const r = await call(who, sql, p); if (!/firm_terms|firm_not_owner/.test(r?.raised ?? '')) out.push(`${n}: ${J(r)}`); } return out; };

  ok('before: every door is shut for the owner', (await shut(fo)).length === 0, (await shut(fo)).join(' | '));
  ok('… and for staff', (await shut(st)).length === 0, (await shut(st)).join(' | '));
  let r = await call(fo, 'public.firm_terms_read()'); ok('the terms can be read', r.accepted === false && r.version === 'v1' && r.hi.includes('60 दिन') && r.hi.includes('सरकारी कर्मचारी नहीं') && r.en.includes('60 days') && r.by === null, J(r));
  r = await call(st, 'public.firm_terms_accept($1)', ['v1']); ok('staff cannot accept for the firm', r.error === 'firm_not_owner', J(r));
  r = await call(fo, 'public.firm_terms_accept($1)', ['v0']); ok('only the version now in force', r.error === 'terms_changed', J(r));
  for (const [n, who] of [['2FA still owed', { ...fo, mfa_pending: true }], ['a session without 2FA', { ...fo, session_id: randomUUID() }], ["a society's login", { email: mail('x'), role: 'authenticated', user_role: 'admin', session_id: 'x' }]]) { r = await call(who, 'public.firm_terms_accept($1)', ['v1']); ok(n, /firm_not_signed_in/.test(r.raised ?? ''), J(r)); }
  r = await call(fo, 'public.firm_terms_accept($1)', ['v1']); ok('the owner accepts', r.ok === true, J(r));
  r = await call(fo, 'public.firm_terms_accept($1)', ['v1']); ok('twice makes one record', r.ok === true);
  let a = await asOwner(`select * from public.firm_terms_accepted where by_email = $1`, [F]); ok('who, when, and the words themselves', a.length === 1 && a[0].by_name === 'Firm Owner' && a[0].firm_name === 'CA Firm' && a[0].version === 'v1' && a[0].text_hi.includes('घोषणा') && a[0].at, J(a));
  r = await call(st, 'public.firm_terms_read()'); ok('staff see who accepted', r.accepted === true && r.by === 'Firm Owner', J(r));
  let bad = []; for (const who of [fo, st]) for (const [n, sql, p] of doors.slice(0, 2)) { r = await call(who, sql, p); if (r?.raised) bad.push(`${n}: ${J(r)}`); } ok('after: the doors open for both', bad.length === 0, bad.join(' | '));
  bad = []; for (const t of ['firm_terms', 'firm_terms_accepted']) for (const sql of [`select * from public.${t}`, `delete from public.${t}`, `update public.${t} set version = 'x'`]) { await tx.as(fo); const x = await tx.attempt(sql); if (x.ok || !/permission denied/.test(x.error.message)) bad.push(sql); } ok('the tables are closed to every login', bad.length === 0, bad.join());
  await asOwner(`update public.firm_terms set is_current = false`); await q(`insert into public.firm_terms (version, text_hi, text_en) values ('v2', 'नई', 'new')`);
  r = await call(fo, 'public.firm_society_overview()'); ok('new terms: the firm is asked again', /firm_terms/.test(r.raised ?? ''), J(r));
  await call(fo, 'public.firm_terms_accept($1)', ['v2']); a = await asOwner(`select version from public.firm_terms_accepted where by_email = $1 order by id`, [F]); ok('… and the first acceptance stays', a.map((x) => x.version).join() === 'v1,v2');
  await asOwner(`delete from public.firms where code = $1`, [code]); a = await asOwner(`select 1 from public.firm_terms_accepted where by_email = $1`, [F]); ok('the record outlives the firm', a.length === 2);
});
console.log(`\nh-218: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
