#!/usr/bin/env node
// 220 · a firm applies and the platform admin gets a mail. Local database, rolled back.
//   node scripts/db-harness/harness.mjs apply supabase/migrations/220_firm_application_mail.sql && node scripts/db-harness/tests/h-220-firm-application-mail.mjs
import { randomUUID } from 'node:crypto';
import { inRollback } from '../lib.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log(`  ✓ ${name}`); } else { fail++; console.log(`  ✗ ${name} ${extra}`); } };
const J = (v) => JSON.stringify(v)?.slice(0, 400);

await inRollback(async (tx) => {
  const q = async (sql, p) => (await tx.query(sql, p)).rows;
  const tag = randomUUID().slice(0, 8), mail = (n) => `${n}-${tag}@harness.test`;
  const apply = async (n) => { await tx.asAnon(); const r = await tx.attempt(`select public.firm_apply($1, 'ca', 'R. Gupta', $2, '+91 98765 43210', 'Karnal', 4) v`, [`Firm ${n}`, mail(n)]); await tx.asOwner(); return r.ok ? r.rows[0].v : { raised: r.error.message }; };
  const box = () => q(`select recipient, status, payload, idempotency_key from public.notification_outbox where template_key = 'firm_application' order by (payload ->> 'waiting')::int, recipient`);
  await q(`update public.platform_admins set is_active = false`); await q(`delete from public.firm_applications`); await q(`delete from public.notification_outbox`);

  let r = await apply('a0'); ok('no active admin: the application is saved, no mail', r.ok === true && (await box()).length === 0, J(r));
  await q(`insert into public.platform_admins (email, is_active) values ($1, true), ($2, false)`, [`Boss-${tag}@harness.test`, mail('old')]);
  r = await apply('a1'); let b = await box(), p = b[0]?.payload;
  ok('one mail, to the active admin only', r.ok === true && b.length === 1 && b[0].recipient === mail('boss'), J(b));
  ok('what it says', p?.firm_name === 'Firm a1' && p.kind === 'ca' && p.place === 'Karnal' && p.societies === 4 && p.waiting === 2 && p.last === false, J(p));
  ok('no phone and no email of the applicant', !/98765|a1-/.test(JSON.stringify(p)), J(p));
  r = await apply('a1'); ok('pressed twice: no second mail', r.ok === true && (await box()).length === 1);

  const claimed = await q(`select recipient, template_key from public.claim_outbox(20, 90)`);
  ok('it is sent although the admin never confirmed the address', claimed.length === 1 && claimed[0].template_key === 'firm_application', J(claimed));
  await q(`select public.enqueue_notification(null, 'weekly_digest', $1, '{}', $2)`, [mail('boss'), randomUUID()]); await q(`select * from public.claim_outbox(20, 90)`);
  ok('any other mail to an unconfirmed address is still skipped', (await q(`select status from public.notification_outbox where template_key = 'weekly_digest'`))[0].status === 'skipped');

  for (let i = 2; i <= 13; i++) await apply(`a${i}`);
  b = await box(); ok('ten mails in 24 hours and no more; the tenth says so', b.length === 10 && b.filter((x) => x.payload.last).length === 1 && b.at(-1).payload.last === true, J(b.map((x) => x.payload.last)));
  ok('… and every application is kept', (await q(`select count(*)::int n from public.firm_applications`))[0].n === 14);
  await q(`update public.notification_outbox set created_at = now() - interval '25 hours'`); await apply('b1'); ok('a day later mails go again', (await box()).length === 11);

  await q(`alter table public.notification_outbox rename to notification_outbox_x`); r = await apply('b2');
  await q(`alter table public.notification_outbox_x rename to notification_outbox`);
  ok('the mail queue broken: the application is still saved', r.ok === true && (await q(`select 1 from public.firm_applications where email = $1`, [mail('b2')])).length === 1, J(r));
  const bad = []; for (const role of ['anon', 'authenticated', 'service_role']) { await tx.query(`set local role ${role}`); const x = await tx.attempt('select public._firm_application_mail()'); await tx.asOwner(); if (x.ok || !/permission denied/.test(x.error.message)) bad.push(role); } ok('nobody can call the function', bad.length === 0, bad.join());
});
console.log(`220 firm application mail: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
