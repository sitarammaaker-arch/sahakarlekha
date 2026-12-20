/**
 * English text for the /software pages — a line-for-line rendering of the Hindi in societyTypes.tsx
 * (introHi, painsHi, solvesHi). Same order, same number of lines, nothing added: a claim that is not in
 * the Hindi must not appear here. scripts/test-software-pages.mjs checks the counts match.
 * PURE — also loadable by scripts/prerender-guide.mjs.
 */
export interface SocietyTypeEn {
  /** The type inside a sentence: one society, with its article ("a PACS"). */
  one: string;
  /** The type inside a sentence: societies of this type. */
  many: string;
  /** <title> and description of /en/software/<type>; the description follows the Hindi metaDescription. */
  metaTitle: string;
  metaDescription: string;
  intro: string;
  pains: string[];
  solves: string[];
}

export const SOCIETY_TYPES_EN: Record<string, SocietyTypeEn> = {
  pacs: {
    one: 'a PACS',
    many: 'PACS',
    metaTitle: 'PACS Accounting Software India | SahakarLekha',
    metaDescription: 'Accounting software for PACS (Primary Agricultural Credit Societies) — member loans, KCC, interest, NPA, DCCB/NABARD-style reports and audit. Hindi + English.',
    intro: "A Primary Agricultural Credit Society's whole accounts in one place — member loans, KCC, interest calculation, NPA classification and DCCB/NABARD reports, in line with the Cooperative Act.",
    pains: [
      'Working out member-wise loans and interest, and keeping track of dues',
      'Managing KCC (Kisan Credit Card) accounts',
      'Reports in the formats DCCB/NABARD prescribe',
      'NPA classification and reserve fund compliance',
    ],
    solves: [
      'Loan register — member-wise loans, instalments and interest worked out automatically',
      'A dedicated KCC module with interest calculation',
      'NABARD-style reports + reserve fund appropriation (% as per the state Act / bye-laws)',
      'Member share register, Trial Balance, Balance Sheet and audit certificate',
    ],
  },
  'thrift-credit': {
    one: 'a thrift and credit society',
    many: 'thrift and credit societies',
    metaTitle: 'Thrift & Credit Society Software | SahakarLekha',
    metaDescription: 'Accounting software for thrift and credit and employees’ cooperative societies — compulsory deposits, member deposits, loans, interest, shares, TDS and audit reports.',
    intro: 'Members’ compulsory deposits, their savings, the loans given to them and the interest on those — the whole accounts of an employees’ society or a thrift & credit society in one place.',
    pains: [
      'Separate accounts for each member’s compulsory deposit and savings',
      'Member-wise loans, instalments, interest and dues',
      'Correct accounting of interest on deposits and interest on loans',
      'The share, nomination and audit registers',
    ],
    solves: [
      'Compulsory (thrift) deposit — a separate account for each member, one monthly collection for everyone, and arrears in view',
      'Deposit accounts — savings, FD, RD and pigmy; a voucher is posted for every deposit and withdrawal',
      'Loan register and interest calculation; a monthly recovery list — deposit, loan instalment and interest on one sheet (PDF/Excel)',
      'Share register, nomination register, Trial Balance, Balance Sheet and audit certificate',
    ],
  },
  credit: {
    one: 'a credit cooperative society',
    many: 'credit cooperative societies',
    metaTitle: 'Credit Cooperative Society Software | SahakarLekha',
    metaDescription: 'Accounting software for credit and urban credit cooperative societies — deposits (savings, FD, RD, pigmy), member loans, interest, shares, TDS and audit reports.',
    intro: 'Member deposits, loans to members and the interest on both — the whole accounts of a credit society or an urban credit society in one place.',
    pains: [
      'A separate account for each member’s deposit, kept like a passbook',
      'Member-wise loans, instalments, interest and dues',
      'Correct accounting of interest on deposits and interest on loans',
      'The share, nomination and audit registers',
    ],
    solves: [
      'Deposit accounts — savings, FD, RD and pigmy; a voucher is posted for every deposit and withdrawal',
      'Loan register — member-wise loans and dues, with reminders on WhatsApp',
      'Interest calculation on loans and an entry for interest on deposits',
      'Share register, nomination register, Trial Balance, Balance Sheet and audit certificate',
    ],
  },
  dairy: {
    one: 'a dairy cooperative society',
    many: 'dairy cooperative societies',
    metaTitle: 'Dairy Cooperative Society Software | SahakarLekha',
    metaDescription: 'Accounting software for dairy cooperative societies — member-wise milk payment, cattle-feed sales, commission, stock, TDS/GST and audit reports. Hindi + English.',
    intro: "Milk collection, member-wise payment, credit sales of cattle feed and commission — a dairy society's whole accounts in plain language, in one place.",
    pains: [
      'Member-wise milk payment and the monthly payment cycle',
      'Credit sales of cattle feed and member dues',
      'Separate accounts for commission / processing income',
      'Correct accounting of stock and its valuation',
    ],
    solves: [
      'Member account + bill-wise matching of payments and dues',
      'Cattle-feed stock register and sales',
      'Activity-wise income and expense heads',
      'TDS/GST summary and RCS audit report',
    ],
  },
  marketing: {
    one: 'a marketing and processing society',
    many: 'marketing and processing societies',
    metaTitle: 'Marketing Cooperative Software | SahakarLekha',
    metaDescription: 'Accounting software for marketing and processing cooperative societies — MSP procurement, farmer payment, Hafed/FCI commission, stock, TDS/GST and audit.',
    intro: "MSP procurement, farmer-wise payment, Hafed/FCI agent commission and processing income — a marketing society's whole accounts, in the audit format the cooperative department expects.",
    pains: [
      'Accounts of MSP procurement and farmer-wise payment',
      'Hafed/FCI agent commission and processing income',
      'Separate accounts for each activity’s sales and purchases',
      'Stock valuation and large transactions',
    ],
    solves: [
      'Farmer-wise account + bill-wise payment',
      'Activity-wise sales and purchase heads',
      'Stock register and valuation (FIFO / weighted average)',
      'TDS/GST and RCS audit certificate',
    ],
  },
  consumer: {
    one: 'a consumer cooperative store',
    many: 'consumer cooperative stores',
    metaTitle: 'Consumer Cooperative Store Software | SahakarLekha',
    metaDescription: 'Accounting and inventory software for consumer cooperative stores — GST sales bills, stock valuation, HSN/GSTR summaries, supplier dues and audit reports.',
    intro: 'Retail sales, GST bills, stock and HSN summary — the shop and the books of a consumer store in one software.',
    pains: [
      'Retail sales and making GST bills',
      'An exact account of stock and its valuation',
      'HSN / rate-wise GST summary',
      'Supplier dues and payments',
    ],
    solves: [
      'GST sales bills and receipts',
      'Inventory + stock valuation report',
      'HSN summary and help with GSTR-1 / 3B',
      'Bill-wise supplier dues and audit',
    ],
  },
  housing: {
    one: 'a housing cooperative society',
    many: 'housing cooperative societies',
    metaTitle: 'Housing Society Accounting Software | SahakarLekha',
    metaDescription: 'Accounting software for housing cooperative societies — member-wise maintenance dues, sinking fund, meeting register, receipts and payments and audit reports.',
    intro: 'Maintenance charges, sinking fund, member dues and meeting records — simple and transparent management of a housing society.',
    pains: [
      'Member-wise maintenance charges and dues',
      'Separate accounts for the sinking / repair fund',
      'Records of meetings and resolutions',
      'Transparent receipts and payments, and audit',
    ],
    solves: [
      'Member account + matching of dues',
      'Fund-wise heads (sinking, repairs and so on)',
      'Meeting register and minutes',
      'Receipts & Payments account, Balance Sheet and audit',
    ],
  },
  sugar: {
    one: 'a cooperative sugar factory',
    many: 'cooperative sugar factories',
    metaTitle: 'Cooperative Sugar Factory Software | SahakarLekha',
    metaDescription: 'Accounting software for cooperative sugar factories — cane procurement, farmer payment, sugar and molasses stock, large transactions, TDS/GST and audit reports.',
    intro: "Cane procurement, farmer-wise payment, sugar and molasses stock, and large-volume transactions — a sugar factory's whole accounts in one place.",
    pains: [
      'Cane procurement and farmer-wise payment',
      'Stock and valuation of sugar / molasses',
      'Large-scale accounts and TDS',
      'The cooperative audit format',
    ],
    solves: [
      'Farmer-wise account + bill-wise payment',
      'Activity-wise purchase and sales heads',
      'Stock valuation and depreciation',
      'TDS/GST and RCS audit certificate',
    ],
  },
  labour: {
    one: 'a labour or construction cooperative society',
    many: 'labour and construction cooperative societies',
    metaTitle: 'Labour Cooperative Society Software | SahakarLekha',
    metaDescription: 'Accounting software for labour and construction cooperative societies — contract income, wages and salary, TDS 194C, member payments and audit reports.',
    intro: "Contract-work income, wages / salary, TDS 194C and member payments — a labour society's whole accounts in plain language.",
    pains: [
      'Income and bills for contract work',
      'Payment of wages / salary',
      'Compliance with contractor TDS (194C)',
      'Member-wise payments and records',
    ],
    solves: [
      'Salary / wages module',
      'TDS register + quarterly TDS data export (the old 26Q layout)',
      'Activity-wise income heads',
      'Member account, Balance Sheet and audit',
    ],
  },
  multipurpose: {
    one: 'a multipurpose cooperative society',
    many: 'multipurpose and other cooperative societies',
    metaTitle: 'Multipurpose Cooperative Software | SahakarLekha',
    metaDescription: 'Accounting software for multipurpose, fisheries, weavers and other cooperative societies — mixed activities, members and trading, TDS/GST and RCS audit.',
    intro: 'Mixed activities such as fisheries, weaving, labour, or credit with a store — the accounts of every multipurpose society in one flexible software.',
    pains: [
      'Keeping the accounts of several activities at once',
      'Accounts of both members and trading',
      'Varied compliance (TDS/GST)',
      'The RCS audit format',
    ],
    solves: [
      'Ready chart-of-accounts templates for 8 society types',
      'Activity-wise income and expense heads',
      'Members + loans + stock in one place',
      'TDS/GST and RCS audit certificate',
    ],
  },
};
