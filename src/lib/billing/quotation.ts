/**
 * The quotation a society takes to its managing committee before buying a plan. PURE — the figures are planQuote's
 * (the server's rule); lib/pdf draws it. It is not a tax invoice: that is issued by the server after payment.
 */
import { PLAN_CARDS } from '../../content/planCards.ts';
import { stateCodeFromGstin, stateCodeFromSetupValue } from '../gstStates.ts';
import { SELLER_GSTIN, SELLER_GST_RATE_PCT, SELLER_NAME } from '../seller.ts';
import { planQuote, type PaidPlan, type PlanQuote } from './planQuote.ts';

/** A full-year price is held this long. An upgrade is priced for the days left, so it is good for its own day only. */
export const QUOTATION_VALID_DAYS = 30;

export interface QuotationBuyer { name: string; address: string; gstin: string; stateCode: string }

export interface QuotationView {
  ref: string;
  fileName: string;
  date: Date;
  validUntil: Date;
  kind: PlanQuote['kind'];
  end: Date;
  planName: string;
  base: number;
  /** [label, rupees] — CGST + SGST, IGST, or plain GST while the society's state is not known */
  taxes: Array<[string, number]>;
  total: number;
  seller: { name: string; gstin: string; stateCode: string };
  buyer: QuotationBuyer;
  features: Array<{ hi: string; en: string }>;
  /** what the plan also has from the plans below it — a card names only its own extras */
  inherited: Array<{ hi: string; en: string }>;
}

/** yyyymmdd of the day in India. */
const istDay = (d: Date) => new Date(d.getTime() + 330 * 60_000).toISOString().slice(0, 10).replace(/-/g, '');

export function quotationBuyer(s: { name?: string; address?: string; district?: string; pinCode?: string; gstin?: string; state?: string }): QuotationBuyer {
  const gstin = (s.gstin || '').trim().toUpperCase();
  return {
    name: (s.name || '').trim(),
    address: [s.address, s.district, s.pinCode].filter(Boolean).join(', '),
    gstin,
    stateCode: stateCodeFromGstin(gstin) || stateCodeFromSetupValue(s.state),
  };
}

export function quotationView(target: PaidPlan, curPlan: string, periodEnd: string | null, buyer: QuotationBuyer, now: Date = new Date()): QuotationView {
  const q = planQuote(target, curPlan, periodEnd, now);
  const card = PLAN_CARDS.find((c) => c.id === target)!;
  const sellerState = stateCodeFromGstin(SELLER_GSTIN);
  const total = q.totalPaise / 100;
  const taxPaise = q.totalPaise - q.rupees * 100;
  const half = SELLER_GST_RATE_PCT / 2;
  const taxes: Array<[string, number]> = !buyer.stateCode
    ? [[`GST @ ${SELLER_GST_RATE_PCT}%`, taxPaise / 100]]
    : buyer.stateCode === sellerState
      ? [[`CGST @ ${half}%`, taxPaise / 200], [`SGST @ ${half}%`, taxPaise / 200]]
      : [[`IGST @ ${SELLER_GST_RATE_PCT}%`, taxPaise / 100]];
  const day = istDay(now);
  return {
    ref: `SL-Q/${day}/${target.toUpperCase()}`,
    fileName: `SahakarLekha_Quotation_${card.name.en}_${day}.pdf`,
    date: now,
    validUntil: q.kind === 'upgrade' ? now : new Date(now.getTime() + QUOTATION_VALID_DAYS * 86_400_000),
    kind: q.kind,
    end: q.end,
    planName: card.name.en,
    base: q.rupees,
    taxes,
    total,
    seller: { name: SELLER_NAME, gstin: SELLER_GSTIN, stateCode: sellerState },
    buyer,
    features: card.features.map((f) => f.text),
    // the lower plans' user counts do not apply to this one
    inherited: PLAN_CARDS.slice(0, PLAN_CARDS.indexOf(card)).reverse()
      .flatMap((c) => c.features).filter((f) => f.icon !== 'info' && !/\busers?\b — /.test(f.text.en)).map((f) => f.text),
  };
}
