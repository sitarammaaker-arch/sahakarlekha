/**
 * A firm user's optional 2FA (migration 221): the suggestion on the first page, the set-up with links to Google
 * Authenticator, the recovery codes and turning it off. The server decides every step; nothing here opens anything.
 */
import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useLanguage } from '@/contexts/LanguageContext';
import { formatSecret, generateSecret, otpauthUri } from '@/lib/totp';
import { disableFirmMfa, enrollFirmMfa, newFirmRecoveryCodes } from '@/lib/firm/api';

export const AUTHENTICATOR_ANDROID = 'https://play.google.com/store/apps/details?id=com.google.android.apps.authenticator2';
export const AUTHENTICATOR_IPHONE = 'https://apps.apple.com/in/app/google-authenticator/id388497605';

const useL = () => { const { language } = useLanguage(); return (hi: string, en: string) => (language === 'hi' ? hi : en); };

const AppLinks: React.FC = () => {
  const L = useL();
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
      <span>{L('Google Authenticator (मुफ़्त):', 'Google Authenticator (free):')}</span>
      <a href={AUTHENTICATOR_ANDROID} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-primary underline">Android</a>
      <a href={AUTHENTICATOR_IPHONE} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-primary underline">iPhone</a>
    </p>
  );
};

/** On the first page until 2FA is set up. "Later" hides it until the next sign-in. */
export const FirmMfaAdvice: React.FC<{ onSetup: () => void; onLater: () => void }> = ({ onSetup, onLater }) => {
  const L = useL();
  return (
    <section aria-labelledby="firm-2fa-advice" className="mb-4 space-y-3 rounded-xl border bg-card p-5 text-card-foreground shadow-lg">
      <h2 id="firm-2fa-advice" className="flex items-center gap-2 text-lg font-bold"><ShieldCheck className="h-5 w-5 shrink-0 text-primary" />{L('सलाह: अपने login पर 2FA लगाएँ', 'We suggest: turn on 2FA for your login')}</h2>
      <p className="max-w-[70ch]">{L('आपका एक login कई समितियों के खाते खोलता है। 2FA लगाने पर password किसी को पता चल जाए, तब भी वह आपके फ़ोन के कोड के बिना login नहीं कर सकता। इसमें 2 मिनट लगते हैं।', 'Your one login opens the books of many societies. With 2FA, someone who learns your password still cannot sign in without the code on your phone. It takes 2 minutes.')}</p>
      <AppLinks />
      <div className="flex flex-wrap gap-2">
        <Button className="h-11" onClick={onSetup}>{L('2FA लगाएँ', 'Set up 2FA')}</Button>
        <Button variant="ghost" className="h-11" onClick={onLater}>{L('बाद में', 'Later')}</Button>
      </div>
    </section>
  );
};

const CodeInput: React.FC<{ value: string; onChange: (v: string) => void }> = ({ value, onChange }) => {
  const L = useL();
  return (
    <div className="space-y-2">
      <Label htmlFor="firm-2fa-code">{L('Authenticator कोड (6 अंक)', 'Authenticator code (6 digits)')}</Label>
      <Input id="firm-2fa-code" autoComplete="one-time-code" inputMode="numeric" value={value} className="text-center font-mono text-lg" onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))} />
    </div>
  );
};

