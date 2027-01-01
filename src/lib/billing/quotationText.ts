/**
 * Every word of the quotation PDF, in Hindi or English. Kept out of lib/pdf.ts, whose generators carry no Hindi
 * literals (test-pdf-english-only); the Hindi is drawn by the browser (lib/pdfDevanagari). PURE.
 */
import type { QuotationView } from './quotation.ts';

export function quotationText(v: QuotationView, hi: boolean, total: string) {
  // The PDF's Latin font has no ₹: it would print a wrong sign and spread the whole line out.
  const L = (h: string, e: string) => (hi ? h : e.replace(/₹\s*/g, 'Rs. '));
  const day = (d: Date) => d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
  const upgrade = v.kind === 'upgrade';
  return {
    title: L('कोटेशन / QUOTATION', 'QUOTATION'),
    refs: [[L('संदर्भ', 'Reference'), v.ref], [L('तारीख़', 'Date'), day(v.date)], [L('मान्य', 'Valid until'), day(v.validUntil)]] as Array<[string, string]>,
    to: L('सेवा में,', 'To,'),
    description: L('विवरण', 'Description'),
    amount: L('रकम', 'Amount'),
    item: `SahakarLekha ${v.planName} plan (${L('सहकारी समिति का accounting software', 'accounting software for cooperative societies')})\n`
      + (upgrade ? L(`${day(v.end)} तक (बचे दिनों का अंतर)`, `until ${day(v.end)} (difference for the remaining days)`)
        : v.kind === 'renew' ? L(`1 वर्ष renewal, ${day(v.end)} तक`, `1 year renewal, until ${day(v.end)}`)
          : L('1 वर्ष, भुगतान के दिन से', '1 year from the day of payment')),
    total: L('कुल (GST सहित)', 'Total (GST included)'),
    inWords: L('शब्दों में', 'In words'),
    includes: L(`${v.planName} plan में क्या मिलेगा`, `What the ${v.planName} plan includes`),
    features: v.features.map((f) => L(f.hi, f.en)),
    also: L('इसके साथ ये सुविधाएँ भी', 'Also included'),
    inherited: v.inherited.map((f) => L(f.hi, f.en)),
    terms: L('शर्तें', 'Terms'),
    termRows: [
      L('भुगतान app के अंदर "प्लान और बिल" पेज से online होता है: UPI, net banking या card (Razorpay)।', 'Pay online inside the app, on the "Plan & Billing" page: UPI, net banking or card (Razorpay).'),
      upgrade
        ? L('Upgrade की रकम बचे दिनों के हिसाब से है, इसलिए यह कोटेशन सिर्फ़ आज के लिए है।', 'An upgrade is priced for the days left, so this quotation is for today only.')
        : L('दाम ऊपर लिखी "मान्य" तारीख़ तक पक्का है।', 'The price is held until the "valid until" date above.'),
      L('यह कोटेशन है, GST invoice नहीं। GST Tax Invoice भुगतान के बाद मिलता है।', 'This is a quotation, not a tax invoice. The GST tax invoice is issued after payment.'),
      L('Refund के नियम: sahakarlekha.com/refund-policy', 'Refund policy: sahakarlekha.com/refund-policy'),
    ],
    sampleTitle: L('कमेटी के प्रस्ताव का नमूना (ज़रूरत के अनुसार बदलें)', 'Sample committee resolution (change as needed)'),
    sample: L(
      `निर्णय लिया गया कि समिति के हिसाब-किताब के लिए SahakarLekha software का ${v.planName} plan GST सहित कुल ${total} में लिया जाए, और सचिव को भुगतान के लिए अधिकृत किया जाए।`,
      `Resolved that the society take the ${v.planName} plan of SahakarLekha software for its accounts at a total of ${total} including GST, and that the Secretary be authorised to make the payment.`,
    ),
    resolutionNo: L('प्रस्ताव संख्या: ____________    तारीख़: ____________', 'Resolution no.: ____________    Date: ____________'),
    secretary: L('सचिव / प्रबंधक', 'Secretary / Manager'),
    president: L('अध्यक्ष', 'President'),
  };
}
