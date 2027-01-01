import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { setUiLanguage } from '@/lib/uiLang';
import { routeLanguage } from '@/lib/enRoutes';

type Language = 'hi' | 'en';

interface Translations {
  [key: string]: {
    hi: string;
    en: string;
  };
}

// Core translations for the application
export const translations: Translations = {
  // Navigation
  dashboard: { hi: 'डैशबोर्ड', en: 'Dashboard' },
  nextStep: { hi: 'अगला कदम', en: 'Next step' },
  cashBook: { hi: 'कैश बुक', en: 'Cash Book' },
  bankBook: { hi: 'बैंक बुक', en: 'Bank Book' },
  dayBook: { hi: 'डे बुक', en: 'Day Book' },
  vouchers: { hi: 'वाउचर', en: 'Vouchers' },
  ledger: { hi: 'लेजर', en: 'Ledger' },
  members: { hi: 'सदस्य', en: 'Members' },
  memberApplication: { hi: 'सदस्यता आवेदन', en: 'Member Application' },
  trialBalance: { hi: 'ट्रायल बैलेंस', en: 'Trial Balance' },
  tradingAccount: { hi: 'व्यापार खाता', en: 'Trading Account' },
  profitLoss: { hi: 'आमदनी-खर्च', en: 'Income & Expenditure' },
  receiptsPayments: { hi: 'रसीद-भुगतान', en: 'Receipts & Payments' },
  balanceSheet: { hi: 'बैलेंस शीट', en: 'Balance Sheet' },
  reports: { hi: 'रिपोर्ट', en: 'Reports' },
  settings: { hi: 'सेटिंग्स', en: 'Settings' },
  societySetup: { hi: 'समिति सेटअप', en: 'Society Setup' },
  registers: { hi: 'रजिस्टर', en: 'Registers' },
  shareRegister: { hi: 'शेयर रजिस्टर', en: 'Share Register' },
  loanRegister: { hi: 'ऋण रजिस्टर', en: 'Loan Register' },
  deposits: { hi: 'जमा (SB/FD/RD)', en: 'Deposits' },
  complianceCalendar: { hi: 'अनुपालन कैलेंडर', en: 'Compliance Calendar' },
  statutoryReconciliation: { hi: 'सांविधिक मिलान (PF/ESI)', en: 'Statutory Reconciliation' },
  myDashboard: { hi: 'मेरा डैशबोर्ड', en: 'My Dashboard' },
  milkCollection: { hi: 'दूध संकलन', en: 'Milk Collection' },
  assetRegister: { hi: 'संपत्ति रजिस्टर', en: 'Asset Register' },
  depreciationSchedule: { hi: 'डेप्रिसिएशन शेड्यूल', en: 'Depreciation Schedule' },
  auditRegister: { hi: 'ऑडिट रजिस्टर', en: 'Audit Register' },
  deletedVouchers: { hi: 'रद्द वाउचर', en: 'Deleted Vouchers' },
  auditTrail: { hi: 'ऑडिट ट्रेल', en: 'Audit Trail' },
  bankReconciliation: { hi: 'बैंक मिलान (BRS)', en: 'Bank Reconciliation' },
  surplusAppropriation: { hi: 'लाभ विनियोजन', en: 'Surplus Appropriation' },
  reserveFund: { hi: 'रिज़र्व फंड आवंटन', en: 'Reserve Fund' },
  profitDistribution: { hi: 'लाभ का बँटवारा', en: 'Profit Distribution' },
  loanInterest: { hi: 'ऋण ब्याज गणना', en: 'Loan Interest' },
  compoundVoucher: { hi: 'संयुक्त वाउचर', en: 'Compound Voucher' },
  voucherApproval: { hi: 'वाउचर अनुमोदन', en: 'Voucher Approval' },
  meetingRegister: { hi: 'AGM / बैठक रजिस्टर', en: 'Meeting Register' },
  nominationRegister: { hi: 'नामांकन रजिस्टर', en: 'Nomination Register' },
  // Stage C: Haryana Rules 1989 — the register of members is r.22 (Form 1 there is the registration application, r.5).
  form1MemberList: { hi: 'सदस्य रजिस्टर (नियम 22)', en: 'Register of Members (Rule 22)' },
  votersList: { hi: 'मतदाता व बक़ायादार सूची', en: 'Voters & Defaulters List' },
  auditCertificate: { hi: 'ऑडिट प्रमाणपत्र', en: 'Audit Certificate' },
  auditSchedules: { hi: 'ऑडिट अनुसूचियां', en: 'Audit Schedules' },
  groupSchedule: { hi: 'समूह अनुसूची', en: 'Group Schedule' },
  backupRestore: { hi: 'डेटा एक्सपोर्ट', en: 'Data Export' },
  exportCenter: { hi: 'एक्सपोर्ट सेंटर', en: 'Export Center' },
  restoreCenter: { hi: 'रिस्टोर सेंटर', en: 'Restore Center' },
  multiSocietyConsolidation: { hi: 'बहु-समिति समेकन', en: 'Multi-Society Consolidation' },
  universalImporter: { hi: 'डेटा Import (Universal)', en: 'Universal Importer' },
  gstSummary: { hi: 'GST सारांश', en: 'GST Summary' },
  gstr9: { hi: 'GSTR-9 वार्षिक', en: 'GSTR-9 Annual' },
  agingAnalysis: { hi: 'बकाया विश्लेषण (वसूली/भुगतान)', en: 'Aging Analysis' },
  saleRegister: { hi: 'बिक्री रजिस्टर', en: 'Sale Register' },
  purchaseRegister: { hi: 'खरीद रजिस्टर', en: 'Purchase Register' },
  billsOutstanding: { hi: 'बकाया बिल (बिल-वार)', en: 'Bills Outstanding' },
  stockValuation: { hi: 'स्टॉक वैल्यूएशन', en: 'Stock Valuation' },
  closingStockReport: { hi: 'क्लोज़िंग स्टॉक रिपोर्ट', en: 'Closing Stock Report' },
  budgetModule: { hi: 'बजट मॉड्यूल', en: 'Budget Module' },
  tdsForm16A: { hi: 'TDS Form 16A', en: 'TDS Form 16A' },
  tdsRegister: { hi: 'TDS रजिस्टर / 26Q', en: 'TDS Register / 26Q' },
  planBilling: { hi: 'प्लान और बिल', en: 'Plan & Billing' },
  userManagement: { hi: 'उपयोगकर्ता प्रबंधन', en: 'User Management' },
  branches: { hi: 'शाखाएँ', en: 'Branches' },
  godowns: { hi: 'गोदाम', en: 'Godowns' },
  procurementMatch: { hi: '3-तरफ़ा मिलान', en: '3-Way Match' },
  ledgerHygiene: { hi: 'लेजर हाइजीन', en: 'Ledger Hygiene' },
  analytics: { hi: 'विश्लेषण', en: 'Analytics' },
  fundRegister: { hi: 'निधि रजिस्टर', en: 'Fund Register' },
  features: { hi: 'सुविधाएँ', en: 'Features' },
  eWayBill: { hi: 'e-Way Bill', en: 'e-Way Bill' },
  hsnMaster: { hi: 'HSN/SAC मास्टर', en: 'HSN/SAC Master' },
  kccLoan: { hi: 'KCC / फसल ऋण', en: 'KCC / Crop Loan' },
  electionModule: { hi: 'सहकारी चुनाव', en: 'Election Module' },
  boardOfDirectors: { hi: 'निदेशक मंडल', en: 'Board of Directors' },
  openingBalances: { hi: 'ओपनिंग बैलेंस', en: 'Opening Balances' },
  nabardReport: { hi: 'NABARD क्रेडिट रिपोर्ट', en: 'NABARD Credit Report' },
  federationReport: { hi: 'सहकारी सालाना रिटर्न', en: 'Federation Annual Return' },
  recoverables: { hi: 'वसूली योग्य रजिस्टर', en: 'Recoverables Register' },
  kachiAarat: { hi: 'कच्ची आढ़त रजिस्टर', en: 'Kachi Aarat Register' },
  procurementLots: { hi: 'खरीद लॉट', en: 'Procurement Lots' },
  flatsRegister: { hi: 'फ्लैट/यूनिट रजिस्टर', en: 'Flats / Units Register' },
  maintenanceBilling: { hi: 'रखरखाव बिलिंग', en: 'Maintenance Billing' },
  chargeHeads: { hi: 'शुल्क मदें', en: 'Charge Heads' },
  memberStatement: { hi: 'सदस्य विवरण', en: 'Member Statement' },
  fundStatement: { hi: 'निधि विवरण', en: 'Fund Statement' },
  outstandingRegister: { hi: 'बकाया रजिस्टर', en: 'Outstanding Register' },
  complaints: { hi: 'शिकायत रजिस्टर', en: 'Complaints' },
  parking: { hi: 'पार्किंग रजिस्टर', en: 'Parking' },
  transferRegister: { hi: 'हस्तांतरण रजिस्टर', en: 'Transfer Register' },
  shareNominationRegister: { hi: 'शेयर एवं नामांकन', en: 'Share & Nomination' },
  insurance: { hi: 'बीमा रजिस्टर', en: 'Insurance' },
  amc: { hi: 'रखरखाव अनुबंध (AMC)', en: 'AMC / Contracts' },
  legalDocuments: { hi: 'कानूनी / दस्तावेज़', en: 'Legal / Documents' },
  buildings: { hi: 'भवन / विंग', en: 'Buildings / Wings' },
  navConsumer: { hi: 'उपभोक्ता भंडार', en: 'Consumer Store' },
  retailCounter: { hi: 'रिटेल काउंटर (POS)', en: 'Retail Counter (POS)' },
  salesReturn: { hi: 'Credit Note (बिक्री वापसी)', en: 'Credit Note (Sales Return)' },
  purchaseReturn: { hi: 'Debit Note (खरीद वापसी)', en: 'Debit Note (Purchase Return)' },
  priceLists: { hi: 'मूल्य सूची', en: 'Price Lists' },
  memberCredit: { hi: 'सदस्य उधार', en: 'Member Credit' },
  expiryDamage: { hi: 'समाप्ति एवं क्षति', en: 'Expiry & Damage' },
  purchaseOrders: { hi: 'खरीद ऑर्डर (PO)', en: 'Purchase Orders' },
  barcodeLabels: { hi: 'बारकोड लेबल', en: 'Barcode Labels' },
  patronage: { hi: 'संरक्षण रिबेट', en: 'Patronage Rebate' },
  consumerDividend: { hi: 'लाभांश', en: 'Dividend' },
  consumerRegisters: { hi: 'उपभोक्ता रजिस्टर', en: 'Consumer Registers' },
  navMarketing: { hi: 'विपणन प्रबंधन', en: 'Marketing' },
  procurementMasters: { hi: 'प्रोक्योरमेंट मास्टर', en: 'Procurement Masters' },
  agencyReceipts: { hi: 'एजेंसी रसीद', en: 'Agency Receipt' },
  procurementRegisters: { hi: 'प्रोक्योरमेंट रजिस्टर', en: 'Procurement Registers' },
  dealerCompliance: { hi: 'खाद लाइसेंस व योजना दावे', en: 'Dealer Licences & Scheme Claims' },
  transport: { hi: 'परिवहन', en: 'Transport' },
  transportVehicles: { hi: 'वाहन', en: 'Vehicles' },
  transportTrips: { hi: 'ट्रिप / भाड़ा बिल', en: 'Trips / Freight Bills' },
  vehicleExpenses: { hi: 'वाहन खर्च', en: 'Vehicle Expenses' },
  vehicleProfit: { hi: 'वाहन-वार लाभ', en: 'Vehicle-wise Profit' },
  navTransport: { hi: 'परिवहन', en: 'Transport' },
  navDairy: { hi: 'दुग्ध प्रबंधन', en: 'Dairy' },
  dairyRateCharts: { hi: 'दुग्ध रेट चार्ट', en: 'Milk Rate Charts' },
  farmerSettlement: { hi: 'दुग्ध सेटलमेंट', en: 'Farmer Settlement' },
  milkDispatch: { hi: 'दुग्ध डिस्पैच', en: 'Milk Dispatch' },
  dairyInputs: { hi: 'सदस्य आदान', en: 'Member Inputs' },
  dairyDistribution: { hi: 'बोनस / लाभांश', en: 'Bonus / Dividend' },
  dairyRegisters: { hi: 'दुग्ध रजिस्टर', en: 'Dairy Registers' },
  navLabour: { hi: 'श्रमिक प्रबंधन', en: 'Labour' },
  navHousing: { hi: 'आवास प्रबंधन', en: 'Housing' },
  workerMaster: { hi: 'श्रमिक मास्टर', en: 'Worker Master' },
  departmentMaster: { hi: 'विभाग / नियोक्ता', en: 'Department / Employer' },
  workerAdvances: { hi: 'श्रमिक अग्रिम', en: 'Worker Advances' },
  departmentBills: { hi: 'विभाग बिल', en: 'Department Bills' },
  workOrderProfit: { hi: 'कार्य आदेश लाभ', en: 'Work Order Profit' },
  activityIncomeExpenditure: { hi: 'गतिविधि-वार आय-व्यय', en: 'Activity-wise I&E' },
  memberTurnover: { hi: 'सदस्य / गैर-सदस्य कारोबार', en: 'Member / Non-member Turnover' },
  godownShortage: { hi: 'गोदाम घटत / बढ़त रजिस्टर', en: 'Godown Shortage Register' },
  stockVerification: { hi: 'भौतिक स्टॉक सत्यापन', en: 'Physical Stock Verification' },
  chequeRegister: { hi: 'चेक रजिस्टर', en: 'Cheque Register' },
  wageRegister: { hi: 'मज़दूरी रजिस्टर', en: 'Wage Register' },
  workerLedger: { hi: 'श्रमिक लेजर', en: 'Worker Ledger' },
  advanceRegister: { hi: 'अग्रिम रजिस्टर', en: 'Advance Register' },
  pfEsi: { hi: 'EPF / ESI', en: 'EPF / ESI' },
  wageSlip: { hi: 'मज़दूरी पर्ची', en: 'Wage Slip' },
  workOrders: { hi: 'कार्य आदेश / श्रम ठेका', en: 'Work Orders' },
  musterRoll: { hi: 'मस्टर रोल / हाज़िरी', en: 'Muster Roll' },
  operations: { hi: 'संचालन', en: 'Operations' },
  ledgerHeads: { hi: 'लेजर हेड', en: 'Ledger Heads' },
  inventory: { hi: 'इन्वेंटरी', en: 'Inventory' },
  sales: { hi: 'बिक्री', en: 'Sales' },
  receivePayment: { hi: 'भुगतान रसीद', en: 'Receive Payment' },
  purchases: { hi: 'खरीद', en: 'Purchases' },
  makePayment: { hi: 'भुगतान करें', en: 'Make Payment' },
  salary: { hi: 'वेतन', en: 'Salary' },
  payroll: { hi: 'पेरोल', en: 'Payroll' },
  suppliers: { hi: 'आपूर्तिकर्ता', en: 'Suppliers' },
  customers: { hi: 'ग्राहक', en: 'Customers' },
  
  // Common actions
  save: { hi: 'सहेजें', en: 'Save' },
  cancel: { hi: 'रद्द करें', en: 'Cancel' },
  edit: { hi: 'संपादित करें', en: 'Edit' },
  delete: { hi: 'हटाएं', en: 'Delete' },
  add: { hi: 'जोड़ें', en: 'Add' },
  search: { hi: 'खोजें', en: 'Search' },
  print: { hi: 'प्रिंट', en: 'Print' },
  export: { hi: 'एक्सपोर्ट', en: 'Export' },
  view: { hi: 'देखें', en: 'View' },
  submit: { hi: 'जमा करें', en: 'Submit' },
  
  // Financial terms
  receipt: { hi: 'रसीद', en: 'Receipt' },
  payment: { hi: 'भुगतान', en: 'Payment' },
  balance: { hi: 'शेष', en: 'Balance' },
  debit: { hi: 'नाम (डेबिट)', en: 'Debit' },
  credit: { hi: 'जमा (क्रेडिट)', en: 'Credit' },
  amount: { hi: 'राशि', en: 'Amount' },
  total: { hi: 'कुल', en: 'Total' },
  date: { hi: 'तिथि', en: 'Date' },
  particulars: { hi: 'विवरण', en: 'Particulars' },
  voucherNo: { hi: 'वाउचर नं.', en: 'Voucher No.' },
  narration: { hi: 'टिप्पणी', en: 'Narration' },
  openingBalance: { hi: 'ओपनिंग बैलेंस', en: 'Opening Balance' },
  closingBalance: { hi: 'अंतिम शेष', en: 'Closing Balance' },
  
  // Dashboard
  totalCash: { hi: 'कुल नकद', en: 'Total Cash' },
  totalBank: { hi: 'कुल बैंक', en: 'Total Bank' },
  totalMembers: { hi: 'कुल सदस्य', en: 'Total Members' },
  netProfit: { hi: 'शुद्ध लाभ', en: 'Net Profit' },
  todayTransactions: { hi: 'आज के लेनदेन', en: "Today's Transactions" },
  recentVouchers: { hi: 'हाल के वाउचर', en: 'Recent Vouchers' },
  quickActions: { hi: 'त्वरित कार्य', en: 'Quick Actions' },
  
  // Members
  memberId: { hi: 'सदस्य आईडी', en: 'Member ID' },
  memberName: { hi: 'सदस्य का नाम', en: 'Member Name' },
  shareCapital: { hi: 'शेयर कैपिटल', en: 'Share Capital' },
  address: { hi: 'पता', en: 'Address' },
  phone: { hi: 'फोन', en: 'Phone' },
  
  // Voucher types
  receiptVoucher: { hi: 'रसीद वाउचर', en: 'Receipt Voucher' },
  paymentVoucher: { hi: 'भुगतान वाउचर', en: 'Payment Voucher' },
  journalVoucher: { hi: 'जर्नल वाउचर', en: 'Journal Voucher' },
  
  // Society
  societyName: { hi: 'समिति का नाम', en: 'Society Name' },
  registrationNo: { hi: 'पंजीकरण संख्या', en: 'Registration No.' },
  financialYear: { hi: 'वित्तीय वर्ष', en: 'Financial Year' },
  
  // Auth
  login: { hi: 'लॉगिन', en: 'Login' },
  logout: { hi: 'लॉगआउट', en: 'Logout' },
  email: { hi: 'ईमेल', en: 'Email' },
  password: { hi: 'पासवर्ड', en: 'Password' },
  welcomeBack: { hi: 'पुनः स्वागत है', en: 'Welcome Back' },
  
  // Roles
  admin: { hi: 'व्यवस्थापक', en: 'Admin' },
  accountant: { hi: 'लेखाकार', en: 'Accountant' },
  viewer: { hi: 'दर्शक', en: 'Viewer' },
  auditor: { hi: 'CA / लेखा परीक्षक', en: 'CA / Auditor' },
  
  // Messages
  successSaved: { hi: 'सफलतापूर्वक सहेजा गया', en: 'Saved successfully' },
  errorOccurred: { hi: 'कोई त्रुटि हुई', en: 'An error occurred' },
  confirmDelete: { hi: 'क्या आप वाकई हटाना चाहते हैं?', en: 'Are you sure you want to delete?' },
  noData: { hi: 'कोई डेटा नहीं', en: 'No data available' },
  
  // Reports
  fromDate: { hi: 'तिथि से', en: 'From Date' },
  toDate: { hi: 'तिथि तक', en: 'To Date' },
  generateReport: { hi: 'रिपोर्ट बनाएं', en: 'Generate Report' },
};

