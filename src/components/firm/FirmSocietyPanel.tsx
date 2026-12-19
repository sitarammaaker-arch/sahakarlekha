/** /firm, one society from the side (migration 216): its figures, its dates with the "filed" mark, and the button that opens it. */
import React from 'react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { useLanguage } from '@/contexts/LanguageContext';
import { fmtDate } from '@/lib/dateUtils';
import { shortDay, whenText, type Due } from '@/lib/firm/dues';
import { planLine, type SocietySummary } from '@/lib/firm/overview';
import { DUE_CLASS } from './dueClass';

interface Props {
  society: SocietySummary | null; dues: Due[]; isOpenNow: boolean; busy: boolean; saving: boolean;
  onClose: () => void; onOpen: (s: SocietySummary) => void; onMark: (d: Due) => void;
}

export const FirmSocietyPanel: React.FC<Props> = ({ society: s, dues, isOpenNow, busy, saving, onClose, onOpen, onMark }) => {
  const { language } = useLanguage();
  const L = (hi: string, en: string) => (language === 'hi' ? hi : en);
  const plan = s && planLine(s.plan, s.planStatus, s.planEnd);
  const mine = dues.filter((d) => d.societyId === s?.societyId).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const facts: [string, string | number][] = s ? [
    [L('आख़िरी एंट्री', 'Last entry'), s.lastEntry ? fmtDate(s.lastEntry) : L('कोई नहीं', 'None')], [L('इस महीने के वाउचर', 'Vouchers this month'), s.monthEntries],
    [L('रुकी मंज़ूरी', 'Waiting for approval'), s.pending], [L('खुली आपत्तियाँ', 'Open objections'), s.objections],
  ] : [];
  return (
    <Sheet open={s !== null} onOpenChange={(o) => { if (!o) onClose(); }}>
      <SheetContent side="right" closeLabel={L('बंद करें', 'Close')} className="w-full overflow-y-auto p-0 sm:max-w-[480px] [&>button]:text-white [&>button]:opacity-100" onInteractOutside={(e) => { if ((e.target as HTMLElement).closest?.('[role=status],[role=alert]')) e.preventDefault(); }}>
        {s && (
          <>
            <div className="bg-sidebar p-5 pr-14 text-sidebar-foreground">
              <SheetTitle className="text-2xl font-bold leading-tight text-sidebar-foreground">{s.name}</SheetTitle>
              <SheetDescription className="mt-1 text-sidebar-foreground opacity-85">{s.role === 'viewer' ? L('अभी सिर्फ़ देख सकते हैं', 'View only for now') : s.kind === 'write' ? L('लेखन: एंट्री और रिपोर्ट', 'Writing: entries and reports') : L('ऑडिट: देखना और आपत्ति', 'Audit: view and objections')}</SheetDescription>
              <Button className="mt-4 h-11 bg-white text-slate-900 hover:bg-white/90" disabled={busy} onClick={() => onOpen(s)}>{isOpenNow ? L('समिति में वापस जाएँ', 'Back to the society') : L('समिति खोलें', 'Open the society')}</Button>
            </div>
            <div className="space-y-6 p-5">
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3">{facts.map(([k, v]) => <div key={k}><dt className="text-sm text-muted-foreground">{k}</dt><dd className="text-lg font-semibold tabular-nums">{v}</dd></div>)}</dl>
              {plan && <p className={plan.warn ? 'font-medium text-destructive' : 'text-muted-foreground'}>{plan.text}</p>}
              <section>
                <h3 className="pb-2 text-lg font-semibold">{L('तारीखें', 'Dates')}</h3>
                {mine.length === 0 && <p className="pb-3 text-muted-foreground">{L('इन दिनों में कोई तारीख नहीं। TDS के लिए TAN और GST के लिए GSTIN समिति की सेटिंग्स में भरा होना चाहिए।', 'No date in these days. TDS needs the TAN, and GST the GSTIN, in the settings of the society.')}</p>}
                <ul>
                  {mine.map((d) => (
                    <li key={d.key} className="flex items-center justify-between gap-3 border-t py-2">
                      <span className="min-w-0"><b className="font-semibold">{d.title}</b>, {d.period}
                        <span className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-muted-foreground"><span className={`rounded px-1.5 font-medium ${DUE_CLASS[d.state]}`}>{whenText(d)}</span>{shortDay(d.dueDate)}{d.by && <span>{d.by}</span>}</span>
                      </span>
                      {s.role === 'accountant' && (d.state !== 'done' || d.undo) && <Button variant="outline" className="h-11 shrink-0" disabled={saving} onClick={() => onMark(d)}>{d.state === 'done' ? L('निशान हटाएँ', 'Take back') : L('भर दिया', 'Filed')}</Button>}
                    </li>
                  ))}
                </ul>
                <p className="border-t pt-3 text-sm text-muted-foreground">{L('GST की तारीखें हर महीने return भरने वालों की हैं; तिमाही वालों की अलग हैं। ऑडिट की तारीख हरियाणा के नियम से है। आख़िरी तारीख बढ़ी हो तो सरकारी सूचना देखें। Firm जुड़ने से पहले की तारीखें यहाँ नहीं आतीं।',
                  'GST dates are for monthly filers; quarterly filers have other dates. The audit date follows the rule of Haryana. If a date has been extended, go by the official notice. Dates before your firm was linked are not shown.')}</p>
              </section>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
};
