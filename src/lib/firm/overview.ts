/** "My societies" of a firm (migration 214): the answer's shape and the plan sentence. PURE. */
import { effectiveStatus, type SubStatus } from '../plans.ts';
import { fmtDate } from '../dateUtils.ts';
import { tr } from '../uiLang.ts';

export interface SocietySummary {
  societyId: string; name: string; kind: 'write' | 'audit'; role: 'accountant' | 'auditor' | 'viewer';
  lastEntry: string | null; monthEntries: number; pending: number; objections: number;
  plan: string | null; planStatus: SubStatus | null; planEnd: string | null;
  // 216. Absent until that migration has run: the dashboard then shows the societies without due dates.
  linkedOn?: string; state?: string | null; tan?: boolean; gstin?: boolean; employees?: boolean;
  /** vouchers entered in each of the last six months, oldest first */
  months?: number[];
  filed?: FiledMark[];
  // 217
  asked?: number; answered?: number; doneMonth?: string | null;
}
/** `undo`: this login set it today and may take it back. */
export interface FiledMark { item: string; by: string | null; on: string | null; undo: boolean }

/** null = no plan row: nothing to say. Status by the same rule as the society's own screens (effectiveStatus). */
export function planLine(plan: string | null, status: SubStatus | null, end: string | null, nowMs?: number): { text: string; warn: boolean } | null {
  if (!plan) return null;
  const name = plan === 'trial' ? tr('Trial', 'Trial') : tr('प्लान', 'Plan');
  const s = effectiveStatus(plan, status, end, nowMs);
  const day = end ? fmtDate(end) : '';
  if (s === 'expired') return { text: tr(`${name} खत्म, नए वाउचर रुके हैं`, `${name} ended, new vouchers are paused`), warn: true };
  if (s === 'grace') return { text: tr(`${name} की अवधि पूरी हुई, जल्दी नया प्लान लें`, `${name} period is over, renew soon`), warn: true };
  return { text: day ? tr(`${name} ${day} तक`, `${name} until ${day}`) : tr(`${name} चालू`, `${name} active`), warn: false };
}
