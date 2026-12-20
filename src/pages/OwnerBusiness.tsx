/**
 * /super-admin — the platform owner's business page (migration 222). In the order an owner asks: how are we doing, whom do I
 * call today, what about money, are we growing, where do societies stop, do they stay, who are they, is the software well.
 * Demo societies are out of every figure (lib/owner/board).
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Link } from '@/components/LocalLink';
import { Button } from '@/components/ui/button';
import { Bars, MonthColumns } from '@/components/owner/OwnerCharts';
import { OwnerCalls } from '@/components/owner/OwnerCalls';
import { useLanguage } from '@/contexts/LanguageContext';
import { SOCIETY_TYPES, INDIAN_STATES } from '@/lib/constants';
import { fmtDate, fmtDateLong } from '@/lib/dateUtils';
import { ownerErrorText, readHealth, readOwnerBoard, type Health } from '@/lib/owner/api';
import { callList, summarise, type MonthRow, type OwnerBoard, type PlanGroup, type Step } from '@/lib/owner/board';

type Metric = 'societies' | 'working' | 'entries' | 'leads' | 'income';
const MONTH_HI = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];
const MONTH_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const num = (n: number) => n.toLocaleString('en-IN');

const Part: React.FC<{ id: string; title: string; about?: string; children: React.ReactNode }> = ({ id, title, about, children }) => (
  <section aria-labelledby={id}>
    <h2 id={id} className="text-xl font-bold sm:text-2xl">{title}</h2>
    {about && <p className="mb-4 mt-1 max-w-[70ch] text-muted-foreground">{about}</p>}
    {children}
  </section>
);
const Lesson: React.FC<{ children: React.ReactNode }> = ({ children }) => <p className="mt-4 max-w-[70ch] rounded-lg bg-amber-100 px-4 py-3 text-amber-950">{children}</p>;
const Figure: React.FC<{ label: string; value: string; under: string }> = ({ label, value, under }) => (
  <div className="py-3 pr-4"><dt className="text-sm text-muted-foreground">{label}</dt><dd className="text-3xl font-bold tabular-nums">{value}</dd><dd className="text-sm text-muted-foreground">{under}</dd></div>
);

const OwnerBusiness: React.FC = () => {
  const { language } = useLanguage();
  const L = (hi: string, en: string) => (language === 'hi' ? hi : en);
  const [board, setBoard] = useState<OwnerBoard | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [health, setHealth] = useState<Health | null | undefined>(undefined);
  const [metric, setMetric] = useState<Metric>('societies');

  const load = useCallback(async () => {
    setBusy(true);
    const r = await readOwnerBoard();
    setBusy(false);
    if (r.ok === false) { setError(r.error); return; }
    setError(''); setBoard(r);
  }, []);
  useEffect(() => { void load(); void readHealth().then(setHealth); }, [load]);

  const s = useMemo(() => (board ? summarise(board) : null), [board]);
  const calls = useMemo(() => (board ? callList(board) : []), [board]);

  if (!board || !s) {
    return error ? (
      <div className="max-w-xl space-y-3 rounded-lg border bg-card p-5">
        <p role="alert">{ownerErrorText(error, L)}</p>
        <Button className="h-11" disabled={busy} onClick={() => void load()}>{L('दोबारा कोशिश करें', 'Try again')}</Button>
      </div>
    ) : <p role="status" className="text-muted-foreground">{L('आँकड़े आ रहे हैं...', 'Reading the figures...')}</p>;
  }

  const day = +board.today.slice(8, 10), thisMonth = board.today.slice(0, 7);
  const monthName = (m: string) => (language === 'hi' ? MONTH_HI : MONTH_EN)[+m.slice(5, 7) - 1];
  const monthLabel = (m: string) => (m === thisMonth ? `${monthName(m)} (${L(`${day} तक`, `to ${day}`)})` : monthName(m));
  const nowRow = s.months[5], soFar = (n: string) => L(`पिछले महीने ${day} तारीख तक ${n}`, `${n} by day ${day} of last month`);

  const METRICS: Record<Metric, [string, string]> = {
    societies: [L('नई समितियाँ', 'New societies'), L('हर महीने कितनी नई समितियाँ जुड़ीं।', 'How many societies joined each month.')],
    working: [L('काम करने वाली', 'Working'), L('हर महीने कितनी समितियों ने कम से कम एक एंट्री की।', 'How many societies made at least one entry each month.')],
    entries: [L('एंट्री', 'Entries'), L('हर महीने सब समितियों के कुल वाउचर।', 'All vouchers of all societies each month.')],
    leads: [L('पूछताछ', 'Enquiries'), L('Website से हर महीने आई पूछताछ।', 'Enquiries from the website each month.')],
    income: [L('कमाई', 'Income'), L('हर महीने के invoice, GST से पहले।', 'Invoices of each month, before GST.')],
  };
  const value = (r: MonthRow) => r[metric], print = metric === 'income' ? inr : num;

  const STEP: Record<Step['key'], string> = {
    joined: L('जुड़ी', 'Joined'), entered: L('पहली एंट्री की', 'Made a first entry'),
    working: L('अब भी काम कर रही', 'Still working'), paying: L('काम और भुगतान दोनों', 'Working and paying'),
  };
  const PLAN: Record<PlanGroup['key'], string> = {
    free: L('पुराना मुफ़्त plan', 'Old free plan'), trial: L('Trial चल रहा', 'On trial'), trial_over: L('Trial खत्म', 'Trial over'),
    starter: 'Starter', plus: 'Plus', pro: 'Pro', enterprise: 'Enterprise', none: L('कोई plan नहीं', 'No plan'),
  };
  const drops = s.funnel.map((x, i) => (i ? s.funnel[i - 1].n - x.n : 0)), worst = drops.indexOf(Math.max(...drops));
  const named = (rows: { key: string; n: number }[], name: (k: string) => string) => {
    const rest = rows.slice(7).reduce((t, r) => t + r.n, 0);
    return [...rows.slice(0, 7).map((r) => ({ ...r, label: r.key ? name(r.key) : L('दर्ज नहीं', 'Not recorded') })), ...(rest ? [{ key: '~rest', label: L('बाकी', 'Others'), n: rest }] : [])];
  };
  const pick = (list: { value: string; label: string; labelHi: string }[]) => (k: string) => { const x = list.find((v) => v.value === k); return x ? L(x.labelHi, x.label) : k; };
  const who = [
    { title: L('किस plan पर', 'By plan'), rows: s.plans.map((p) => ({ key: p.key as string, label: PLAN[p.key], n: p.n })) },
    { title: L('किस राज्य से', 'By state'), rows: named(s.states, pick(INDIAN_STATES)) },
    { title: L('किस प्रकार की', 'By type'), rows: named(s.types, pick(SOCIETY_TYPES)) },
  ];
  const money: [string, string][] = [
    [L('Trial पर और काम कर रही', 'On trial and working'), num(s.trialWorking)],
    [L('90 दिन में नवीनीकरण', 'Renewals in 90 days'), s.renew90.n ? `${s.renew90.n}, ${inr(s.renew90.rupees)} + GST` : '0'],
    [L('भुगतान शुरू किया, पूरा नहीं (60 दिन)', 'Started to pay, did not finish (60 days)'), num(s.unfinished)],
    [L('Partner को देना', 'Owed to partners'), inr(board.partnerDuePaise / 100)],
  ];
  if (s.freeEnds) money.unshift([L(`मुफ़्त plan ${fmtDate(s.freeEnds.on)} को खत्म`, `Free plans that end on ${fmtDate(s.freeEnds.on)}`), L(`${s.freeEnds.n} समितियाँ`, `${s.freeEnds.n} societies`)]);
  const spokenToday = board.societies.filter((x) => x.call?.on === board.today).length;
  const th = 'px-4 py-2.5 text-right font-semibold', td = 'px-4 py-2.5 text-right tabular-nums';

  return (
    <div className="max-w-5xl space-y-12">
      <header>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h1 className="max-w-[24ch] text-3xl font-bold leading-tight sm:text-4xl">
            {s.paying > 0 ? L(`${s.total} में से ${s.working} समितियाँ काम कर रही हैं, ${s.paying} पैसे दे रही हैं`, `${s.working} of ${s.total} societies are working, ${s.paying} pay`)
              : L(`${s.total} में से ${s.working} समितियाँ काम कर रही हैं, पैसे अभी कोई नहीं दे रही`, `${s.working} of ${s.total} societies are working, none pays yet`)}
          </h1>
          <Button variant="outline" className="h-11 gap-2" disabled={busy} onClick={() => void load()}><RefreshCw className="h-4 w-4" />{L('ताज़ा करें', 'Refresh')}</Button>
        </div>
        <p className="mt-2 max-w-[70ch] text-muted-foreground">
          {fmtDateLong(board.today, language === 'hi' ? 'hi' : 'en')}. {L('काम कर रही: पिछले 30 दिन में कम से कम एक एंट्री।', 'Working: at least one entry in the last 30 days.')}{' '}
          {s.demo > 0 ? L(`${s.demo} demo समितियाँ किसी गिनती में नहीं हैं।`, `${s.demo} demo societies are left out of every figure.`)
            : <>{L('Demo समितियाँ अभी गिनती में हैं।', 'Demo societies are still counted.')} <Link to="/super-admin/societies" className="text-primary underline">{L('उन पर निशान लगाएँ', 'Mark them')}</Link></>}
        </p>
        {error && <p role="alert" className="mt-3 text-destructive">{ownerErrorText(error, L)}</p>}
        {board.lastOrderTest === true && (
          <p role="alert" className="mt-4 max-w-[70ch] rounded-lg border border-destructive/40 bg-destructive/10 p-4">
            <b>{L('Online भुगतान test mode में है, असली ग्राहक पैसे नहीं दे सकता।', 'Online payment is in test mode: a real customer cannot pay.')}</b>{' '}
            {L(`आखिरी order ${fmtDate(board.lastOrderOn)} को Razorpay की test key से बना था। Live key लगाने के बाद पहला order बनते ही यह सूचना हट जाएगी।`, `The last order, on ${fmtDate(board.lastOrderOn)}, was made with the Razorpay test key. This notice goes when the first order is made with the live key.`)}
          </p>
        )}
        <dl className="mt-6 grid grid-cols-2 border-t-2 border-foreground lg:grid-cols-4">
          <Figure label={L(`कमाई, ${monthName(thisMonth)}`, `Income, ${monthName(thisMonth)}`)} value={inr(nowRow.income)} under={soFar(inr(s.lastMonthSoFar.income))} />
          <Figure label={L('पैसे देने वाली', 'Paying')} value={num(s.paying)} under={L(`कुल ${s.total} में से`, `of ${s.total}`)} />
          <Figure label={L('नई समितियाँ', 'New societies')} value={num(nowRow.societies)} under={soFar(num(s.lastMonthSoFar.societies))} />
          <Figure label={L('पूछताछ', 'Enquiries')} value={num(nowRow.leads)} under={soFar(num(s.lastMonthSoFar.leads))} />
        </dl>
      </header>

      <Part id="ow-calls" title={L('आज किसे फ़ोन करें', 'Whom to call today')} about={L('ऊपर वह, जिससे बात करने का फ़ायदा सबसे ज़्यादा है।', 'The most useful call is at the top.')}>
        <OwnerCalls calls={calls} spokenToday={spokenToday} onChanged={load} />
      </Part>

      <Part id="ow-money" title={L('पैसा', 'Money')} about={L('कितना आया और कितना आने वाला है।', 'What came in and what may come.')}>
        <div className="grid gap-6 rounded-lg border bg-card p-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] md:gap-12">
          <div>
            <p>{L('इस वित्तीय वर्ष की कमाई', 'Income this financial year')}</p>
            <p className="text-4xl font-bold tabular-nums">{inr(s.yearIncome)}</p>
            <p className="mt-1 text-sm text-muted-foreground">{L('Invoice से, GST से पहले।', 'From invoices, before GST.')}</p>
          </div>
          <dl className="divide-y">{money.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-2.5 first:pt-0"><dt className="text-muted-foreground">{k}</dt><dd className="text-right font-semibold tabular-nums">{v}</dd></div>)}</dl>
        </div>
        {s.freeEnds && s.freeEnds.days <= 180 && <Lesson>{L(`${s.freeEnds.n} समितियों का मुफ़्त plan ${s.freeEnds.days} दिन में खत्म होगा। इनमें से ${s.freeEnds.working} अभी काम कर रही हैं; पैसे देने की बात सबसे पहले इन्हीं से करें।`, `The free plan of ${s.freeEnds.n} societies ends in ${s.freeEnds.days} days. ${s.freeEnds.working} of them are working now; speak to these first about paying.`)}</Lesson>}
      </Part>

      <Part id="ow-growth" title="Growth" about={METRICS[metric][1]}>
        <div role="group" aria-label={L('क्या देखना है', 'What to show')} className="mb-3 flex flex-wrap gap-1">
          {(Object.keys(METRICS) as Metric[]).map((k) => <Button key={k} variant={metric === k ? 'default' : 'outline'} className="h-11" aria-pressed={metric === k} onClick={() => setMetric(k)}>{METRICS[k][0]}</Button>)}
        </div>
        {s.months.every((r) => value(r) === 0)
          ? <p className="rounded-lg border bg-card p-5">{metric === 'income' ? L('अभी तक कोई invoice नहीं बना। पहला बनते ही यहाँ दिखेगा।', 'No invoice yet. The first one will show here.') : L('पिछले 6 महीनों में कुछ दर्ज नहीं है।', 'Nothing in the last 6 months.')}</p>
          : <MonthColumns title={METRICS[metric][0]} rows={s.months.map((r) => ({ key: r.month, label: monthLabel(r.month), value: value(r) }))} print={print} short={(n) => (metric === 'income' && n >= 1000 ? `₹${n / 1000}K` : print(n))} listLabel={L('यही आँकड़े सूची में देखें', 'See these figures as a list')} monthLabel={L('महीना', 'Month')} />}
      </Part>

      <Part id="ow-steps" title={L('समितियाँ कहाँ रुक जाती हैं', 'Where societies stop')} about={L('जुड़ने से पैसे देने तक का रास्ता।', 'The way from joining to paying.')}>
        <Bars of={s.total} rows={s.funnel.map((x, i) => ({
          key: x.key, label: STEP[x.key], n: x.n,
          after: drops[i + 1] > 0 ? <p className={`pl-[8.25rem] text-sm sm:pl-[12.75rem] ${i + 1 === worst ? 'font-semibold text-destructive' : 'text-muted-foreground'}`}>{L(`${drops[i + 1]} यहाँ रुक गईं`, `${drops[i + 1]} stopped here`)}{i + 1 === worst && L(', सबसे ज़्यादा यहीं', ', the most of all')}</p> : undefined,
        }))} />
        {s.quickStart.entered >= 5 && s.quickStart.firstDay / s.quickStart.entered >= 0.5 && <Lesson>{L(`एंट्री शुरू करने वाली ${s.quickStart.entered} में से ${s.quickStart.firstDay} ने जुड़ने के एक दिन के भीतर शुरू की थी। इसलिए नई समिति को उसी दिन फ़ोन करें।`, `Of the ${s.quickStart.entered} that ever made an entry, ${s.quickStart.firstDay} did so within a day of joining. So call a new society the same day.`)}</Lesson>}
      </Part>

      <Part id="ow-stay" title={L('जुड़ने के बाद टिकती हैं या नहीं', 'Do they stay after joining')} about={L('नए लोग जोड़ने से पहले "अब भी काम कर रही" बढ़नी चाहिए।', '"Still working" should grow before you bring in more.')}>
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full min-w-[30rem]">
            <thead><tr className="bg-muted text-sm text-muted-foreground"><th className="px-4 py-2.5 text-left font-semibold">{L('कब जुड़ी', 'Joined in')}</th><th className={th}>{L('जुड़ी', 'Joined')}</th><th className={th}>{L('एंट्री शुरू की', 'Made an entry')}</th><th className={th}>{L('अब भी काम कर रही', 'Still working')}</th></tr></thead>
            <tbody>{s.cohorts.filter((c) => c.joined > 0).map((c) => (
              <tr key={c.month ?? 'before'} className="border-t">
                <td className="px-4 py-2.5">{c.month ? monthLabel(c.month) : L(`${monthName(s.months[0].month)} से पहले`, `Before ${monthName(s.months[0].month)}`)}</td>
                <td className={td}>{c.joined}</td><td className={td}>{c.entered}</td>
                <td className={td}>{c.working} <span className="text-muted-foreground">({Math.round((c.working / c.joined) * 100)}%)</span></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        {s.older.joined >= 3 && s.older.working / s.older.joined < 0.25 && <Lesson>{L(`4 से 6 महीने पहले जुड़ी ${s.older.joined} समितियों में से ${s.older.working > 0 ? `सिर्फ़ ${s.older.working} अब काम कर रही` : 'आज एक भी काम नहीं कर रही'}। 2-3 से पूछें कि क्यों छोड़ा।`, `Of the ${s.older.joined} societies that joined 4 to 6 months ago, ${s.older.working > 0 ? `only ${s.older.working} still work` : 'none works today'}. Ask two or three of them why they stopped.`)}</Lesson>}
      </Part>

      <details className="border-t pt-2">
        <summary className="cursor-pointer py-3 text-lg font-semibold">{L('समितियाँ कौन हैं: plan, राज्य और प्रकार', 'Who they are: plan, state and type')}</summary>
        <div className="mt-4 space-y-8">{who.map(({ title, rows }) => <div key={title}><h3 className="mb-2 text-lg font-semibold">{title}</h3><Bars of={Math.max(1, ...rows.map((r) => r.n))} rows={rows} /></div>)}</div>
      </details>

      <Part id="ow-health" title={L('Software ठीक चल रहा है?', 'Is the software well?')}>
        <p className="mt-2 max-w-[70ch]">
          {health === undefined ? L('देखा जा रहा है...', 'Checking...') : health === null ? L('अभी पता नहीं चला।', 'Could not be read now.')
            : health.level === 'ok' ? <span className="font-semibold text-green-800 dark:text-green-400">{L('हाँ। Backup, ईमेल और सेव में कोई गड़बड़ी दर्ज नहीं है।', 'Yes. No trouble is recorded with backups, mail or saving.')}</span>
              : health.level === 'alert' ? <span className="font-semibold text-destructive">{L('नहीं, कुछ गड़बड़ है।', 'No, something is wrong.')}</span>
                : <span className="font-semibold">{L('चल रहा है, पर कुछ ईमेल नहीं पहुँचे।', 'Yes, but some mails did not arrive.')}</span>}{' '}
          <Link to="/super-admin/emails" className="text-primary underline">{L('पूरी जानकारी', 'Details')}</Link>
        </p>
      </Part>
    </div>
  );
};
export default OwnerBusiness;
