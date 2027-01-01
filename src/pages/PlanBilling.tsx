/**
 * Plan & Billing — compare the plans, see the total with GST, buy, and find past invoices (founder 2027-01-01).
 * The amount and the activation are decided by the server (create-order → razorpay-webhook); the figures here are
 * shown from lib/billing/planQuote, which repeats the server's rule. Nothing on this page writes society data.
 */
import { useEffect, useState } from 'react';
import { AlertTriangle, Check, CreditCard, FileText, Info, ShieldCheck } from 'lucide-react';
import { Link } from '@/components/LocalLink';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useSubscription } from '@/hooks/useSubscription';
import { useToast } from '@/hooks/use-toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import CheckoutBuyerDialog from '@/components/billing/CheckoutBuyerDialog';
import SubscriptionInvoices from '@/components/billing/SubscriptionInvoices';
import { PLAN_CARDS } from '@/content/planCards';
import type { CheckoutBuyer } from '@/lib/billing/checkoutBuyer';
import { planGaps, planQuote, planRank, planThatFits, type PaidPlan, type PlanQuote, type PlanUse } from '@/lib/billing/planQuote';
import { quotationBuyer, quotationView } from '@/lib/billing/quotation';
import { generatePlanQuotationPDF } from '@/lib/pdfLazy';
import { PLAN_CATALOG, priceLabel } from '@/lib/plans';
import { startCheckout } from '@/lib/razorpayCheckout';
import { SELLER_GST_RATE_PCT, SELLER_NAME } from '@/lib/seller';
import { supabase } from '@/lib/supabase';
import { trackEvent } from '@/lib/analytics';
import { cn } from '@/lib/utils';

const PLAN_NAME: Record<string, { hi: string; en: string }> = {
  starter: { hi: 'Starter', en: 'Starter' }, plus: { hi: 'Plus', en: 'Plus' }, pro: { hi: 'Pro', en: 'Pro' },
  enterprise: { hi: 'Enterprise', en: 'Enterprise' },
  legacy: { hi: 'मुफ़्त अवधि', en: 'Free period' }, trial: { hi: 'मुफ़्त trial', en: 'Free trial' },
};
const STATUS: Record<string, { hi: string; en: string }> = {
  active: { hi: 'चालू', en: 'Active' }, trialing: { hi: 'चालू', en: 'Active' },
  grace: { hi: 'समय पूरा', en: 'Ended' }, expired: { hi: 'नई एंट्री रुकी है', en: 'New entries paused' },
};
/** The calendar day in India, whatever the device's own time zone. */
const day = (d: string | Date | null) => d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '—';
const inr = (paise: number) => '₹' + new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(paise / 100);

