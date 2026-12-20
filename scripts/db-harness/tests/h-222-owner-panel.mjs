#!/usr/bin/env node
// 222 · the platform owner's business page. Local database, rolled back.
//   node scripts/db-harness/harness.mjs apply supabase/migrations/222_owner_panel.sql && node scripts/db-harness/tests/h-222-owner-panel.mjs
import { randomUUID } from 'node:crypto';
import { inRollback } from '../lib.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log(`  ✓ ${name}`); } else { fail++; console.log(`  ✗ ${name} ${extra}`); } };
const J = (v) => JSON.stringify(v)?.slice(0, 500);

await inRollback(async (tx) => {
  const q = async (sql, p) => (await tx.query(sql, p)).rows;
  const tag = randomUUID().slice(0, 8), mail = (n) => `${n}-${tag}@harness.test`;
  const sys = async (sql, p) => { await tx.asOwner(); return q(sql, p); };
  const call = async (who, sql, p) => { if (who) await tx.as(who); else await tx.asAnon(); const r = await tx.attempt(`select ${sql} v`, p); return r.ok ? r.rows[0].v : { raised: r.error.message }; };
  await q(`insert into public.platform_admins (email) values ($1)`, [mail('boss')]);
  const boss = { email: mail('boss').toUpperCase(), role: 'authenticated', session_id: 'b' }, adm = { email: mail('adm'), role: 'authenticated', session_id: 'a', user_role: 'admin' };
  await q(`set local session_replication_role = replica`);
  const soc = async (name, o = {}) => { const s = randomUUID(); await q(`insert into public.societies (id, name, registration_no, district, state, phone, created_at) values ($1, $2, $3, 'Karnal', 'hr', $4, (now() at time zone 'UTC') - make_interval(days => $5))`, [s, name, `H222-${s}`, o.phone ?? null, o.days ?? 40]); await q(`insert into public.society_settings (id, society_id, name, phone, "societyType", state, created_at) values ($1, $1, $2, $3, 'pacs', 'hr', null) on conflict (id) do update set created_at = null, phone = excluded.phone`, [s, name, o.setPhone ?? null]); return s; };
  const vou = (s, days, n = 1) => q(`insert into public.vouchers (id, society_id, type, date, amount, "createdAt") select gen_random_uuid()::text, $1, 'journal', '2026-06-10', 777001, (now() at time zone 'UTC') - make_interval(days => $2) from generate_series(1, $3)`, [s, days, n]);
  const A = await soc('A', { phone: '+91 98765 43210' }), B = await soc('B', { setPhone: '09123456780', phone: '1' }), C = await soc('C', { days: 2 });
  await q(`insert into public.society_users (name, email, password, role, society_id, is_active) values ('Clerk', $1, '', 'accountant', $2, true), ('Secretary', $3, '', 'admin', $2, true)`, [mail('clerk'), A, mail('adm')]);
  await vou(A, 3, 4); await vou(A, 35, 2); await vou(B, 45, 6);
  await q(`insert into public.subscriptions (society_id, plan, status, period_end) values ($1, 'legacy', 'active', '2027-03-31T18:29:59Z') on conflict (society_id) do update set plan = 'legacy', status = 'active', period_end = excluded.period_end`, [A]);
  const order = (id, s, test, status, ago) => q(`insert into public.orders (id, society_id, plan, amount, status, is_test, created_at, updated_at) values ($1, $2, 'plus', 1, $3, $4, now() - make_interval(days => $5), now() - make_interval(days => $5))`, [`${id}-${tag}`, s, status, test, ago]);

  console.log('Who may ask');
  const all = [['public.admin_owner_board()', []], ['public.admin_owner_counts()', []], ['public.admin_owner_demo($1, true)', [A]], [`public.admin_owner_called($1, 'new', 'later')`, [A]]];
  for (const [n, who] of [["a society's admin", adm], ['nobody signed in', null], ['the owner who still owes a 2FA code', { ...boss, mfa_pending: true }]]) { const bad = []; for (const [sql, p] of all) { const r = await call(who, sql, p); if (!/not_platform_admin|permission denied/.test(r?.raised ?? '')) bad.push(J(r)); } ok(`${n}: refused everywhere`, bad.length === 0, bad.join(' | ')); }
  const shut = []; for (const who of [boss, adm]) for (const t of ['owner_society_marks', 'owner_followups']) { await tx.as(who); const x = await tx.attempt(`select * from public.${t}`); if (x.ok) shut.push(t); } ok('both tables are closed to every login', shut.length === 0, shut.join());

  console.log('The board');
  const board = () => call(boss, 'public.admin_owner_board()'); let b = await board(); const one = (s) => b.societies?.find((x) => x.id === s); let a = one(A);
  ok('a society: entries, last 30 days, the 30 before', a?.entries === 6 && a.entries30 === 4 && a.before30 === 2, J(a ?? b));
  ok('entries by month add up', Object.values(a.months).reduce((x, y) => x + y, 0) === 6, J(a.months));
  ok('its plan and last day, in Indian time', a.plan === 'legacy' && a.endsOn === '2027-03-31', J(a));
  ok('the phone is cleaned; the one in the settings first', a.phone === '9876543210' && one(B).phone === '9123456780', J([a.phone, one(B).phone]));
  ok('the contact is the admin, not the clerk', a.contact?.name === 'Secretary', J(a.contact));
  ok('a new society without entries', one(C).entries === 0 && one(C).firstEntry === null && one(C).call === null && one(C).demo === false, J(one(C)));
  ok('the day of joining comes from the society, though its settings row has none', (await sys(`select ((now() at time zone 'Asia/Kolkata')::date - $1::date) d`, [one(C).joined]))[0].d === 2, J(one(C).joined));
  ok('no voucher amount anywhere', !JSON.stringify(b).includes('777001'));

  console.log('Payments');
  await sys('select 1'); await order('t', A, true, 'created', 1); await order('u', A, null, 'created', 2); b = await board(); ok('test orders and unknown ones are not "unfinished"', one(A).unpaid === null && b.lastOrderTest === true, J(one(A).unpaid));
  await sys('select 1'); await order('r', A, false, 'created', 0); b = await board(); ok('a live one is', one(A).unpaid?.plan === 'plus' && b.lastOrderTest === false, J(one(A).unpaid));
  await sys(`insert into public.orders (id, society_id, plan, amount, status, is_test, created_at, updated_at) values ($1, $2, 'plus', 1, 'paid', false, now(), now() + interval '1 minute')`, [`p-${tag}`, A]); b = await board(); ok('… until one is paid', one(A).unpaid === null, J(one(A).unpaid));
  let r = await call(boss, 'public.admin_owner_counts()'); ok('a paid order without an invoice waits in the menu', r.invoices >= 1 && typeof r.firms === 'number' && typeof r.feedback === 'number', J(r));

  console.log('Demo and calls');
  r = await call(boss, 'public.admin_owner_demo($1, true)', [B]); b = await board(); ok('marked demo', r.ok === true && one(B).demo === true && one(A).demo === false, J(r));
  await call(boss, 'public.admin_owner_demo($1, false)', [B]); b = await board(); ok('… and back', one(B).demo === false);
  r = await call(boss, 'public.admin_owner_demo($1, true)', [randomUUID()]); ok('an unknown society: refused', r.error === 'owner_society_gone', J(r));
  const days = async (res) => { const x = await call(boss, `public.admin_owner_called($1, 'never', $2, ' hello ')`, [C, res]); return x.ok ? (await sys(`select ($1::date - (now() at time zone 'Asia/Kolkata')::date) d`, [x.nextOn]))[0].d : x.error; };
  ok('each result has its own next day', J([await days('no_answer'), await days('later'), await days('started'), await days('not_interested'), await days('x')]) === '[1,7,14,180,"bad_request"]');
  await sys(`update public.owner_followups set at = at - interval '1 hour' where result <> 'later'`); b = await board(); ok('the newest call shows, with its note', one(C).call?.result === 'later' && one(C).call.note === 'hello', J(one(C).call));
  ok('who called is kept', (await sys(`select distinct by_email from public.owner_followups where society_id = $1`, [C])).map((x) => x.by_email).join() === mail('boss'));
  r = await call(boss, `public.admin_owner_called($1, 'never', 'later', $2)`, [C, 'x'.repeat(301)]); ok('a note too long: refused', r.error === 'bad_request');
});
console.log(`222 owner panel: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
