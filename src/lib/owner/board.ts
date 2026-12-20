/**
 * The platform owner's business page (migration 222): the arithmetic. PURE.
 *
 * The server sends one row per society; every figure on the page is counted here from those rows, so a society marked "demo"
 * is out of all of them at once. "Working" means: at least one entry in the last 30 days.
 */
import { PLAN_CATALOG, type PlanId } from '../plans.ts';

export type CallResult = 'started' | 'later' | 'no_answer' | 'not_interested';
export type CallReason = 'due' | 'new' | 'unpaid' | 'plan_end' | 'stopped' | 'never';

export interface OwnerSociety {
  id: string; name: string; nameHi: string | null; type: string | null; state: string | null; district: string | null;
  joined: string | null; demo: boolean; phone: string | null; contact: { name: string; email: string } | null;
  plan: string | null; status: string | null; endsOn: string | null;
  firstEntry: string | null; lastEntry: string | null; entries: number; entries30: number; before30: number;
  /** entries by month, 'YYYY-MM' → count, for the last six months */
  months: Record<string, number>;
  paid: boolean; unpaid: { on: string; plan: string } | null;
  call: { on: string; result: CallResult; note: string | null; nextOn: string } | null;
}
export interface OwnerBoard {
  today: string; societies: OwnerSociety[]; leads: string[]; income: { on: string; paise: number; society: string }[];
  partnerDuePaise: number; lastOrderTest: boolean | null; lastOrderOn: string | null;
}

