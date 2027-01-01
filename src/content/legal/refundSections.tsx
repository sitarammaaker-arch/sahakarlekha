/**
 * Refund & Cancellation policy — the section text, shared by the page (src/pages/RefundPolicy.tsx) and the build-time
 * prerender (via src/content/legal/legalHtml.tsx). Binding text — do NOT edit without owner review.
 * The terms are the founder's decisions of 2026-11-12 (docs/business/SUBSCRIPTION-AGREEMENT-DRAFT.md §3): full refund
 * within 15 days of payment, none after that, pro-rata if we close the service.
 * The hi / en bodies must say the same thing — change both together.
 */
import { CalendarCheck, Ban, XCircle, Mail, Wallet } from 'lucide-react';

const P = 'text-muted-foreground leading-relaxed';
const UL = 'mt-2 ml-6 list-disc text-muted-foreground space-y-1';
const MAIL = <a href="mailto:support@sahakarlekha.com" className="text-primary hover:underline">support@sahakarlekha.com</a>;

export const SECTIONS = [
  {
    num: 1,
    icon: CalendarCheck,
    title: { hi: '15 दिन में पूरा refund', en: 'Full refund within 15 days' },
    hi: <p className={P}>भुगतान की तारीख़ से 15 दिन के भीतर हमें लिखकर बता दें कि आप सेवा छोड़ना चाहते हैं, तो उस भुगतान का पूरा सदस्यता शुल्क, उस पर लिए गए GST सहित, वापस किया जाएगा।</p>,
    en: <p className={P}>Tell us in writing within 15 days of the payment date that you want to leave the service, and we will refund the full subscription fee for that payment, including the GST charged on it.</p>,
  },
  {
    num: 2,
    icon: Ban,
    title: { hi: 'कब refund नहीं होगा', en: 'When there is no refund' },
    hi: (
      <ul className={UL}>
        <li>भुगतान के 15 दिन बीत जाने पर सदस्यता शुल्क वापस नहीं होता।</li>
        <li>डेटा-migration या training का शुल्क वापस नहीं होता, यदि वह काम हो चुका हो।</li>
        <li>अपवाद: यदि हम स्वयं सेवा बंद करते हैं, तो बची हुई अवधि का अनुपातिक शुल्क लौटाया जाएगा।</li>
      </ul>
    ),
    en: (
      <ul className={UL}>
        <li>The subscription fee is not refunded once 15 days have passed since the payment.</li>
        <li>Data-migration and training fees are not refunded if that work has already been done.</li>
        <li>Exception: if we ourselves close the service, we will refund the fee for the remaining period on a pro-rata basis.</li>
      </ul>
    ),
  },
  {
    num: 3,
    icon: XCircle,
    title: { hi: 'सदस्यता रद्द करना', en: 'Cancelling a subscription' },
    hi: <p className={P}>आप सेवा कभी भी छोड़ सकते हैं। हर plan एक बार के भुगतान पर 12 महीने चलता है; अगले साल का पैसा अपने आप नहीं कटता। नवीनीकरण न करना हो, तो कुछ करने की ज़रूरत नहीं है। 30 दिन के मुफ़्त trial में कोई भुगतान नहीं लिया जाता।</p>,
    en: <p className={P}>You may leave the service at any time. Each plan is a one-time payment for 12 months; the next year is never charged automatically, so if you do not want to renew you need not do anything. No payment is taken for the 30-day free trial.</p>,
  },
  {
    num: 4,
    icon: Mail,
    title: { hi: 'Refund कैसे माँगें', en: 'How to ask for a refund' },
    hi: <p className={P}>{MAIL} पर समिति का नाम, भुगतान की तारीख़ और invoice नंबर (या Razorpay payment ID) लिखकर भेजें। Card नंबर, OTP या password कभी न भेजें।</p>,
    en: <p className={P}>Write to {MAIL} with your society's name, the payment date and the invoice number (or Razorpay payment ID). Never send a card number, OTP or password.</p>,
  },
  {
    num: 5,
    icon: Wallet,
    title: { hi: 'पैसा कब और कहाँ आएगा', en: 'When and where the money arrives' },
    hi: <p className={P}>Refund मंज़ूर होने के 7 कार्य दिवस के भीतर हम उसे उसी माध्यम पर भेज देंगे जिससे भुगतान हुआ था। उसके बाद खाते में दिखने में लगने वाला समय आपके बैंक पर निर्भर है।</p>,
    en: <p className={P}>We will send an approved refund within 7 working days, to the same method the payment was made with. After that, how soon it shows in your account depends on your bank.</p>,
  },
];
