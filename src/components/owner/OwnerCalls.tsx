/** "Whom to call today" (migration 222): a short list, why, and what came of the call. A noted call leaves the list until its day. */
import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useLanguage } from '@/contexts/LanguageContext';
import { fmtDate } from '@/lib/dateUtils';
import { markDemo, noteCall, ownerErrorText } from '@/lib/owner/api';
import type { Call, CallResult } from '@/lib/owner/board';

const FIRST = 6;

export const OwnerCalls: React.FC<{ calls: Call[]; spokenToday: number; onChanged: () => Promise<void> }> = ({ calls, spokenToday, onChanged }) => {
  const { language } = useLanguage();
  const L = (hi: string, en: string) => (language === 'hi' ? hi : en);
  const [openId, setOpenId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [said, setSaid] = useState('');

  const why = (c: Call): [string, string] => {
    const s = c.society, d = c.days, plan = (s.unpaid?.plan ?? '').replace(/^./, (x) => x.toUpperCase());
    switch (c.reason) {
      case 'due': return [L(`${d} दिन पहले फ़ोन किया था, आज फिर करना है`, `You called ${d} days ago; today is the day to call again`), s.call?.note ?? L('पिछली बार कुछ लिखा नहीं था।', 'No note was written last time.')];
      case 'new': return [d <= 0 ? L('आज जुड़ी, अभी एक भी एंट्री नहीं', 'Joined today, no entry yet') : L(`${d} दिन पहले जुड़ी, अभी एक भी एंट्री नहीं`, `Joined ${d} days ago, no entry yet`), L('जितनी जल्दी बात हो, शुरू करने की संभावना उतनी ज़्यादा।', 'The sooner you speak, the likelier they start.')];
      case 'unpaid': return [L(`${plan} का भुगतान शुरू किया, पूरा नहीं किया`, `Started to pay for ${plan}, did not finish`), d <= 0 ? L('आज ही। वजह पूछें।', 'Today. Ask what stopped them.') : L(`${d} दिन पहले। वजह पूछें।`, `${d} days ago. Ask what stopped them.`)];
      case 'plan_end': return [L(`काम कर रही है, plan ${d} दिन में खत्म`, `Working; the plan ends in ${d} days`), L(`पिछले 30 दिन में ${s.entries30} एंट्री। पैसे देने के सबसे करीब यही हैं।`, `${s.entries30} entries in 30 days. These are the closest to paying.`)];
      case 'stopped': return [L(`पहले काम करती थी, ${d} दिन से बंद`, `Used to work, quiet for ${d} days`), L(`कुल ${s.entries} एंट्री की थीं। कहाँ दिक्कत आई, यह पूछें।`, `${s.entries} entries in all. Ask where they got stuck.`)];
      default: return [L(`${d} दिन से जुड़ी है, कभी एंट्री नहीं की`, `Joined ${d} days ago, never made an entry`), L('पहली एंट्री फ़ोन पर साथ में करवाएँ।', 'Make the first entry together on the phone.')];
    }
  };
  const results: [CallResult, string][] = [
    ['started', L('काम शुरू करवा दिया', 'Got them started')], ['later', L('7 दिन बाद फिर', 'Again in 7 days')],
    ['no_answer', L('फ़ोन नहीं उठा', 'No answer')], ['not_interested', L('रुचि नहीं', 'Not interested')],
  ];
  const nameOf = (c: Call) => L(c.society.nameHi || c.society.name, c.society.name);

  const save = async (c: Call, result: CallResult) => {
    setBusy(true); setError(''); setSaid('');
    const r = await noteCall(c.society.id, c.reason, result, note.trim());
    if (r.ok === false) { setError(ownerErrorText(r.error, L)); setBusy(false); return; }
    await onChanged();
    setOpenId(null); setNote(''); setBusy(false);
    setSaid(L(`${nameOf(c)}: लिख लिया। ${fmtDate(r.nextOn)} से पहले सूची में नहीं आएगी।`, `${nameOf(c)}: noted. It will not be on the list before ${fmtDate(r.nextOn)}.`));
  };
  const demo = async (c: Call) => {
    setBusy(true); setError(''); setSaid('');
    const r = await markDemo(c.society.id, true);
    if (r.ok === false) setError(ownerErrorText(r.error, L));
    else {
      await onChanged();
      setSaid(L(`${nameOf(c)}: demo मान ली, अब किसी गिनती में नहीं आएगी। "समितियाँ" पन्ने से वापस ला सकते हैं।`, `${nameOf(c)}: marked demo and left out of every figure. You can undo it on the Societies page.`));
    }
    setBusy(false);
  };
  const shown = all ? calls : calls.slice(0, FIRST);
  const hello = L('नमस्ते जी, मैं सहकार लेखा से बोल रहा हूँ। क्या आपसे 5 मिनट बात हो सकती है?', 'Namaste, I am writing from SahakarLekha. May I speak to you for 5 minutes?');

  return (
    <div className="space-y-3">
      {spokenToday > 0 && <p className="font-semibold text-green-800 dark:text-green-400">{L(`आज फ़ोन किए: ${spokenToday}`, `Called ${spokenToday} today.`)}</p>}
      {said && <p role="status" className="rounded-md border border-green-300 bg-green-50 p-3 text-green-900">{said}</p>}
      {error && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-destructive">{error}</p>}
      {calls.length === 0 ? <p className="rounded-lg border bg-card p-5">{L('आज किसी को फ़ोन करना ज़रूरी नहीं है।', 'Nobody needs a call today.')}</p> : (
        <ul className="divide-y overflow-hidden rounded-lg border bg-card">
          {shown.map((c) => {
            const s = c.society, [a, b] = why(c), open = openId === s.id;
            return (
              <li key={s.id} className="space-y-3 p-4 sm:px-5">
                <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                  <div className="min-w-0 flex-1 basis-72">
                    <p className="font-semibold">{nameOf(c)}</p>
                    <p>{a}</p>
                    <p className="text-sm text-muted-foreground">{b}</p>
                    <p className="break-words text-sm text-muted-foreground">{[s.contact?.name, s.phone ?? s.contact?.email, s.district].filter(Boolean).join(', ')}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {s.phone && <Button asChild variant="outline" className="h-11"><a href={`tel:+91${s.phone}`}>{L('फ़ोन', 'Call')}</a></Button>}
                    {s.phone && <Button asChild variant="outline" className="h-11"><a href={`https://wa.me/91${s.phone}?text=${encodeURIComponent(hello)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a></Button>}
                    {!s.phone && s.contact && <Button asChild variant="outline" className="h-11"><a href={`mailto:${s.contact.email}`}>{L('ईमेल', 'Email')}</a></Button>}
                    <Button className="h-11" aria-expanded={open} disabled={busy} onClick={() => { setOpenId(open ? null : s.id); setNote(''); }}>{L('फ़ोन कर लिया', 'I have called')}</Button>
                  </div>
                </div>
                {open && (
                  <div className="space-y-3 rounded-md bg-muted p-4">
                    <div className="space-y-1">
                      <Label htmlFor={`note-${s.id}`}>{L('क्या बात हुई (चाहें तो लिखें)', 'What was said (optional)')}</Label>
                      <Input id={`note-${s.id}`} maxLength={300} className="h-11" value={note} onChange={(e) => setNote(e.target.value)} />
                    </div>
                    <div className="flex flex-wrap gap-2">{results.map(([r, label]) => <Button key={r} variant="outline" className="h-11" disabled={busy} onClick={() => void save(c, r)}>{label}</Button>)}</div>
                    <button type="button" disabled={busy} className="min-h-11 text-sm text-primary underline" onClick={() => void demo(c)}>{L('यह असली समिति नहीं, demo है', 'This is not a real society, it is a demo')}</button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {calls.length > FIRST && <Button variant="outline" className="h-11" onClick={() => setAll(!all)}>{all ? L('सिर्फ़ पहले कुछ दिखाएँ', 'Show the first few') : L(`बाकी ${calls.length - FIRST} भी दिखाएँ`, `Show the other ${calls.length - FIRST}`)}</Button>}
    </div>
  );
};
