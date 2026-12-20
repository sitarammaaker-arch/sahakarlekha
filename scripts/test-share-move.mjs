// Shares added by COUNT + the member's share history (a society entered 1 share instead of 10, 2026-12).
// Imports the REAL src/lib/members/shareMove.ts. Run: node scripts/test-share-move.mjs
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve as pathResolve } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = pathResolve(HERE, '..', 'src');
const abs = (rel) => pathToFileURL(pathResolve(HERE, rel)).href;

register(
  'data:text/javascript,' +
    encodeURIComponent(`
      import { existsSync } from 'node:fs';
      import { fileURLToPath, pathToFileURL } from 'node:url';
      import { resolve as PR } from 'node:path';
      const SRC = ${JSON.stringify(SRC)};
      const EXTS = ['.ts', '.tsx', '.js', '.mjs', '.json'];
      export async function resolve(spec, ctx, next) {
        if (spec.startsWith('@/')) {
          const b = PR(SRC, spec.slice(2));
          for (const q of [b + '.ts', b + '.tsx', b + '/index.ts', b]) if (existsSync(q)) return { url: pathToFileURL(q).href, shortCircuit: true };
        }
        if (spec.startsWith('.') && !EXTS.some((e) => spec.endsWith(e))) {
          for (const q of [spec + '.ts', spec + '/index.ts']) { const u = new URL(q, ctx.parentURL); if (existsSync(fileURLToPath(u))) return { url: u.href, shortCircuit: true }; }
        }
        return next(spec, ctx);
      }
    `),
);

const { amountForShares, sharesInAmount, previewShareMove, shareHistory, shareCountFix, perShareCertificates } = await import(abs('../src/lib/members/shareMove.ts'));
const { buildMemberShareLedger } = await import(abs('../src/lib/memberSnapshot.ts'));

let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) pass++; else { fail++; console.error('  ✗', msg); } };

// 1. The reported case: 1 share of ₹100 entered, money for 10 received → add 9.
ok(amountForShares(9, 100) === 900, '9 × ₹100 = ₹900');
let p = previewShareMove({ shareCapital: 100, shareCount: 1, shareFaceValue: 100 }, 900);
ok(p.before.count === 1 && p.after.count === 10 && p.after.capital === 1000 && !p.notWhole && !p.countStays && p.impliedCount === undefined, '1 → 10 shares, ₹1,000');
p = previewShareMove({ shareCapital: 100, shareCount: 1, shareFaceValue: 100 }, 1000);
ok(p.after.count === 11, 'typing the full ₹1,000 shows 11 before saving, so the mistake is visible');

// 2. Shares ↔ amount.
ok(sharesInAmount(900, 100) === 9 && sharesInAmount(950, 100) === null && sharesInAmount(900, undefined) === null && sharesInAmount(0, 100) === null, 'amount → whole shares only');
ok(amountForShares(3, 12.35) === 37.05 && sharesInAmount(37.05, 12.35) === 3, 'paise stay exact');
ok(amountForShares(5, undefined) === 0 && amountForShares(0, 100) === 0, 'no face value / no count → 0');

// 3. No face value recorded.
p = previewShareMove({ shareCapital: 100, shareCount: 1 }, 900);
ok(p.countStays && p.after.count === 1, 'without a face value the count does not move — and the preview says so');
p = previewShareMove({ shareCapital: 100, shareCount: 1 }, 900, 100);
ok(!p.countStays && p.after.count === 10, 'a face value typed in the dialog makes it move');
p = previewShareMove({ shareCapital: 100, shareCount: 1, shareFaceValue: 100 }, 900, 50);
ok(p.after.count === 10, 'a recorded face value always wins over a typed one');

// 4. The capital is right and only the count is wrong → say so, do not ask for money.
ok(previewShareMove({ shareCapital: 1000, shareCount: 1, shareFaceValue: 100 }, 0).impliedCount === 10, 'count disagrees with capital ÷ face value');
p = previewShareMove({ shareCapital: 1000, shareCount: 10, shareFaceValue: 100 }, -900);
ok(p.after.count === 1 && previewShareMove({ shareCapital: 1000, shareCount: 10, shareFaceValue: 100 }, 50).notWhole, 'refund goes down; part of a share is flagged');

// 5. History, from the real member khata: ten shares bought one by one, then two refunded.
const member = { id: 'm', shareCapital: 800, joinDate: '2026-04-05' };
const v = (i, dr, cr, amount) => ({ id: `v${i}`, voucherNo: `RV/${i}`, memberId: 'm', date: `2026-04-${String(4 + i).padStart(2, '0')}`, createdAt: '2026-04-01', debitAccountId: dr, creditAccountId: cr, amount, narration: '' });
const vs = [...Array.from({ length: 10 }, (_, i) => v(i + 1, '3301', '1102', 100)), v(11, '1102', '3301', 200)];
let h = shareHistory(buildMemberShareLedger(member, vs, '1102'), 100);
ok(h.length === 11 && h.slice(0, 10).every((r, i) => r.serial === i + 1 && r.shares === 1 && r.balanceShares === i + 1 && r.kind === 'in'), 'ten purchases, numbered 1–10, running total 1–10');
ok(h[10].kind === 'out' && h[10].shares === -2 && h[10].amount === -200 && h[10].balanceShares === 8, 'refund row goes down to 8');
h = shareHistory(buildMemberShareLedger({ id: 'm', shareCapital: 600, joinDate: '2020-01-01' }, [v(1, '3301', '1102', 100)], '1102'), 100);
ok(h[0].kind === 'opening' && h[0].shares === 5 && h[1].shares === 1 && h[1].balanceShares === 6, 'an old member starts from the opening shares');
h = shareHistory(buildMemberShareLedger(member, vs, '1102'), undefined);
ok(h.every((r) => r.shares === undefined && r.balanceShares === undefined) && h[10].balance === 800, 'no face value → amounts only, never invented counts');
h = shareHistory([50, 100, 150, 200].map((b, i) => ({ id: `e${i}`, date: '', voucherNo: '', particulars: '', credit: 50, debit: 0, balance: b })), 100);
ok(h.reduce((s, r) => s + r.shares, 0) === h[3].balanceShares, 'part payments: the rows still add up to the total');