interface LanguageContextType {
  /** The language the page shows: the URL's language on public pages that have an English twin, else the saved choice. */
  language: Language;
  /** The visitor's saved choice (what the switch changes). */
  setLanguage: (lang: Language) => void;
  /** Router-only: the language the current URL fixes (null = the URL does not decide). See lib/enRoutes. */
  setRouteLanguage: (lang: Language | null) => void;
  t: (key: string) => string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export const LanguageProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [preference, setLanguageState] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem('sahayata_language');
      if (saved === 'hi' || saved === 'en') return saved;
      // first visit since the guide's own choice was folded into the site language (2026-11-15)
      return localStorage.getItem('sl_guide_lang') === 'en' ? 'en' : 'hi';
    } catch { return 'hi'; }
  });

  // Batch E: on public pages with an English twin the URL decides (/en/… = English, plain path = Hindi) — read it at
  // start-up too, so a prerendered /en page never flashes Hindi. The router keeps it current (RouteLanguageSync).
  const [routeLang, setRouteLanguage] = useState<Language | null>(() => {
    try { return routeLanguage(window.location.pathname); } catch { return null; }
  });
  const language: Language = routeLang ?? preference;

  // Text built outside render (toasts/errors in the data contexts) reads the language from here — see lib/uiLang.
  setUiLanguage(language);

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    try { localStorage.setItem('sahayata_language', lang); } catch {}
  };

  // Screen readers, browser translate prompts and fonts read <html lang>. index.html ships hi-IN (the default and the
  // prerendered pages); follow the visitor's choice after that.
  useEffect(() => {
    try { document.documentElement.lang = language === 'en' ? 'en-IN' : 'hi-IN'; } catch { /* no DOM */ }
  }, [language]);

  const t = (key: string): string => {
    if (translations[key]) {
      return translations[key][language];
    }
    console.warn(`Translation missing for key: ${key}`);
    return key;
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage, setRouteLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = (): LanguageContextType => {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
};
