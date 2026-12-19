#!/usr/bin/env node
// 216 · the firm's dashboard: what the summary adds, and the "filed" mark. Local throwaway database, rolled back.
//   node scripts/db-harness/harness.mjs apply supabase/migrations/216_firm_dashboard.sql
//   node scripts/db-harness/tests/h-216-firm-dashboard.mjs
import { randomUUID } from 'node:crypto';
import { inRollback } from '../lib.mjs';
import { seedTenantTables } from '../tenant-rows.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log(`  ✓ ${name}`); } else { fail++; console.log(`  ✗ ${name} ${extra}`); } };
const J = (v) => JSON.stringify(v)?.slice(0, 400);

await inRollback(async (tx) => {
  if ((await tx.query(`select to_regclass('public.firm_terms') t`)).rows[0].t) await tx.query(`delete from public.firm_terms`);   // 218 has its own test
  const q = async (sql, p) => (await tx.query(sql, p)).rows;
  const tag = randomUUID().slice(0, 8), mail = (n) => `${n}-${tag}@harness.test`;
  const owner = async () => { await tx.asOwner(); await tx.query(`select set_config('request.headers', '', true)`); };
  const asOwner = async (sql, p) => { await owner(); return q(sql, p); };
  const be = async (claims, tab) => { await tx.as(claims); await tx.query(`select set_config('request.headers', $1, true)`, [JSON.stringify(tab ? { 'x-society-id': tab } : {})]); };
  const call = async (sql, p) => { const r = await tx.attempt(`select ${sql} v`, p); return r.ok ? r.rows[0].v : { raised: r.error.message }; };
  const signIn = async (email) => {
    const s = randomUUID(); await owner();
    await q(`insert into auth.sessions (id, created_at) values ($1, clock_timestamp())`, [s]);
    await q(`insert into public.mfa_verified_sessions (session_id, email) values ($1, $2)`, [s, email]);
    return (await q(`select public.custom_access_token_hook($1::jsonb) r`, [JSON.stringify({ claims: { email, session_id: s, role: 'authenticated' } })]))[0].r.claims;
  };

  // A written, B audited, C another firm's, D nobody's, E set up by the firm and past its 30 days (view only)
  const [A, B, C, D, E] = Array.from({ length: 5 }, () => randomUUID());
  for (const [s, n] of [[A, 'A'], [B, 'B'], [C, 'C'], [D, 'D'], [E, 'E']]) {
    await q(`insert into public.societies (id, name, registration_no, district, state) values ($1, $2, $3, 'x', 'hr')`, [s, `Harness ${n}`, `H216-${s}`]);
    await q(`insert into public.society_settings (id, society_id, name, "financialYear") values ($1, $1, $2, '2026-27') on conflict (id) do nothing`, [s, `Harness ${n}`]);
    if (s !== E) await q(`insert into public.society_users (id, name, email, password, role, society_id, is_active) values ($1, $2, $3, '', 'admin', $4, true)`, [randomUUID(), n, mail('adm' + n), s]);
  }
  await seedTenantTables(tx, [A, B, C, D]);
  await q(`insert into public.firm_access_switch (id, enabled, note) values (true, true, 'harness') on conflict (id) do update set enabled = true`);
  const F = mail('firm'), S1 = mail('s1'), S2 = mail('s2'), F2 = mail('firm2');
  for (const e of [F, S1, S2, F2]) await q(`insert into auth.users (id, email) values ($1, $2)`, [randomUUID(), e]);
  const code = (await q(`select public.firm_admin_create('CA Firm', 'ca', $1, 'Firm Owner', 'x') c`, [F]))[0].c;
  const code2 = (await q(`select public.firm_admin_create('Other Firm', 'ca', $1, 'Other Owner', 'x') c`, [F2]))[0].c;
  await q(`select public.firm_admin_add_user($1, $2, 'Asha')`, [code, S1]); await q(`select public.firm_admin_add_user($1, $2, 'Ravi')`, [code, S2]);
  await q(`update public.firm_users set mfa_enabled = true where email = any($1)`, [[F, S1, S2, F2]]);
  for (const [c, s, k] of [[code, A, 'write'], [code, B, 'audit'], [code2, C, 'write']])
    await q(`insert into public.firm_society_links (firm_id, society_id, kind, approved_by) select id, $2, $3, 'harness' from public.firms where code = $1`, [c, s, k]);
  await q(`insert into public.firm_society_links (firm_id, society_id, kind, route, setup_until, approved_by) select id, $2, 'write', 'invite', now() - interval '1 day', 'harness' from public.firms where code = $1`, [code, E]);
  await q(`insert into public.firm_staff_access (firm_user_id, link_id) select u.id, l.id from public.firm_users u, public.firm_society_links l where u.email = $1 and l.society_id = $2`, [S1, A]);
  const fo = await signIn(F), s1 = await signIn(S1), s2 = await signIn(S2), f2 = await signIn(F2);
  const adm = { email: mail('admA'), role: 'authenticated', session_id: 's-a', user_role: 'admin' };

  console.log('The summary');
  await owner();
  await q(`set local session_replication_role = replica`);
  await q(`delete from public.compliance_filings where society_id = any($1)`, [[A, B, C]]);
  await q(`delete from public.vouchers where society_id = $1`, [A]);
  await q(`delete from public.employees where society_id = any($1)`, [[A, B]]);
  await q(`update public.society_settings set tan = 'RTKT99999Z', gstin = '  ', state = 'hr', "fyLocked" = false where society_id = $1`, [A]);
  await q(`update public.society_settings set tan = null, gstin = '06SECRET9999Z1' where society_id = $1`, [B]);
  const acc = (await q(`select id from public.accounts where society_id = $1 limit 1`, [A]))[0].id;
  const start = (n) => `((date_trunc('month', now() at time zone 'Asia/Kolkata') - interval '${n} month') at time zone 'Asia/Kolkata') at time zone 'UTC'`;
  let i = 0; const v = (at, del = false) => q(`insert into public.vouchers (id, society_id, "voucherNo", type, date, "debitAccountId", "creditAccountId", amount, "createdAt", "isDeleted", "approvalStatus") values ($1, $2, $1, 'journal', '2020-01-01', $3, $3, 98765, ${at}, $4, 'approved')`, [`v${++i}-${tag}`, A, acc, del]);
  await v(start(0)); await v(start(0)); await v(start(0), true); await v(`${start(0)} - interval '1 second'`); await v(start(5)); await v(start(5)); await v(start(5)); await v(`${start(5)} - interval '1 second'`);
  await q(`insert into public.employees (id, society_id, name, status, "isDeleted") values ($1, $2, 'गुप्त नाम', 'active', true), ($3, $4, 'गुप्त नाम', 'active', false)`, [`e1-${tag}`, A, `e2-${tag}`, B]);
  await q(`set local session_replication_role = origin`);
  const look = async (who) => { await be(who, null); return call('public.firm_society_overview()'); };
  let r = await look(fo); const of = (s) => r.societies?.find((x) => x.societyId === s);
  ok('six months, oldest first, cut at midnight IST; cancelled ones not counted', J(of(A)?.months) === '[3,0,0,0,1,2]', J(of(A)));
  ok('this month is the same figure as before', of(A)?.monthEntries === 2);
  ok('TAN / GSTIN / employees are yes or no (blank = no, a deleted employee = no)', of(A)?.tan === true && of(A).gstin === false && of(A).employees === false && of(B).tan === false && of(B).gstin === true && of(B).employees === true, J([of(A), of(B)]));
  ok('state and the day of linking', of(A)?.state === 'hr' && of(A).linkedOn === (await asOwner(`select (now() at time zone 'Asia/Kolkata')::date::text d`))[0].d, J(of(A)));
  ok('no number, name or amount leaves', !/RTKT|SECRET|गुप्त|98765/.test(JSON.stringify(r)));

  console.log('The mark');
  const mark = async (who, soc, item, on = true, tab = null) => { await be(who, tab); return call('public.firm_mark_filed($1, $2, $3)', [soc, item, on]); };
  const rows = (soc) => asOwner(`select "itemId", "filedBy", "filedAt", id from public.compliance_filings where society_id = $1`, [soc]);
  ok('owner marks without opening the society', (await mark(fo, A, 'gstr3b-2026-11'))?.ok === true);
  let x = await rows(A); ok('the society sees who marked it', x.length === 1 && x[0].filedBy === 'Firm Owner (CA Firm)' && x[0].itemId === 'gstr3b-2026-11', J(x));
  r = await mark(fo, A, 'gstr3b-2026-11'); ok('twice makes one', r?.already === true && (await rows(A)).length === 1, J(r));
  ok('staff with that society', (await mark(s1, A, 'tds-2026-11'))?.ok === true);
  r = await look(fo); ok('each login may take back only its own', of(A).filed.length === 2 && of(A).filed.find((m) => m.item === 'gstr3b-2026-11').undo === true && of(A).filed.find((m) => m.item === 'tds-2026-11').undo === false, J(of(A).filed));
  ok('… not another login\'s', (await mark(fo, A, 'tds-2026-11', false))?.error === 'mark_not_yours' && (await rows(A)).length === 2);
  await asOwner(`insert into public.compliance_filings (id, society_id, "itemId", "filedAt", "filedBy") values ($1, $2, 'pf-2026-11', (now() at time zone 'Asia/Kolkata')::date::text, 'Admin')`, [randomUUID(), A]);
  ok('… not the society\'s', (await mark(fo, A, 'pf-2026-11', false))?.error === 'mark_not_yours');
  ok('own, same day: taken back', (await mark(fo, A, 'gstr3b-2026-11', false))?.ok === true && (await rows(A)).length === 2);
  await mark(fo, A, 'gstr3b-2026-11'); await asOwner(`update public.compliance_filings set "filedAt" = ((now() at time zone 'Asia/Kolkata')::date - 1)::text where "itemId" = 'gstr3b-2026-11' and society_id = $1`, [A]);
  ok('own, yesterday: stays', (await mark(fo, A, 'gstr3b-2026-11', false))?.error === 'mark_not_yours');
  r = await look(fo); ok('… and is not offered', of(A).filed.find((m) => m.item === 'gstr3b-2026-11').undo === false);
  x = await asOwner(`select action, target, detail, by_email from public.firm_log where target = $1 order by id`, [A]); ok('every change is in firm_log', x.map((l) => l.action).join() === 'filed,filed,filed_undo,filed' && x[1].by_email === S1 && x[0].detail === 'gstr3b-2026-11', J(x));

  console.log('Who may not');
  const before = (await asOwner(`select count(*)::int n from public.compliance_filings`))[0].n;
  for (const [n, who, soc, want] of [['staff without that society', s2, A, 'society_gone'], ['another firm', f2, A, 'society_gone'], ['a society of another firm', fo, C, 'society_gone'], ['a society of nobody', fo, D, 'society_gone'], ['no such society', fo, randomUUID(), 'society_gone'], ['an auditing firm', fo, B, 'mark_not_writer'], ['a firm past its 30 days', fo, E, 'mark_not_writer']])
    { r = await mark(who, soc, 'esi-2026-11'); ok(n, r?.error === want, J(r)); }
  for (const [n, who] of [["a society's Admin", adm], ['2FA still owed', { ...fo, mfa_pending: true }], ['a session without 2FA', { ...fo, session_id: randomUUID() }]]) { r = await mark(who, A, 'esi-2026-11'); ok(n, /firm_not_signed_in/.test(r?.raised ?? ''), J(r)); }
  await tx.asAnon(); r = await call(`public.firm_mark_filed($1, 'esi-2026-11', true)`, [A]); ok('nobody signed in', /permission denied/.test(r?.raised ?? ''), J(r));
  let bad = []; for (const id of ['', null, 'x', 'gstr3b-2026-13', 'gstr3b-2026-11 ', "pf-2026-11' or 1=1", '24q-q5-2026', 'audit-1999', 'gstr3b-2026-11\nx']) { r = await mark(fo, A, id); if (r?.error !== 'bad_request') bad.push(`${id}: ${J(r)}`); } ok('only the calendar\'s own ids', bad.length === 0, bad.join(' | '));
  await asOwner(`update public.society_settings set "fyLocked" = true where society_id = $1`, [A]); r = await mark(fo, A, 'esi-2026-11'); ok('an audit-locked year', r?.error === 'fy_locked', J(r)); await asOwner(`update public.society_settings set "fyLocked" = false where society_id = $1`, [A]);
  await asOwner(`update public.firm_access_switch set enabled = false`); r = await mark(fo, A, 'esi-2026-11'); ok('the switch is off', /firm_access_off/.test(r?.raised ?? ''), J(r)); await asOwner(`update public.firm_access_switch set enabled = true`);
  await asOwner(`update public.firm_society_links set status = 'ended', ended_at = now() where society_id = $1`, [A]); r = await mark(fo, A, 'esi-2026-11'); ok('the society removed the firm', r?.error === 'society_gone', J(r));
  ok('none of these wrote anything', (await asOwner(`select count(*)::int n from public.compliance_filings`))[0].n === before);
  await asOwner(`update public.firm_society_links set status = 'active', ended_at = null where society_id = $1`, [A]);
  ok('all seven kinds of id are accepted', (await Promise.resolve().then(async () => { const out = []; for (const id of ['esi-2026-12', 'gstr1-2026-12', 'gstr3b-2026-12', 'pf-2026-12', 'tds-2026-12', '24q-q3-2026', 'itr-2026', 'audit-2026']) out.push((await mark(fo, A, id))?.ok); return out; })).every(Boolean));

  console.log('Speed');
  await owner(); await q(`set local session_replication_role = replica`);
  await q(`insert into public.vouchers (id, society_id, "voucherNo", type, date, "debitAccountId", "creditAccountId", amount, "createdAt", "approvalStatus") select 'big-' || g || '-${tag}', $1, g::text, 'journal', '2026-04-01', $2, $2, 1, now() - g * interval '5 minutes', 'approved' from generate_series(1, 50000) g`, [A, acc]);
  await q(`analyze public.vouchers`);
  const t = Date.now(); await look(fo); const ms = Date.now() - t; ok(`50,000 vouchers: ${ms} ms`, ms < 400);
});
console.log(`\nh-216: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
