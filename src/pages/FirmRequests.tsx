/**
 * /firm-requests (migration 217): what the linked firm asked, and the society's answer — a line of text, a photo, or both.
 * The firm sees the same page with the society open: there it reads the files and says "received".
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FileText, Image as ImageIcon, MessageCircleQuestion, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useToast } from '@/hooks/use-toast';
import { useStayFresh } from '@/hooks/useStayFresh';
import { fmtDateTime } from '@/lib/dateUtils';
import { answerRequest, closeRequest, linkErrorText, listSocietyRequests, requestFilesKey, type FirmRequest } from '@/lib/firm/links';
import { FIRM_REQUESTS_CHANGED, listRequestFiles } from '@/lib/firm/requestFiles';
import { ATTACHMENT_ACCEPT } from '@/lib/voucherAttachments';
import { openVoucherAttachment, removeVoucherAttachment, uploadVoucherAttachment } from '@/lib/voucherAttachmentsClient';
import type { VoucherAttachment } from '@/types';

const FirmRequests: React.FC = () => {
  const { user } = useAuth();
  const { language } = useLanguage();
  const L = (hi: string, en: string) => (language === 'hi' ? hi : en);
  const [items, setItems] = useState<FirmRequest[] | null>(null);
  const [files, setFiles] = useState<VoucherAttachment[]>([]);
  const [filesFailed, setFilesFailed] = useState(false);
  const [canAnswer, setCanAnswer] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const r = await listSocietyRequests();
    if (r.ok === false) { setError(linkErrorText(r.error)); return; }
    const f = await listRequestFiles(r.requests.map((x) => x.id));
    setError(''); setItems(r.requests); setCanAnswer(r.canAnswer); setFiles(f ?? []); setFilesFailed(f === null);
  }, []);
  useEffect(() => { void load(); }, [load]);
  // Quiet: a failed call leaves the page as it is. What is being typed lives in the card and stays.
  useStayFresh(() => {
    void listSocietyRequests().then(async (r) => {
      if (r.ok === false) return;
      const f = await listRequestFiles(r.requests.map((x) => x.id));
      if (f) { setItems(r.requests); setCanAnswer(r.canAnswer); setFiles(f); setFilesFailed(false); }
    });
  }, 30_000);
  const changed = async () => { await load(); window.dispatchEvent(new Event(FIRM_REQUESTS_CHANGED)); };

  const live = (items ?? []).filter((x) => x.status !== 'closed'), old = (items ?? []).filter((x) => x.status === 'closed');
  const card = (x: FirmRequest) => (
    <RequestCard key={x.id} item={x} files={files.filter((f) => f.voucherId === requestFilesKey(x.id))} canAnswer={canAnswer && x.status !== 'closed'} isFirm={!!user?.firm} societyId={user?.societyId ?? ''} userName={user?.name} onChanged={changed} L={L} />
  );
  return (
    <div className="max-w-3xl space-y-5">
      <header>
        <h1 className="flex items-center gap-2 text-2xl font-bold"><MessageCircleQuestion className="h-6 w-6 text-primary" aria-hidden />{L('Firm के सवाल', 'Questions from your firm')}</h1>
        <p className="mt-1 text-muted-foreground">{user?.firm ? L('आपकी firm ने इस समिति से जो पूछा, और समिति का जवाब।', 'What your firm asked this society, and its answers.') : L('आपके CA या accountant ने जो पूछा या माँगा है। जवाब लिखें, या कागज़ की फ़ोटो लगाएँ।', 'What your CA or accountant asked for. Write an answer, or add a photo of the paper.')}</p>
      </header>
      {error && <div className="space-y-2"><p role="alert" className="text-destructive">{error}</p><Button variant="outline" onClick={() => void load()}>{L('दोबारा कोशिश करें', 'Try again')}</Button></div>}
      {filesFailed && <p role="alert" className="text-destructive">{L('फ़ाइलों की सूची नहीं मिली। पेज दोबारा खोलें।', 'The list of files did not load. Please open the page again.')}</p>}
      {!items && !error && <p role="status" className="text-muted-foreground">{L('खुल रहा है...', 'Loading...')}</p>}
      {items && live.length === 0 && <p className="rounded-lg border bg-card p-5 text-muted-foreground">{L('अभी कोई सवाल बाकी नहीं है।', 'No question is open.')}</p>}
      <div className="space-y-4">{live.map(card)}</div>
      {old.length > 0 && <details><summary className="cursor-pointer py-2 font-medium">{L(`निपटे हुए (${old.length})`, `Settled (${old.length})`)}</summary><div className="space-y-4 pt-2">{old.map(card)}</div></details>}
    </div>
  );
};

interface CardProps {
  item: FirmRequest; files: VoucherAttachment[]; canAnswer: boolean; isFirm: boolean; societyId: string; userName?: string;
  onChanged: () => Promise<void>; L: (hi: string, en: string) => string;
}

const RequestCard: React.FC<CardProps> = ({ item: x, files, canAnswer, isFirm, societyId, userName, onChanged, L }) => {
  const { toast } = useToast();
  const [text, setText] = useState(x.answer ?? '');
  const [editing, setEditing] = useState(x.status === 'open');
  const [busy, setBusy] = useState(false);
  const pick = useRef<HTMLInputElement>(null);
  const bad = (title: string, description: string) => toast({ title, description, variant: 'destructive', duration: 10000 });

  const addFiles = async (list: FileList | null) => {
    if (!list?.length) return;
    setBusy(true);
    for (const file of Array.from(list)) {
      const r = await uploadVoucherAttachment({ societyId, voucherId: requestFilesKey(x.id), file, by: userName });
      if (r.ok === false) bad(`${file.name}: ${L('नहीं जुड़ी', 'not added')}`, r.error);
    }
    if (pick.current) pick.current.value = '';
    await onChanged();
    setBusy(false);
  };
  const open = async (f: VoucherAttachment) => {
    const w = window.open('', '_blank');   // inside the click, or the browser blocks it
    const url = await openVoucherAttachment(f.path);
    if (url && w) { w.location.href = url; return; }
    w?.close();
    bad(L('फ़ाइल नहीं खुली', 'The file did not open'), L('इंटरनेट देखकर दोबारा कोशिश करें।', 'Check the internet and try again.'));
  };
  const remove = async (f: VoucherAttachment) => {
    setBusy(true);
    const e = await removeVoucherAttachment(f.id, userName);
    if (e) bad(L('फ़ाइल नहीं हटी', 'The file was not removed'), e);
    await onChanged();
    setBusy(false);
  };
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const r = await answerRequest(x.id, text);
    if (r.ok === false) bad(L('जवाब नहीं गया', 'The answer was not sent'), linkErrorText(r.error));
    else { setEditing(false); toast({ title: L('जवाब भेज दिया', 'Answer sent'), description: x.firm }); }
    await onChanged();
    setBusy(false);
  };
  const receive = async () => {
    setBusy(true);
    const r = await closeRequest(societyId, x.id);
    if (r.ok === false) bad(L('सेव नहीं हुआ', 'Not saved'), linkErrorText(r.error));
    await onChanged();
    setBusy(false);
  };

  return (
    <article className="space-y-3 rounded-lg border bg-card p-4 sm:p-5">
      <div>
        <p className="break-words text-lg font-semibold leading-snug">{x.body}</p>
        <p className="text-sm text-muted-foreground">{x.firm}, {x.askedBy}, {fmtDateTime(x.askedAt)}</p>
      </div>
      {x.answeredAt && !editing && (
        <div className="rounded-md bg-muted p-3">
          {x.answer && <p className="whitespace-pre-wrap break-words">{x.answer}</p>}
          <p className="text-sm text-muted-foreground">{x.answeredBy}, {fmtDateTime(x.answeredAt)}</p>
        </div>
      )}
      {files.length > 0 && (
        <ul className="divide-y rounded-md border">
          {files.map((f) => (
            <li key={f.id} className="flex items-center gap-2 p-2">
              {f.mimeType === 'application/pdf' ? <FileText className="h-5 w-5 shrink-0 text-primary" aria-hidden /> : <ImageIcon className="h-5 w-5 shrink-0 text-primary" aria-hidden />}
              <span className="min-w-0 flex-1 truncate">{f.fileName || L('फ़ाइल', 'File')}</span>
              <Button variant="outline" className="h-11" onClick={() => void open(f)}>{L('देखें', 'Open')}</Button>
              {canAnswer && <Button variant="ghost" className="h-11 text-destructive" disabled={busy} onClick={() => void remove(f)}>{L('हटाएँ', 'Remove')}</Button>}
            </li>
          ))}
        </ul>
      )}
      {canAnswer && editing && (
        <form onSubmit={send} className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor={`ans-${x.id}`}>{L('आपका जवाब', 'Your answer')}</Label>
            <Textarea id={`ans-${x.id}`} rows={2} maxLength={1000} className="text-base" value={text} onChange={(e) => setText(e.target.value)} />
          </div>
          <input ref={pick} type="file" accept={ATTACHMENT_ACCEPT} multiple className="hidden" aria-label={L('फ़ोटो या PDF चुनें', 'Choose a photo or PDF')} onChange={(e) => void addFiles(e.target.files)} />
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" className="h-11 gap-2" disabled={busy} onClick={() => pick.current?.click()}><Upload className="h-4 w-4" />{L('फ़ोटो या PDF जोड़ें', 'Add a photo or PDF')}</Button>
            <Button type="submit" className="h-11" disabled={busy || (!text.trim() && files.length === 0)}>{L('जवाब भेजें', 'Send the answer')}</Button>
          </div>
          {files.length > 0 && x.status === 'open' && <p className="text-sm text-muted-foreground">{L('फ़ाइल जुड़ गई। Firm को बताने के लिए "जवाब भेजें" दबाएँ।', 'The file is added. Press "Send the answer" to tell the firm.')}</p>}
        </form>
      )}
      {canAnswer && !editing && <Button variant="outline" className="h-11" onClick={() => setEditing(true)}>{L('जवाब बदलें', 'Change the answer')}</Button>}
      {isFirm && x.status === 'answered' && <Button className="h-11" disabled={busy} onClick={() => void receive()}>{L('मिल गया', 'Received')}</Button>}
    </article>
  );
};

export default FirmRequests;
