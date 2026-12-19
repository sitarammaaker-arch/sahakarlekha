#!/usr/bin/env node
// 219 · a firm applies, the platform admin approves, the owner joins; and the pilot's 60-day trial. Local database, rolled back.
//   node scripts/db-harness/harness.mjs apply supabase/migrations/219_firm_applications.sql && node scripts/db-harness/tests/h-219-firm-applications.mjs
import { randomUUID } from 'node:crypto';
import { inRollback } from '../lib.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log(`  ✓ ${name}`); } else { fail++; console.log(`  ✗ ${name} ${extra}`); } };
const J = (v) => JSON.stringify(v)?.slice(0, 400);

await inRollback(async (tx) => {
  const q = async (sql, p) => (await tx.query(sql, p)).rows;
  const tag = randomUUID().slice(0, 8), mail = (n) => `${n}-${tag}@harness.test`;
  const sys = async (sql, p) => { await tx.asOwner(); return q(sql, p); };
  const call = async (who, sql, p) => { if (who) await tx.as(who); else await tx.asAnon(); await tx.query(`select set_config('request.headers', '{}', true)`); const r = await tx.attempt(`select ${sql} v`, p); return r.ok ? r.rows[0].v : { raised: r.error.message }; };
  await q(`insert into public.platform_admins (email) values ($1)`, [mail('boss')]);
  const boss = { email: mail('boss'), role: 'authenticated', session_id: 'b' }, stranger = { email: mail('nobody'), role: 'authenticated', session_id: 'n' };
  const APPLY = 'public.firm_apply($1, $2, $3, $4, $5, $6, $7)', form = (o = {}) => { const f = { firm: 'Gupta & Co', kind: 'ca', owner: 'R. Gupta', email: mail('gupta'), phone: '+91 98765 43210', place: 'Karnal', n: 4, ...o }; return [f.firm, f.kind, f.owner, f.email, f.phone, f.place, f.n]; };

  console.log('Applying');
  let r = await call(null, APPLY, form({ email: `  ${mail('GUPTA')} ` })); ok('anybody can apply', r.ok === true, J(r));
  r = await call(null, APPLY, form()); ok('twice from one email: the same answer, one line', r.ok === true && (await sys(`select count(*)::int n from public.firm_applications where email = $1`, [mail('gupta')]))[0].n === 1, J(r));
  let bad = []; for (const [o, want] of [[{ firm: 'x' }, 'apply_names'], [{ owner: 'see www.x.in' }, 'apply_names'], [{ place: '<b>' }, 'apply_names'], [{ kind: 'bank' }, 'bad_request'], [{ n: -1 }, 'bad_request'], [{ n: null }, 'bad_request'], [{ email: 'x' }, 'apply_email'], [{ phone: '123' }, 'apply_phone']]) { r = await call(null, APPLY, form({ email: mail('z'), ...o })); if (r.error !== want) bad.push(`${want}: ${J(r)}`); } ok('what is not accepted', bad.length === 0, bad.join(' | '));
  await sys(`insert into auth.users (id, email) values ($1, $2)`, [randomUUID(), mail('known')]);
  r = await call(null, APPLY, form({ email: mail('known') })); ok('a known email gets the same answer as any other', J(r) === '{"ok":true}', J(r));

  console.log('The admin panel');
  for (const [n, who] of [['a stranger', stranger], ['nobody signed in', null]]) { bad = []; for (const [sql, p] of [['public.admin_firm_board()', []], ['public.admin_firm_decide($1, true)', [randomUUID()]], ['public.admin_firm_resend($1)', [randomUUID()]], ['public.admin_firm_set_active($1, false)', [randomUUID()]], [`public.admin_firm_switch(true, 'xyz')`, []]]) { r = await call(who, sql, p); if (!/not_platform_admin|permission denied/.test(r?.raised ?? '')) bad.push(`${sql}: ${J(r)}`); } ok(`${n}: refused everywhere`, bad.length === 0, bad.join(' | ')); }
  const board = () => call(boss, 'public.admin_firm_board()');
  r = await board(); const app = (e) => r.applications.find((a) => a.email === mail(e)); const g = app('gupta'), k = app('known'); ok('the admin sees the applications, and which email is already in use', g?.phone && g.societies === 4 && g.emailFree === true && k.emailFree === false, J([g, k]));
  r = await call(boss, 'public.admin_firm_decide($1, true)', [k.id]); ok('an email already in use cannot become a firm', r.error === 'staff_email', J(r));
  r = await call(boss, 'public.admin_firm_decide($1, false)', [k.id]); ok('declined', r.ok === true);
  r = await call(boss, 'public.admin_firm_decide($1, true)', [g.id]); ok('approved', r.ok === true, J(r));
  r = await call(boss, 'public.admin_firm_decide($1, true)', [g.id]); ok('… only once', r.error === 'apply_gone');
  const token = async () => (await sys(`select payload from public.notification_outbox where recipient = $1 order by created_at desc limit 1`, [mail('gupta')]))[0]?.payload;
  const p1 = await token(); ok('the mail carries the owner\'s link', /^[0-9a-f]{48}$/.test(p1?.token) && p1.owner === true && p1.firm_name === 'Gupta & Co', J(p1));
  r = await board(); const firm = r.firms.find((f) => f.invited?.email === mail('gupta')); ok('the panel shows the firm as waiting for its owner', firm && firm.owner === null && firm.termsAt === null, J(firm));
  ok('the token is not in the panel', !JSON.stringify(r).includes(p1.token));
  await sys(`update public.notification_outbox set status = 'sent' where recipient = $1`, [mail('gupta')]);
  r = await call(boss, 'public.admin_firm_resend($1)', [firm.id]); const all = (await sys(`select payload ->> 'token' t from public.notification_outbox where recipient = $1`, [mail('gupta')])).map((x) => x.t); const t2 = all.find((t) => t !== p1.token);
  ok('sent again: a new link, the old one is dead', r.ok === true && !!t2 && (await call(null, 'public.firm_staff_invite_read($1)', [p1.token])) === null, J(r));
  r = await call(null, 'public.firm_staff_invite_read($1)', [t2]); ok('the link says: owner', r?.owner === true && r.firmName === 'Gupta & Co', J(r));
  r = await call(null, 'public.firm_staff_invite_accept($1, $2, $3)', [t2, 'R. Gupta', 'secret12']); ok('joins', r.ok === true, J(r));
  ok('… as owner of that firm', (await sys(`select role, firm_id from public.firm_users where email = $1`, [mail('gupta')]))[0]?.role === 'owner');
  r = await call(boss, 'public.admin_firm_resend($1)', [firm.id]); ok('nothing left to send', r.error === 'apply_gone');
  // an ordinary staff invitation still makes staff
  const tok = 'a'.repeat(48); await sys(`insert into public.firm_staff_invites (firm_id, email, name, token_hash, expires_at) values ($1, $2, 'Asha', encode(extensions.digest($3, 'sha256'), 'hex'), now() + interval '1 day')`, [firm.id, mail('asha'), tok]);
  r = await call(null, 'public.firm_staff_invite_read($1)', [tok]); await call(null, 'public.firm_staff_invite_accept($1, $2, $3)', [tok, 'Asha', 'secret12']); ok('a staff invitation still makes staff', r.owner === false && (await sys(`select role from public.firm_users where email = $1`, [mail('asha')]))[0]?.role === 'staff');

  r = await call(boss, `public.admin_firm_switch(true, 'x')`); ok('the switch needs a reason', r.error === 'switch_note');
  r = await call(boss, `public.admin_firm_switch(true, 'pilot')`); let w = (await sys(`select enabled, note from public.firm_access_switch`))[0]; ok('the switch turns, with who did it', r.ok === true && w.enabled === true && w.note.includes('pilot') && w.note.includes(mail('boss')), J(w));
  r = await call(boss, 'public.admin_firm_set_active($1, false)', [firm.id]); ok('one firm stopped', r.ok === true && (await sys(`select status from public.firms where id = $1`, [firm.id]))[0].status === 'suspended'); await call(boss, 'public.admin_firm_set_active($1, true)', [firm.id]);

  console.log('60 days for the societies');
  const soc = async (plan = 'trial', end = `now() + interval '30 days'`, status = 'trialing') => { const s = randomUUID(); await sys(`insert into public.societies (id, name, registration_no, district, state) values ($1, 'H', $2, 'x', 'hr')`, [s, `H219-${s}`]); await q(`insert into public.subscriptions (society_id, plan, status, period_end, source) values ($1, $2, $3, ${end}, 'trial') on conflict (society_id) do update set plan = excluded.plan, status = excluded.status, period_end = excluded.period_end`, [s, plan, status]); return s; };
  const link = (s) => sys(`insert into public.firm_society_links (firm_id, society_id, kind, approved_by) values ($1, $2, 'write', 'x')`, [firm.id, s]);
  const sub = async (s) => (await sys(`select plan, status, round(extract(epoch from period_end - now()) / 86400)::int d from public.subscriptions where society_id = $1`, [s]))[0];
  const A = await soc(), alone = await soc(); await link(A); ok('before the terms are accepted: 30 days as ever', (await sub(A)).d === 30, J(await sub(A)));
  await sys(`insert into public.firm_terms_accepted (firm_id, firm_name, version, by_name, by_email, text_hi, text_en, at) values ($1, 'x', 'v1', 'x', 'x', 'x', 'x', now() - interval '10 days')`, [firm.id]);
  ok('the firm accepts: its trial societies get the firm\'s 60 days', (await sub(A)).d === 50, J(await sub(A)));
  const late = await soc('trial', `now() - interval '20 days'`, 'expired'), paid = await soc('plus', `now() + interval '5 days'`, 'active'), long = await soc('trial', `now() + interval '90 days'`);
  for (const s of [late, paid, long]) await link(s);
  ok('a trial that had ended opens again', J(await sub(late)) === '{"plan":"trial","status":"trialing","d":50}', J(await sub(late)));
  ok('a paid plan is not touched', J(await sub(paid)) === '{"plan":"plus","status":"active","d":5}', J(await sub(paid)));
  ok('a longer trial is not cut', (await sub(long)).d === 90); ok('a society without a firm is not touched', (await sub(alone)).d === 30);
  await sys(`update public.subscriptions set period_start = now(), period_end = now() + interval '30 days' where society_id = $1`, [A]); ok('the reset when the office-bearer joins does not shorten it', (await sub(A)).d === 50, J(await sub(A)));
  await sys(`update public.subscriptions set plan = 'starter', status = 'active', period_end = now() + interval '3 days' where society_id = $1`, [A]); ok('buying a plan works as before', J(await sub(A)) === '{"plan":"starter","status":"active","d":3}', J(await sub(A)));
  await sys(`update public.firm_terms_accepted set at = now() - interval '61 days' where firm_id = $1`, [firm.id]); const over = await soc('trial', `now() - interval '1 day'`, 'grace'); await link(over); ok('after the 60 days nothing is extended', J(await sub(over)) === '{"plan":"trial","status":"grace","d":-1}', J(await sub(over)));
  bad = []; for (const who of [boss, stranger]) for (const sql of ['select * from public.firm_applications', `update public.firm_applications set status = 'approved'`]) { await tx.as(who); const x = await tx.attempt(sql); if (x.ok || !/permission denied/.test(x.error.message)) bad.push(sql); } ok('the table is closed to every login', bad.length === 0, bad.join());
});
console.log(`\nh-219: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
