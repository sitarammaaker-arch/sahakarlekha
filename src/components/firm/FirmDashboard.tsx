/**
 * /firm after sign-in: the day's work of the whole firm (migration 216). What is late comes first, then the dates of every
 * society on one board, the societies themselves and, for the owner, who holds how much. Counts and dates only.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Link } from '@/components/LocalLink';
import { useLanguage } from '@/contexts/LanguageContext';
import { useIsMobile } from '@/hooks/use-mobile';
import { useStayFresh } from '@/hooks/useStayFresh';
import { fmtDateLong, todayStr } from '@/lib/dateUtils';
import { firmDues, isIdle, shortDay, type Due } from '@/lib/firm/dues';
import { linkErrorText, listStaff, markFiled, readOverview, type StaffUser } from '@/lib/firm/links';
import type { SocietySummary } from '@/lib/firm/overview';
import type { FirmStatus } from '@/lib/firm/api';
import { FirmBoard } from './FirmBoard';
import { FirmDesk } from './FirmDesk';
import { FirmSocieties } from './FirmSocieties';
import { FirmSocietyPanel } from './FirmSocietyPanel';
import { FirmStaff } from './FirmStaff';
import { FirmMfaAdvice } from './FirmTwoFactor';

type Tab = 'work' | 'add' | 'staff' | 'safety';
type Key = 'late' | 'soon' | 'pending' | 'idle';
const NOBODY = 'nobody';
/** "Later" on the 2FA suggestion, until this sign-in ends. */
const LATER = 'firm-2fa-later';

interface Props {
  status: FirmStatus; societies: SocietySummary[]; listError: string; busy: boolean;
  onOpen: (s: SocietySummary, to?: string) => void; onReload: () => void; onSignOut: () => void;
  /** the Security tab, which FirmHome owns */
  safety: React.ReactNode;
  /** 221: this login has no 2FA; suggest it on the first page */
  suggest2fa: boolean;
}

