// /super-admin, the platform owner's business page (migration 222): the arithmetic of lib/owner/board.ts, and its wiring.
// Run: node scripts/test-owner-panel.mjs   (npm run test:owner-panel)
import { readFileSync } from 'node:fs';
import { callList, callReason, daysBetween, niceTop, summarise } from '../src/lib/owner/board.ts';

let pass = 0, fail = 0;
const ok = (n, c, x = '') => { if (c) { pass++; console.log(`  ✓ ${n}`); } else { fail++; console.log(`  ✗ ${n} ${x}`); } };
const J = JSON.stringify, read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const today = '2026-12-20';
const soc = (id, o = {}) => ({ id, name: id, nameHi: null, type: 'pacs', state: 'hr', district: null, joined: '2026-05-01', demo: false, phone: null, contact: null, plan: 'trial', status: 'trialing', endsOn: '2026-12-31', firstEntry: null, lastEntry: null, entries: 0, entries30: 0, before30: 0, months: {}, paid: false, unpaid: null, call: null, ...o });
const working = { firstEntry: '2026-05-01', lastEntry: '2026-12-18', entries: 20, entries30: 5, months: { '2026-11': 9, '2026-12': 5 } };
const board = (societies, o = {}) => ({ today, societies, leads: [], income: [], partnerDuePaise: 0, lastOrderTest: null, lastOrderOn: null, ...o });

console.log('Figures');
let s = summarise(board([soc('a', working), soc('b', { joined: '2026-12-05' }), soc('c', { joined: '2026-11-25', entries: 3, firstEntry: '2026-11-25', lastEntry: '2026-11-25' }), soc('d', { ...working, demo: true, joined: '2026-12-01' })],
  { leads: ['2026-11-20', '2026-11-21', '2026-12-01'], income: [{ on: '2026-12-02', paise: 299900, society: 'a' }, { on: '2026-03-31', paise: 100, society: 'a' }, { on: '2026-12-03', paise: 999900, society: 'd' }] }));
ok('a demo society is in no figure', s.total === 3 && s.demo === 1 && s.working === 1 && s.months[5].societies === 1 && s.months[5].income === 2999 && s.months[5].entries === 5, J(s.months[5]));
ok('six months, this one last', s.months.map((m) => m.month).join() === '2026-07,2026-08,2026-09,2026-10,2026-11,2026-12');
ok('a month in progress is compared with the same days of the last one', s.lastMonthSoFar.leads === 1 && s.lastMonthSoFar.societies === 0, J(s.lastMonthSoFar));
ok('income of the financial year starts on 1 April', s.yearIncome === 2999, s.yearIncome);
ok('the steps never grow', s.funnel.map((x) => x.n).join() === '3,2,1,0' && s.funnel[2].n === s.working, J(s.funnel));
ok('every society is in exactly one joining month', s.cohorts.reduce((t, c) => t + c.joined, 0) === 3 && s.cohorts[0].month === null && s.cohorts[0].joined === 1, J(s.cohorts));
ok('started within a day of joining', s.quickStart.entered === 2 && s.quickStart.firstDay === 2, J(s.quickStart));
const cross = (t) => summarise({ ...board([soc('a', { joined: '2026-12-31' })]), today: t });
ok('the turn of the year', cross('2027-01-05').months[4].month === '2026-12' && cross('2027-01-05').months[4].societies === 1 && cross('2027-01-31').lastMonthSoFar.societies === 1 && cross('2027-01-30').lastMonthSoFar.societies === 0);
s = summarise(board([soc('p', { ...working, plan: 'plus', status: 'active', endsOn: '2027-01-10', paid: true }), soc('q', { ...working, plan: 'pro', status: 'active', endsOn: '2027-12-01' }), soc('r', { plan: 'plus', status: 'expired', endsOn: '2026-11-01', paid: true })]));
ok('paying = an invoice and a paid plan that runs; a plan given by hand is not', s.paying === 1 && s.funnel[3].n === 1, J(s.paying));
ok('renewals within 90 days, at the public price', s.renew90.n === 1 && s.renew90.rupees === 6999, J(s.renew90));
s = summarise(board([soc('f', { ...working, plan: 'legacy', endsOn: '2027-03-31' }), soc('g', { plan: 'legacy', endsOn: '2027-03-31' }), soc('h', { plan: 'legacy', endsOn: null })]));
ok('free plans that end together', J(s.freeEnds) === J({ on: '2027-03-31', days: 101, n: 2, working: 1 }), J(s.freeEnds));
ok('nobody at all: no crash, no NaN', !J(summarise(board([]))).includes('null,"NaN') && summarise(board([])).total === 0);
ok('days between dates, over a month and a year', daysBetween('2026-12-20', '2027-03-31') === 101 && daysBetween('2026-03-01', '2026-02-28') === -1);
ok('top of a chart', [0, 4, 5, 9, 11, 61, 1230, 63988].map(niceTop).join() === '4,4,5,10,20,80,2000,80000', [0, 4, 5, 9, 11, 61, 1230, 63988].map(niceTop).join());

