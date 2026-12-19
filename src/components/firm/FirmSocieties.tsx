/**
 * /firm, the firm's societies (migrations 214, 216): what each one needs today, with six months of entry work as bars. The
 * server sends counts and dates only, the society longest without an entry first.
 */
import React from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import { idleDays, isIdle, monthName } from '@/lib/firm/dues';
import { planLine, type SocietySummary } from '@/lib/firm/overview';

export const FirmSocieties: React.FC<{ societies: SocietySummary[]; openId: string | null; today: string; onPick: (s: SocietySummary) => void }> = ({ societies, openId, today, onPick }) => {
  const { language } = useLanguage();
  const L = (hi: string, en: string) => (language === 'hi' ? hi : en);
  return (
    <div className="border-b">
      {societies.map((s) => {
        const plan = planLine(s.plan, s.planStatus, s.planEnd), idle = idleDays(s, today), bars = s.months ?? [], top = Math.max(1, ...bars);
        const last = idle === null ? L('अभी कोई एंट्री नहीं', 'no entry yet') : `${L('आख़िरी एंट्री', 'last entry')} ${idle === 0 ? L('आज', 'today') : idle === 1 ? L('कल', 'yesterday') : L(`${idle} दिन पहले`, `${idle} days ago`)}`;
        const counts: [number, string, boolean][] = [[s.pending, L('रुकी मंज़ूरी', 'to approve'), false], [s.objections, L('आपत्तियाँ', 'objections'), s.objections > 0]];
        return (
          <button key={s.societyId} type="button" onClick={() => onPick(s)} className="grid w-full grid-cols-3 items-center gap-x-4 gap-y-3 border-t px-1 py-3 text-left hover:bg-muted sm:grid-cols-[minmax(0,1fr)_8.25rem_5.5rem_5.5rem]">
            <span className="col-span-3 min-w-0 sm:col-span-1">
              <b className="block break-words font-semibold leading-snug">{s.name}{openId === s.societyId && <span className="ml-2 text-sm font-medium text-primary">({L('अभी खुली है', 'open now')})</span>}</b>
              <span className="block text-sm text-muted-foreground">
                {s.role === 'viewer' ? L('सिर्फ़ देखना', 'View only') : s.kind === 'write' ? L('लेखन', 'Writing') : L('ऑडिट', 'Audit')}, <span className={isIdle(s, today) ? 'font-medium text-destructive' : ''}>{last}</span>
                {s.doneMonth && <>, {L(`${monthName(s.doneMonth)} पूरा`, `${monthName(s.doneMonth)} finished`)}</>}
                {(s.answered ?? 0) > 0 && <span className="block font-medium text-primary">{L(`${s.answered} जवाब ${s.answered === 1 ? 'आया' : 'आए'}, देखें`, `${s.answered} answered, please look`)}</span>}
                {(s.asked ?? 0) > 0 && <span className="block">{L(`${s.asked} जवाब बाकी`, `${s.asked} waiting for an answer`)}</span>}
                {plan?.warn && <span className="block font-medium text-destructive">{plan.text}</span>}
              </span>
            </span>
            <span>
              {bars.length > 0 && <span className="flex h-10 items-end gap-1" role="img" aria-label={`${L('6 महीने के वाउचर', 'Vouchers in six months')}: ${bars.join(', ')}`}>{bars.map((n, i) => <i key={i} className={`min-h-[2px] flex-1 rounded-t-sm bg-primary ${i === bars.length - 1 ? '' : 'opacity-40'}`} style={{ height: `${(n / top) * 100}%` }} />)}</span>}
              <span className="text-sm text-muted-foreground">{L(`इस महीने ${s.monthEntries}`, `${s.monthEntries} this month`)}</span>
            </span>
            {counts.map(([n, label, bad]) => <span key={label}><span className={`block text-2xl font-bold leading-none tabular-nums ${bad ? 'text-destructive' : ''}`}>{n}</span><span className="text-sm text-muted-foreground">{label}</span></span>)}
          </button>
        );
      })}
    </div>
  );
};