// 6. Wiring.
const read = (f) => readFileSync(pathResolve(HERE, '..', f), 'utf8').replace(/\r\n/g, '\n');
const sr = read('src/pages/ShareRegister.tsx'), mem = read('src/pages/Members.tsx'), dc = read('src/contexts/DataContext.tsx');
ok(sr.includes('previewShareMove(member, isRefund ? -val : val') && sr.includes('data-testid="share-move-preview"'), 'dialog shows before → after');
ok(sr.includes('rules.isOldMember(member)'), 'old-member warning');
ok(sr.includes('<ShareHistoryButton member={m} hi={hi} entries={getMemberLedger} />'), 'history button on every row');
ok(mem.includes('&add=${encodeURIComponent(memberRowId)}') && mem.includes('memberRowId={editMember?.id}') && sr.includes("searchParams.get('add')"), 'the edit form opens the dialog directly');
const fn = dc.slice(dc.indexOf('const purchaseShareCapital = useCallback('), dc.indexOf('}, [accounts, addVoucher, user]);', dc.indexOf('const purchaseShareCapital = useCallback(')));
ok(!/return;/.test(fn) && /return true;/.test(fn), 'a refused purchase says so, and the dialog stays open');
ok(fn.includes('!(Number(member.shareFaceValue) > 0) && face > 0'), 'the typed face value never overwrites a recorded one');

// 7. The certificate box wrote 1 over 10 shares (live, 2026-12): correct it only when the capital PROVES it.
ok(shareCountFix({ shareCapital: 10000, shareCount: 1, shareFaceValue: 1000 }) === 10, '₹10,000 at ₹1,000 = 10, recorded 1 → 10');
ok(shareCountFix({ shareCapital: 10000, shareCount: 10, shareFaceValue: 1000 }) === null, 'a right count is left alone');
ok(shareCountFix({ shareCapital: 5000, shareCount: 10, shareFaceValue: 1000 }) === null, 'fewer rupees than shares may be part payment — never "corrected"');
ok(shareCountFix({ shareCapital: 1000, shareCount: 1, shareFaceValue: 999.99 }) === null && shareCountFix({ shareCapital: 1000, shareCount: 1 }) === null && shareCountFix({ shareCapital: 0, shareCount: 0, shareFaceValue: 1000 }) === null, 'no proof → no correction');

// 8. One certificate per share.
const ten = { shareCapital: 10000, shareCount: 10, shareFaceValue: 1000 };
let c = perShareCertificates(ten, 25, 34, 'RAM');
ok(c.ok && c.certs.length === 10 && c.certs[0].certNo === 'RAM25' && c.certs[9].certNo === 'RAM34' && c.certs.every((x) => x.count === 1 && x.paid === 1000), '25–34: ten certificates, 1 share and ₹1,000 each — not ₹10,000');
ok(perShareCertificates(ten, 30, 30).ok && perShareCertificates(ten, 25, 35).error === 'too_many', 'one can be reprinted; never more than the shares held');
ok(perShareCertificates({ ...ten, shareCapital: 5000 }, 1, 10).error === 'too_many' && perShareCertificates({ ...ten, shareCapital: 5000 }, 1, 5).ok, 'part-paid shares get no fully paid certificate');
ok(perShareCertificates({ ...ten, shareCount: 1 }, 25, 25).error === 'count_wrong' && perShareCertificates({ ...ten, shareFaceValue: 0 }, 1, 1).error === 'no_face', 'wrong count / no face value: refused first');
ok([[0, 3], [5, 4], [1.5, 2], [NaN, 2]].every(([a, b]) => perShareCertificates(ten, a, b).error === 'range'), 'bad ranges refused');
ok(!/shareCount: certForm\.count \?/.test(mem) && mem.includes('disabled={!!certMember.shareCount}'), 'the certificate box never overwrites a recorded share count');
ok(sr.includes('updateMember(m.id, { shareCount: right }'), 'the register corrects the count only — no capital, no voucher');
const pdf = read('src/lib/pdf.ts');
ok(pdf.includes("if (i > 0) doc.addPage('a5', 'l'); drawShareCertificate("), 'one A5 page per certificate');

console.log(`\nShares by count + history: ${pass} passed, ${fail} failed`);
process.exitCode = fail > 0 ? 1 : 0;
