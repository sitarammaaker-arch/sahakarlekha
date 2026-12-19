/**
 * /firm, closing a month for one society (migration 217). What the books can prove is worked out on the server; what only
 * a person can know is ticked by the firm. It locks nothing and changes nothing in the books.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/contexts/LanguageContext';
import { confirmAction } from '@/lib/confirmAction';
import { monthDues, monthName, recentMonths, shortDay } from '@/lib/firm/dues';
import { linkErrorText, readMonth, tickMonth, type MonthItem, type MonthView } from '@/lib/firm/links';
import type { SocietySummary } from '@/lib/firm/overview';

const inr = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const FirmMonth: React.FC<{ society: SocietySummary; today: string; onChanged: () => void }> = ({ society: s, today, onChanged }) => {
  const { language } = useLanguage();
  const L = (hi: string, en: string) => (language === 'hi' ? hi : en);
  const months = recentMonths(today);
  const [month, setMonth] = useState(months[1]);   // last month: the one being closed now
  const [view, setView] = useState<MonthView | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await readMonth(s.societyId, month);
    if (r.ok === false) { setError(linkErrorText(r.error)); setView(null); return; }
    setError(''); setView(r);
  }, [s.societyId, month]);
  useEffect(() => { setView(null); void load(); }, [load]);

  const dates = monthDues(s, month, today), open = dates.filter((d) => !d.filed), noRecon = (view?.banks ?? []).filter((b) => !b.ok);
  const proofs: [boolean, string, string][] = view ? [
    [view.pending === 0, view.pending === 0 ? L('कोई वाउचर मंज़ूरी के लिए नहीं रुका', 'No voucher is waiting for approval') : L(`${view.pending} वाउचर मंज़ूरी के लिए रुके हैं`, `${view.pending} waiting for approval`), ''],
    [Number(view.difference) === 0, Number(view.difference) === 0 ? L('Trial Balance मिलता है', 'The Trial Balance tallies') : L('Trial Balance नहीं मिलता', 'The Trial Balance does not tally'), Number(view.difference) !== 0 ? L(`₹${inr.format(Number(view.difference))} का अंतर है`, `Difference of ₹${inr.format(Number(view.difference))}`) : ''],
    [noRecon.length === 0, noRecon.length === 0 ? L('बैंक का मिलान हो गया', 'The bank is reconciled') : L('बैंक का मिलान बाकी है', 'The bank is not reconciled yet'),
      noRecon.length > 0 ? L(`बाकी: ${noRecon.map((b) => b.name).join(', ')}। महीने की आख़िरी तारीख या उसके बाद का मिला हुआ मिलान चाहिए।`, `Missing: ${noRecon.map((b) => b.name).join(', ')}. A tallied one up to the last day of the month or later is needed.`)
        : view.banks.length === 0 ? L('इस्तेमाल में कोई बैंक खाता नहीं है', 'No bank account is in use') : ''],
    [open.length === 0, open.length === 0 ? L('इस महीने की TDS, GST, PF, ESI तारीखें पूरी', 'TDS, GST, PF and ESI dates of this month are done') : L('इस महीने की कुछ तारीखों पर निशान नहीं है', 'Some dates of this month have no mark'),
      open.length > 0 ? L(`बाकी: ${open.map((d) => `${d.short} (${shortDay(d.dueDate)})`).join(', ')}`, `Missing: ${open.map((d) => `${d.short} (${shortDay(d.dueDate)})`).join(', ')}`) : dates.length === 0 ? L('इस समिति पर कोई तारीख लागू नहीं है', 'No date applies to this society') : ''],
  ] : [];
  const mine: [MonthItem, string][] = [
    ['bills', L('सब बिल और रसीदें दर्ज हो गईं', 'All bills and receipts are entered')],
    ['cash', L('नकद की गिनती बही से मिलती है', 'The cash count matches the books')],
    ['review', L('Trial Balance और आय-व्यय देख लिए', 'The Trial Balance and the income and expenditure were looked at')],
  ];
  const mark = (item: MonthItem) => view?.marks.find((m) => m.item === item);
  const writes = s.role === 'accountant', ticked = mine.every(([i]) => mark(i)), done = mark('done');
  const count = proofs.filter(([ok]) => ok).length + mine.filter(([i]) => mark(i)).length, total = proofs.length + mine.length;

  const tick = async (item: MonthItem, on: boolean) => {
    const left = proofs.filter(([ok]) => !ok).length;
    if (item === 'done' && on && left > 0 && !(await confirmAction(L(`ऊपर की ${left} जाँच अभी पूरी नहीं है। फिर भी ${monthName(month)} को पूरा मानें?`, `${left} of the checks above ${left === 1 ? 'is' : 'are'} not complete. Call ${monthName(month)} finished anyway?`)))) return;
    setBusy(true);
    const r = await tickMonth(s.societyId, month, item, on);
    await load();
    setBusy(false);
    if (r.ok === false) { setError(linkErrorText(r.error)); return; }
    if (item === 'done' || done) onChanged();
  };

  return (
    <section className="space-y-4">
      <div className="space-y-1">
        <label htmlFor="firm-month" className="text-sm text-muted-foreground">{L('कौन-सा महीना', 'Which month')}</label>
        <select id="firm-month" className="h-11 w-full rounded-md border border-input bg-background px-3 text-base" value={month} onChange={(e) => setMonth(e.target.value)}>
          {months.map((m) => <option key={m} value={m}>{monthName(m)}{m === months[0] ? L(' (अभी चल रहा है)', ' (running)') : ''}</option>)}
        </select>
      </div>
      {error && <div className="space-y-2"><p role="alert" className="text-destructive">{error}</p>{!view && <Button variant="outline" onClick={() => void load()}>{L('दोबारा कोशिश करें', 'Try again')}</Button>}</div>}
      {!view && !error && <p role="status" className="text-muted-foreground">{L('जाँच हो रही है...', 'Checking...')}</p>}
      {view && (
        <>
          <div>
            <p className="font-medium">{done ? L(`${monthName(month)} पूरा, ${done.by}`, `${monthName(month)} finished, ${done.by}`) : L(`${total} में से ${count} पूरे`, `${count} of ${total} complete`)}</p>
            <div className="mt-2 h-2.5 overflow-hidden rounded bg-secondary" aria-hidden><div className="h-full bg-success transition-[width] motion-reduce:transition-none" style={{ width: `${(count / total) * 100}%` }} /></div>
          </div>
          <div>
            <h4 className="pb-1 font-semibold">{L('Software ने जाँचा', 'Checked by the software')}</h4>
            <ul>{proofs.map(([ok, label, note]) => (
              <li key={label} className="flex gap-3 border-t py-2.5">
                {ok ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-label={L('ठीक', 'OK')} /> : <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" aria-label={L('बाकी', 'Not yet')} />}
                <span className="min-w-0">{label}{note && <span className={`block text-sm ${ok ? 'text-muted-foreground' : 'text-destructive'}`}>{note}</span>}</span>
              </li>
            ))}</ul>
          </div>
          <div>
            <h4 className="pb-1 font-semibold">{L('आप देखकर निशान लगाएँ', 'You check these')}</h4>
            {mine.map(([item, label]) => (
              <label key={item} className="flex min-h-12 cursor-pointer items-center gap-3 border-t py-2">
                <input type="checkbox" className="h-5 w-5 shrink-0 accent-[hsl(var(--primary))]" disabled={busy || !writes} checked={!!mark(item)} onChange={(e) => void tick(item, e.target.checked)} />
                <span className="min-w-0">{label}{mark(item) && <span className="block text-sm text-muted-foreground">{mark(item)?.by}</span>}</span>
              </label>
            ))}
          </div>
          {writes && (done
            ? <Button variant="outline" className="h-11 w-full" disabled={busy} onClick={() => void tick('done', false)}>{L('महीना फिर से खोलें', 'Open the month again')}</Button>
            : <Button className="h-11 w-full" disabled={busy || !ticked || month === months[0]} onClick={() => void tick('done', true)}>{L(`${monthName(month)} पूरा हुआ`, `${monthName(month)} is finished`)}</Button>)}
          <p className="text-sm text-muted-foreground">{L('यह firm की अपनी सूची है। इससे खाते lock नहीं होते और समिति में कुछ नहीं बदलता।', 'This is your firm\'s own list. It does not lock the books or change anything in the society.')}</p>
        </>
      )}
    </section>
  );
};