/** The 2FA part of the Security tab. `onChanged` reads the login's state again. */
export const FirmTwoFactor: React.FC<{ email: string; enabled: boolean; onChanged: () => Promise<void> }> = ({ email, enabled, onChanged }) => {
  const L = useL();
  const [secret, setSecret] = useState(generateSecret);
  const [qr, setQr] = useState('');
  const [code, setCode] = useState('');
  const [ask, setAsk] = useState<'recovery' | 'off' | null>(null);
  const [recovery, setRecovery] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  useEffect(() => {
    if (!enabled) QRCode.toDataURL(otpauthUri(secret, email), { margin: 1, width: 200 }).then(setQr).catch(() => setQr(''));
  }, [enabled, secret, email]);

  const wrong = L('गलत कोड। App में दिख रहा नया कोड डालें। 5 गलत कोशिशों पर 15 मिनट रुकना पड़ता है।', 'Wrong code. Enter the code the app shows now. After 5 wrong tries you must wait 15 minutes.');
  const unreachable = L('सर्वर से जवाब नहीं मिला। इंटरनेट देखकर दोबारा कोशिश करें।', 'The server did not answer. Check the internet and try again.');
  const press = (work: () => Promise<void>) => async (e: React.FormEvent) => { e.preventDefault(); setBusy(true); setError(''); setNote(''); await work(); setBusy(false); };

  const turnOn = press(async () => {
    const r = await enrollFirmMfa(secret, code);
    if (r === 'ok') { setCode(''); setAsk('recovery'); await onChanged(); setNote(L('2FA लग गया। अगली बार login पर app का कोड भी माँगा जाएगा।', '2FA is on. From the next sign-in you will also need the code of the app.')); return; }
    setError(r === 'unreachable' ? unreachable : r === 'sign-in-again' ? L('पहले logout करके दोबारा login करें, फिर 2FA लगाएँ।', 'Log out and sign in again first, then set up 2FA.') : wrong);
  });
  const makeRecovery = press(async () => {
    const codes = await newFirmRecoveryCodes(code);
    if (codes) { setRecovery(codes); setCode(''); setAsk(null); } else setError(L('कोड सही नहीं है, या सर्वर से जवाब नहीं मिला।', 'The code is not right, or the server did not answer.'));
  });
  const turnOff = press(async () => {
    const r = await disableFirmMfa(code);
    if (r === 'ok') { setCode(''); setAsk(null); setRecovery(null); setSecret(generateSecret()); await onChanged(); setNote(L('2FA बंद हो गया। App में से यह खाता हटा सकते हैं।', '2FA is off. You can remove this account from the app.')); return; }
    setError(r === 'unreachable' ? unreachable : wrong);
  });
  const choose = (a: typeof ask) => { setAsk(a); setCode(''); setError(''); };

  return (
    <section className="space-y-4 rounded-lg border bg-card p-5" aria-labelledby="firm-2fa">
      <h2 id="firm-2fa" className="flex items-center gap-2 font-semibold"><ShieldCheck className="h-5 w-5 text-primary" />{enabled ? L('2FA चालू है', '2FA is on') : L('2FA लगाएँ (सलाह)', 'Set up 2FA (suggested)')}</h2>
      {note && <p role="status" className="rounded-md border border-green-300 bg-green-50 p-3 text-sm text-green-900">{note}</p>}
      {error && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
      {!enabled ? (
        <form onSubmit={turnOn} className="space-y-4">
          <p className="text-sm">{L('1. अपने फ़ोन में यह app लगाएँ। पहले से है तो आगे बढ़ें।', '1. Install this app on your phone. If you have it already, go on.')}</p>
          <AppLinks />
          <p className="text-sm">{L('2. App खोलकर + दबाएँ और यह QR scan करें।', '2. Open the app, press + and scan this QR.')}</p>
          {qr && <img src={qr} alt={L('2FA का QR कोड', '2FA QR code')} width={180} height={180} className="rounded-md border bg-white p-1" />}
          <p className="text-sm text-muted-foreground">{L('फ़ोन पर ही यह पन्ना खुला है? ', 'Is this page open on the phone itself? ')}<a href={otpauthUri(secret, email)} className="text-primary underline">{L('App में सीधे जोड़ें', 'Add it to the app directly')}</a>{L(', या यह key app में लिखें:', ', or type this key in the app:')}</p>
          <code className="block break-all rounded-md bg-muted px-3 py-2 text-center font-mono text-sm">{formatSecret(secret)}</code>
          <p className="text-sm">{L('3. App में दिख रहा 6 अंकों का कोड यहाँ डालें।', '3. Enter the 6-digit code the app shows.')}</p>
          <CodeInput value={code} onChange={setCode} />
          <Button type="submit" className="h-11" disabled={busy || code.length !== 6}>{L('2FA चालू करें', 'Turn on 2FA')}</Button>
        </form>
      ) : recovery ? (
        <>
          <p className="text-sm">{L('ये 8 recovery कोड लिखकर सुरक्षित रखें। फ़ोन खोने पर हर कोड एक बार चलेगा। ये दोबारा नहीं दिखेंगे।', 'Write down these 8 recovery codes and keep them safe. Each works once if you lose your phone. They will not be shown again.')}</p>
          <div className="grid grid-cols-2 gap-2 font-mono text-sm">{recovery.map((c) => <code key={c} className="rounded bg-muted px-2 py-1 text-center">{c}</code>)}</div>
          <Button variant="outline" onClick={() => setRecovery(null)}>{L('लिख लिए', 'I have written them down')}</Button>
        </>
      ) : ask ? (
        <form onSubmit={ask === 'off' ? turnOff : makeRecovery} className="space-y-3">
          <p className="text-sm">{ask === 'off' ? L('बंद करने के बाद सिर्फ़ password से login होगा। पक्का करने के लिए app का कोड डालें।', 'After this the password alone signs you in. Enter the code of the app to confirm.') : L('Recovery कोड बना लें: फ़ोन खो जाए तो इन्हीं से login होगा। App में दिख रहा नया कोड डालें।', 'Create recovery codes: you need them if you lose your phone. Enter the code the app shows now.')}</p>
          <CodeInput value={code} onChange={setCode} />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant={ask === 'off' ? 'destructive' : 'default'} disabled={busy || code.length !== 6}>{ask === 'off' ? L('2FA बंद करें', 'Turn off 2FA') : L('Recovery कोड बनाएँ', 'Create recovery codes')}</Button>
            <Button type="button" variant="ghost" onClick={() => choose(null)}>{L('रहने दें', 'Cancel')}</Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => choose('recovery')}>{L('नए recovery कोड बनाएँ', 'Create new recovery codes')}</Button>
          <Button variant="ghost" size="sm" onClick={() => choose('off')}>{L('2FA बंद करें', 'Turn off 2FA')}</Button>
        </div>
      )}
    </section>
  );
};
