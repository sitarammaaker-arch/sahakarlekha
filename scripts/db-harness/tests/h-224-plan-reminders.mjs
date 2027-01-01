#!/usr/bin/env node
// 224 · emails before a trial / free period / plan ends. Local database, rolled back.
//   node scripts/db-harness/harness.mjs apply supabase/migrations/224_plan_reminders.sql && node scripts/db-harness/tests/h-224-plan-reminders.mjs
import { randomUUID } from 'node:crypto';
import { inRollback } from '../lib.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log(`  ✓ ${name}`); } else { fail++; console.log(`  ✗ ${name} ${extra}`); } };
const J = (v) => JSON.stringify(v)?.slice(0, 400);
const addDays = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const END = '2027-06-30';

await inRollback(async (tx) => {
  const q = async (sql, p) => (await tx.query(sql, p)).rows;
  const tag = randomUUID().slice(0, 8), mail = (n) => `${n}-${tag}@harness.test`;
  await q(`delete from public.notification_outbox`); await q(`delete from public.subscriptions`);
  const verify = (n) => q(`insert into public.email_verifications (email, verified_at) values (lower($1), now()) on conflict (email) do update set verified_at = now()`, [mail(n)]);
  const user = (soc, n, role, active = true, verified = true) => (async () => {
    await q(`insert into public.society_users (id, society_id, email, role, name, is_active, password) values (gen_random_uuid(), $1, $2, $3, $4, $5, '')`, [soc, mail(n), role, n, active]);
    if (verified) await verify(n);
  })();
  const society = async (plan, end = `${END} 23:59:59+05:30`, status = plan === 'trial' ? 'trialing' : 'active') => {
    const id = randomUUID();
    await q(`insert into public.societies (id, name, registration_no, district, state) values ($1::uuid, $2, $1::uuid::text, 'Karnal', 'hr')`, [id, `Soc ${plan}`]);
    await q(`delete from public.subscriptions where society_id = $1`, [id]);
    await q(`insert into public.subscriptions (society_id, plan, status, period_end) values ($1, $2, $3, $4)`, [id, plan, status, end]);
    return id;
  };
  const run = async (day) => (await q(`select public.enqueue_plan_reminders($1::date) n`, [day]))[0].n;
  const box = (soc) => q(`select recipient, payload, idempotency_key k from public.notification_outbox where society_id = $1 and template_key = 'plan_reminder' order by created_at, recipient`, [soc]);

  const S = {};
  for (const p of ['trial', 'legacy', 'plus']) { S[p] = await society(p); await user(S[p], `a-${p}`, 'admin'); }
  const open = await society('legacy', null), gone = await society('trial', `${END} 23:59:59+05:30`, 'expired');
  await user(open, 'open', 'admin'); await user(gone, 'gone', 'admin');
  const sent = { trial: [], legacy: [], plus: [] };
  for (let d = -70; d <= 12; d++) {
    const day = addDays(END, d); await run(day); await run(day);
    for (const p of Object.keys(sent)) { const n = (await box(S[p])).length; if (n > sent[p].length) sent[p].push(-d); }
  }
  ok('trial: 7, 2, after the end, before the pause', J(sent.trial) === '[7,2,-1,-5]', J(sent.trial));
  ok('legacy: 60, 30, 15, 3, then the same two', J(sent.legacy) === '[60,30,15,3,-1,-5]', J(sent.legacy));
  ok('paid: 30, 15, 3, then the same two', J(sent.plus) === '[30,15,3,-1,-5]', J(sent.plus));
  ok('one email per stage though the job ran twice a day', (await box(S.legacy)).length === 6);
  ok('no end date, or already expired: nothing', (await box(open)).length === 0 && (await box(gone)).length === 0);
  const p0 = (await box(S.legacy)).find((x) => x.k.includes(':60:')).payload;
  ok('payload: names, plan, dates', p0.last_day === END && p0.pause_day === '2027-07-07' && p0.days_left === 60 && p0.plan === 'legacy' && p0.society_name === 'Soc legacy', J(p0));

  await q(`update public.subscriptions set period_end = period_end + interval '1 year' where society_id = $1`, [S.plus]);
  await run(addDays(END, 1)); const before = (await box(S.plus)).length;
  await run(addDays('2028-06-30', -30)); ok('renewed: quiet, then next year’s stages start afresh', before === 5 && (await box(S.plus)).length === 6);

  const W = await society('plus');
  await user(W, 'adm', 'admin'); await user(W, 'sec', 'secretary'); await user(W, 'acc', 'accountant'); await user(W, 'off', 'admin', false); await user(W, 'unv', 'admin', true, false);
  await run(addDays(END, -20));
  ok('admin and secretary only; active and verified only', J((await box(W)).map((x) => x.recipient)) === J([mail('adm'), mail('sec')]), J(await box(W)));
  ok('a missed day is caught up (20 days left, so the 30-day notice)', (await box(W))[0].k.includes(':30:') && (await box(W))[0].payload.days_left === 20);
  await verify('unv'); await run(addDays(END, -19));
  ok('verified later: that stage still reaches them, nobody else again', (await box(W)).length === 3);
  const late = await society('trial', '2027-06-30 20:00:00+00'); await user(late, 'late', 'admin'); await run('2027-06-29');
  ok('the last day is the day in India', (await box(late))[0]?.payload.last_day === '2027-07-01', J(await box(late)));

  const claimed = await q(`select template_key from public.claim_outbox(50, 90)`);
  ok('the worker can claim them', claimed.some((c) => c.template_key === 'plan_reminder'));
  for (const role of ['anon', 'authenticated']) { await tx.query(`set local role ${role}`); const x = await tx.attempt('select public.enqueue_plan_reminders()'); await tx.asOwner(); ok(`${role} cannot run it`, !x.ok && /permission denied/.test(x.error.message)); }
});
console.log(`224 plan reminders: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
