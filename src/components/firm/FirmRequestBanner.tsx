/**
 * One line at the top of the app when the linked firm is waiting for something (migration 217). Asked on page load, after an
 * answer, on coming back to the tab, and every five minutes. Shows nothing for a society without open questions, and nothing to a firm login.
 */
import React, { useEffect, useState } from 'react';
import { MessageCircleQuestion } from 'lucide-react';
import { Link } from '@/components/LocalLink';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useStayFresh } from '@/hooks/useStayFresh';
import { listSocietyRequests, type FirmRequest } from '@/lib/firm/links';
import { FIRM_REQUESTS_CHANGED } from '@/lib/firm/requestFiles';

export const FirmRequestBanner: React.FC = () => {
  const { user, can } = useAuth();
  const hi = useLanguage().language === 'hi';
  const [open, setOpen] = useState<FirmRequest[]>([]);
  const ask = !!user && !user.firm && can('update');
  const societyId = user?.societyId;
  useEffect(() => {
    if (!ask) { setOpen([]); return; }
    let live = true;
    // A failure is silent on purpose: this is a notice, and the page itself says when the list cannot be read.
    const load = () => void listSocietyRequests().then((r) => { if (live && r.ok) setOpen(r.requests.filter((x) => x.status === 'open')); });
    load();
    window.addEventListener(FIRM_REQUESTS_CHANGED, load);
    return () => { live = false; window.removeEventListener(FIRM_REQUESTS_CHANGED, load); };
  }, [ask, societyId]);
  useStayFresh(() => window.dispatchEvent(new Event(FIRM_REQUESTS_CHANGED)), 300_000, ask);
  if (open.length === 0) return null;
  const firms = [...new Set(open.map((x) => x.firm))].join(', ');
  return (
    <div role="status" className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-blue-300 bg-blue-50 px-3 py-2 text-sm text-blue-950">
      <MessageCircleQuestion className="h-4 w-4 shrink-0" aria-hidden />
      <span className="min-w-0">{hi ? `${firms} ने आपसे ${open.length} ${open.length === 1 ? 'बात पूछी है' : 'बातें पूछी हैं'}।` : `${firms} asked you ${open.length} ${open.length === 1 ? 'question' : 'questions'}.`}</span>
      <Link to="/firm-requests" className="inline-flex min-h-10 items-center font-semibold underline">{hi ? 'देखें और जवाब दें' : 'See and answer'}</Link>
    </div>
  );
};
