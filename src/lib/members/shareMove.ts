/**
 * Share moves told in SHARES, not only rupees. PURE — no I/O.
 *
 * The "शेयर जोड़ें" dialog asked for an amount alone: a society that had typed 1 share instead of 10 had to work out
 * "9 × face value" by hand, and nothing said what the register would show afterwards. The preview uses the SAME
 * withShareCapital the save uses (RULE 2), so it can never promise a count the save will not write.
 */
import { shareCountFor, withShareCapital } from '../shareOps';
import { toMinor, toRupees, addMinor } from '../money';

interface ShareHolding { shareCapital?: number; shareCount?: number; shareFaceValue?: number }

/** Rupees for `count` shares ('' count or no face value → 0). */
export function amountForShares(count: number, faceValue: number | undefined): number {
  return count > 0 && (faceValue || 0) > 0 ? toRupees(Math.round(toMinor(faceValue || 0) * count)) : 0;
}

/** Whole shares in `amount`, or null when the face value is unknown or the amount is not a whole number of shares. */
export function sharesInAmount(amount: number, faceValue: number | undefined): number | null {
  const face = toMinor(faceValue || 0);
  if (!(face > 0) || !(amount > 0)) return null;
  return toMinor(amount) % face === 0 ? toMinor(amount) / face : null;
}

/**
 * The right share count when the recorded one is CERTAINLY wrong: the member has paid for more whole shares than are
 * recorded (₹10,000 at ₹1,000 each, but "1 share"). null otherwise — a count HIGHER than the capital may be partly
 * paid shares, and a capital that is not whole shares proves nothing, so neither is ever "corrected".
 * (Live, 2026-12: the certificate box wrote 1 over the member's 10 while the society printed one certificate per share.)
 */
export function shareCountFix(member: ShareHolding): number | null {
  const whole = sharesInAmount(member.shareCapital || 0, member.shareFaceValue);
  return whole !== null && whole > (member.shareCount || 0) ? whole : null;
}

export const MAX_CERTIFICATES = 500;   // one PDF

/** One certificate per share, numbered from–to (the numbers are printed, not stored). `error` says which rule failed. */
export function perShareCertificates(member: ShareHolding, from: number, to: number, prefix = ''):
  { ok: true; certs: { certNo: string; count: 1; paid: number }[] } | { ok: false; error: 'no_face' | 'count_wrong' | 'range' | 'too_many'; held: number } {
  const held = member.shareCount || 0;
  const face = member.shareFaceValue || 0;
  if (!(face > 0)) return { ok: false, error: 'no_face', held };
  if (shareCountFix(member) !== null) return { ok: false, error: 'count_wrong', held };
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from) return { ok: false, error: 'range', held };
  // Every certificate says the share is paid in full, so only fully paid shares count.
  const paidShares = Math.min(held, shareCountFor(face, member.shareCapital || 0) ?? 0);
  if (to - from + 1 > Math.min(paidShares, MAX_CERTIFICATES)) return { ok: false, error: 'too_many', held: Math.min(paidShares, MAX_CERTIFICATES) };
  return { ok: true, certs: Array.from({ length: to - from + 1 }, (_, i) => ({ certNo: `${prefix}${from + i}`, count: 1 as const, paid: face })) };
}

export interface ShareMovePreview {
  before: { count?: number; capital: number };
  after: { count?: number; capital: number };
  /** No face value is known, so the share count will stay as it is. */
  countStays: boolean;
  /** The amount is not a whole number of shares. */
  notWhole: boolean;
  /** The recorded count is already too small for the capital (shareCountFix): the right count. */
  impliedCount?: number;
}

/** What the register will show after `signedAmount` (+ added, − refunded). `faceValue` is used only when the member has none. */
export function previewShareMove(member: ShareHolding, signedAmount: number, faceValue?: number): ShareMovePreview {
  const face = (member.shareFaceValue || 0) > 0 ? member.shareFaceValue : ((faceValue || 0) > 0 ? faceValue : undefined);
  const capital = member.shareCapital || 0;
  const after = withShareCapital({ ...member, shareFaceValue: face }, toRupees(addMinor(toMinor(capital), toMinor(signedAmount))));
  const fix = shareCountFix({ ...member, shareFaceValue: face });
  return {
    before: { count: member.shareCount, capital },
    after: { count: after.shareCount, capital: after.shareCapital || 0 },
    countStays: !face,
    notWhole: !!face && signedAmount !== 0 && sharesInAmount(Math.abs(signedAmount), face) === null,
    ...(fix !== null ? { impliedCount: fix } : {}),
  };
}

export interface ShareHistoryRow {
  id: string; serial: number; date: string; voucherNo: string; particulars: string;
  kind: 'opening' | 'in' | 'out';
  amount: number;          // signed: − when shares went out
  shares?: number;         // signed change in whole shares (undefined = face value not recorded)
  balance: number;
  balanceShares?: number;
}

/** The member's khata (getMemberLedger) as a numbered share history; the share changes always add up to the last total. */
export function shareHistory(
  entries: readonly { id: string; date: string; voucherNo: string; particulars: string; credit: number; debit: number; balance: number }[],
  faceValue: number | undefined,
): ShareHistoryRow[] {
  const hasFace = (faceValue || 0) > 0;
  let held = 0;
  return entries.map((e, i) => {
    const total = hasFace ? shareCountFor(faceValue, e.balance) ?? 0 : undefined;
    const shares = total === undefined ? undefined : total - held;
    if (total !== undefined) held = total;
    return {
      id: e.id, serial: i + 1, date: e.date, voucherNo: e.voucherNo, particulars: e.particulars,
      kind: e.id === 'ob' ? 'opening' : e.credit > 0 ? 'in' : 'out',
      amount: toRupees(addMinor(toMinor(e.credit), -toMinor(e.debit))),
      shares, balance: e.balance, balanceShares: total,
    };
  });
}