const num = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 86_400_000;
/** Whole days from a to b (both YYYY-MM-DD). */
export const daysBetween = (a: string, b: string): number => num(b) - num(a);
const addMonths = (ym: string, n: number): string => { const i = +ym.slice(0, 4) * 12 + +ym.slice(5, 7) - 1 + n; return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`; };

export const isWorking = (s: OwnerSociety): boolean => s.entries30 > 0;
/** The plan is one somebody pays for and it has not run out. */
const onPaidPlan = (s: OwnerSociety): boolean => ['starter', 'plus', 'pro', 'enterprise'].includes(s.plan ?? '') && s.status !== 'expired';

export interface MonthRow { month: string; societies: number; working: number; entries: number; leads: number; income: number }
export interface Step { key: 'joined' | 'entered' | 'working' | 'paying'; n: number }
export interface Cohort { month: string | null; joined: number; entered: number; working: number }
export interface PlanGroup { key: 'trial' | 'trial_over' | 'free' | 'starter' | 'plus' | 'pro' | 'enterprise' | 'none'; n: number; working: number }
export interface Summary {
  total: number; working: number; paying: number; demo: number;
  months: MonthRow[];
  /** the same days of last month: 1st to today's date, so a month in progress is compared fairly */
  lastMonthSoFar: { societies: number; leads: number; income: number };
  yearIncome: number;
  funnel: Step[]; cohorts: Cohort[]; plans: PlanGroup[];
  states: { key: string; n: number }[]; types: { key: string; n: number }[];
  /** free ('legacy') plans that end on the nearest day */
  freeEnds: { on: string; days: number; n: number; working: number } | null;
  trialWorking: number; renew90: { n: number; rupees: number }; unfinished: number;
  /** of the societies that ever made an entry, how many did so within a day of joining */
  quickStart: { entered: number; firstDay: number };
  /** societies that joined 4 to 6 months ago, and how many still work */
  older: { joined: number; working: number };
}

const tally = (xs: (string | null)[]) => { const m = new Map<string, number>(); for (const x of xs) { const k = x || ''; m.set(k, (m.get(k) ?? 0) + 1); } return [...m].map(([key, n]) => ({ key, n })).sort((a, b) => b.n - a.n || a.key.localeCompare(b.key)); };
export const planGroup = (s: OwnerSociety): PlanGroup['key'] =>
  s.plan === 'trial' ? (s.status === 'expired' || s.status === 'grace' ? 'trial_over' : 'trial') : s.plan === 'legacy' ? 'free' : s.plan === 'starter' || s.plan === 'plus' || s.plan === 'pro' || s.plan === 'enterprise' ? s.plan : 'none';

export function summarise(b: OwnerBoard): Summary {
  const all = b.societies.filter((s) => !s.demo), demoIds = new Set(b.societies.filter((s) => s.demo).map((s) => s.id));
  const income = b.income.filter((i) => !demoIds.has(i.society));
  const now = b.today.slice(0, 7), day = b.today.slice(8, 10), prev = addMonths(now, -1);
  const months = Array.from({ length: 6 }, (_, i) => addMonths(now, i - 5));
  const soFar = (d: string | null) => d !== null && d.slice(0, 7) === prev && d.slice(8, 10) <= day;
  const rupees = (xs: { paise: number }[]) => xs.reduce((t, x) => t + x.paise, 0) / 100;
  const fyStart = `${+b.today.slice(5, 7) >= 4 ? b.today.slice(0, 4) : +b.today.slice(0, 4) - 1}-04-01`;
  const count = (f: (s: OwnerSociety) => boolean) => all.filter(f).length;
  const cohort = (month: string | null, xs: OwnerSociety[]): Cohort => ({ month, joined: xs.length, entered: xs.filter((s) => s.entries > 0).length, working: xs.filter(isWorking).length });
  const free = all.filter((s) => s.plan === 'legacy' && s.endsOn && s.endsOn >= b.today).sort((x, y) => x.endsOn!.localeCompare(y.endsOn!));
  const sameDay = free.filter((s) => s.endsOn === free[0]?.endsOn);
  const renew = all.filter((s) => onPaidPlan(s) && s.endsOn && daysBetween(b.today, s.endsOn) >= 0 && daysBetween(b.today, s.endsOn) <= 90);
  const old = all.filter((s) => s.joined && s.joined.slice(0, 7) >= addMonths(now, -6) && s.joined.slice(0, 7) <= addMonths(now, -4));
  const keys: PlanGroup['key'][] = ['free', 'trial', 'trial_over', 'starter', 'plus', 'pro', 'enterprise', 'none'];
  return {
    total: all.length, working: count(isWorking), paying: count((s) => s.paid && onPaidPlan(s)), demo: demoIds.size,
    months: months.map((m) => ({ month: m, societies: count((s) => s.joined?.slice(0, 7) === m), working: count((s) => (s.months[m] ?? 0) > 0), entries: all.reduce((t, s) => t + (s.months[m] ?? 0), 0), leads: b.leads.filter((d) => d.slice(0, 7) === m).length, income: rupees(income.filter((i) => i.on.slice(0, 7) === m)) })),
    lastMonthSoFar: { societies: count((s) => soFar(s.joined)), leads: b.leads.filter(soFar).length, income: rupees(income.filter((i) => soFar(i.on))) },
    yearIncome: rupees(income.filter((i) => i.on >= fyStart)),
    funnel: [{ key: 'joined', n: all.length }, { key: 'entered', n: count((s) => s.entries > 0) }, { key: 'working', n: count(isWorking) }, { key: 'paying', n: count((s) => isWorking(s) && s.paid && onPaidPlan(s)) }],
    cohorts: [cohort(null, all.filter((s) => !s.joined || s.joined.slice(0, 7) < months[0])), ...months.map((m) => cohort(m, all.filter((s) => s.joined?.slice(0, 7) === m)))],
    plans: keys.map((key) => { const xs = all.filter((s) => planGroup(s) === key); return { key, n: xs.length, working: xs.filter(isWorking).length }; }).filter((p) => p.n > 0),
    states: tally(all.map((s) => s.state)), types: tally(all.map((s) => s.type)),
    freeEnds: free.length ? { on: free[0].endsOn!, days: daysBetween(b.today, free[0].endsOn!), n: sameDay.length, working: sameDay.filter(isWorking).length } : null,
    trialWorking: count((s) => planGroup(s) === 'trial' && isWorking(s)),
    renew90: { n: renew.length, rupees: renew.reduce((t, s) => t + (PLAN_CATALOG[s.plan as PlanId]?.price ?? 0), 0) },
    unfinished: count((s) => s.unpaid !== null),
    quickStart: { entered: count((s) => s.firstEntry !== null && s.joined !== null), firstDay: count((s) => s.firstEntry !== null && s.joined !== null && daysBetween(s.joined, s.firstEntry) <= 1) },
    older: { joined: old.length, working: old.filter(isWorking).length },
  };
}

export interface Call { society: OwnerSociety; reason: CallReason; days: number }
const ORDER: CallReason[] = ['due', 'new', 'unpaid', 'plan_end', 'stopped', 'never'];

/** Why to call this society today, or null. `days` is the number the sentence needs. */
export function callReason(s: OwnerSociety, today: string): { reason: CallReason; days: number } | null {
  if (s.demo) return null;
  if (s.call) {
    if (s.call.nextOn > today) return null;                                           // spoken to; not yet time again
    if (s.call.result === 'later' || s.call.result === 'no_answer') return { reason: 'due', days: daysBetween(s.call.on, today) };
  }
  const age = s.joined ? daysBetween(s.joined, today) : 9999, idle = s.lastEntry ? daysBetween(s.lastEntry, today) : null;
  if (s.entries === 0 && age <= 7) return { reason: 'new', days: age };
  if (s.unpaid) return { reason: 'unpaid', days: daysBetween(s.unpaid.on, today) };
  // a plan about to end is worth a call only where the software is used; the free plans need longer to talk about
  const left = s.endsOn ? daysBetween(today, s.endsOn) : null;
  if (isWorking(s) && left !== null && left >= 0 && left <= (s.plan === 'legacy' ? 100 : 14)) return { reason: 'plan_end', days: left };
  if (idle !== null && idle >= 15 && idle <= 60 && s.entries >= 10) return { reason: 'stopped', days: idle };
  if (s.entries === 0 && age <= 90) return { reason: 'never', days: age };
  return null;
}

/** Today's calls: the most useful first, and within one reason the most recent first. */
export function callList(b: OwnerBoard): Call[] {
  return b.societies.flatMap((society) => { const r = callReason(society, b.today); return r ? [{ society, ...r }] : []; })
    .sort((x, y) => ORDER.indexOf(x.reason) - ORDER.indexOf(y.reason) || x.days - y.days || x.society.name.localeCompare(y.society.name));
}

/** A round number at or above v, for the top of a chart. */
export function niceTop(v: number): number {
  if (v <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(v));
  return p * ([1, 2, 4, 5, 8, 10].find((k) => k * p >= v) ?? 10);
}
