/**
 * /super-admin/firms (migration 219): applications of outside firms, the firms themselves, and the switch for all of them.
 * Every call is checked on the server (is_platform_admin); the list is read again after each change (RULE 1).
 */
import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { Link } from '@/components/LocalLink';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useLanguage } from '@/contexts/LanguageContext';
import { confirmAction } from '@/lib/confirmAction';
import { fmtDate } from '@/lib/dateUtils';
import { decideFirm, firmKindLabel, linkErrorText, readFirmBoard, resendFirmOwner, setFirmActive, setFirmSwitch, type Answer, type FirmBoardData } from '@/lib/firm/links';

const SuperAdminFirms: React.FC = () => {
  const { language } = useLanguage();
  const L = (hi: string, en: string) => (language === 'hi' ? hi : en);
  const [data, setData] = useState<FirmBoardData | null>(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await readFirmBoard();
    if (r.ok === false) { setError(linkErrorText(r.error)); return; }
    setData(r);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const run = async (work: () => Promise<Answer<object>>, done: string) => {
    setBusy(true); setError(''); setNote('');
    const r = await work();
    await load();
    setBusy(false);
    if (r.ok === false) setError(linkErrorText(r.error)); else setNote(done);
    return r.ok;
  };
  const fresh = (data?.applications ?? []).filter((a) => a.status === 'new'), declined = (data?.applications ?? []).filter((a) => a.status === 'declined');
  const box = 'space-y-3 rounded-lg border bg-card p-4 sm:p-5';

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button asChild variant="ghost" size="icon"><Link to="/super-admin" aria-label={L('वापस', 'Back')}><ArrowLeft className="h-5 w-5" /></Link></Button>
        <h1 className="mr-auto text-2xl font-bold">{L('Firm: CA, accountant, advocate', 'Firms: CA, accountant, advocate')}</h1>
        <Button variant="outline" className="gap-2" disabled={busy} onClick={() => void load()}><RefreshCw className="h-4 w-4" />{L('ताज़ा करें', 'Refresh')}</Button>
      </div>
      {error && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-destructive">{error}</p>}
      {note && <p role="status" className="rounded-md border border-green-300 bg-green-50 p-3 text-green-900">{note}</p>}
      {!data && !error && <p role="status" className="text-muted-foreground">{L('खुल रहा है...', 'Loading...')}</p>}
      {data && (
        <>
          <section className={box}>
            <h2 className="text-lg font-semibold">{data.switchOn ? L('Firm की सुविधा चालू है', 'Firm access is on') : L('Firm की सुविधा बंद है, कोई firm काम नहीं कर सकती', 'Firm access is off; no firm can work')}</h2>
            {data.switchNote && <p className="break-words text-sm text-muted-foreground">{data.switchNote}</p>}
            <form className="flex flex-wrap items-end gap-2" onSubmit={async (e) => { e.preventDefault(); if (await run(() => setFirmSwitch(!data.switchOn, reason), data.switchOn ? L('सब firm के लिए बंद कर दी।', 'Switched off for every firm.') : L('चालू कर दी।', 'Switched on.'))) setReason(''); }}>
              <div className="min-w-0 flex-1 space-y-1"><Label htmlFor="fw-reason">{L('कारण', 'Reason')}</Label><Input id="fw-reason" required minLength={3} maxLength={150} className="h-11" value={reason} onChange={(e) => setReason(e.target.value)} /></div>
              <Button type="submit" className="h-11" variant={data.switchOn ? 'destructive' : 'default'} disabled={busy}>{data.switchOn ? L('सब firm के लिए बंद करें', 'Switch off for all') : L('चालू करें', 'Switch on')}</Button>
            </form>
          </section>

          <section className={box}>
            <h2 className="text-lg font-semibold">{L(`नए आवेदन (${fresh.length})`, `New applications (${fresh.length})`)}</h2>
            {fresh.length === 0 && <p className="text-muted-foreground">{L('अभी कोई नया आवेदन नहीं है।', 'No new application.')}</p>}
            {fresh.map((a) => (
              <div key={a.id} className="space-y-2 border-t pt-3">
                <p className="break-words font-semibold">{a.firmName} <span className="font-normal text-muted-foreground">({firmKindLabel(a.kind)})</span></p>
                <p className="break-words text-sm">{a.ownerName}, {a.email}, {a.phone}</p>
                <p className="text-sm text-muted-foreground">{a.place}, {L(`${a.societies} समितियाँ`, `${a.societies} societies`)}, {fmtDate(a.at)}</p>
                {!a.emailFree && <p className="text-sm text-destructive">{L('इस ईमेल से सहकार लेखा पर पहले से login है। फ़ोन करके दूसरे ईमेल से आवेदन करवाएँ।', 'This email already has a login on SahakarLekha. Ask them to apply with another one.')}</p>}
                <div className="flex flex-wrap gap-2">
                  <Button className="h-11" disabled={busy || !a.emailFree} onClick={() => void run(() => decideFirm(a.id, true), L(`"${a.firmName}" मंज़ूर। Login का link ${a.email} पर भेजा जा रहा है।`, `"${a.firmName}" approved. The login link is being sent to ${a.email}.`))}>{L('मंज़ूर करें', 'Approve')}</Button>
                  <Button className="h-11" variant="outline" disabled={busy} onClick={async () => { if (await confirmAction(L(`"${a.firmName}" का आवेदन मना करें? उन्हें कोई ईमेल नहीं जाएगा।`, `Decline "${a.firmName}"? No mail is sent to them.`))) await run(() => decideFirm(a.id, false), L('मना किया।', 'Declined.')); }}>{L('मना करें', 'Decline')}</Button>
                </div>
              </div>
            ))}
            {declined.length > 0 && <details><summary className="cursor-pointer py-2 text-muted-foreground">{L(`मना किए हुए (${declined.length})`, `Declined (${declined.length})`)}</summary>{declined.map((a) => <p key={a.id} className="break-words border-t py-2 text-sm">{a.firmName}, {a.ownerName}, {a.email}, {fmtDate(a.at)}</p>)}</details>}
          </section>

          <section className={box}>
            <h2 className="text-lg font-semibold">{L(`जुड़ी हुई firm (${data.firms.length})`, `Firms (${data.firms.length})`)}</h2>
            {data.firms.map((x) => (
              <div key={x.id} className="space-y-2 border-t pt-3">
                <p className="break-words font-semibold">{x.name} <span className="font-normal text-muted-foreground">({firmKindLabel(x.kind)}, {x.code})</span> {!x.active && <Badge variant="destructive">{L('रोकी हुई', 'Stopped')}</Badge>}</p>
                <p className="break-words text-sm">{x.owner ? `${x.owner.name}, ${x.owner.email}` : x.invited ? L(`${x.invited.name}, ${x.invited.email} (login बनाना बाकी, link ${fmtDate(x.invited.expiresAt)} तक)`, `${x.invited.name}, ${x.invited.email} (has not joined, link until ${fmtDate(x.invited.expiresAt)})`) : L('मालिक का login नहीं है', 'No owner login')}</p>
                <p className="text-sm text-muted-foreground">{L(`${x.societies} समितियाँ, ${x.staff} staff`, `${x.societies} societies, ${x.staff} staff`)}, {x.termsAt ? L(`शर्तें मंज़ूर ${fmtDate(x.termsAt)}`, `terms accepted ${fmtDate(x.termsAt)}`) : L('शर्तें अभी मंज़ूर नहीं', 'terms not accepted yet')}</p>
                <div className="flex flex-wrap gap-2">
                  {x.invited && !x.owner && <Button className="h-11" variant="outline" disabled={busy} onClick={() => void run(() => resendFirmOwner(x.id), L('नया link भेजा जा रहा है। पहले वाला अब नहीं चलेगा।', 'A new link is being sent. The earlier one no longer works.'))}>{L('Link दोबारा भेजें', 'Send the link again')}</Button>}
                  <Button className="h-11" variant="ghost" disabled={busy} onClick={async () => { if (!x.active || await confirmAction(L(`"${x.name}" को रोकें? उसके सब login इसी समय हर समिति से बाहर हो जाएँगे।`, `Stop "${x.name}"? All its logins lose every society right away.`))) await run(() => setFirmActive(x.id, !x.active), x.active ? L('रोक दी।', 'Stopped.') : L('चालू कर दी।', 'Started again.')); }}>{x.active ? L('इस firm को रोकें', 'Stop this firm') : L('फिर चालू करें', 'Start again')}</Button>
                </div>
              </div>
            ))}
          </section>
        </>
      )}
    </div>
  );
};
export default SuperAdminFirms;
