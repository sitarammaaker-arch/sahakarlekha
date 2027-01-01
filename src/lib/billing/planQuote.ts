/**
 * What buying a plan today would cost and until when it would run — for DISPLAY, before payment. PURE.
 * The server decides both (supabase/functions/create-order); this repeats its rule so the customer sees the
 * figure first. scripts/test-plan-billing.mjs runs the server's own lines against this on many cases.
 */
import { PLAN_CATALOG, type PlanId } from '../plans.ts';
import { SELLER_GST_RATE_PCT } from '../seller.ts';

export type PaidPlan = 'starter' | 'plus' | 'pro';
export const PAID_PLANS: PaidPlan[] = ['starter', 'plus', 'pro'];

const RANK: Partial<Record<PlanId, number>> = { starter: 1, plus: 2, pro: 3 };
/** 0 = not on a paid public plan (trial, legacy …): any plan is a fresh choice. */
export const planRank = (plan: string): number => RANK[plan as PlanId] ?? 0;

export interface PlanQuote {
  kind: 'new' | 'renew' | 'upgrade';
  /** whole rupees before GST */
  rupees: number;
  totalPaise: number;
  end: Date;
  /** days of the current free period / trial that a NEW plan does not carry over, counted as the notice counts them (0 otherwise) */
  freeDaysLost: number;
}

const addYear = (d: Date): Date => { const e = new Date(d); e.setMonth(e.getMonth() + 12); return e; };

export function planQuote(target: PaidPlan, curPlan: string, periodEnd: string | null, now: Date = new Date()): PlanQuote {
  const price = PLAN_CATALOG[target].price ?? 0;
  const end = periodEnd ? new Date(periodEnd) : null;
  const daysLeft = end && end > now ? (end.getTime() - now.getTime()) / 86_400_000 : 0;
  const cur = planRank(curPlan);
  const tgt = planRank(target);
  const withGst = (r: number) => r * 100 + Math.round((r * 100 * SELLER_GST_RATE_PCT) / 100);

  if (cur > 0 && tgt > cur && daysLeft > 0 && end) {
    const diff = price - (PLAN_CATALOG[curPlan as PlanId].price ?? 0);
    const rupees = Math.max(1, Math.round((diff * Math.min(daysLeft, 365)) / 365));
    return { kind: 'upgrade', rupees, totalPaise: withGst(rupees), end, freeDaysLost: 0 };
  }
  if (cur > 0 && tgt === cur) {
    return { kind: 'renew', rupees: price, totalPaise: withGst(price), end: addYear(end && end > now ? end : now), freeDaysLost: 0 };
  }
  return { kind: 'new', rupees: price, totalPaise: withGst(price), end: addYear(now), freeDaysLost: cur === 0 ? Math.ceil(daysLeft) : 0 };
}

export interface PlanUse { activeUsers: number | null; branches: number; employees: number }

/** The smallest plan that fits what the society already uses; null while the user count is unknown. */
export function planThatFits(u: PlanUse): PaidPlan | null {
  if (u.activeUsers == null) return null;
  if (u.branches > 1 || u.activeUsers > (PLAN_CATALOG.plus.seatsLimit ?? Infinity)) return 'pro';
  if (u.employees > 0 || u.activeUsers > (PLAN_CATALOG.starter.seatsLimit ?? Infinity)) return 'plus';
  return 'starter';
}

/** What the society uses today that this plan does not cover — told BEFORE payment, never after. */
export function planGaps(target: PaidPlan, u: PlanUse): Array<'users' | 'payroll' | 'branches'> {
  const seats = PLAN_CATALOG[target].seatsLimit;
  const out: Array<'users' | 'payroll' | 'branches'> = [];
  if (u.activeUsers != null && seats != null && u.activeUsers > seats) out.push('users');
  if (u.employees > 0 && target === 'starter') out.push('payroll');
  if (u.branches > 1 && target !== 'pro') out.push('branches');
  return out;
}
