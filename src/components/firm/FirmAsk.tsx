/** /firm, asking one society for an answer or a paper (migration 217). The society answers on its own page, /firm-requests. */
import React, { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useLanguage } from '@/contexts/LanguageContext';
import { useStayFresh } from '@/hooks/useStayFresh';
import { fmtDateTime } from '@/lib/dateUtils';
import { addRequest, closeRequest, linkErrorText, listRequests, type FirmRequest } from '@/lib/firm/links';
import type { SocietySummary } from '@/lib/firm/overview';

export const FirmAsk: React.FC<{ society: SocietySummary; onChanged: () => void; onOpenFiles: () => void }> = ({ society: s, onChanged, onOpenFiles }) => {
  const { language } = useLanguage();
  const L = (hi: string, en: string) => (language === 'hi' ? hi : en);
  const [items, setItems] = useState<FirmRequest[] | null>(null);
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await listRequests(s.societyId);
    if (r.ok === false) { setError(linkErrorText(r.error)); return; }
    setError(''); setItems(r.requests);
  }, [s.societyId]);
  useEffect(() => { void load(); }, [load]);
  // quiet: a failed call leaves the list as it is
  useStayFresh(() => { if (!busy) void listRequests(s.societyId).then((r) => { if (r.ok) setItems(r.requests); }); }, 30_000);

  const run = async (work: Promise<{ ok: true } | { ok: false; error: string }>): Promise<boolean> => {
    setBusy(true);
    const r = await work;
    await load();
    setBusy(false);
    if (r.ok === false) { setError(linkErrorText(r.error)); return false; }
    onChanged();
    return true;
  };
  const send = async (e: React.FormEvent) => { e.preventDefault(); if (await run(addRequest(s.societyId, text))) setText(''); };
  const live = (items ?? []).filter((x) => x.status !== 'closed'), old = (items ?? []).filter((x) => x.status === 'closed');

  const row = (x: FirmRequest) => (
    <li key={x.id} className="space-y-2 border-t py-3">
      <p className="break-words font-medium">{x.body}</p>
      <p className="text-sm text-muted-foreground">{x.askedBy}, {fmtDateTime(x.askedAt)}</p>
      {x.answeredAt && (
        <div className="rounded-md bg-muted p-3">
          {x.answer && <p className="whitespace-pre-wrap break-words">{x.answer}</p>}
          <p className="mt-1 text-sm text-muted-foreground">{x.answeredBy}, {fmtDateTime(x.answeredAt)}</p>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {(x.files ?? 0) > 0 && <Button variant="outline" className="h-11" disabled={busy} onClick={onOpenFiles}>{L(`समिति खोलकर ${x.files} फ़ाइल देखें`, `Open the society to see ${x.files} file${x.files === 1 ? '' : 's'}`)}</Button>}
        {x.status === 'answered' && <Button className="h-11" disabled={busy} onClick={() => void run(closeRequest(s.societyId, x.id))}>{L('मिल गया', 'Received')}</Button>}
        {x.status === 'open' && <><span className="text-sm text-muted-foreground">{L('जवाब बाकी', 'Waiting for an answer')}</span><Button variant="ghost" className="h-11" disabled={busy} onClick={() => void run(closeRequest(s.societyId, x.id))}>{L('वापस लें', 'Take back')}</Button></>}
      </div>
    </li>
  );

  return (
    <section className="space-y-4">
      <form onSubmit={send} className="space-y-2">
        <Label htmlFor="firm-ask">{L('समिति से क्या चाहिए', 'What do you need from the society')}</Label>
        <Textarea id="firm-ask" rows={2} maxLength={500} required className="text-base" placeholder={L('जैसे: 12 नवंबर की खाद की खरीद का बिल भेजें', 'For example: please send the bill of the fertiliser bought on 12 November')} value={text} onChange={(e) => setText(e.target.value)} />
        <Button type="submit" className="h-11" disabled={busy || text.trim().length < 3}>{L('समिति को भेजें', 'Send to the society')}</Button>
        <p className="text-sm text-muted-foreground">{L('समिति के लोगों को सहकार लेखा खोलते ही ऊपर दिखेगा। ईमेल नहीं जाता।', 'The people of the society see it at the top when they open SahakarLekha. No mail is sent.')}</p>
      </form>
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {items && live.length === 0 && <p className="text-muted-foreground">{L('अभी कोई सवाल खुला नहीं है।', 'No question is open.')}</p>}
      <ul>{live.map(row)}</ul>
      {old.length > 0 && <details><summary className="cursor-pointer py-2 text-muted-foreground">{L(`निपटे हुए (${old.length})`, `Settled (${old.length})`)}</summary><ul>{old.map(row)}</ul></details>}
    </section>
  );
};
