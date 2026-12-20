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

export interface ShareMovePreview {
  before: { count?: number; capital: number };
  after: { count?: number; capital: number };
  /** No face value is known, so the share count will stay as it is. */
  countStays: boolean;
  /** The amount is not a whole number of shares. */
  notWhole: boolean;
  /** Before this move, the recorded count already disagrees with capital ÷ face value: the count the capital implies. */
  impliedCount?: number;
}

/** What the register will show after `signedAmount` (+ added, − refunded). `faceValue` is used only when the member has none. */
export function previewShareMove(member: ShareHolding, signedAmount: number, faceValue?: number): ShareMovePreview {
  const face = (member.shareFaceValue || 0) > 0 ? member.shareFaceValue : ((faceValue || 0) > 0 ? faceValue : undefined);
  const capital = member.shareCapital || 0;
  const after = withShareCapital({ ...member, shareFaceValue: face }, toRupees(addMinor(toMinor(capital), toMinor(signedAmount))));
  const implied = shareCountFor(face, capital, member.shareCount);
  return {
    before: { count: member.shareCount, capital },
    after: { count: after.shareCount, capital: after.shareCapital || 0 },
    countStays: !face,
    notWhole: !!face && signedAmount !== 0 && sharesInAmount(Math.abs(signedAmount), face) === null,
    ...(face && (member.shareCount || 0) > 0 && implied !== member.shareCount ? { impliedCount: implied } : {}),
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