export default function PlanBilling() {
  const { user, can } = useAuth();
  const { society, branches, employees } = useData();
  const { language } = useLanguage();
  const hi = language === 'hi';
  const { toast } = useToast();
  const { loading, plan, status, periodEnd, seatsLimit } = useSubscription();
  const canBuy = can('userMgmt') && !user?.firm;   // the same people who could buy on User Management
  const societyId = user?.societyId || '';

  const [activeUsers, setActiveUsers] = useState<number | null>(null);
  const [payFor, setPayFor] = useState<PaidPlan | null>(null);
  const [paying, setPaying] = useState(false);

  // Only a count, to suggest a plan that fits. Unreadable → no suggestion (never a guess).
  useEffect(() => {
    if (!canBuy || !societyId) return;
    let off = false;
    supabase.from('society_users').select('id', { count: 'exact', head: true }).eq('society_id', societyId).eq('is_active', true)
      .then(({ count, error }) => { if (!off) setActiveUsers(error || !count ? null : count); }, () => { /* offline → no suggestion */ });
    return () => { off = true; };
  }, [canBuy, societyId]);

  if (!canBuy) {
    return (
      <div className="p-8 text-center text-muted-foreground">
        <ShieldCheck className="h-12 w-12 mx-auto mb-3 opacity-30" />
        <p>{hi ? 'केवल व्यवस्थापक / सचिव के लिए' : 'Admin or Secretary access required'}</p>
      </div>
    );
  }

  const use: PlanUse = { activeUsers, branches: branches.length, employees: employees.length };
  const cur = planRank(plan);
  const fits = planThatFits(use);
  const label = (q: PlanQuote, name: string) =>
    q.kind === 'renew' ? (hi ? `${name} renew करें` : `Renew ${name}`)
      : q.kind === 'upgrade' ? (hi ? `${name} में upgrade करें` : `Upgrade to ${name}`)
      : (hi ? `${name} चुनें` : `Choose ${name}`);
  const gapText = (g: 'users' | 'payroll' | 'branches', seats: number | null) =>
    g === 'users' ? (hi ? `आपके ${activeUsers} user चालू हैं, इस plan की सीमा ${seats} है` : `You have ${activeUsers} active users; this plan allows ${seats}`)
      : g === 'payroll' ? (hi ? 'आप वेतन (Payroll) चलाते हैं, वह इस plan में नहीं है' : 'You use Payroll, which is not in this plan')
      : (hi ? 'आपकी एक से ज़्यादा शाखाएँ हैं, वे इस plan में नहीं हैं' : 'You have more than one branch, which is not in this plan');

  const payQuote = payFor ? planQuote(payFor, plan, periodEnd) : null;
  const payCard = PLAN_CARDS.find((c) => c.id === payFor);
  const payNote = payQuote
    ? (hi
      ? `GST सहित कुल ${inr(payQuote.totalPaise)}। ${day(payQuote.end)} तक चलेगा।${payQuote.kind === 'upgrade' ? ' सिर्फ़ बचे दिनों का अंतर लिया जा रहा है।' : ''}`
      : `Total with GST ${inr(payQuote.totalPaise)}. Runs until ${day(payQuote.end)}.${payQuote.kind === 'upgrade' ? ' Only the difference for the remaining days is charged.' : ''}`)
    : '';

  const choose = (p: PaidPlan) => {
    trackEvent('plan_choose_click', { plan: p, state: status });
    setPayFor(p);
  };
  const quotation = (p: PaidPlan) => {
    trackEvent('plan_quotation', { plan: p, state: status });
    void generatePlanQuotationPDF(quotationView(p, plan, periodEnd, quotationBuyer(society)), hi);
  };
  const confirmPay = async (buyer: CheckoutBuyer) => {
    if (!payFor) return;
    setPaying(true);
    const r = await startCheckout(payFor, societyId, {
      name: user?.name,
      buyer,
      onDone: () => {
        toast({ title: hi ? 'भुगतान मिला' : 'Payment received', description: hi ? 'आपका plan चालू हो रहा है…' : 'Activating your plan…' });
        setTimeout(() => window.location.reload(), 2500);
      },
    });
    setPaying(false);
    if (!r.ok) {
      toast({ title: hi ? 'भुगतान त्रुटि' : 'Payment error', description: r.error, variant: 'destructive' });
      return; // keep the dialog open with what was typed
    }
    setPayFor(null);
    if (r.buyerSaved === false) {
      toast({
        title: hi ? 'Invoice की जानकारी सेव नहीं हुई' : 'Invoice details not saved',
        description: hi ? 'भुगतान जारी रखें — invoice पर Society Setup की जानकारी छपेगी।' : 'Continue paying — the invoice will use your Society Setup details.',
        duration: 10000,
      });
    }
  };

  const freeDays = planQuote('starter', plan, periodEnd).freeDaysLost;
  const cards = PLAN_CARDS.filter((c) => planRank(c.id) >= cur);   // no self-serve downgrade

  return (
    <div className="p-4 md:p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{hi ? 'प्लान और बिल' : 'Plan & Billing'}</h1>
        <p className="text-muted-foreground text-sm">{hi ? 'अपना plan देखें, चुनें और पुराने invoice पाएँ' : 'See your plan, choose one, and find past invoices'}</p>
      </div>

      {loading ? (
        <Card><CardContent className="p-6 text-sm text-muted-foreground">{hi ? 'आपका plan देखा जा रहा है…' : 'Loading your plan…'}</CardContent></Card>
      ) : (
        <>
          <Card>
            <CardContent className="p-4 flex flex-wrap items-center gap-x-10 gap-y-3 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">{hi ? 'अभी का प्लान' : 'Current plan'}</p>
                <p className="font-semibold flex items-center gap-2">
                  {(hi ? PLAN_NAME[plan]?.hi : PLAN_NAME[plan]?.en) ?? plan}
                  <Badge variant={status === 'active' || status === 'trialing' ? 'secondary' : 'destructive'}>{hi ? STATUS[status].hi : STATUS[status].en}</Badge>
                </p>
              </div>
              {periodEnd && (
                <div>
                  <p className="text-xs text-muted-foreground">{hi ? 'कब तक' : 'Valid until'}</p>
                  <p className="font-semibold">{day(periodEnd)}</p>
                </div>
              )}
              {activeUsers != null && (
                <div>
                  <p className="text-xs text-muted-foreground">{hi ? 'चालू users' : 'Active users'}</p>
                  <p className="font-semibold">{activeUsers} / {seatsLimit ?? (hi ? 'असीमित' : 'Unlimited')}</p>
                </div>
              )}
            </CardContent>
          </Card>

          {freeDays > 0 && (
            <div className="flex items-start gap-2 rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-sm">
              <Info className="h-4 w-4 mt-0.5 shrink-0 text-primary" />
              <p>
                {hi
                  ? `आपके ${freeDays} मुफ़्त दिन बाकी हैं। Plan भुगतान के दिन से 12 महीने चलता है, बचे मुफ़्त दिन उसमें नहीं जुड़ते। जल्दी न हो तो ${day(periodEnd)} के आसपास लें।`
                  : `You have ${freeDays} free days left. A plan runs 12 months from the day you pay; unused free days are not added. If there is no hurry, buy close to ${day(periodEnd)}.`}
              </p>
            </div>
          )}

          <div className={cn('grid grid-cols-1 gap-5 items-stretch', cards.length === 3 && 'lg:grid-cols-3', cards.length === 2 && 'md:grid-cols-2', cards.length === 1 && 'max-w-md')}>
            {cards.map((c) => {
              const q = planQuote(c.id, plan, periodEnd);
              const gaps = planGaps(c.id, use);
              const best = fits === c.id;
              const name = c.name.en;
              return (
                <Card key={c.id} className={cn('flex flex-col', best && 'border-2 border-primary')}>
                  <CardContent className="p-5 flex flex-1 flex-col gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-bold">{name}</h2>
                        {best && <Badge>{hi ? 'आपके लिए सही' : 'Fits your society'}</Badge>}
                        {planRank(c.id) === cur && <Badge variant="outline">{hi ? 'आपका प्लान' : 'Your plan'}</Badge>}
                      </div>
                      <p className="text-sm text-muted-foreground">{hi ? c.tagline.hi : c.tagline.en}</p>
                    </div>
                    <div>
                      <p className="text-2xl font-bold">
                        {priceLabel(q.rupees)} <span className="text-sm font-normal text-muted-foreground">{q.kind === 'upgrade' ? (hi ? 'बचे दिनों का अंतर' : 'for the remaining days') : (hi ? '/ साल' : '/ year')}</span>
                      </p>
                      <p className="text-sm">{hi ? `${SELLER_GST_RATE_PCT}% GST सहित कुल ` : `Total with ${SELLER_GST_RATE_PCT}% GST `}<span className="font-semibold">{inr(q.totalPaise)}</span></p>
                      <p className="text-xs text-muted-foreground">{hi ? `आज लेने पर ${day(q.end)} तक` : `If bought today, until ${day(q.end)}`}</p>
                    </div>
                    <ul className="space-y-2 text-sm flex-1">
                      {c.inheritNote && <li className="font-medium">{hi ? c.inheritNote.hi : c.inheritNote.en}</li>}
                      {c.features.map((f) => (
                        <li key={f.text.en} className="flex items-start gap-2">
                          {f.icon === 'info' ? <Info className="h-4 w-4 mt-0.5 shrink-0 text-muted-foreground" /> : <Check className="h-4 w-4 mt-0.5 shrink-0 text-primary" />}
                          <span>{hi ? f.text.hi : f.text.en}</span>
                        </li>
                      ))}
                    </ul>
                    {gaps.length > 0 && (
                      <ul className="space-y-1 rounded-md bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                        {gaps.map((g) => (
                          <li key={g} className="flex items-start gap-2"><AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />{gapText(g, PLAN_CATALOG[c.id].seatsLimit)}</li>
                        ))}
                      </ul>
                    )}
                    <Button className="w-full gap-2" variant={best ? 'default' : 'outline'} onClick={() => choose(c.id)}>
                      <CreditCard className="h-4 w-4" />{label(q, name)}
                    </Button>
                    <Button className="w-full gap-2" variant="ghost" size="sm" onClick={() => quotation(c.id)}>
                      <FileText className="h-4 w-4" />{hi ? 'कमेटी के लिए quotation (PDF)' : 'Quotation for your committee (PDF)'}
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          <p className="text-sm text-muted-foreground">
            {hi
              ? `भुगतान Razorpay से ${SELLER_NAME} को होता है और GST invoice मिलता है। Plan न लेने पर भी आपका डेटा, रिपोर्ट और export चालू रहते हैं। `
              : `Payment goes to ${SELLER_NAME} through Razorpay and you get a GST invoice. Without a plan, your data, reports and export keep working. `}
            <Link to="/refund-policy" className="underline">{hi ? 'Refund के नियम' : 'Refund policy'}</Link>
            {' · '}
            <Link to="/contact" className="underline">{hi ? 'कुछ पूछना है?' : 'Questions?'}</Link>
          </p>
        </>
      )}

      <SubscriptionInvoices societyId={societyId} hi={hi} />

      <CheckoutBuyerDialog
        open={!!payFor}
        onOpenChange={(o) => { if (!o && !paying) setPayFor(null); }}
        society={society}
        hi={hi}
        title={payQuote && payCard ? label(payQuote, payCard.name.en) : ''}
        note={payNote}
        busy={paying}
        onConfirm={confirmPay}
      />
    </div>
  );
}
