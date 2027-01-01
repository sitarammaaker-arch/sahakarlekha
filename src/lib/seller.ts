/**
 * The business that sells SahakarLekha — the name customers pay and see on the GST invoice.
 * One source for the footer, Contact, Terms, Refund policy and the prerendered pages. The invoice itself reads
 * the server's `billing_seller` row; this must name the same seller (founder's GST REG-06, trade name). PURE.
 */
export const SELLER_NAME = 'APEX ACCOUNTING SOLUTIONS';
export const SELLER_GSTIN = '06AOGPM8358B2ZW';
/** GST % on a plan — mirrors `billing_seller.gst_rate_pct` (the server charges from that row). Used only to SHOW the total before payment. */
export const SELLER_GST_RATE_PCT = 18;
export const SELLER_LINE = {
  hi: `SahakarLekha, ${SELLER_NAME} का उत्पाद है · GSTIN ${SELLER_GSTIN}`,
  en: `SahakarLekha is a product of ${SELLER_NAME} · GSTIN ${SELLER_GSTIN}`,
};
