/**
 * When online payment opens (founder 2027-01-01): 16 January 2027, 11:00 IST. Before this moment create-order refuses,
 * so no Razorpay order can exist and nothing can be charged; from it on, payment works with no further change.
 * The screens read the same moment from src/lib/billing/paymentsOpen.ts (scripts/test-payments-open.mjs compares them).
 */
export const PAYMENTS_OPEN_AT = '2027-01-16T11:00:00+05:30';

/** @param {number} [nowMs] */
export const paymentsOpen = (nowMs = Date.now()) => nowMs >= Date.parse(PAYMENTS_OPEN_AT);

export const PAYMENTS_CLOSED_TEXT =
  'Online भुगतान 16 जनवरी 2027, सुबह 11 बजे से शुरू होगा — अभी कोई पैसा नहीं कटा / Online payment opens on 16 January 2027 at 11:00 AM IST — nothing was charged';
