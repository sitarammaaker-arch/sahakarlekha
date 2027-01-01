// Online payment opens on 16 January 2027, 11:00 IST (founder). The server refuses before it; the screens say so.
import { readFileSync } from 'node:fs';
import { PAYMENTS_OPEN_AT, paymentsOpen, PAYMENTS_CLOSED_TEXT } from '../supabase/functions/_shared/payments-open.mjs';

let failed = 0;
const ok = (c, m) => { console.log(`  ${c ? '✓' : '✗'} ${m}`); if (!c) failed++; };
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

const at = Date.UTC(2027, 0, 16, 5, 30);   // 11:00 IST
ok(Date.parse(PAYMENTS_OPEN_AT) === at, 'the opening moment is 16 Jan 2027, 11:00 IST');
ok(!paymentsOpen(at - 1) && paymentsOpen(at) && paymentsOpen(at + 1), 'closed to the last millisecond, open from 11:00 on');

const client = read('src/lib/billing/paymentsOpen.ts');
ok(client.includes(`PAYMENTS_OPEN_AT = '${PAYMENTS_OPEN_AT}'`), 'the screens use the same moment as the server');
for (const s of ['16 जनवरी 2027, सुबह 11 बजे', '16 January 2027 at 11:00 AM IST']) ok(client.includes(s) && PAYMENTS_CLOSED_TEXT.includes(s), `both texts name the date: ${s}`);

const co = read('supabase/functions/create-order/index.ts');
const gate = co.indexOf('if (!paymentsOpen())');
ok(gate > 0 && gate < co.indexOf("fetch('https://api.razorpay.com/v1/orders'") && gate < co.indexOf("from('orders').insert("), 'create-order refuses BEFORE a Razorpay order or an orders row exists');
ok(!/paymentsOpen/.test(read('supabase/functions/razorpay-webhook/index.ts')), 'the webhook has no gate: money that did arrive always activates');
const um = read('src/pages/UserManagement.tsx');
ok(/disabled=\{!payOpen\}/.test(um) && um.includes('PAYMENTS_OPEN_NOTE'), 'the plan buttons are off, with the date shown');
ok(read('src/pages/Pricing.tsx').includes('PAYMENTS_OPEN_NOTE'), 'the Pricing page shows the date');

process.exit(failed ? 1 : 0);
