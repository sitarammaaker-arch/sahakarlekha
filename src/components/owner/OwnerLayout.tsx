/**
 * The platform owner's pages (/super-admin…) have their own frame: a green menu and no society's name, so it is plain at a
 * glance that this is not a society's book. Nothing of the society menu is here; one button leads back to it.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { LogOut, Menu } from 'lucide-react';
import { Link } from '@/components/LocalLink';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import OfflineBanner from '@/components/OfflineBanner';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useStayFresh } from '@/hooks/useStayFresh';
import { useNoIndex } from '@/lib/useDocumentMeta';
import { readOwnerCounts, type OwnerCounts } from '@/lib/owner/api';

export const OwnerLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  useNoIndex();
  const { user, logout } = useAuth();
  const { language, setLanguage } = useLanguage();
  const L = (hi: string, en: string) => (language === 'hi' ? hi : en);
  const { pathname, search } = useLocation();
  const [open, setOpen] = useState(false);
  const [counts, setCounts] = useState<OwnerCounts | null>(null);
  const count = useCallback(() => { void readOwnerCounts().then((r) => { if (r.ok) setCounts(r); }); }, []);
  // read again on every page change: an application decided on one page leaves the menu on the next
  useEffect(() => { count(); setOpen(false); }, [count, pathname, search]);
  useStayFresh(count, 120_000);

  const items: [string, string, number?][] = [
    ['/super-admin', L('Business', 'Business')],
    ['/super-admin/societies', L('समितियाँ', 'Societies')],
    ['/super-admin/firms', 'Firm', counts?.firms],
    ['/super-admin/invoices', 'Invoice', counts?.invoices],
    ['/super-admin/emails', L('ईमेल', 'Email')],
    ['/super-admin/partners', 'Partner'],
    ['/super-admin/feedback', L('सुझाव', 'Feedback'), counts?.feedback],
    ['/super-admin/errors', 'Error'],
  ];
  const foot = 'flex min-h-11 w-full items-center justify-center gap-2 rounded-md border border-white/40 px-3 hover:bg-white/10';

  return (
    <div className="min-h-screen bg-background lg:grid lg:grid-cols-[256px_minmax(0,1fr)]">
      <a href="#owner-main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:p-3 focus:text-black">{L('सीधे पन्ने पर जाएँ', 'Skip to the page')}</a>
      <aside className="bg-[#17382f] text-[#eef5f2] print:hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:overflow-y-auto">
        <div className="flex items-center gap-3 p-4">
          <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-accent text-2xl font-bold text-white">स</span>
          <div className="min-w-0 flex-1"><p className="truncate font-semibold leading-snug">{L('सहकार लेखा', 'SahakarLekha')}</p><p className="truncate text-sm opacity-85">{L('मालिक का पन्ना', 'Owner\'s page')}</p></div>
          <button type="button" aria-expanded={open} aria-controls="owner-menu" aria-label={L('Menu', 'Menu')} onClick={() => setOpen(!open)} className="grid h-11 w-11 place-items-center rounded-md border border-white/40 lg:hidden"><Menu className="h-5 w-5" /></button>
        </div>
        <div id="owner-menu" className={`${open ? 'flex' : 'hidden'} flex-1 flex-col px-3 pb-4 lg:flex`}>
          <nav aria-label={L('मालिक के पन्ने', 'Owner\'s pages')} className="space-y-0.5">
            {items.map(([to, label, n]) => {
              const here = pathname === to;
              return (
                <Link key={to} to={to} aria-current={here ? 'page' : undefined} className={`flex min-h-11 items-center justify-between rounded-md px-3 ${here ? 'bg-[#24564a] font-semibold' : 'hover:bg-white/10'}`}>
                  {label}{!!n && <span className="min-w-6 rounded-full bg-accent px-2 text-center text-sm font-bold text-[#2a1500]" aria-label={L(`${n} का काम बाकी`, `${n} waiting`)}>{n}</span>}
                </Link>
              );
            })}
          </nav>
          <div className="mt-6 space-y-2 border-t border-white/20 pt-4 lg:mt-auto">
            {user?.societyId && <Link to="/dashboard" className={foot}>{L('समिति के dashboard पर जाएँ', 'Go to the society dashboard')}</Link>}
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className={foot} onClick={() => setLanguage(language === 'hi' ? 'en' : 'hi')}>{language === 'hi' ? 'English' : 'हिंदी'}</button>
              <button type="button" className={foot} onClick={() => void logout()}><LogOut className="h-4 w-4" />{L('लॉगआउट', 'Logout')}</button>
            </div>
            <p className="break-all px-1 pt-1 text-sm opacity-85">{user?.email}</p>
          </div>
        </div>
      </aside>
      <main id="owner-main" tabIndex={-1} className="min-w-0 p-4 pb-16 outline-none sm:p-8">
        <OfflineBanner />
        <ErrorBoundary resetKey={pathname}>{children}</ErrorBoundary>
      </main>
    </div>
  );
};
export default OwnerLayout;
