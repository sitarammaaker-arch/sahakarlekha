#!/usr/bin/env node
// 223 · the day a society joined, when its stored date was filled in one go. Local database, rolled back.
//   node scripts/db-harness/harness.mjs apply supabase/migrations/223_society_joined_at.sql && node scripts/db-harness/tests/h-223-society-joined-at.mjs
import { randomUUID } from 'node:crypto';
import { inRollback } from '../lib.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log(`  ✓ ${name}`); } else { fail++; console.log(`  ✗ ${name} ${extra}`); } };
await inRollback(async (tx) => {
  const q = async (sql, p) => (await tx.query(sql, p)).rows;
  const tag = randomUUID().slice(0, 8), boss = `boss-${tag}@harness.test`;
  await q(`insert into public.platform_admins (email) values ($1)`, [boss]); await q('set local session_replication_role = replica');
  const soc = async (n, at, login, settings = null) => { const s = randomUUID(); await q(`insert into public.societies (id, name, registration_no, district, state, created_at) values ($1, $2, $4, 'x', 'hr', $3)`, [s, n, at, `H223-${s}`]); await q(`insert into public.society_settings (id, society_id, name, created_at) values ($1, $1, $2, $3) on conflict (id) do update set created_at = excluded.created_at`, [s, n, settings]);
    if (login) { const e = `${n}-${tag}@Harness.test`; await q(`insert into public.society_users (name, email, password, role, society_id, is_active) values ('x', $1, '', 'admin', $2, true)`, [e.toLowerCase(), s]); await q(`insert into auth.users (id, email, created_at) values ($1, $2, $3)`, [randomUUID(), e.toLowerCase(), login]); } return s; };
  const one = '2026-09-28 17:54:19.430123';
  const A = await soc('a', one, '2026-08-19T01:56:00Z'), B = await soc('b', one, '2026-09-19T20:00:00Z'), C = await soc('c', one, null), D = await soc('d', '2026-11-19 20:30:00', '2026-01-01T00:00:00Z'), E = await soc('e', null, null, '2026-07-04T17:04:00Z');
  await tx.as({ email: boss, role: 'authenticated', session_id: 'b' });
  const b = (await q('select public.admin_owner_board() v'))[0].v, day = (s) => b.societies.find((x) => x.id === s)?.joined;
  ok('filled in one go: the day of the first login account', day(A) === '2026-08-19', day(A));
  ok('… in Indian time', day(B) === '2026-09-20', day(B));
  ok('… with no login, the stored date', day(C) === '2026-09-28', day(C));
  ok('a date of its own stands, though the person had an older login', day(D) === '2026-11-20', day(D));
  ok('no date on the society: the settings row', day(E) === '2026-07-04', day(E));
  const list = await q('select id, created_at from public.get_all_societies()');
  ok('the Societies page has the same dates', new Date(list.find((x) => x.id === A).created_at).toISOString() === '2026-08-19T01:56:00.000Z' && list.every((x) => x.created_at !== null || !b.societies.find((y) => y.id === x.id).joined));
  await tx.as({ email: 'x@harness.test', role: 'authenticated', session_id: 'x' });
  const no = []; for (const s of ['select * from public.get_all_societies()', 'select public.admin_owner_board()', `select public._society_joined_at('x')`]) { const r = await tx.attempt(s); if (r.ok) no.push(s); } ok('closed to everybody else', no.length === 0, no.join());
  await tx.asOwner(); ok('nothing stored was changed', (await q(`select count(*)::int n from public.societies where created_at = $1`, [one]))[0].n === 3);
});
console.log(`223 society joined at: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
