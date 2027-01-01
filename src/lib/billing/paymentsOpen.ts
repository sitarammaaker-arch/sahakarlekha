/**
 * When online payment opens — the screens' copy of supabase/functions/_shared/payments-open.mjs, which is the real
 * gate (create-order). Change both together; scripts/test-payments-open.mjs fails if they differ.
 */
import { useEffect, useState } from 'react';

export const PAYMENTS_OPEN_AT = '2027-01-16T11:00:00+05:30';

export const paymentsOpen = (nowMs: number = Date.now()): boolean => nowMs >= Date.parse(PAYMENTS_OPEN_AT);

export const PAYMENTS_OPEN_NOTE = {
  hi: 'Online भुगतान 16 जनवरी 2027, सुबह 11 बजे से शुरू होगा।',
  en: 'Online payment opens on 16 January 2027 at 11:00 AM IST.',
};

/** True once payment is open; a page left open switches over by itself within a minute. */
export function usePaymentsOpen(): boolean {
  const [open, setOpen] = useState(() => paymentsOpen());
  useEffect(() => {
    if (open) return;
    const t = setInterval(() => { if (paymentsOpen()) setOpen(true); }, 30_000);
    return () => clearInterval(t);
  }, [open]);
  return open;
}
