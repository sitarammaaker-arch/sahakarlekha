/**
 * /firm, the due dates of all societies (migration 216): a time line on a wide screen, a list on a phone. Pressing a date
 * marks it filed for the society; the page waits for the server's answer before it shows the mark (RULE 1).
 */
import React, { useEffect, useMemo, useRef } from 'react';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/contexts/LanguageContext';
import { addDays, boardRange, byDay, dayGap, shortDay, whenText, type Due, type DueState } from '@/lib/firm/dues';
import type { SocietySummary } from '@/lib/firm/overview';
import { DUE_CLASS } from './dueClass';

const DAY_PX = 19;

interface Props {
  societies: SocietySummary[]; dues: Due[]; today: string; view: 'line' | 'list'; busy: string | null; nameOf: (societyId: string) => string;
  onMark: (d: Due) => void; onOpen: (societyId: string) => void;
}

export const FirmBoard: React.FC<Props> = ({ societies, dues, today, view, busy, nameOf, onMark, onOpen }) => {
  const { language } = useLanguage();
  const L = (hi: string, en: string) => (language === 'hi' ? hi : en);
  const scroller = useRef<HTMLDivElement>(null);
  const range = useMemo(() => boardRange(dues, today), [dues, today]);
  const at = (iso: string) => `${(dayGap(range.from, iso) / range.days) * 100}%`;
  const weeks: string[] = [];
  for (let d = today; d >= range.from; d = addDays(d, -7)) weeks.unshift(d);
  for (let d = addDays(today, 7); d <= range.to; d = addDays(d, 7)) weeks.push(d);
  const pastDays = dayGap(range.from, today);

  // When the line is wider than its box, today and the week before it come into view first.
  useEffect(() => { if (view === 'line' && scroller.current) scroller.current.scrollLeft = Math.max(0, (pastDays - 14) * DAY_PX); }, [view, pastDays]);

  if (view === 'list') {
    const groups: [DueState, string][] = [['late', L('निकल चुकी हैं', 'Over')], ['soon', L('अगले 7 दिन में', 'In the next 7 days')], ['up', L('इसके बाद', 'After that')]];
    const open = dues.filter((d) => d.state !== 'done'), writes = new Set(societies.filter((s) => s.role === 'accountant').map((s) => s.societyId));
    return (
      <div className="px-4 pb-4 sm:px-5">
        {open.length === 0 && <p className="py-6 text-muted-foreground">{L('कोई तारीख बाकी नहीं है।', 'No date is open.')}</p>}
        {groups.map(([state, label]) => {
          const rows = open.filter((d) => d.state === state).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
          return rows.length > 0 && (
            <section key={state}>
              <h3 className={`pb-1 pt-4 text-lg font-semibold ${state === 'late' ? 'text-destructive' : ''}`}>{label} ({rows.length})</h3>
              <ul>
                {rows.map((d) => (
                  <li key={d.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-t py-2 sm:grid-cols-[7.5rem_minmax(0,1fr)_auto]">
                    <span className={`col-span-2 justify-self-start rounded px-2 py-0.5 text-sm font-semibold sm:col-span-1 ${DUE_CLASS[state]}`}>{whenText(d)}</span>
                    <span className="min-w-0">
                      <span className="block"><b className="font-semibold">{d.title}</b>, {d.period}</span>
                      <button type="button" className="block text-left text-sm text-muted-foreground hover:underline" onClick={() => onOpen(d.societyId)}>{nameOf(d.societyId)}, {L(`${shortDay(d.dueDate)} तक`, `by ${shortDay(d.dueDate)}`)}</button>
                    </span>
                    {writes.has(d.societyId) && <Button variant="outline" className="h-11" disabled={busy !== null} onClick={() => onMark(d)}>{L('भर दिया', 'Filed')}</Button>}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    );
  }

  const name = 'sticky left-0 z-[3] border-r bg-card py-1.5 pl-3 pr-2 text-left sm:pl-5';
  const cols = 'grid grid-cols-[8.5rem_minmax(0,1fr)] sm:grid-cols-[14rem_minmax(0,1fr)]';
  const line = 'pointer-events-none absolute inset-y-0 w-px bg-border';
  return (
    <>
      <div ref={scroller} className="overflow-x-auto" tabIndex={0} role="region" aria-label={L('समय-पट्टी', 'Time line')}>
        <div style={{ minWidth: range.days * DAY_PX + 190 }}>
          <div className={`${cols} h-10 text-sm text-muted-foreground`}>
            <span className={name} />
            <div className="relative mx-9">
              {weeks.map((d) => <span key={d} className={`absolute top-2 -translate-x-1/2 whitespace-nowrap ${d === today ? 'z-[2] rounded bg-accent px-2 font-semibold text-slate-950' : ''}`} style={{ left: at(d) }}>{d === today ? L('आज', 'Today') : shortDay(d)}</span>)}
            </div>
          </div>
          {societies.map((s) => {
            const days = byDay(dues.filter((d) => d.societyId === s.societyId && d.dueDate >= range.from));
            return (
              <div key={s.societyId} className={`${cols} min-h-[58px] border-t`}>
                <button type="button" className={`${name} font-medium leading-tight hover:text-primary hover:underline`} onClick={() => onOpen(s.societyId)}>{s.name}</button>
                <div className="relative mx-9">
                  {weeks.map((d) => <i key={d} className={line} style={{ left: at(d) }} />)}
                  <i className="pointer-events-none absolute inset-y-0 z-[1] w-[3px] -translate-x-1/2 bg-accent" style={{ left: at(today) }} />
                  {days.length === 0 && <span className="absolute top-4 whitespace-nowrap pl-4 text-sm text-muted-foreground" style={{ left: at(today) }}>{L('इन दिनों में कोई तारीख नहीं', 'No date in these days')}</span>}
                  {days.map((g) => {
                    const one = g.items.length === 1 ? g.items[0] : null;
                    const act = one && s.role === 'accountant' && (one.state !== 'done' || one.undo);
                    const text = g.items.map((d) => `${d.title} ${d.period}, ${whenText(d)}`).join('; ');
                    return (
                      <button key={g.date} type="button" disabled={busy !== null} title={`${shortDay(g.date)}: ${text}`} aria-label={`${s.name}, ${shortDay(g.date)}: ${text}`}
                        onClick={() => (act ? onMark(one) : onOpen(s.societyId))} style={{ left: at(g.date) }}
                        className={`absolute top-[9px] z-[2] inline-flex h-10 -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-md px-2 text-[13px] font-semibold transition-transform hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none ${DUE_CLASS[g.state]}`}>
                        {g.state === 'done' && <Check className="h-3.5 w-3.5" aria-hidden />}{g.items.map((d) => d.short).join(', ')}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <p className="border-t px-4 py-3 text-sm text-muted-foreground sm:px-5">
        {L('काम पूरा हो तो तारीख पर दबाएँ, समिति के कैलेंडर में "भर दिया" का निशान लग जाएगा। ', 'When the work is done, press the date: it is marked filed in the society\'s calendar. ')}
        <b className="font-semibold text-destructive">{L('लाल', 'Red')}</b>{L(': निकल चुकी। नारंगी: 7 दिन के भीतर।', ': over. Orange: within 7 days.')}
      </p>
    </>
  );
};
