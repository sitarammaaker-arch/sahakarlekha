/**
 * /firm, the terms (migration 218). Until the owner accepts, this is the firm's whole page; afterwards the same text can be
 * read again under "Security". Who accepted and when is kept by the server.
 */
import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/contexts/LanguageContext';
import { fmtDateTime } from '@/lib/dateUtils';
import { acceptTerms, linkErrorText, type FirmTermsData } from '@/lib/firm/links';

const TermsText: React.FC<{ text: string }> = ({ text }) => (
  <div className="space-y-2">
    {text.split('\n').filter((l) => l.trim()).map((l, i) => (/^[^"\d.।][^.।]{0,24}$/.test(l)   // a short line without a full stop is a heading
      ? <h3 key={i} className="pt-3 text-lg font-semibold">{l}</h3>
      : <p key={i} className={/^\d+\./.test(l) ? 'pl-5 -indent-5' : ''}>{l}</p>))}
  </div>
);

export const FirmTerms: React.FC<{ terms: FirmTermsData; isOwner: boolean; onAccepted: () => void }> = ({ terms, isOwner, onAccepted }) => {
  const { language } = useLanguage();
  const L = (hi: string, en: string) => (language === 'hi' ? hi : en);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const accept = async () => {
    setBusy(true); setError('');
    const r = await acceptTerms(terms.version ?? '');
    setBusy(false);
    if (r.ok === false) { setError(linkErrorText(r.error)); return; }
    onAccepted();
  };
  return (
    <section className="space-y-5 rounded-lg border bg-card p-5 sm:p-7">
      <h2 className="text-2xl font-bold">{L('शर्तें पढ़ें और मंज़ूर करें', 'Read and accept the terms')}</h2>
      {!isOwner && <p role="alert" className="text-destructive">{L('आपकी firm के मालिक ने अभी शर्तें मंज़ूर नहीं की हैं। वे login करके मंज़ूर करें, तब आप काम शुरू कर सकेंगे।', 'The owner of your firm has not accepted the terms yet. You can start once they sign in and accept.')}</p>}
      <TermsText text={L(terms.hi ?? '', terms.en ?? '')} />
      {isOwner && (
        <div className="space-y-4 border-t pt-4">
          <label className="flex min-h-11 cursor-pointer items-start gap-3">
            <input id="firm-terms-agree" type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-[hsl(var(--primary))]" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
            <span>{L('मैंने शर्तें पढ़ ली हैं और ऊपर की घोषणा सही है।', 'I have read the terms, and the declaration above is true.')}</span>
          </label>
          {error && <p role="alert" className="text-destructive">{error}</p>}
          <Button className="h-11 w-full sm:w-auto" disabled={!agreed || busy} onClick={() => void accept()}>{L('मुझे मंज़ूर है', 'I accept')}</Button>
        </div>
      )}
    </section>
  );
};

export const FirmTermsRecord: React.FC<{ terms: FirmTermsData }> = ({ terms }) => {
  const { language } = useLanguage();
  const L = (hi: string, en: string) => (language === 'hi' ? hi : en);
  if (!terms.hi) return null;
  return (
    <section className="space-y-2 rounded-lg border bg-card p-5">
      <h2 className="font-semibold">{L('शर्तें', 'Terms')}</h2>
      {terms.at && <p className="text-sm text-muted-foreground">{L(`${terms.by} ने ${fmtDateTime(terms.at)} पर मंज़ूर कीं (${terms.version})`, `Accepted by ${terms.by} on ${fmtDateTime(terms.at)} (${terms.version})`)}</p>}
      <details><summary className="cursor-pointer py-2 text-primary">{L('शर्तें पढ़ें', 'Read the terms')}</summary><TermsText text={L(terms.hi, terms.en ?? '')} /></details>
    </section>
  );
};
