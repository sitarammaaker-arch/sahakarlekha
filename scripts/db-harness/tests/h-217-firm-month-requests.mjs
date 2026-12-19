#!/usr/bin/env node
// 217 · the firm's month-closing checklist and its questions to the society. Local throwaway database, rolled back.
//   node scripts/db-harness/harness.mjs apply supabase/migrations/217_firm_month_and_requests.sql
//   node scripts/db-harness/tests/h-217-firm-month-requests.mjs
import { randomUUID } from 'node:crypto';
import { inRollback } from '../lib.mjs';
import { seedTenantTables } from '../tenant-rows.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log(`  ✓ ${name}`); } else { fail++; console.log(`  ✗ ${name} ${extra}`); } };
const J = (v) => JSON.stringify(v)?.slice(0, 500);

await inRollback(async (tx) => {
  if ((await tx.query(`select to_regclass('public.firm_terms') t`)).rows[0].t) await tx.query(`delete from public.firm_terms`);   // 218 has its own test
  const q = async (sql, p) => (await tx.query(sql, p)).rows;
  const tag = randomUUID().slice(0, 8), mail = (n) => `${n}-${tag}@harness.test`;
  const owner = async () => { await tx.asOwner(); await tx.query(`select set_config('request.headers', '', true)`); };
  const asOwner = async (sql, p) => { await owner(); return q(sql, p); };
  const be = async (claims, tab) => { await tx.as(claims); await tx.query(`select set_config('request.headers', $1, true)`, [JSON.stringify(tab ? { 'x-society-id': tab } : {})]); };
  const call = async (sql, p) => { const r = await tx.attempt(`select ${sql} v`, p); return r.ok ? r.rows[0].v : { raised: r.error.message }; };
  const token = async (email, s) => (await asOwner(`select public.custom_access_token_hook($1::jsonb) r`, [JSON.stringify({ claims: { email, session_id: s, role: 'authenticated' } })]))[0].r.claims;
  const signIn = async (email) => {
    const s = randomUUID(); await owner();
    await q(`insert into auth.sessions (id, created_at) values ($1, clock_timestamp())`, [s]);
    await q(`insert into public.mfa_verified_sessions (session_id, email) values ($1, $2)`, [s, email]);
    return token(email, s);
  };

  // A written, B audited, C another firm's, E set up by the firm (nobody of the society yet)
  const [A, B, C, E] = Array.from({ length: 4 }, () => randomUUID());
  for (const [s, n] of [[A, 'A'], [B, 'B'], [C, 'C'], [E, 'E']]) {
    await q(`insert into public.societies (id, name, registration_no, district, state) values ($1, $2, $3, 'x', 'hr')`, [s, `Harness ${n}`, `H217-${s}`]);
    await q(`insert into public.society_settings (id, society_id, name, "financialYear") values ($1, $1, $2, '2026-27') on conflict (id) do nothing`, [s, `Harness ${n}`]);
    if (s !== E) for (const role of ['admin', 'viewer']) await q(`insert into public.society_users (id, name, email, password, role, society_id, is_active) values ($1, $2, $3, '', $4, $5, true)`, [randomUUID(), `${role} ${n}`, mail(role + n), role, s]);
  }
  await seedTenantTables(tx, [A, B, C]);
  await q(`insert into public.firm_access_switch (id, enabled, note) values (true, true, 'harness') on conflict (id) do update set enabled = true`);
  const F = mail('firm'), S1 = mail('s1'), S2 = mail('s2'), F2 = mail('firm2');
  for (const e of [F, S1, S2, F2]) await q(`insert into auth.users (id, email) values ($1, $2)`, [randomUUID(), e]);
  const code = (await q(`select public.firm_admin_create('CA Firm', 'ca', $1, 'Firm Owner', 'x') c`, [F]))[0].c;
  const code2 = (await q(`select public.firm_admin_create('Other Firm', 'ca', $1, 'Other Owner', 'x') c`, [F2]))[0].c;
  await q(`select public.firm_admin_add_user($1, $2, 'Asha')`, [code, S1]); await q(`select public.firm_admin_add_user($1, $2, 'Ravi')`, [code, S2]);
  await q(`update public.firm_users set mfa_enabled = true where email = any($1)`, [[F, S1, S2, F2]]);
  const link = async (c, s, k, more = '') => q(`insert into public.firm_society_links (firm_id, society_id, kind, approved_by${more ? ', route, setup_until' : ''}) select id, $2, $3, 'harness'${more} from public.firms where code = $1`, [c, s, k]);
  await link(code, A, 'write'); await link(code, B, 'audit'); await link(code2, C, 'write'); await link(code2, A, 'audit'); await link(code, E, 'write', `, 'invite', now() + interval '20 days'`);
  await q(`insert into public.firm_staff_access (firm_user_id, link_id) select u.id, l.id from public.firm_users u, public.firm_society_links l where u.email = $1 and l.society_id = $2 and l.firm_id = u.firm_id`, [S1, A]);
  const fo = await signIn(F), s1 = await signIn(S1), s2 = await signIn(S2), f2 = await signIn(F2);
  const adm = await token(mail('adminA'), randomUUID()), viewer = await token(mail('viewerA'), randomUUID()), admB = await token(mail('adminB'), randomUUID());
  const firm = async (who, sql, p) => { await be(who, null); return call(sql, p); };

  console.log('The month');
  await owner(); await q(`set local session_replication_role = replica`);
  for (const t of ['vouchers', 'bank_reconciliations', 'accounts', 'voucher_attachments']) await q(`delete from public.${t} where society_id = any($1)`, [[A, B]]);
  const acc = (id, name, more = {}) => q(`insert into public.accounts (id, society_id, name, type, "parentId", "isGroup", "openingBalance", "openingBalanceType") values ($1, $2, $3, 'asset', $4, $5, $6, $7)`, [id, A, name, more.parent ?? null, more.group ?? false, more.open ?? 0, more.side ?? 'debit']);
  await acc('3302', 'Bank', { group: true, open: 999 }); await acc('b1', 'PNB', { parent: '3302', open: 100.10 }); await acc('b2', 'HDFC', { parent: '3302' }); await acc('b3', 'Unused bank', { parent: '3302' });
  await acc('3301', 'Cash'); await acc('1100', 'Share', { open: 100.10, side: 'credit' });
  let i = 0; const v = (date, dr, cr, amt, more = {}) => q(`insert into public.vouchers (id, society_id, "voucherNo", type, date, "debitAccountId", "creditAccountId", amount, lines, "isDeleted", "approvalStatus") values ($1, $2, $1, 'journal', $3, $4, $5, $6, $7, $8, $9)`,
    [`m${++i}-${tag}`, A, date, dr, cr, amt, JSON.stringify(more.lines ?? []), more.del ?? false, more.st ?? null]);
  await v('2026-11-10', '3301', '1100', 50.55); await v('2026-11-30', '3301', '1100', 10, { lines: [{ accountId: '3301', type: 'Dr', amount: 10.1 }, { accountId: 'b2', type: 'Cr', amount: 4.05 }, { accountId: '1100', type: 'Cr', amount: 6.05 }] });
  await q(`set local session_replication_role = origin`);
  const month = async (who, soc, m) => firm(who, 'public.firm_month_view($1, $2)', [soc, m]);
  let r = await month(fo, A, '2026-11');
  ok('tallies: openings, plain vouchers and multi-line ones, to the paisa', Number(r.difference) === 0 && r.pending === 0, J(r));
  ok('banks: ledgers under 3302 that were used, not the group and not the unused one', J(r.banks) === '[{"ok":false,"name":"HDFC"},{"ok":false,"name":"PNB"}]', J(r.banks));
  await owner(); await q(`set local session_replication_role = replica`);
  await v('2026-11-30', '3301', null, 7); await v('2026-12-01', '3301', null, 500); await v('2026-11-12', '3301', null, 900, { del: true }); await v('2026-11-12', '3301', null, 800, { st: 'rejected' }); await v('2026-11-12', '3301', null, 600, { st: 'pending' }); await v('2026-12-02', '3301', '1100', 1, { st: 'pending' });
  const rec = (b, d, yes, del = false) => q(`insert into public.bank_reconciliations (id, society_id, "bankAccountId", "asOfDate", "isReconciled", "isDeleted") values ($1, $2, $3, $4, $5, $6)`, [randomUUID(), A, b, d, yes, del]);
  await rec('b1', '2026-11-29', true); await rec('b1', '2026-11-30', false); await rec('b1', '2026-12-05', true, true); await rec('b2', '2026-12-03', true);
  await q(`set local session_replication_role = origin`);
  r = await month(fo, A, '2026-11');
  ok('a one-sided voucher of the month shows; later, cancelled, rejected and pending ones do not count', Number(r.difference) === 7, J(r));
  ok('waiting for approval, up to the month\'s end', r.pending === 1, J(r));
  ok('a bank counts only with a saved, tallied reconciliation reaching the last day', J(r.banks) === '[{"ok":true,"name":"HDFC"},{"ok":false,"name":"PNB"}]', J(r.banks));
  ok('no balance, narration or amount leaves', Object.keys(r).sort().join() === 'banks,difference,marks,month,ok,pending', Object.keys(r).join());
  r = await month(fo, A, '2026-12'); ok('this month can be looked at', Number(r.difference) === 507 && r.pending === 2, J(r));
  let bad = []; for (const m of ['2099-01', '2026-13', '2026-1', '', null, "2026-11' or 1=1"]) { r = await month(fo, A, m); if (r?.error !== 'bad_request') bad.push(`${m}: ${J(r)}`); } ok('only a real month, not a coming one', bad.length === 0, bad.join());

  console.log('Ticks');
  const tick = (who, soc, item, on = true, m = '2026-11') => firm(who, 'public.firm_month_tick($1, $2, $3, $4)', [soc, m, item, on]);
  ok('not finished before the three are ticked', (await tick(fo, A, 'done'))?.error === 'month_not_ready');
  for (const [w, t] of [[fo, 'bills'], [s1, 'cash'], [s1, 'cash'], [fo, 'review']]) await tick(w, A, t);
  r = await month(s1, A, '2026-11'); ok('the whole firm sees who ticked', r.marks?.length === 3 && r.marks.find((m) => m.item === 'cash').by === 'Asha', J(r));
  ok('finished', (await tick(s1, A, 'done'))?.ok === true);
  const of = async (who, s) => (await firm(who, 'public.firm_society_overview()')).societies?.find((x) => x.societyId === s);
  ok('the summary says which month is finished', (await of(fo, A))?.doneMonth === '2026-11');
  await tick(fo, A, 'bills', false); r = await month(fo, A, '2026-11'); ok('taking one back opens the month again', !r.marks.some((m) => ['bills', 'done'].includes(m.item)) && r.marks.length === 2 && (await of(fo, A)).doneMonth === null, J(r));
  ok('another month is its own', (await month(fo, A, '2026-10')).marks.length === 0);

  console.log('Asking');
  const ask = (who, soc, t) => firm(who, 'public.firm_request_add($1, $2)', [soc, t]);
  const list = (who, soc) => firm(who, 'public.firm_request_list($1)', [soc]);
  r = await ask(s1, A, '  खाद की खरीद   का बिल भेजें\n'); const id = r.id; ok('staff asks', r.ok === true, J(r));
  ok('an auditing firm may ask too', (await ask(fo, B, 'कैश बुक की फ़ोटो भेजें'))?.ok === true);
  ok('a society with nobody in it cannot be asked', (await ask(fo, E, 'बिल भेजें'))?.error === 'request_nobody');
  bad = []; for (const t of ['', 'ab', 'x'.repeat(501), 'see http://x.y', 'www.evil.in देखें', '<b>x</b>', null]) if ((await ask(fo, A, t))?.error !== 'request_text') bad.push(String(t).slice(0, 12)); ok('no links, no tags, 3 to 500 letters', bad.length === 0, bad.join());
  const other = (await ask(f2, A, 'दूसरी firm का सवाल')).id;
  r = await list(fo, A); ok('the firm sees its own lines only', r.requests?.length === 1 && r.requests[0].body === 'खाद की खरीद का बिल भेजें' && r.requests[0].askedBy === 'Asha' && r.requests[0].files === 0, J(r));
  let o = await of(fo, A); ok('the summary counts them', o.asked === 1 && o.answered === 0, J(o));

  console.log('The society answers');
  const soc = async (who, sql, p, tab = null) => { await be(who, tab); return call(sql, p); };
  r = await soc(adm, 'public.society_request_list()'); ok('the Admin sees the lines of both linked firms', r.canAnswer === true && r.requests.length === 2 && r.requests.some((x) => x.firm === 'CA Firm'), J(r));
  r = await soc(viewer, 'public.society_request_list()'); ok('a viewer sees them but may not answer', r.canAnswer === false && r.requests.length === 2, J(r));
  ok('… and the server holds that', (await soc(viewer, 'public.society_request_answer($1, $2)', [id, 'x']))?.error === 'request_not_yours');
  r = await soc(admB, 'public.society_request_list()'); ok('another society sees only its own', r.requests.length === 1 && r.requests[0].body.startsWith('कैश'), J(r));
  ok('… and cannot answer this one', (await soc(admB, 'public.society_request_answer($1, $2)', [id, 'x']))?.error === 'request_gone');
  ok('an empty answer needs a photo', (await soc(adm, 'public.society_request_answer($1, $2)', [id, '  ']))?.error === 'answer_empty');
  ok('a very long one is refused', (await soc(adm, 'public.society_request_answer($1, $2)', [id, 'क'.repeat(1001)]))?.error === 'answer_long');
  await be(adm, null); const up = await tx.attempt(`insert into public.voucher_attachments (id, society_id, "voucherId", path, "fileName") values ($1, $2, $3, $4, 'bill.jpg')`, [randomUUID(), A, `freq-${id}`, `${A}/freq-${id}/x.jpg`]); ok('a photo goes in through the ordinary bill policy', up.ok, up.error?.message);
  ok('now an answer without words is enough', (await soc(adm, 'public.society_request_answer($1, $2)', [id, '']))?.ok === true);
  ok('and it can be corrected until the firm closes it', (await soc(adm, 'public.society_request_answer($1, $2)', [id, 'बिल लगा दिया']))?.ok === true);
  r = await list(s1, A); ok('the firm sees the answer, who gave it, and that there is a file', r.requests[0].status === 'answered' && r.requests[0].answer === 'बिल लगा दिया' && r.requests[0].answeredBy === 'admin A' && r.requests[0].files === 1, J(r));
  o = await of(fo, A); ok('the summary: one answered', o.asked === 0 && o.answered === 1, J(o));
  await be(s1, null); let x = await tx.attempt('select 1 from public.voucher_attachments'); ok('without opening the society the file row stays closed', x.ok && x.rowCount === 0, J(x.rows));
  await be(await token(S1, s1.session_id), null); await call('public.firm_open_society($1)', [A]); const inA = await token(S1, s1.session_id);
  await be(inA, A); x = await tx.attempt(`select 1 from public.voucher_attachments where "voucherId" = $1`, [`freq-${id}`]); ok('with it open, the firm reads it', x.ok && x.rowCount === 1, x.error?.message);
  r = await call('public.society_request_list()'); ok('… and on the society\'s page sees its own lines only, without an answer box', r.canAnswer === false && r.requests.length === 1 && r.requests[0].id === id, J(r));
  ok('… and cannot answer for the society', (await call('public.society_request_answer($1, $2)', [id, 'x']))?.error === 'request_not_yours');
  ok('closing', (await firm(s1, 'public.firm_request_close($1, $2)', [A, id]))?.ok === true && (await list(fo, A)).requests[0].status === 'closed');
  ok('… ends it: no more answers', (await soc(adm, 'public.society_request_answer($1, $2)', [id, 'x']))?.error === 'request_gone');
  ok("another firm's line cannot be closed", (await firm(fo, 'public.firm_request_close($1, $2)', [A, other]))?.error === 'request_gone');

  console.log('Who may not');
  const every = (s) => [['view', 'public.firm_month_view($1, $2)', [s, '2026-11']], ['tick', 'public.firm_month_tick($1, $2, $3, true)', [s, '2026-11', 'cash']], ['list', 'public.firm_request_list($1)', [s]], ['add', 'public.firm_request_add($1, $2)', [s, 'बिल भेजें']], ['close', 'public.firm_request_close($1, $2)', [s, other]]];
  for (const [n, who, s] of [['staff without that society', s2, A], ["another firm's society", fo, C], ['no such society', fo, randomUUID()]]) { bad = []; for (const [k, sql, p] of every(s)) { r = await firm(who, sql, p); if (r?.error !== 'society_gone') bad.push(`${k}: ${J(r)}`); } ok(n, bad.length === 0, bad.join(' | ')); }
  for (const [n, who] of [["a society's Admin", adm], ['2FA still owed', { ...fo, mfa_pending: true }]]) { bad = []; for (const [k, sql, p] of every(A)) { r = await firm(who, sql, p); if (!/firm_not_signed_in/.test(r?.raised ?? '')) bad.push(`${k}: ${J(r)}`); } ok(n, bad.length === 0, bad.join(' | ')); }
  ok('an auditing firm ticks nothing', (await tick(fo, B, 'cash'))?.error === 'mark_not_writer');
  await tx.asAnon(); bad = []; for (const [k, sql, p] of [...every(A), ['s-list', 'public.society_request_list()', []], ['s-answer', 'public.society_request_answer($1, $2)', [id, 'x']]]) { r = await call(sql, p); if (!/permission denied/.test(r?.raised ?? '')) bad.push(k); } ok('nobody signed in', bad.length === 0, bad.join());
  bad = []; for (const who of [fo, adm]) for (const t of ['firm_month_marks', 'firm_requests']) for (const sql of [`select * from public.${t}`, `insert into public.${t} default values`, `delete from public.${t}`]) { await be(who, null); x = await tx.attempt(sql); if (x.ok || !/permission denied/.test(x.error.message)) bad.push(sql); } ok('the tables are closed to every login', bad.length === 0, bad.join(' | '));
  await be(fo, null); x = await tx.attempt(`select public._firm_user_link(null, $1)`, [A]); ok('the inner function too', !x.ok && /permission denied/.test(x.error.message));
  await asOwner(`insert into public.firm_requests (link_id, society_id, body, asked_by, asked_email) select l.id, l.society_id, 'भरना ' || g, 'x', 'x' from public.firm_society_links l, generate_series(1, 30) g where l.society_id = $1 and l.kind = 'write'`, [A]);
  ok('not more than 30 open at a time', (await ask(fo, A, 'एक और'))?.error === 'request_limit');
  await asOwner(`update public.firm_society_links set status = 'ended', ended_at = now() where society_id = $1 and kind = 'write'`, [A]);
  r = await soc(adm, 'public.society_request_list()'); ok('a removed firm\'s lines leave the society\'s list', r.requests.length === 1 && r.requests[0].id === other, J(r));

  console.log('Speed');
  await asOwner(`update public.firm_society_links set status = 'active', ended_at = null where society_id = $1 and kind = 'write'`, [A]); await q(`set local session_replication_role = replica`);
  await q(`insert into public.vouchers (id, society_id, "voucherNo", type, date, "debitAccountId", "creditAccountId", amount, lines) select 'big-' || g || '-${tag}', $1, g::text, 'journal', '2026-05-01', '3301', '1100', 2, '[{"accountId":"3301","type":"Dr","amount":2},{"accountId":"1100","type":"Cr","amount":2}]' from generate_series(1, 50000) g`, [A]); await q(`analyze public.vouchers`);
  const t0 = Date.now(); r = await month(fo, A, '2026-11'); const ms = Date.now() - t0; ok(`50,000 vouchers: ${ms} ms`, ms < 1500 && Number(r.difference) === 7, J(r));
});
console.log(`\nh-217: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