export const FirmDashboard: React.FC<Props> = ({ status, societies, listError, busy, onOpen, onReload, onSignOut, safety, suggest2fa }) => {
  const { language } = useLanguage();
  const L = (hi: string, en: string) => (language === 'hi' ? hi : en);
  const owner = status.role === 'owner';
  const today = todayStr();
  const phone = useIsMobile();
  const [tab, setTab] = useState<Tab>('work');
  const [later, setLater] = useState(() => { try { return sessionStorage.getItem(LATER) === status.email; } catch { return false; } });
  const [view, setView] = useState<'line' | 'list' | null>(null);
  const [key, setKey] = useState<Key | null>(null);
  const [who, setWho] = useState('');
  const [find, setFind] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [staff, setStaff] = useState<StaffUser[] | null>(null);
  const [list, setList] = useState(societies);
  const [saving, setSaving] = useState<string | null>(null);
  const [said, setSaid] = useState<{ text: string; bad?: boolean; undo?: Due } | null>(null);
  useEffect(() => { setList(societies); }, [societies]);
  // Work done by others (an answer, an entry, a mark) appears without a reload. An answer to a question asked before our own
  // last change would undo it on screen, so it is dropped; the next one brings both.
  const changes = useRef(0);
  useStayFresh(() => {
    const before = changes.current;
    void readOverview().then((o) => {
      if (o.ok === false || changes.current !== before) return;
      const came = o.societies.filter((s) => (s.answered ?? 0) > (list.find((x) => x.societyId === s.societyId)?.answered ?? 0));
      setList(o.societies);
      if (came.length > 0) setSaid({ text: L(`${came.map((s) => s.name).join(', ')}: जवाब आया`, `${came.map((s) => s.name).join(', ')}: an answer came`) });
    });
  }, 60_000, status.accessOn && !listError);

  // Staff and their societies change on the Staff tab, so they are read again on coming back.
  useEffect(() => {
    if (!owner || !status.accessOn || tab !== 'work') return;
    let live = true;
    void listStaff().then((r) => { if (live) setStaff(r.ok ? r.staff.filter((s) => s.active) : null); });
    return () => { live = false; };
  }, [owner, status.accessOn, tab]);
  useEffect(() => {
    if (!said || said.bad) return;
    const t = setTimeout(() => setSaid(null), 8000);
    return () => clearTimeout(t);
  }, [said]);

  // `language` is listed because the titles are built in the reader's language
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const all = useMemo(() => firmDues(list, today), [list, today, language]);
  const dues = useMemo(() => all.filter((d) => !d.before), [all]), earlier = all.length - dues.length;
  const late = dues.filter((d) => d.state === 'late');
  const soon = dues.filter((d) => d.state === 'soon').sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const byId = (id: string | null) => list.find((s) => s.societyId === id) ?? null;
  const holds = (id: string, s: SocietySummary) => (id === NOBODY
    ? !(staff ?? []).some((u) => u.societies.includes(s.societyId))
    : (staff ?? []).find((u) => u.id === id)?.societies.includes(s.societyId) === true);
  const matches: Record<Key, (s: SocietySummary) => boolean> = {
    late: (s) => late.some((d) => d.societyId === s.societyId), soon: (s) => soon.some((d) => d.societyId === s.societyId),
    pending: (s) => s.pending > 0, idle: (s) => isIdle(s, today),
  };
  const word = find.trim().toLowerCase();
  const shown = list.filter((s) => (!key || matches[key](s)) && (!who || holds(who, s)) && s.name.toLowerCase().includes(word));
  const shownDues = dues.filter((d) => shown.some((s) => s.societyId === d.societyId));

  const mark = useCallback(async (d: Due, on: boolean) => {
    setSaving(d.key); setSaid(null); changes.current++;
    const r = await markFiled(d.societyId, d.itemId, on);
    setSaving(null); changes.current++;
    if (r.ok === false) { setSaid({ text: `${d.title}, ${d.period}: ${linkErrorText(r.error)}`, bad: true }); return; }
    if (r.already) { setSaid({ text: L('यह निशान पहले से लगा था।', 'This was already marked.') }); onReload(); return; }
    setList((p) => p.map((s) => (s.societyId !== d.societyId ? s : {
      ...s, filed: on ? [...(s.filed ?? []), { item: d.itemId, by: `${status.name} (${status.firmName})`, on: todayStr(), undo: true }] : (s.filed ?? []).filter((f) => f.item !== d.itemId),
    })));
    setSaid({ text: `${d.title}, ${d.period}: ${on ? L('"भर दिया" का निशान लगा', 'marked filed') : L('निशान हटाया', 'mark taken back')}`, undo: on ? { ...d, state: 'done', undo: true } : undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, onReload, language]);
  const press = (d: Due) => { if (byId(d.societyId)?.role === 'accountant') void mark(d, d.state !== 'done'); else setOpenId(d.societyId); };

  const ready = status.accessOn && !listError;
  const head = !ready ? (status.accessOn ? L('समितियों की सूची नहीं मिली', 'The list of societies did not load') : L('पहुँच अभी रुकी है', 'Access is paused')) : late.length > 0
    ? L(`${late.length} ${late.length === 1 ? 'तारीख निकल चुकी है, पहले यह' : 'तारीखें निकल चुकी हैं, पहले ये'} निपटाएँ`, `${late.length} ${late.length === 1 ? 'date is' : 'dates are'} over. Start here`)
    : list.length === 0 ? L('अभी कोई समिति नहीं है', 'No society yet') : L('आपके जुड़ने के बाद कोई तारीख नहीं छूटी', 'No date missed since your firm was linked');
  const sub = !ready ? '' : list.length === 0
    ? (owner ? L('समिति पहले से सहकार लेखा पर हो तो अपना code उसके Admin को दें, या नई समिति बनाएँ।', 'Give your code to the Admin of a society already here, or set up a new one.')
      : L('अभी आपको कोई समिति नहीं दी गई है। अपनी firm के मालिक से कहें।', 'You have not been given a society yet. Please ask your firm owner.'))
    : soon.length > 0 ? L(`अगले 7 दिन में ${soon.length} काम ${soon.length === 1 ? 'है' : 'हैं'}। सबसे पास: ${soon[0].title}, ${shortDay(soon[0].dueDate)} तक।`, `${soon.length} due in the next 7 days. Nearest: ${soon[0].title}, by ${shortDay(soon[0].dueDate)}.`)
      : L('अगले 7 दिन में कोई काम बाकी नहीं।', 'Nothing is due in the next 7 days.');
  const keys: [Key, number, string][] = [
    ['late', late.length, L('निकल चुकी तारीखें', 'dates over')], ['soon', soon.length, L('7 दिन में आने वाली', 'due in 7 days')],
    ['pending', list.reduce((n, s) => n + s.pending, 0), L('मंज़ूरी के लिए रुके वाउचर', 'vouchers waiting for approval')],
    ['idle', list.filter((s) => isIdle(s, today)).length, L('समितियों में 15 दिन से एंट्री नहीं', `${list.filter((s) => isIdle(s, today)).length === 1 ? 'society' : 'societies'} with no entry for 15 days`)],
  ];
  const tabs: [Tab, string][] = [['work', L('आज का काम', 'Today')]];
  if (owner) tabs.push(['add', L('समिति जोड़ें', 'Add a society')], ['staff', 'Staff']);
  tabs.push(['safety', L('सुरक्षा', 'Security')]);
  const board = view ?? (phone ? 'list' : 'line');

  const people = owner && staff && staff.length > 0 ? [...staff.map((u) => ({ id: u.id, name: u.name })), { id: NOBODY, name: L('किसी staff को नहीं दी', 'Not given to any staff') }] : [];
  const load = people.map((u) => {
    const mine = list.filter((s) => holds(u.id, s));
    const open = dues.filter((d) => d.state !== 'done' && mine.some((s) => s.societyId === d.societyId));
    return { ...u, n: mine.length, open: open.length, late: open.filter((d) => d.state === 'late').length };
  }).filter((u) => u.id !== NOBODY || u.n > 0);
  const most = Math.max(1, ...load.map((u) => u.open));

  return (
    <div className="min-h-screen bg-background">
      <header className={`bg-sidebar text-sidebar-foreground ${tab === 'work' ? 'pb-32' : 'pb-4'}`}>
        <div className="mx-auto max-w-[1240px] px-4 sm:px-8">
          <div className="flex items-center justify-between gap-3 pt-4">
            <div className="min-w-0"><p className="truncate text-lg font-semibold">{status.firmName}</p><p className="truncate text-sm opacity-80">{status.name} · {status.email}</p></div>
            <Button variant="ghost" className="h-11 shrink-0 gap-2 hover:bg-white/10 hover:text-white" onClick={() => { try { sessionStorage.removeItem(LATER); } catch { /* nothing kept */ } onSignOut(); }}><LogOut className="h-4 w-4" />{L('लॉगआउट', 'Logout')}</Button>
          </div>
          <nav aria-label={L('Firm के पन्ने', 'Firm pages')} className="-mx-1 mt-3 flex gap-1 overflow-x-auto p-1">
            {tabs.map(([t, label]) => <button key={t} type="button" aria-current={tab === t ? 'page' : undefined} onClick={() => setTab(t)} className={`h-11 shrink-0 rounded-md px-3 ${tab === t ? 'bg-sidebar-accent font-semibold' : 'opacity-90 hover:bg-white/10'}`}>{label}</button>)}
          </nav>
          {tab === 'work' && (
            <>
              <p className="mt-6 text-sm opacity-80">{fmtDateLong(today, language === 'hi' ? 'hi' : 'en')}</p>
              <h1 className="mt-2 text-3xl font-bold leading-tight sm:text-[42px]">{head}</h1>
              <p className="mt-2 max-w-[62ch] opacity-90">{sub}{ready && earlier > 0 && ` ${L(`Firm जुड़ने से पहले की ${earlier} तारीखों पर निशान नहीं है; समिति के नाम पर दबाकर देखें।`, `${earlier} earlier ${earlier === 1 ? 'date has' : 'dates have'} no mark; press a society to see ${earlier === 1 ? 'it' : 'them'}.`)}`}</p>
              {ready && list.length > 0 && (
                <div className="mt-6 grid grid-cols-2 border-t border-white/25 sm:grid-cols-4">
                  {keys.map(([k, n, label]) => (
                    <button key={k} type="button" aria-pressed={key === k} onClick={() => setKey(key === k ? null : k)} className={`flex flex-col border-white/15 px-3 py-3 text-left text-[15px] leading-snug sm:border-l sm:first:border-l-0 ${key === k ? 'bg-white text-slate-900' : 'hover:bg-white/10'}`}>
                      <span className={`block text-[42px] font-bold leading-none tabular-nums ${k === 'late' && n > 0 && key !== k ? 'text-accent' : ''}`}>{n}</span>{label}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </header>

      <main className={`mx-auto max-w-[1240px] px-4 pb-16 sm:px-8 ${tab === 'work' ? '-mt-24' : 'pt-8'}`}>
        {tab === 'work' && suggest2fa && !later && <FirmMfaAdvice onSetup={() => { setTab('safety'); window.scrollTo(0, 0); }} onLater={() => { setLater(true); try { sessionStorage.setItem(LATER, status.email); } catch { /* hidden until a reload */ } }} />}
        {tab === 'work' && !ready && (
          <div className="mb-4 space-y-3 rounded-xl border bg-card p-5 shadow-lg">
            <p role="alert" className="text-destructive">{status.accessOn ? listError : L('Firm की पहुँच अभी रोकी गई है। समितियों का डेटा सुरक्षित है। थोड़ी देर बाद देखें या सहकार लेखा support से बात करें।', 'Firm access is paused for now. The societies\' data is safe. Please check later or contact SahakarLekha support.')}</p>
            <Button variant="outline" onClick={onReload}>{L('दोबारा कोशिश करें', 'Try again')}</Button>
          </div>
        )}
        {tab === 'work' && ready && list.length === 0 && owner && <div className="rounded-xl border bg-card p-6 shadow-lg"><Button className="h-11" onClick={() => setTab('add')}>{L('समिति जोड़ें', 'Add a society')}</Button></div>}
        {tab === 'work' && ready && list.length > 0 && (
          <>
            <section className="overflow-hidden rounded-xl border bg-card text-card-foreground shadow-lg" aria-labelledby="firm-dates">
              <div className="flex flex-wrap items-center gap-2 border-b p-4 sm:px-5">
                <h2 id="firm-dates" className="mr-auto w-full text-2xl font-bold sm:w-auto">{L('आने वाली तारीखें', 'Coming dates')}</h2>
                <Input type="search" className="h-11 w-full text-base sm:w-52" aria-label={L('समिति खोजें', 'Find a society')} placeholder={L('समिति खोजें', 'Find a society')} value={find} onChange={(e) => setFind(e.target.value)} />
                {load.length > 0 && (
                  <select className="h-11 w-full rounded-md border border-input bg-background px-3 text-base sm:w-auto sm:max-w-52" aria-label={L('Staff चुनें', 'Choose staff')} value={who} onChange={(e) => setWho(e.target.value)}>
                    <option value="">{L('सब staff', 'All staff')}</option>{load.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                  </select>
                )}
                <div className="flex rounded-md bg-muted" role="group" aria-label={L('रूप', 'View')}>
                  {(['line', 'list'] as const).map((v) => <button key={v} type="button" aria-pressed={board === v} onClick={() => setView(v)} className={`h-11 rounded-md px-4 ${board === v ? 'bg-primary text-primary-foreground' : ''}`}>{v === 'line' ? L('समय-पट्टी', 'Time line') : L('सूची', 'List')}</button>)}
                </div>
              </div>
              {shown.length === 0 ? <p className="p-6 text-muted-foreground">{L('इस चुनाव में कोई समिति नहीं है।', 'No society matches this choice.')}</p>
                : <FirmBoard societies={shown} dues={shownDues} today={today} view={board} busy={saving} nameOf={(id) => byId(id)?.name ?? ''} onMark={press} onOpen={setOpenId} />}
            </section>
            <div className="mt-12 grid gap-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:gap-12">
              <section className={load.length === 0 ? 'lg:col-span-2' : ''}>
                <h2 className="text-2xl font-bold">{L('समितियाँ', 'Societies')}</h2>
                <p className="mb-3 mt-1 text-sm text-muted-foreground">{L('जिसमें सबसे ज़्यादा दिन से एंट्री नहीं हुई, वह सबसे ऊपर है।', 'The one longest without an entry is at the top.')}</p>
                <FirmSocieties societies={shown} openId={status.open?.societyId ?? null} today={today} onPick={(s) => setOpenId(s.societyId)} />
              </section>
              {load.length > 0 && (
                <section>
                  <h2 className="text-2xl font-bold">{L('Staff के पास काम', 'Work by staff')}</h2>
                  <p className="mb-3 mt-1 text-sm text-muted-foreground">{L('नाम पर दबाने से उसी का काम दिखेगा।', 'Press a name to see that work only.')}</p>
                  {load.map((u) => (
                    <button key={u.id} type="button" aria-pressed={who === u.id} onClick={() => setWho(who === u.id ? '' : u.id)} className={`block w-full border-t px-1 py-3 text-left hover:bg-muted ${who === u.id ? 'bg-muted' : ''}`}>
                      <span className="flex justify-between gap-2"><b className="min-w-0 break-words font-semibold">{u.name}</b><span className="shrink-0 text-sm text-muted-foreground">{L(`${u.n} ${u.n === 1 ? 'समिति' : 'समितियाँ'}`, `${u.n} ${u.n === 1 ? 'society' : 'societies'}`)}</span></span>
                      <span className="mt-2 flex h-3 overflow-hidden rounded bg-secondary" aria-hidden><i className="bg-destructive" style={{ width: `${(u.late / most) * 100}%` }} /><i className="bg-primary" style={{ width: `${((u.open - u.late) / most) * 100}%` }} /></span>
                      <span className="mt-1 block text-sm text-muted-foreground">{L(`${u.open} काम बाकी`, `${u.open} open`)}{u.late > 0 && <span className="text-destructive">, {L(`${u.late} निकल चुके`, `${u.late} over`)}</span>}</span>
                    </button>
                  ))}
                </section>
              )}
            </div>
          </>
        )}
        {tab === 'work' && <p className="mt-10 text-sm"><Link to="/help/firm-many-societies" target="_blank" className="text-primary underline">{L('मदद: firm एक login से कई समितियाँ कैसे सँभाले', 'Help: how a firm handles many societies with one login')}</Link></p>}
        {tab !== 'work' && (
          <div className="max-w-2xl space-y-5">
            {tab !== 'safety' && !status.accessOn && <p className="text-destructive">{L('Firm की पहुँच अभी रोकी गई है।', 'Firm access is paused for now.')}</p>}
            {tab === 'add' && status.accessOn && <FirmDesk onCreated={onReload} />}
            {tab === 'staff' && status.accessOn && <FirmStaff societies={list} />}
            {tab === 'safety' && safety}
          </div>
        )}
      </main>

      <FirmSocietyPanel society={byId(openId)} dues={all} today={today} onChanged={() => { changes.current++; onReload(); }} isOpenNow={status.open?.societyId === openId} busy={busy} saving={saving !== null} onClose={() => setOpenId(null)} onOpen={onOpen} onMark={(d) => void mark(d, d.state !== 'done')} />

      {said && (
        <div role={said.bad ? 'alert' : 'status'} className={`pointer-events-auto fixed bottom-5 left-1/2 z-[60] flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-lg py-2 pl-4 pr-2 shadow-xl ${said.bad ? 'bg-destructive text-destructive-foreground' : 'bg-slate-900 text-white'}`}>
          <span className="min-w-0 py-1">{said.text}</span>
          {said.undo && <Button variant="ghost" className="h-11 shrink-0 font-semibold text-accent hover:bg-white/10 hover:text-accent" disabled={saving !== null} onClick={() => { if (said.undo) void mark(said.undo, false); }}>{L('वापस लें', 'Undo')}</Button>}
          {said.bad && <Button variant="ghost" className="h-11 shrink-0 hover:bg-white/10 hover:text-white" onClick={() => setSaid(null)}>{L('ठीक है', 'OK')}</Button>}
        </div>
      )}
    </div>
  );
};
