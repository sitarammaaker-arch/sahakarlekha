// Quotation for the managing committee: the figures are the ones the server would charge, and the PDF says what it is.
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { quotationView, quotationBuyer, QUOTATION_VALID_DAYS } from '../src/lib/billing/quotation.ts';
import { quotationText } from '../src/lib/billing/quotationText.ts';
import { planQuote, PAID_PLANS } from '../src/lib/billing/planQuote.ts';

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.error(`  ✗ ${m}`); } };
const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const now = new Date('2027-01-01T23:30:00+05:30');
const end = '2027-07-20T18:29:59Z';
const hr = quotationBuyer({ name: ' Kisan PACS ', address: 'Assandh', district: 'Karnal', state: 'hr' });
const dl = quotationBuyer({ name: 'Delhi Society', gstin: '07abcde1234f1z5', state: 'hr' });
const none = quotationBuyer({ name: 'X' });
ok(hr.stateCode === '06' && hr.name === 'Kisan PACS' && dl.stateCode === '07' && none.stateCode === '', 'state from GSTIN first, then Society Setup');

for (const cur of ['trial', 'legacy', 'starter', 'plus', 'pro']) for (const p of PAID_PLANS) for (const b of [hr, dl, none]) {
  if (PAID_PLANS.indexOf(p) < PAID_PLANS.indexOf(cur)) continue;
  const v = quotationView(p, cur, end, b, now), q = planQuote(p, cur, end, now);
  ok(v.base === q.rupees && Math.round(v.total * 100) === q.totalPaise, `${cur} → ${p}: the page's own figures`);
  ok(Math.round((v.base + v.taxes.reduce((s, [, a]) => s + a, 0)) * 100) === q.totalPaise, `${cur} → ${p}: price + tax = total, to the paisa`);
  ok(v.taxes.every(([, a]) => Number.isInteger(Math.round(a * 1e4) / 100)), `${cur} → ${p}: no half paisa`);
}
ok(quotationView('plus', 'trial', null, hr, now).taxes.map((t) => t[0]).join() === 'CGST @ 9%,SGST @ 9%', 'Haryana → CGST + SGST');
ok(quotationView('plus', 'trial', null, dl, now).taxes.map((t) => t[0]).join() === 'IGST @ 18%', 'another state → IGST');
ok(quotationView('plus', 'trial', null, none, now).taxes.map((t) => t[0]).join() === 'GST @ 18%', 'state not known → plain GST, never a guessed split');
const v = quotationView('plus', 'legacy', end, hr, now);
ok(v.ref === 'SL-Q/20270101/PLUS' && v.fileName === 'SahakarLekha_Quotation_Plus_20270101.pdf', 'reference and file name use the day in India');
ok((v.validUntil - now) / 864e5 === QUOTATION_VALID_DAYS, 'a yearly price is held 30 days');
ok(+quotationView('pro', 'plus', end, hr, now).validUntil === +now, 'an upgrade price is good for today only');

const names = (p) => { const q = quotationView(p, 'trial', null, hr, now); return [...q.features, ...q.inherited].map((f) => f.en).join('|'); };
ok(/Payroll/.test(names('pro')) && /Member Portal/.test(names('pro')) && /double-entry/i.test(names('pro')), 'Pro lists what it has from Plus and Starter');
ok((names('pro').match(/users? —/g) || []).length === 1 && (names('plus').match(/users? —/g) || []).length === 1, 'only the plan’s own number of users');

const dir = mkdtempSync(join(tmpdir(), 'quo-'));
const shim = join(dir, 'jspdf-shim.cjs');
writeFileSync(shim, `const m=require(${JSON.stringify(join(ROOT, 'node_modules/jspdf/dist/jspdf.node.js'))});const J=m.jsPDF||m.default;module.exports=J;module.exports.default=J;module.exports.jsPDF=J;`);
const entry = join(dir, 'entry.ts'), out = join(dir, 'b.cjs');
writeFileSync(entry, `(globalThis as any).window = (globalThis as any).window || {};
import { generatePlanQuotationPDF } from '@/lib/pdf';
export const make = (v: any, hi: boolean) => { const d = generatePlanQuotationPDF(v, hi, { save: false }); return { text: d.output(), pages: d.getNumberOfPages() }; };`);
await build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', outfile: out, logLevel: 'error', alias: { '@': join(ROOT, 'src'), jspdf: shim }, absWorkingDir: ROOT });
const { make } = createRequire(import.meta.url)(out);
const en = make(v, false);
for (const s of ['(QUOTATION)', 'APEX ACCOUNTING SOLUTIONS', 'GSTIN: 06AOGPM8358B2ZW', 'Kisan PACS', 'SL-Q/20270101/PLUS', 'Rs. 6,999.00', 'Rs. 629.91', 'Rs. 8,258.82', 'not a tax invoice', 'Sample committee resolution'])
  ok(en.text.includes(s), `PDF shows ${s}`);
ok(!en.text.includes('(TAX INVOICE)'), 'never headed as a tax invoice');
for (const p of PAID_PLANS) ok(make(quotationView(p, 'trial', null, { ...hr, name: 'The Very Long Name Cooperative Marketing Cum Processing Society Limited Rania', address: 'A long address line, near the old grain market, main road, Rania, District Sirsa, 125076' }, now), false).pages === 1, `${p}: one page`);

const page = readFileSync(join(ROOT, 'src/pages/PlanBilling.tsx'), 'utf8');
ok(/generatePlanQuotationPDF \} from '@\/lib\/pdfLazy'/.test(page) && page.includes('onClick={() => quotation(c.id)}'), 'on every plan card, loaded only when asked for');

// The English PDF uses a Latin (WinAnsi) font: any other sign prints as garbage.
const WIN = /^[\n\x20-\x7e\xa0-\xff€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]*$/;
for (const p of PAID_PLANS) for (const cur of ['trial', 'plus', 'pro']) {
  if (PAID_PLANS.indexOf(p) < PAID_PLANS.indexOf(cur)) continue;
  const bad = Object.values(quotationText(quotationView(p, cur, end, hr, now), false, 'Rs. 1.00')).flat(2).filter((s) => !WIN.test(s));
  ok(bad.length === 0, `${cur} → ${p}: every English word can be printed (${bad.join(' | ')})`);
}
ok(make(quotationView('pro', 'trial', null, hr, now), false).text.includes('saves Rs. 4,999 + GST'), 'Pro: the amount saved is readable');

console.log(`plan-quotation: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