console.log('Whom to call');
const why = (o) => callReason(soc('x', o), today)?.reason ?? null;
ok('new, never started', why({ joined: '2026-12-19' }) === 'new' && why({ joined: '2026-12-10' }) === 'never' && why({ joined: '2026-08-01' }) === null);
ok('an unfinished payment', why({ joined: '2026-08-01', unpaid: { on: '2026-12-18', plan: 'plus' } }) === 'unpaid');
ok('a plan about to end, only where they work', why({ ...working, endsOn: '2026-12-30' }) === 'plan_end' && why({ ...working, endsOn: '2027-02-01' }) === null && why({ joined: '2026-06-01', endsOn: '2026-12-30' }) === null);
ok('the free plans are spoken about 100 days ahead', why({ ...working, plan: 'legacy', endsOn: '2027-03-30' }) === 'plan_end' && why({ ...working, plan: 'legacy', endsOn: '2027-03-31' }) === null);
ok('stopped working', why({ entries: 41, firstEntry: '2026-06-01', lastEntry: '2026-12-04', endsOn: '2027-12-01' }) === 'stopped' && why({ entries: 3, firstEntry: '2026-06-01', lastEntry: '2026-12-04' }) === null && why({ entries: 41, firstEntry: '2026-06-01', lastEntry: '2026-08-01' }) === null);
const call = (result, nextOn) => ({ joined: '2026-12-10', call: { on: '2026-12-13', result, note: null, nextOn } });
ok('spoken to: away until the day, then back first', why(call('later', '2026-12-21')) === null && why(call('later', '2026-12-20')) === 'due' && why(call('no_answer', '2026-12-14')) === 'due');
ok('"got them started" and "not interested" come back only for a fresh reason', why(call('started', '2026-12-20')) === 'never' && why({ ...call('started', '2026-12-20'), joined: '2026-08-01' }) === null);
ok('a demo society is never called', why({ joined: '2026-12-19', demo: true }) === null);
ok('the order', callList(board([soc('n2', { joined: '2026-11-01' }), soc('n', { joined: '2026-12-18' }), soc('n0', { joined: '2026-12-20' }), soc('u', { unpaid: { on: '2026-12-18', plan: 'plus' } }), soc('d', call('later', '2026-12-20'))])).map((c) => c.society.id).join() === 'd,n0,n,u,n2');

console.log('Wiring');
const app = read('src/App.tsx'), sql = read('supabase/migrations/222_owner_panel.sql');
const routes = [...app.matchAll(/path="(\/super-admin[^"]*)" element=\{(<SuperAdminRoute><\w+>)/g)];
ok('every owner page is behind SuperAdminRoute, in the owner\'s own frame', routes.length === 8 && routes.every((m) => m[2] === '<SuperAdminRoute><OwnerLayout>'), J(routes.map((m) => m[1])));
const menu = [...read('src/components/owner/OwnerLayout.tsx').matchAll(/\['(\/super-admin[^']*)'/g)].map((m) => m[1]);
ok('the menu has every owner page', routes.every((m) => menu.includes(m[1])) && menu.length === routes.length, J(menu));
const fns = [...sql.matchAll(/create or replace function public\.(admin_owner_\w+)/g)].map((m) => m[1]);
ok('every function asks is_platform_admin() first', fns.length === 4 && fns.every((f) => /begin\n\s+if not public\.is_platform_admin\(\)/.test(sql.slice(sql.indexOf(`function public.${f}(`)))));
ok('the page calls exactly these functions', [...new Set(read('src/lib/owner/api.ts').match(/admin_owner_\w+(?=')/g))].sort().join() === [...fns].sort().join());
ok('the button to the owner\'s page is drawn for the owner only', /\{isSuperAdmin && \(\n\s+<Button[^\n]*navigate\('\/super-admin'\)/.test(read('src/components/layout/Header.tsx')));
console.log(`\nowner-panel: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
