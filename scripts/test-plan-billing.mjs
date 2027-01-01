// Plan & Billing page: the figure shown before payment is the figure the server charges, and the plan is easy to find.
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { planQuote, planThatFits, planGaps, PAID_PLANS } from '../src/lib/billing/planQuote.ts';
import { PLAN_CATALOG, LEGACY_NOTICE_DAYS, PLAN_PAGE, priceLabel } from '../src/lib/plans.ts';
import { SELLER_GST_RATE_PCT } from '../src/lib/seller.ts';
import { PLAN_CARDS } from '../src/content/planCards.ts';
import { totalWithGstPaise } from '../supabase/functions/_shared/invoice-core.mjs';

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.error(`  ✗ ${m}`); } };
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

// 1. The server's OWN lines, run against the page's quote.
const co = read('supabase/functions/create-order/index.ts');
const consts = ['PRICE_INR', 'RANK', 'PERIOD_MONTHS'].map((n) => co.match(new RegExp(`^const ${n}\\b[^;]*;`, 'm'))?.[0] ?? '');
ok(consts.every(Boolean), 'create-order: price, rank and period found');
const a = co.indexOf('    const curPlan: string | null'), b = co.indexOf('    // Prices are "+ GST"');
ok(a > 0 && b > a, 'create-order: the price rule found');
const js = ts.transpileModule(`${consts.join('\n')}\nfunction rule(plan: string, cur: any, now: Date) {\n${co.slice(a, b)}\nreturn { kind, rupees, end: setEnd.getTime() }; }`, { compilerOptions: { target: 'ES2022' } }).outputText;
const server = new Function(`${js}; return rule;`)();
const now = new Date('2027-01-01T12:00:00+05:30');
const ends = [null, -400, -8, -1, 0.5, 3, 19.4, 89, 200, 365, 700].map((d) => d == null ? null : new Date(now.getTime() + d * 86_400_000).toISOString());
let n = 0;
for (const cur of ['trial', 'legacy', 'starter', 'plus', 'pro']) for (const end of ends) for (const t of PAID_PLANS) {
  if (PAID_PLANS.indexOf(t) < PAID_PLANS.indexOf(cur)) continue;   // the page offers no downgrade
  const s = server(t, { plan: cur, period_end: end }, now), q = planQuote(t, cur, end, now);
  ok(s.kind === q.kind && s.rupees === q.rupees && s.end === q.end.getTime(), `${cur} → ${t}, end ${end}: server ${JSON.stringify(s)} page ${q.kind} ${q.rupees}`);
  ok(q.totalPaise === totalWithGstPaise(s.rupees, SELLER_GST_RATE_PCT), `${cur} → ${t}, end ${end}: total with GST`);
  n++;
}
ok(n > 100, `cases run (${n})`);
ok(planQuote('starter', 'trial', null, now).totalPaise === 353882, 'Starter total ₹3,538.82 (the live order of 2027-01-01)');
ok(planQuote('plus', 'legacy', ends[7], now).freeDaysLost === 89 && planQuote('plus', 'plus', ends[7], now).freeDaysLost === 0, 'free days that a new plan does not carry over are reported');

// 2. The suggestion
const U = (activeUsers, branches = 0, employees = 0) => ({ activeUsers, branches, employees });
ok(planThatFits(U(null)) === null, 'user count unknown → no suggestion');
ok(planThatFits(U(1)) === 'starter' && planThatFits(U(1, 1)) === 'starter', 'one user → Starter, never a dearer plan');
ok(planThatFits(U(2)) === 'plus' && planThatFits(U(6)) === 'plus' && planThatFits(U(1, 0, 2)) === 'plus', '2–6 users or payroll → Plus');
ok(planThatFits(U(7)) === 'pro' && planThatFits(U(1, 2)) === 'pro', 'more than 6 users or several branches → Pro');
for (const u of [U(1), U(3, 0, 1), U(8, 3, 2)]) ok(planGaps(planThatFits(u), u).length === 0, 'the suggested plan leaves no gap');
ok(planGaps('starter', U(8, 2, 1)).join() === 'users,payroll,branches' && planGaps('pro', U(50, 9, 9)).length === 0, 'gaps are named before payment');

// 3. One description of each plan, at the catalogue price
for (const c of PLAN_CARDS) ok(c.price === priceLabel(PLAN_CATALOG[c.id].price), `${c.id}: card price = catalogue`);
ok(read('src/pages/Pricing.tsx').includes('PLAN_CARDS.map(') && read('src/pages/PlanBilling.tsx').includes('PLAN_CARDS'), 'Pricing and Plan & Billing read the same cards');

// 4. Easy to find, for those who may buy
ok(PLAN_PAGE === '/plan-billing' && read('src/App.tsx').includes('path="/plan-billing" element={<ProtectedRoute><PlanBilling /></ProtectedRoute>}'), 'the page is behind login');
ok(/!user\?\.firm && can\('userMgmt'\) && <DropdownMenuItem onClick=\{\(\) => navigate\(PLAN_PAGE\)\}/.test(read('src/components/layout/Header.tsx')), 'profile menu has it, only for who may buy');
ok(read('src/pages/UserManagement.tsx').includes('<Link to={PLAN_PAGE}>'), 'User Management (linked from older emails) points to it');
const page = read('src/pages/PlanBilling.tsx');
ok(/const canBuy = can\('userMgmt'\) && !user\?\.firm;/.test(page) && page.indexOf('if (!canBuy)') < page.indexOf('<CheckoutBuyerDialog'), 'the page itself refuses everyone else');
ok(page.includes('SELLER_NAME') && page.includes('/refund-policy'), 'who is paid and the refund policy are on the page');
ok(LEGACY_NOTICE_DAYS === 60, 'legacy societies are told 60 days before');
ok(!/User Management/.test(read('src/lib/ledger/postVoucherMessages.ts')), 'the "expired" message names the new page');

console.log(`plan-billing: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
