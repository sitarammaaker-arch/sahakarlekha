/**
 * What each plan gives, in both languages — one source for the public Pricing page and the in-app
 * "Plan & Billing" page, so the two can never promise different things. Prices for charging come from
 * src/lib/plans.ts (and create-order); scripts/test-plan-billing.mjs checks the price text here against it. PURE.
 */
/** One text in both languages. */
export interface Bi {
  hi: string;
  en: string;
}

type FeatureIcon = 'check' | 'info';
export interface PlanFeatureLine {
  text: Bi;
  icon?: FeatureIcon; // default 'check'
}

export interface PlanCard {
  id: 'starter' | 'plus' | 'pro';
  name: Bi;
  tagline: Bi;
  price: string;
  priceNote: Bi;
  period: Bi;
  inheritNote?: Bi; // "Starter का सब कुछ, और—"
  features: PlanFeatureLine[];
  highlight?: boolean;
  badge?: Bi;
}

export const PLAN_CARDS: PlanCard[] = [
  {
    id: 'starter',
    name: { hi: 'Starter / स्टार्टर', en: 'Starter' },
    tagline: { hi: 'छोटी समिति, जहाँ एक व्यक्ति हिसाब रखता है', en: 'For a small society run by one person' },
    price: '₹2,999',
    priceNote: { hi: '+ GST · ≈ ₹250/माह · प्रति समिति', en: '+ GST · ≈ ₹250/month · per society' },
    period: { hi: '/ साल', en: '/ year' },
    features: [
      { text: { hi: 'पूरा Double-Entry Accounting (दोहरी एंट्री)', en: 'Full double-entry accounting' } },
      { text: { hi: 'Ledger · Trial Balance · Balance Sheet · लाभ-हानि · प्राप्ति-भुगतान', en: 'Ledger · Trial Balance · Balance Sheet · Profit & Loss · Receipts & Payments' } },
      { text: { hi: 'GST + TDS सारांश · सदस्य / Share / Loan Register', en: 'GST + TDS summary · Member / Share / Loan registers' } },
      { text: { hi: 'अपनी ज़रूरत के खाते बनाएँ (Custom Chart of Accounts)', en: 'Create the accounts you need (Custom Chart of Accounts)' } },
      { text: { hi: 'PDF/Excel/CSV Export · साप्ताहिक Cloud Backup', en: 'PDF/Excel/CSV export · Weekly cloud backup' } },
      { text: { hi: '1 समिति · 1 user · असीमित vouchers व सदस्य', en: '1 society · 1 user · Unlimited vouchers and members' }, icon: 'info' },
      { text: { hi: 'वेतन (Payroll), Member Portal और शाखाएँ शामिल नहीं', en: 'Payroll, Member Portal and branches not included' }, icon: 'info' },
    ],
  },
  {
    id: 'plus',
    name: { hi: 'Plus / प्लस', en: 'Plus' },
    tagline: { hi: 'staff के साथ चलने वाली समिति', en: 'A society with staff' },
    price: '₹6,999',
    priceNote: { hi: '+ GST · ≈ ₹583/माह · प्रति समिति', en: '+ GST · ≈ ₹583/month · per society' },
    period: { hi: '/ साल', en: '/ year' },
    highlight: true,
    badge: { hi: 'सुझाया गया', en: 'Recommended' },
    inheritNote: { hi: 'Starter का सब कुछ, और—', en: 'Everything in Starter, plus:' },
    features: [
      { text: { hi: '6 users — जैसे 5 staff + 1 Auditor/CA', en: '6 users — e.g. 5 staff + 1 auditor/CA' } },
      { text: { hi: 'हर user की अलग भूमिका (Role-Based Access)', en: 'A separate role for every user (Role-Based Access)' } },
      { text: { hi: 'वेतन — कर्मचारी, वेतन पर्ची, PF/ESI/TDS कटौती', en: 'Payroll — employees, payslips, PF/ESI/TDS deductions' } },
      { text: { hi: 'Member Portal — सदस्य अपना खाता खुद देखें', en: 'Member Portal — members see their own account' } },
    ],
  },
  {
    id: 'pro',
    name: { hi: 'Pro / प्रो', en: 'Pro' },
    tagline: { hi: 'बड़ी team वाली समिति के लिए', en: 'For a society with a large team' },
    price: '₹14,999',
    priceNote: { hi: '+ GST · ≈ ₹1,250/माह · प्रति समिति', en: '+ GST · ≈ ₹1,250/month · per society' },
    period: { hi: '/ साल', en: '/ year' },
    inheritNote: { hi: 'Plus का सब कुछ, और—', en: 'Everything in Plus, plus:' },
    features: [
      { text: { hi: 'असीमित users — हर शाखा व विभाग के staff के लिए', en: 'Unlimited users — for staff in every branch and department' } },
      { text: { hi: 'Multi-Branch — शाखा-वार हिसाब और रिपोर्ट', en: 'Multi-Branch — branch-wise accounts and reports' } },
      { text: { hi: 'कई समितियों की संयुक्त रिपोर्ट (Consolidation)', en: 'Combined report for several societies (Consolidation)' } },
      { text: { hi: 'डेटा-migration सहायता शामिल — पुराना हिसाब हम डालेंगे (₹4,999 + GST की बचत)', en: 'Data-migration help included — we enter your old books (saves ₹4,999 + GST)' } },
      { text: { hi: 'Priority WhatsApp support — आपके सवाल का जवाब सबसे पहले', en: 'Priority WhatsApp support — your questions answered first' } },
    ],
  },
];
