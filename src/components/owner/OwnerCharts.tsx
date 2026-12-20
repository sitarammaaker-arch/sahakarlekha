/** The two charts of the owner's page: columns by month, and plain bars. One series, one colour; every number is also text. */
import React from 'react';
import { niceTop } from '@/lib/owner/board';

export interface Column { key: string; label: string; value: number }

/** Columns by month. `print` writes a value, `short` the two marks of the axis. */
export const MonthColumns: React.FC<{ title: string; rows: Column[]; print: (n: number) => string; short: (n: number) => string; listLabel: string; monthLabel: string }> = ({ title, rows, print, short, listLabel, monthLabel }) => {
  const most = Math.max(...rows.map((r) => r.value)), top = niceTop(most), high = rows.findIndex((r) => r.value === most);
  return (
    <div>
      <div className="rounded-lg border bg-card px-3 pb-3 pt-9 sm:px-5">
        <div role="img" aria-label={`${title}: ${rows.map((r) => `${r.label} ${print(r.value)}`).join(', ')}`} className="relative ml-11 grid h-56 auto-cols-fr grid-flow-col border-b border-foreground/30">
          {[1, 0.5].map((k) => (
            <div key={k} className="absolute inset-x-0 border-t border-border" style={{ bottom: `${k * 100}%` }}>
              <span className="absolute right-full -translate-y-1/2 whitespace-nowrap pr-2 text-xs text-muted-foreground">{short(top * k)}</span>
            </div>
          ))}
          {rows.map((r, i) => (
            <div key={r.key} title={`${r.label}: ${print(r.value)}`} className="group relative z-[1] flex items-end justify-center">
              <span className={`absolute inset-x-0 text-center text-sm font-semibold tabular-nums ${i === high || i === rows.length - 1 ? '' : 'invisible group-hover:visible'}`} style={{ bottom: `calc(${(r.value / top) * 100}% + 2px)` }}>{print(r.value)}</span>
              <span className="w-6 max-w-[70%] rounded-t bg-primary group-hover:opacity-80" style={{ height: `${(r.value / top) * 100}%` }} />
            </div>
          ))}
        </div>
        <div aria-hidden className="ml-11 grid auto-cols-fr grid-flow-col pt-2 text-center text-xs text-muted-foreground sm:text-sm">{rows.map((r) => <span key={r.key}>{r.label}</span>)}</div>
      </div>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer py-3 text-primary">{listLabel}</summary>
        <table className="w-full max-w-sm">
          <thead><tr className="text-left"><th className="py-1 font-semibold">{monthLabel}</th><th className="py-1 text-right font-semibold">{title}</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.key} className="border-t"><td className="py-1">{r.label}</td><td className="py-1 text-right tabular-nums">{print(r.value)}</td></tr>)}</tbody>
        </table>
      </details>
    </div>
  );
};

/** Label, bar, number. `of` is the value of the longest possible bar; `after` is a line under a row. */
export const Bars: React.FC<{ rows: { key: string; label: string; n: number; after?: React.ReactNode }[]; of: number }> = ({ rows, of }) => (
  <ul className="space-y-1">
    {rows.map((r) => (
      <li key={r.key}>
        <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-3 py-1 sm:grid-cols-[12rem_minmax(0,1fr)]">
          <span className="leading-snug">{r.label}</span>
          <span className="flex min-w-0 items-center gap-2">
            <span aria-hidden className="h-5 shrink-0 rounded-r bg-primary" style={{ width: r.n > 0 ? `${(r.n / Math.max(1, of)) * 82}%` : 0 }} />
            <b className="tabular-nums">{r.n.toLocaleString('en-IN')}</b>
          </span>
        </div>
        {r.after}
      </li>
    ))}
  </ul>
);
