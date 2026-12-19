/**
 * /firm-apply (migration 219): a CA, accountant or advocate asks for a firm account. Public. The server only notes the
 * application and answers the same for every email; the platform admin approves it and the login link goes out by mail.
 */
import React, { useState } from 'react';
import { Link } from '@/components/LocalLink';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useLanguage } from '@/contexts/LanguageContext';
import { useNoIndex } from '@/lib/useDocumentMeta';
import { applyForFirm, linkErrorText } from '@/lib/firm/links';

const EMPTY = { firm: '', kind: '', owner: '', email: '', phone: '', place: '', societies: '' };
type Field = keyof typeof EMPTY;

const FirmApply: React.FC = () => {
  useNoIndex();
  const { language } = useLanguage();
  const L = (hi: string, en: string) => (language === 'hi' ? hi : en);
  const [f, setF] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sentTo, setSentTo] = useState('');
  const set = (k: Field) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((p) => ({ ...p, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    const r = await applyForFirm({ firm: f.firm.trim(), kind: f.kind, owner: f.owner.trim(), email: f.email.trim(), phone: f.phone.trim(), place: f.place.trim(), societies: Number(f.societies) });
    setBusy(false);
    if (r.ok === false) { setError(linkErrorText(r.error)); return; }
    setSentTo(f.email.trim());
  };
  const text = (k: Field, label: string, more: React.InputHTMLAttributes<HTMLInputElement>, note?: string) => (
    <div className="space-y-1">
      <Label htmlFor={`fa-${k}`}>{label}</Label>
      <Input id={`fa-${k}`} required className="h-11 text-base" value={f[k]} onChange={set(k)} {...more} />
      {note && <p className="text-sm text-muted-foreground">{note}</p>}
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col items-center bg-background p-4 sm:p-8">
      <main className="w-full max-w-xl space-y-5">
        <header className="space-y-2">
          <h1 className="text-3xl font-bold leading-tight">{L('Firm का खाता माँगें', 'Ask for a firm account')}</h1>
          <p className="text-muted-foreground">{L('CA, accountant और advocate एक login से अपनी सब सहकारी समितियों के खाते सँभाल सकते हैं। Firm के लिए यह मुफ़्त है।', 'CAs, accountants and advocates can handle the books of all their co-operative societies with one login. It is free for the firm.')}</p>
        </header>
        {sentTo ? (
          <div role="status" className="space-y-3 rounded-lg border bg-card p-5">
            <h2 className="text-xl font-semibold">{L('आवेदन मिल गया', 'We have your application')}</h2>
            <p>{L(`हम इसे देखकर मंज़ूर करेंगे। मंज़ूर होने पर login बनाने का link ${sentTo} पर आएगा। इस ईमेल से सहकार लेखा पर पहले से कोई login हो, तो दूसरे ईमेल से आवेदन करें।`, `We will look at it. Once it is approved, the link to create your login comes to ${sentTo}. If this email already has a login on SahakarLekha, please apply with another one.`)}</p>
            <Button asChild variant="outline"><Link to="/help/firm-many-societies">{L('देखें कि यह कैसे काम करता है', 'See how it works')}</Link></Button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4 rounded-lg border bg-card p-5">
            {text('firm', L('Firm का नाम', 'Name of the firm'), { minLength: 2, maxLength: 150, autoComplete: 'organization' }, L('अकेले काम करते हैं तो अपना नाम लिखें।', 'If you work alone, write your own name.'))}
            <div className="space-y-1">
              <Label htmlFor="fa-kind">{L('आप क्या हैं', 'You are')}</Label>
              <select id="fa-kind" required className="h-11 w-full rounded-md border border-input bg-background px-3 text-base" value={f.kind} onChange={set('kind')}>
                <option value="">{L('चुनें', 'Select')}</option><option value="accountant">Accountant</option><option value="ca">CA</option><option value="advocate">{L('Advocate (वकील)', 'Advocate')}</option><option value="other">{L('अन्य', 'Other')}</option>
              </select>
            </div>
            {text('owner', L('मालिक का नाम', "Owner's name"), { minLength: 2, maxLength: 100, autoComplete: 'name' })}
            {text('email', L('ईमेल (इसी से login होगा)', 'Email (you sign in with this)'), { type: 'email', maxLength: 200, autoComplete: 'email' })}
            {text('phone', L('मोबाइल नंबर', 'Mobile number'), { type: 'tel', maxLength: 20, autoComplete: 'tel' })}
            {text('place', L('शहर और राज्य', 'City and state'), { minLength: 2, maxLength: 100 })}
            {text('societies', L('कितनी सहकारी समितियों के खाते लिखते हैं', 'How many co-operative societies do you keep books for'), { type: 'number', min: 0, max: 1000, inputMode: 'numeric' })}
            {error && <p role="alert" className="text-destructive">{error}</p>}
            <Button type="submit" className="h-11 w-full" disabled={busy}>{L('आवेदन भेजें', 'Send the application')}</Button>
            <p className="text-sm text-muted-foreground">{L('यह जानकारी सिर्फ़ आपका खाता बनाने और आपसे संपर्क करने के लिए है।', 'We use these details only to create your account and to contact you.')} <Link to="/privacy" className="underline">{L('Privacy Policy', 'Privacy Policy')}</Link></p>
          </form>
        )}
        <p className="text-sm"><Link to="/login" className="text-primary underline">{L('पहले से खाता है? Login करें', 'Already have an account? Sign in')}</Link></p>
      </main>
    </div>
  );
};
export default FirmApply;
