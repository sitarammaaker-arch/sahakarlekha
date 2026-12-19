/**
 * The firm's dashboard (migration 216): the due dates of every linked society, side by side. PURE.
 *
 * The dates come from the society's own calendar engine (buildComplianceCalendar, RULE 2), so the firm and the society
 * see the same ones. Two rules are the firm's own:
 *   • a date that fell before the society linked the firm, unmarked, is `before`: told apart, never counted as missed;
 *   • the board looks AHEAD days forward, no further.
 *
 * Where each date comes from. tds, 24q, audit: COMPLIANCE_SOURCES (complianceReminders.ts). Read 2026-12-19 for this page:
 *   gstr1  11th  Notification 83/2020-Central Tax (quarterly filers: 13th after the quarter)
 *                https://gstcouncil.gov.in/sites/default/files/2024-05/notfctn-83-central-tax-english-2020.pdf
 *   gstr3b 20th  CGST Rules, rule 61(1)(i) (quarterly filers: 22nd / 24th after the quarter, by State)
 *                https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/rules/cgst_rules/active/chapter8/rule61_v1.00.html
 *   pf     15th  Employees' Provident Funds Scheme 2026, G.S.R. 525(E) of 29.06.2026, page 77: "within fifteen days of the close of every month"
 *                https://egazette.gov.in/WriteReadData/2026/273957.pdf
 *   esi    15th  ESI (General) Regulations 2026, regulation 19: "within 15 days of the last day of the calendar month". Read in
 *                the gazetted draft of 13.07.2026 (https://egazette.gov.in/WriteReadData/2026/274902.pdf); the final text
 *                of 21.11.2026 was seen only in law firms' summaries, which give the same 15 days.
 *   itr    31 Oct  Income-tax Act 2025, section 263(1)(c) Table Sl. 3: a person audited "under this Act or under any other law"
 *                https://www.incometaxindia.gov.in/w/section-263-72
 */
import { buildComplianceCalendar } from '../complianceCalendar.ts';
import { tr } from '../uiLang.ts';
import type { SocietySummary } from './overview.ts';

export type DueState = 'done' | 'late' | 'soon' | 'up';
export interface Due {
  key: string; societyId: string; itemId: string; short: string; title: string; period: string;
  dueDate: string; daysLeft: number; state: DueState; by: string | null; undo: boolean;
  /** fell due before the society linked the firm, and nobody marked it */
  before: boolean;
}
export const AHEAD = 33;
export const BACK = 14;
export const IDLE_DAYS = 15;

const NAMES: Record<string, [short: string, hi: string, en: string]> = {
  tds: ['TDS', 'TDS जमा', 'TDS deposit'], '24q': ['24Q', 'Form 138 (पहले 24Q)', 'Form 138 (earlier 24Q)'], gstr1: ['GSTR-1', 'GSTR-1', 'GSTR-1'],
  gstr3b: ['GSTR-3B', 'GSTR-3B', 'GSTR-3B'], pf: ['PF', 'PF जमा', 'EPF payment'], esi: ['ESI', 'ESI जमा', 'ESI payment'],
  itr: ['ITR', 'आयकर return', 'Income-tax return'], audit: ['Audit', 'सहकारी ऑडिट', 'Co-operative audit'],
};
const HI = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];
const HI3 = ['जन', 'फ़र', 'मार्च', 'अप्रै', 'मई', 'जून', 'जुल', 'अग', 'सितं', 'अक्टू', 'नवं', 'दिसं'];
const EN3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const num = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d) / 86400000; };
export const dayGap = (from: string, to: string): number => num(to.slice(0, 10)) - num(from.slice(0, 10));
export const addDays = (iso: string, n: number): string => new Date((num(iso) + n) * 86400000).toISOString().slice(0, 10);
/** '2026-12-07' → '7 दिसं' / '7 Dec' */
export const shortDay = (iso: string): string => { const [, m, d] = iso.split('-').map(Number); return `${d} ${tr(HI3[m - 1], EN3[m - 1])}`; };

/** The id says the period: gstr3b-2026-11, 24q-q3-2026, audit-2026. */
function periodOf(itemId: string, en: string): string {
  const m = /^\w+-(\d{4})-(\d{2})$/.exec(itemId);
  return m ? tr(`${HI[Number(m[2]) - 1]} ${m[1]}`, en) : en;
}

