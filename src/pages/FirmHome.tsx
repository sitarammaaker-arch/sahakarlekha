/**
 * /firm — an outside firm's login (migration 211): the 2FA code if this person has set it up (221), then choose one society. Nothing of any society's books is
 * read here. Opening a society clears this browser's leftovers and reloads the whole app, so no state of the previous
 * society survives in memory.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { LogOut, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useNoIndex } from '@/lib/useDocumentMeta';
import { setAuthSession } from '@/lib/authSession';
import { clearSocietyStorage } from '@/lib/firm/session';
import { ConfirmHost } from '@/components/ConfirmHost';
import { FirmDashboard } from '@/components/firm/FirmDashboard';
import { FirmTerms, FirmTermsRecord } from '@/components/firm/FirmTerms';
import { FirmTwoFactor } from '@/components/firm/FirmTwoFactor';
import { linkErrorText, readOverview, readTerms, type FirmTermsData } from '@/lib/firm/links';
import type { SocietySummary } from '@/lib/firm/overview';
import {
  openFirmSociety, readFirmStatus, verifyFirmMfa, verifyFirmRecovery,
  type CodeResult, type FirmStatus,
} from '@/lib/firm/api';

type View = 'loading' | 'unreachable' | 'stranger' | FirmStatus;

const FirmHome: React.FC = () => {
  useNoIndex();
  const { logout } = useAuth();
  const { language } = useLanguage();
  const L = (hi: string, en: string) => (language === 'hi' ? hi : en);
  const [view, setView] = useState<View>('loading');
  const [societies, setSocieties] = useState<SocietySummary[]>([]);
  const [listError, setListError] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [code, setCode] = useState('');
  const [useRecovery, setUseRecovery] = useState(false);
  const [terms, setTerms] = useState<FirmTermsData | null>(null);

  const load = useCallback(async () => {
    const s = await readFirmStatus();
    if (s === 'unreachable') { setView('unreachable'); return; }
    if (!s) { setView('stranger'); return; }
    if (s.signInAgain) { setView(s); return; }   // switched off, or 2FA removed by the owner, since this sign-in
    if (s.active && !s.mfaPending) {
      const t = await readTerms();   // not answered: carry on, the server refuses by itself and the page says so
      setTerms(t.ok ? t : null);
      if (t.ok && !t.accepted) { setView(s); return; }
    }
    if (s.active && s.accessOn && !s.mfaPending) {
      const o = await readOverview();
      setListError(o.ok === false ? linkErrorText(o.error) : '');
      if (o.ok) setSocieties(o.societies);
    }
    setView(s);
  }, []);
  useEffect(() => { void load(); }, [load]);

  if (view === 'stranger') return <Navigate to="/login" replace />;

  const signOut = async () => { await logout(); window.location.assign('/login'); };
  const unreachable = L('सर्वर से जवाब नहीं मिला। इंटरनेट देखकर दोबारा कोशिश करें।', 'The server did not answer. Check the internet and try again.');

  const submitCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    const r: CodeResult = useRecovery ? await verifyFirmRecovery(code) : await verifyFirmMfa(code);
    if (r === 'ok') { setCode(''); setUseRecovery(false); await load(); }
    else setError(r === 'unreachable' ? unreachable : L('गलत कोड। App में दिख रहा नया कोड डालें। 5 गलत कोशिशों पर 15 मिनट रुकना पड़ता है।', 'Wrong code. Enter the code the app shows now. After 5 wrong tries you must wait 15 minutes.'));
    setBusy(false);
  };

  const open = async (s: SocietySummary, to = '/dashboard') => {
    if (typeof view !== 'object') return;
    setBusy(true); setError('');
    const r = await openFirmSociety(s.societyId);
    if (r.ok === false) {
      setError(r.reason === 'no-access' ? L('इस समिति में आपकी पहुँच अब नहीं है।', 'You no longer have access to this society.') : unreachable);
      setBusy(false);
      void load();
      return;
    }
    clearSocietyStorage(window.localStorage, window.sessionStorage);
    setAuthSession({ email: view.email, name: view.name, role: r.role, societyId: s.societyId, firm: { name: view.firmName, setup: r.setup } });
    window.location.assign(to);   // a full load, on purpose
  };

  const codeInput = (
    <div className="space-y-2">
      <Label htmlFor="firm-code">{useRecovery ? L('Recovery कोड', 'Recovery code') : L('Authenticator कोड (6 अंक)', 'Authenticator code (6 digits)')}</Label>
      <Input id="firm-code" autoFocus autoComplete="one-time-code" inputMode={useRecovery ? 'text' : 'numeric'} value={code} className="text-center font-mono text-lg"
        onChange={(e) => setCode(useRecovery ? e.target.value.slice(0, 16) : e.target.value.replace(/\D/g, '').slice(0, 6))} />
    </div>
  );
  const codeReady = useRecovery ? code.replace(/[^a-zA-Z0-9]/g, '').length >= 8 : code.length === 6;

  const termsOpen = terms !== null && !terms.accepted;
  if (typeof view === 'object' && view.active && !view.signInAgain && !view.mfaPending && !termsOpen) {
    return (
      <>
        <ConfirmHost />{/* this page is outside AppDataShell, which draws the dialogs of the rest of the app */}
        {error && <p role="alert" className="border-b border-destructive/40 bg-destructive/10 p-3 text-center text-sm text-destructive">{error}</p>}
        <FirmDashboard status={view} societies={societies} listError={listError} busy={busy} onOpen={(s, to) => void open(s, to)} onReload={() => void load()}
          onSignOut={() => void signOut()} suggest2fa={!view.mfaEnabled} safety={<><FirmTwoFactor email={view.email} enabled={view.mfaEnabled} onChanged={load} />{terms && <FirmTermsRecord terms={terms} />}</>} />
      </>
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center bg-background p-4 sm:p-8">
      <div className="w-full max-w-2xl space-y-5">
        <header className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="truncate text-xl font-bold">{typeof view === 'object' ? view.firmName : L('Firm login', 'Firm login')}</h1>
            {typeof view === 'object' && <p className="truncate text-sm text-muted-foreground">{view.name} · {view.email}</p>}
          </div>
          <Button variant="outline" size="sm" className="gap-2" onClick={signOut}><LogOut className="h-4 w-4" />{L('लॉगआउट', 'Logout')}</Button>
        </header>

        {error && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}

        {view === 'loading' && <p role="status" className="text-sm text-muted-foreground">{L('जाँच हो रही है...', 'Checking...')}</p>}

        {view === 'unreachable' && (
          <div className="space-y-3 rounded-lg border bg-card p-5">
            <p className="text-sm">{unreachable}</p>
            <Button onClick={() => { setView('loading'); void load(); }}>{L('दोबारा कोशिश करें', 'Try again')}</Button>
          </div>
        )}

        {typeof view === 'object' && !view.active && (
          <p className="rounded-lg border bg-card p-5 text-sm">{L('यह firm login अभी बंद है। अपनी firm के मालिक या सहकार लेखा support से बात करें।', 'This firm login is switched off. Please ask your firm owner or SahakarLekha support.')}</p>
        )}

        {typeof view === 'object' && view.active && view.signInAgain && (
          <p className="rounded-lg border bg-card p-5 text-sm">{L('यह login आपकी firm के मालिक ने दोबारा शुरू किया है। ऊपर से logout करें और password से फिर login करें।', 'Your firm owner has restarted this login. Log out above and sign in again with your password.')}</p>
        )}

        {typeof view === 'object' && view.active && !view.signInAgain && view.mfaPending && (
          <form onSubmit={submitCode} className="space-y-4 rounded-lg border bg-card p-5">
            <h2 className="flex items-center gap-2 font-semibold"><ShieldCheck className="h-5 w-5 text-primary" />{L('2FA कोड डालें', 'Enter your 2FA code')}</h2>
            {codeInput}
            <Button type="submit" className="w-full" disabled={busy || !codeReady}>{L('आगे बढ़ें', 'Continue')}</Button>
            <button type="button" className="w-full text-sm text-primary underline" onClick={() => { setUseRecovery(!useRecovery); setCode(''); setError(''); }}>
              {useRecovery ? L('Authenticator कोड डालें', 'Use the authenticator code') : L('फ़ोन पास नहीं? Recovery कोड डालें', 'No phone? Use a recovery code')}
            </button>
          </form>
        )}

        {typeof view === 'object' && view.active && !view.signInAgain && !view.mfaPending && termsOpen && terms && <FirmTerms terms={terms} isOwner={view.role === 'owner'} onAccepted={() => void load()} />}
      </div>
    </div>
  );
};
export default FirmHome;