export function firmDues(societies: SocietySummary[], today: string): Due[] {
  const out: Due[] = [];
  for (const s of societies) {
    if (!s.linkedOn) continue;   // the server has no 216 yet
    const marks = new Map((s.filed ?? []).map((f) => [f.item, f]));
    for (const it of buildComplianceCalendar(today, { hasEmployees: s.employees, tan: s.tan, gstin: s.gstin }, { filedIds: [...marks.keys()], windowFwdDays: AHEAD })) {
      const mark = marks.get(it.id);
      const [short, hi, en] = NAMES[it.id.split('-')[0]] ?? [it.category, it.title, it.title];
      out.push({
        key: `${s.societyId}:${it.id}`, societyId: s.societyId, itemId: it.id, short, title: tr(hi, en), period: periodOf(it.id, it.period),
        dueDate: it.dueDate, daysLeft: it.daysLeft, state: mark ? 'done' : it.daysLeft < 0 ? 'late' : it.daysLeft <= 7 ? 'soon' : 'up',
        by: mark?.by ?? null, undo: mark?.undo === true, before: !mark && it.dueDate < s.linkedOn,
      });
    }
  }
  return out;
}

/** '12 दिन निकले' · 'आज' · 'कल तक' · '4 दिन बाकी' */
export function whenText(d: Due): string {
  if (d.state === 'done') return tr('भर दिया', 'Filed');
  const n = d.daysLeft;
  return n < 0 ? tr(`${-n} दिन निकले`, `${-n} ${n === -1 ? 'day' : 'days'} over`) : n === 0 ? tr('आज', 'Today') : n === 1 ? tr('कल तक', 'Tomorrow') : tr(`${n} दिन बाकी`, `${n} days left`);
}

/** The days the board covers: two weeks back, or as far as the oldest date still open. */
export function boardRange(dues: Due[], today: string): { from: string; to: string; days: number } {
  const oldest = dues.filter((d) => d.state === 'late').map((d) => d.dueDate).sort()[0];
  const start = addDays(today, -BACK), from = oldest && oldest < start ? addDays(oldest, -2) : start, to = addDays(today, AHEAD);
  return { from, to, days: dayGap(from, to) };
}

/** One society's dates, those of the same day together (PF and ESI share the 15th). The worst state names the group. */
export function byDay(dues: Due[]): { date: string; items: Due[]; state: DueState }[] {
  const days = new Map<string, Due[]>();
  for (const d of dues) days.set(d.dueDate, [...(days.get(d.dueDate) ?? []), d]);
  const worst: DueState[] = ['late', 'soon', 'up', 'done'];
  return [...days].map(([date, items]) => ({ date, items, state: worst.find((w) => items.some((i) => i.state === w)) ?? 'done' }));
}

// ── the month-closing checklist (migration 217) ──
/** The last `n` months up to this one, newest first: '2026-12', '2026-11', … */
export function recentMonths(today: string, n = 6): string[] {
  const [y, m] = today.split('-').map(Number);
  return Array.from({ length: n }, (_, i) => { const t = y * 12 + (m - 1) - i; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`; });
}
export const monthName = (month: string): string => { const [y, m] = month.split('-').map(Number); return tr(`${HI[m - 1]} ${y}`, `${EN3[m - 1]} ${y}`); };

/** The dates that belong to one month's work (its TDS, GST, PF, ESI), filed or not. They fall due in the month after. */
export function monthDues(s: SocietySummary, month: string, today: string): { itemId: string; short: string; dueDate: string; filed: boolean }[] {
  const filed = new Set((s.filed ?? []).map((f) => f.item));
  return buildComplianceCalendar(today, { hasEmployees: s.employees, tan: s.tan, gstin: s.gstin }, { monthsBack: 14, windowBackDays: 450, windowFwdDays: 60 })
    .filter((it) => it.id.endsWith(`-${month}`)).map((it) => ({ itemId: it.id, short: NAMES[it.id.split('-')[0]][0], dueDate: it.dueDate, filed: filed.has(it.id) }));
}

/** Days since anything was entered; null = never. */
export const idleDays = (s: SocietySummary, today: string): number | null => (s.lastEntry ? Math.max(0, dayGap(s.lastEntry, today)) : null);
export const isIdle = (s: SocietySummary, today: string): boolean => { const n = idleDays(s, today); return n === null || n >= IDLE_DAYS; };
