#!/usr/bin/env node
// 211, 212, 214, 216, 217 · Firm Workspace phases 1 to 3, the dashboard, month closing and questions — static + pure checks that run in CI without a database.
// The security proof itself needs one: scripts/db-harness/tests/h-211-firm-workspace.mjs, h-212-firm-links.mjs, h-214-firm-staff.mjs, h-216-firm-dashboard.mjs and h-217-firm-month-requests.mjs.
// Run: node scripts/test-firm-workspace.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(resolve(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const imp = (p) => import(pathToFileURL(resolve(ROOT, p)).href);
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log(`  ✓ ${name}`); } else { fail++; console.log(`  ✗ ${name} ${extra}`); } };

// ── browser stand-ins ──
class Store { m = new Map(); get length() { return this.m.size; } key(i) { return [...this.m.keys()][i] ?? null; } getItem(k) { return this.m.get(k) ?? null; } setItem(k, v) { this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } clear() { this.m.clear(); } }
const S = await imp('src/lib/firm/session.ts');
const M = await imp('src/lib/firm/messages.ts');
const { firmClaims, isMfaPending } = await imp('src/lib/auth/mfaPending.ts');
const { isFirmToken } = await imp('supabase/functions/_shared/firm.mjs');

// ── every request of a firm tab says which society it shows; a society login's requests are untouched ──
const calls = []; let reply = () => new Response('[]', { status: 200 });
globalThis.fetch = async (input, init) => { calls.push({ input, init }); return reply(); };
const sent = async (url, init) => { calls.length = 0; const res = await S.firmFetch(url, init); return { res, h: new Headers(calls[0].init?.headers).get('x-society-id'), same: calls[0].init === init }; };
ok('loading the module touches nothing (it is bundled into an Edge Function)', S.tabSocietyId() === null && !S.cacheOff());
ok('the saved firm session names the society before the first request', /if \(session\.firm\) setTabSociety\(session\.societyId\);/.test(read('src/contexts/AuthContext.tsx').split('function restoreSession')[1].split('\n}\n')[0]));
S.setTabSociety('A');
ok('a firm tab', S.tabSocietyId() === 'A' && S.isFirmTab() && S.cacheOff());
ok('database request carries the society', (await sent('https://p.supabase.co/rest/v1/vouchers', { headers: new Headers({ apikey: 'k' }) })).h === 'A');
ok('… and keeps the other headers', new Headers(calls[0].init.headers).get('apikey') === 'k');
ok('file request carries it', (await sent('https://p.supabase.co/storage/v1/object/x', {})).h === 'A');
ok('Edge Function and auth requests do not (their CORS lists do not allow it)', (await sent('https://p.supabase.co/functions/v1/ai-ask', {})).h === null && (await sent('https://p.supabase.co/auth/v1/token', {})).h === null);
let shown = null; S.setFirmRefusalHandler((c) => { shown = c; });
reply = () => new Response(JSON.stringify({ code: 'PT403', message: 'firm_delete_refused', details: 'DELETE budgets' }), { status: 403 });
let r = await sent('https://p.supabase.co/rest/v1/budgets', { method: 'DELETE' });
let body = await r.res.json();
ok('a refused delete: the page gets the Hindi sentence, not the code, and the status stays', r.res.status === 403 && body.message === M.firmMessage('firm_delete_refused').description && shown === 'firm_delete_refused');
ok('… and the tab is not blocked', S.getFirmBlock() === null);
reply = () => new Response(JSON.stringify({ message: 'permission denied' }), { status: 403 });
body = await (await S.firmFetch('https://p.supabase.co/rest/v1/x', {})).json();
ok('other errors pass through unchanged', body.message === 'permission denied' && S.getFirmBlock() === null);
S.onAuthSessionStorage('sahayata_auth', JSON.stringify({ societyId: 'A' })); ok('another tab on the same society: nothing happens', S.getFirmBlock() === null);
S.onAuthSessionStorage('sahayata_auth', JSON.stringify({ societyId: 'B' })); ok('another tab opened society B: this tab is blocked at once', S.getFirmBlock() === 'firm_other_society_open');
reply = () => new Response('[]', { status: 200 });
S.setTabSociety(null); ok('after signing out the book cache stays off until the page is loaded again', S.cacheOff() && !S.isFirmTab()); const init = { headers: { a: '1' } };
const plain = await sent('https://p.supabase.co/rest/v1/vouchers', init);
ok('a society login: the very same request, no header', plain.same && plain.h === null);

// ── browser storage ──
const l = new Store(), s = new Store();
for (const k of ['sb-ref-auth-token', 'sahayata_language', 'sl.lastActivity', 'sahayata_vouchers', 'sahayata_branches', 'sahayata_auth', 'sl_milk_entries_A', 'a-key-nobody-thought-of']) l.setItem(k, 'x');
s.setItem('draft', 'x'); S.clearSocietyStorage(l, s);
ok('opening a society keeps only login, language and activity', [...l.m.keys()].sort().join() === 'sahayata_language,sb-ref-auth-token,sl.lastActivity' && s.length === 0, [...l.m.keys()].join());
ok('the book cache is off in a firm tab', /function get<T>[^}]*if \(cacheOff\(\)\) return defaultValue;/s.test(read('src/lib/storage.ts')) && /function set<T>[^}]*if \(cacheOff\(\)\) return;/s.test(read('src/lib/storage.ts')));
ok('the Supabase client sends through firmFetch', /global: \{ fetch: firmFetch \}/.test(read('src/lib/supabase.ts')));

// ── tokens ──
const tok = (c) => ['e30', Buffer.from(JSON.stringify(c)).toString('base64url'), 's'].join('.');
ok('firm claims', firmClaims(tok({ firm_user: true, firm_society_id: 'A' })).societyId === 'A' && !firmClaims(tok({ user_role: 'admin' })).isFirm && !firmClaims('junk').isFirm && !firmClaims(null).isFirm);
ok('an unreadable token still owes 2FA', isMfaPending('junk') === true);
ok('Edge Functions recognise it', isFirmToken(tok({ firm_user: true })) && !isFirmToken(tok({ user_role: 'admin' })) && !isFirmToken('junk'));
for (const f of ['pay-post', 'pay-pay', 'pay-run', 'pay-rollback', 'pay-transition', 'pay-employee', 'create-order', 'member-portal-admin', 'ai-ask']) {
  const src = read(`supabase/functions/${f}/index.ts`).replace(/\/\*.*?\*\//gs, '').replace(/(^|\s)\/\/.*$/gm, ''), at = src.search(/if \(isFirmToken\((jwt|bearer)\)\) return /);
  const work = ['from society_users', "from('society_users')", '.auth.getUser('].map((x) => src.indexOf(x, src.indexOf('Deno.serve') > 0 ? src.indexOf('Deno.serve') : 0)).filter((x) => x > 0);
  ok(`${f} refuses a firm before it looks anything up`, at > 0 && work.length > 0 && work.every((w) => at < w));
}

// ── migration 211 ──
const dir = resolve(ROOT, 'supabase/migrations');
const up = read('supabase/migrations/211_firm_workspace.sql'), down = read('supabase/migrations/211_firm_workspace_down.sql');
const up2 = read('supabase/migrations/212_firm_links_and_invites.sql'), down2 = read('supabase/migrations/212_firm_links_and_invites_down.sql');
const sqlCodes = [...new Set([...(up + up2).matchAll(/raise exception '(firm_(?:other|token|access_ended|delete|opening|view_only)\w*)'/g)].map((m) => m[1]))].sort();
ok('the messages cover exactly the codes the gate and guards raise', sqlCodes.join() === [...M.FIRM_BLOCK_CODES, ...M.FIRM_REFUSAL_CODES].sort().join(), sqlCodes.join());
for (const c of sqlCodes) { const m = M.firmMessage(c); ok(`${c}: Hindi text, safe inside JSON`, /[ऀ-ॿ]/.test(m.title + m.description) && !/["\\]/.test(m.description)); }
const fn = (sql, name) => new RegExp(`function public\\.${name}\\s*\\(.*?as (\\$\\w*\\$)(.*?)\\1`, 's').exec(sql)?.[2] ?? '';
for (const h of ['get_current_society_id', 'current_user_society_ids']) ok(`${h}: society_users first, then the firm gate`, (() => { const b = fn(up, h); return b.indexOf('society_users') > 0 && b.indexOf('_firm_open_society') > b.indexOf('society_users'); })());
const gate = fn(up, '_firm_open_society');
ok('the gate checks the tab, the token\'s society and its role', /v_tab <> v_sid/.test(gate) && /firm_society_id' is distinct from v_sid/.test(gate) && /user_role' is distinct from v_role/.test(gate));
ok('the role is never admin', /case l\.kind when 'write' then 'accountant' else 'auditor' end/.test(fn(up, '_firm_session_society')) && !/'admin'/.test(fn(up, '_firm_session_society')));
ok('the switch starts off', /values \(true, false, 'migration 211/.test(up));
const made = [...up.matchAll(/create or replace function public\.(\w+)/g)].map((m) => m[1]);
const replaced = ['get_current_society_id', 'current_user_society_ids', 'custom_access_token_hook', 'sync_account_opening_event', 'audit_log_stamp_actor'];
ok('down restores every replaced function and drops every new one', made.every((f) => (replaced.includes(f) ? new RegExp(`create or replace function public\\.${f}\\b`) : new RegExp(`drop function if exists public\\.${f}\\(`)).test(down)), made.filter((f) => !down.includes(f)).join());
ok('down leaves no firm code behind in them', replaced.every((f) => !/firm/.test(fn(down, f))));

// ── migration 212 ──
const sqlOnly = (s) => s.replace(/--.*$/gm, '');
const LINKS = read('src/lib/firm/links.ts');
const words = [...new Set([...sqlOnly(up2).matchAll(/'error', '(\w+)'|o_error := '(\w+)'/g)].map((m) => m[1] ?? m[2]))].filter((w) => w !== 'bad_request' && w !== 'bad_kind').sort();
ok(`every refusal of 212 has its own sentence (${words.length})`, words.length > 12 && words.every((w) => LINKS.includes(`case '${w}'`)), words.filter((w) => !LINKS.includes(`case '${w}'`)).join());
const made2 = [...up2.matchAll(/create or replace function public\.(\w+)/g)].map((m) => m[1]);
const replaced2 = ['_firm_session_society', '_firm_refuse_opening', 'sync_account_opening_event', 'firm_open_society', 'firm_my_status', 'claim_outbox'];
ok('212 down restores every replaced function and drops every new one', made2.every((f) => (replaced2.includes(f) ? new RegExp(`create or replace function public\\.${f}\\b`) : new RegExp(`drop function if exists public\\.${f}\\(`)).test(down2)), made2.filter((f) => !down2.includes(f)).join());
ok('212 down gives back exactly 211 and 143', replaced2.every((f) => fn(down2, f) === fn(f === 'claim_outbox' ? read('supabase/migrations/143_notification_triggers.sql') : up, f)));
ok('212 down ends a link no society approved', /set status = 'ended'.*?where status = 'active' and setup_until is not null/s.test(down2));
for (const f of ['society_firm_lookup', 'society_firm_link', 'society_firm_remove']) ok(`${f}: the caller must be the Admin, before anything else`, /^\s*declare [^\n]*\nbegin\n\s*select \* into me from public\._firm_society_admin\(\);/.test(fn(up2, f)));
ok('no society id is taken from a society Admin', !/society_firm_\w+\([^)]*p_society/.test(up2));
for (const f of ['firm_create_society', 'firm_invite_resend', 'firm_my_desk']) ok(`${f}: the firm owner only`, /public\._firm_owner\(\)/.test(fn(up2, f)));
ok('the role rule knows no admin', !/'admin'/.test(fn(up2, '_firm_link_role')) && /'viewer'/.test(fn(up2, '_firm_link_role')));
ok('only the mail carries the token', (up2.match(/v_token/g) ?? []).length === 3 && !/v_token/.test(fn(up2, 'firm_create_society') + fn(up2, 'firm_invite_resend')));
ok('the window is set by the server', /v_until timestamptz := now\(\) \+ interval '30 days'/.test(up2) && (sqlOnly(up2).match(/setup_until\s*=(?!\s*null)/g) ?? []).length === 0);

// ── migration 214: the summary and the staff ──
const up4 = read('supabase/migrations/214_firm_staff_and_overview.sql'), down4 = read('supabase/migrations/214_firm_staff_and_overview_down.sql');
const words4 = [...new Set([...sqlOnly(up4).matchAll(/'error', '(\w+)'/g)].map((m) => m[1]))];
ok(`every refusal of 214 has its own sentence (${words4.length})`, words4.length >= 8 && words4.every((w) => LINKS.includes(`case '${w}'`)), words4.filter((w) => !LINKS.includes(`case '${w}'`)).join());
const made4 = [...up4.matchAll(/create or replace function public\.(\w+)/g)].map((m) => m[1]);
ok('214 down restores the two replaced functions and drops every new one', made4.length > 15 && made4.every((f) => (['claim_outbox', 'firm_mfa_enroll'].includes(f) ? new RegExp(`create or replace function public\\.${f}\\b`) : new RegExp(`drop function if exists public\\.${f}\\(`)).test(down4)), made4.filter((f) => !down4.includes(f)).join());
ok('214 down gives back exactly 212 and 211', fn(down4, 'claim_outbox') === fn(up2, 'claim_outbox') && fn(down4, 'firm_mfa_enroll') === fn(up, 'firm_mfa_enroll'));
for (const f of ['firm_staff_list', 'firm_staff_invite', 'firm_staff_invite_cancel', 'firm_staff_set_active', 'firm_staff_set_access', 'firm_staff_reset_2fa']) ok(`${f}: the firm owner only`, /public\._firm_owner\(\)/.test(fn(up4, f)));
for (const f of ['firm_staff_set_active', 'firm_staff_set_access', 'firm_staff_reset_2fa']) ok(`${f}: only staff of that owner's firm`, /public\._firm_staff_of\(u, p_user_id\)/.test(fn(up4, f)));
ok('… never an owner', /x\.role = 'staff'/.test(fn(up4, '_firm_staff_of')) && !/role = 'owner'|'owner'\)/.test(up4.replace(/u\.role = 'owner'/g, '')));
ok('the summary reads no amount and no narration', !/amount|narration|debitAccount|creditAccount|voucherNo/i.test(sqlOnly(fn(up4, 'firm_society_overview'))));
ok('the login screen tells a reset user to sign in again', /firm_sign_in_again/.test(up4) && /firm_sign_in_again/.test(read('src/lib/firm/api.ts')));
ok('/firm draws its own confirm dialog (it is outside AppDataShell)', /confirmAction\(/.test(read('src/components/firm/FirmStaff.tsx')) && /<ConfirmHost \/>/.test(read('src/pages/FirmHome.tsx')));
const { planLine } = await imp('src/lib/firm/overview.ts'); const at = Date.parse('2026-12-19T00:00:00Z');
ok('plan line: none / trial running / just over / ended / no end', planLine(null, null, null) === null && planLine('trial', 'trialing', '2026-12-30T00:00:00Z', at).text.includes('30/12/2026')
  && planLine('trial', 'trialing', '2026-12-17T00:00:00Z', at).warn && planLine('plus', 'active', '2026-11-01T00:00:00Z', at).warn && !planLine('legacy', 'active', null, at).warn);

// ── migration 216: the dashboard ──
const up6 = read('supabase/migrations/216_firm_dashboard.sql'), down6 = read('supabase/migrations/216_firm_dashboard_down.sql');
const words6 = [...new Set([...sqlOnly(up6).matchAll(/'error', '(\w+)'/g)].map((m) => m[1]))].filter((w) => w !== 'bad_request');
ok(`every refusal of 216 has its own sentence (${words6.length})`, words6.length === 4 && words6.every((w) => LINKS.includes(`case '${w}'`)), words6.join());
ok('216 down gives back exactly 214\'s summary and drops the new function', fn(down6, 'firm_society_overview') === fn(up4, 'firm_society_overview') && /drop function if exists public\.firm_mark_filed\(/.test(down6));
const ov6 = sqlOnly(fn(up6, 'firm_society_overview'));
ok('the summary still reads no amount, narration or name of an employee, and the TAN / GSTIN only as yes or no', !/amount|narration|voucherNo|e\.name/i.test(ov6) && (ov6.match(/t\.tan\b/g) ?? []).length === 1 && (ov6.match(/t\.gstin\b/g) ?? []).length === 1 && /coalesce\(btrim\(t\.tan\), ''\) <> ''/.test(ov6) && /coalesce\(btrim\(t\.gstin\), ''\) <> ''/.test(ov6));
const mk = fn(up6, 'firm_mark_filed');
ok('the mark: a signed-in firm user, a society of that user, a writer, an open year', /public\._firm_user\(\)/.test(mk) && /firm_staff_access/.test(mk) && /v_role <> 'accountant'/.test(mk) && /"fyLocked"/.test(mk));
ok('… takes back only its own mark of the same day', /delete from public\.compliance_filings c[^;]*starts_with\(c\.id, 'firm:' \|\| u\.id \|\| ':'\) and c\."filedAt" = v_today;/s.test(mk) && (mk.match(/delete from/g) ?? []).length === 1);
const D = await imp('src/lib/firm/dues.ts'), { buildComplianceCalendar } = await imp('src/lib/complianceCalendar.ts');
const soc = (more = {}) => ({ societyId: 'A', name: 'A', kind: 'write', role: 'accountant', lastEntry: '2026-12-18', monthEntries: 1, pending: 0, objections: 0, plan: null, planStatus: null, planEnd: null, linkedOn: '2026-01-01', tan: true, gstin: true, employees: true, months: [], filed: [], ...more });
const day = '2026-12-19', all = D.firmDues([soc()], day);
const engine = buildComplianceCalendar(day, { hasEmployees: true, tan: true, gstin: true }, { windowFwdDays: D.AHEAD });
ok('the same dates as the society\'s own calendar', all.length > 10 && all.map((d) => d.itemId + d.dueDate).join() === engine.map((d) => d.id + d.dueDate).join());
ok('their ids are the ones the server accepts', all.every((d) => new RegExp(/!~ '(\^.*?\$)'/.exec(mk)[1]).test(d.itemId)));
ok('late / soon / later', all.find((d) => d.itemId === 'gstr1-2026-11').state === 'late' && all.find((d) => d.itemId === 'gstr3b-2026-11').state === 'soon' && all.find((d) => d.itemId === 'tds-2026-12').state === 'up');
ok('a date before the firm was linked is told apart, unless it is marked', (() => { const x = D.firmDues([soc({ linkedOn: '2026-12-15', filed: [{ item: 'tds-2026-11', by: 'X', on: '2026-12-05', undo: false }] })], day); return x.find((d) => d.itemId === 'gstr1-2026-11').before === true && x.find((d) => d.itemId === 'pf-2026-11').before === false && x.find((d) => d.itemId === 'tds-2026-11').before === false && x.find((d) => d.itemId === 'tds-2026-11').state === 'done'; })());
ok('nothing applies: no dates; an old server: no dates and no crash', D.firmDues([soc({ tan: false, gstin: false, employees: false })], day).length === 0 && D.firmDues([{ ...soc(), linkedOn: undefined, filed: undefined }], day).length === 0);
const rg = D.boardRange(all, day); ok('the board reaches back to the oldest open date', rg.from < all.filter((d) => d.state === 'late').map((d) => d.dueDate).sort()[0] && rg.to === '2027-01-21' && D.boardRange([], day).from === '2026-12-05' && rg.days === D.dayGap(rg.from, rg.to));
ok('PF and ESI of one day make one group, named by its worst state', (() => { const g = D.byDay(D.firmDues([soc({ filed: [{ item: 'pf-2026-11', by: null, on: null, undo: false }] })], day)).find((x) => x.date === '2026-12-15'); return g.items.length === 2 && g.state === 'late'; })());
ok('words for the days', D.whenText({ state: 'late', daysLeft: -4 }) === '4 दिन निकले' && D.whenText({ state: 'soon', daysLeft: 0 }) === 'आज' && D.whenText({ state: 'soon', daysLeft: 1 }) === 'कल तक' && D.shortDay('2026-12-07') === '7 दिसं');
ok('idle: 15 days, or never', D.isIdle(soc({ lastEntry: '2026-12-04' }), day) && !D.isIdle(soc({ lastEntry: '2026-12-05' }), day) && D.isIdle(soc({ lastEntry: null }), day));
const dash = read('src/components/firm/FirmDashboard.tsx');
ok('a mark is shown only after the server said yes (RULE 1)', dash.indexOf('await markFiled(') > 0 && dash.indexOf('setList((p)') > dash.indexOf('if (r.ok === false)') && dash.indexOf('if (r.ok === false)') > dash.indexOf('await markFiled('));
ok('the society sees who set the mark', /whoFiled\(it\.id\)/.test(read('src/pages/ComplianceCalendar.tsx')));

// ── migration 217: closing a month, and asking the society ──
const up7 = read('supabase/migrations/217_firm_month_and_requests.sql'), down7 = read('supabase/migrations/217_firm_month_and_requests_down.sql');
const words7 = [...new Set([...sqlOnly(up7).matchAll(/'error', '(\w+)'/g)].map((m) => m[1]))].filter((w) => w !== 'bad_request');
ok(`every refusal of 217 has its own sentence (${words7.length})`, words7.length >= 10 && words7.every((w) => LINKS.includes(`case '${w}'`)), words7.filter((w) => !LINKS.includes(`case '${w}'`)).join());
const made7 = [...up7.matchAll(/create or replace function public\.(\w+)/g)].map((m) => m[1]);
ok('217 down gives back 216\'s summary and drops every new function and table', fn(down7, 'firm_society_overview') === fn(up6, 'firm_society_overview') && made7.filter((f) => f !== 'firm_society_overview').every((f) => down7.includes(`drop function if exists public.${f}(`)) && ['firm_requests', 'firm_month_marks'].every((t) => down7.includes(`drop table if exists public.${t};`)));
for (const f of ['firm_month_view', 'firm_month_tick', 'firm_request_list', 'firm_request_add', 'firm_request_close']) ok(`${f}: a signed-in firm user, through the live link only`, /public\._firm_user\(\)/.test(fn(up7, f)) && /public\._firm_user_link\(u, p_society_id\)/.test(fn(up7, f)));
ok('the society\'s side takes no society id from outside', !/society_request_\w+\([^)]*p_society/.test(up7) && ['society_request_list', 'society_request_answer'].every((f) => /public\.get_current_society_id\(\)/.test(fn(up7, f))));
ok('a firm cannot answer for the society', /jwt_is_firm\(\) or v_sid is null or not public\.jwt_can_write\(\)/.test(fn(up7, 'society_request_answer')));
ok('the month says a difference, never a balance', !/'(balance|total|debit|credit|amount)'/.test(fn(up7, 'firm_month_view').split('return jsonb_build_object(\'ok\', true')[1]));
ok('it counts vouchers as the trial balance does (RULE 2)', /not in \('pending', 'rejected'\)/.test(fn(up7, 'firm_month_view')) && /approvalStatus !== 'rejected' && v\.approvalStatus !== 'pending'/.test(read('src/lib/countedVoucher.ts')));
ok('photos of an answer use the bill copies\' key on both sides', /'freq-' \|\| x\.id/.test(up7) && /`freq-\$\{id\}`/.test(LINKS));
ok('months: newest first, over the new year', D.recentMonths('2027-02-03', 4).join() === '2027-02,2027-01,2026-12,2026-11' && D.monthName('2026-11') === 'नवंबर 2026');
ok('a month\'s own dates: those that fall due in the month after, marked or not', (() => { const m = D.monthDues(soc({ linkedOn: '2026-12-18', filed: [{ item: 'tds-2026-11', by: null, on: null, undo: false }] }), '2026-11', day); return m.map((d) => d.itemId).sort().join() === 'esi-2026-11,gstr1-2026-11,gstr3b-2026-11,pf-2026-11,tds-2026-11' && m.filter((d) => d.filed).length === 1; })());
ok('six months back still has its dates', D.monthDues(soc(), '2026-07', day).length === 5);
ok('the line at the top is for people of the society who can answer, not for a firm', /!!user && !user\.firm && can\('update'\)/.test(read('src/components/firm/FirmRequestBanner.tsx')) && /<FirmRequestBanner \/>/.test(read('src/components/layout/MainLayout.tsx')));
ok('the headline does not claim what the page cannot know', /आपके जुड़ने के बाद कोई तारीख नहीं छूटी/.test(dash));

// ── what others did appears without a reload (founder 2026-12-19) ──
const fresh = read('src/hooks/useStayFresh.ts');
ok('a hidden tab asks nothing; coming back asks at once', /if \(document\.visibilityState !== 'visible'\) return;/.test(fresh) && /addEventListener\('visibilitychange', back\)/.test(fresh) && /clearInterval/.test(fresh));
for (const f of ['components/firm/FirmDashboard.tsx', 'components/firm/FirmAsk.tsx', 'components/firm/FirmRequestBanner.tsx', 'pages/FirmRequests.tsx']) ok(`${f} stays fresh`, /useStayFresh\(/.test(read('src/' + f)));
ok('a late answer never undoes our own change on the dashboard', /if \(o\.ok === false \|\| changes\.current !== before\) return;/.test(dash) && (dash.match(/changes\.current\+\+/g) ?? []).length === 3);

// ── migration 218: the terms, accepted on screen ──
const up8 = read('supabase/migrations/218_firm_terms.sql'), down8 = read('supabase/migrations/218_firm_terms_down.sql');
ok('every door of a firm asks for the terms: its functions and the opening of a society', ['_firm_user', '_firm_owner', '_firm_open_needs_terms'].every((f) => /_firm_terms_ok\(.*?raise exception 'firm_terms'/s.test(fn(up8, f))) && /before insert or update on public\.firm_active_society/.test(up8));
ok('218 down gives back 214 and 212', fn(down8, '_firm_user') === fn(up4, '_firm_user') && fn(down8, '_firm_owner') === fn(up2, '_firm_owner'));
ok('only the owner accepts, and the words are kept', /u\.role <> 'owner'/.test(fn(up8, 'firm_terms_accept')) && /t\.text_hi, t\.text_en/.test(fn(up8, 'firm_terms_accept')));
ok('its refusals have their sentences', ['terms_changed', 'firm_terms'].every((w) => LINKS.includes(`case '${w}'`)) && /access_off\|terms\)/.test(LINKS));
ok('the page asks for the terms before it reads any society', (() => { const h = read('src/pages/FirmHome.tsx'); return h.indexOf('await readTerms()') > 0 && h.indexOf('await readTerms()') < h.indexOf('await readOverview()'); })());

// ── migration 219: a firm applies, the platform admin approves ──
const up9 = read('supabase/migrations/219_firm_applications.sql'), down9 = read('supabase/migrations/219_firm_applications_down.sql');
const words9 = [...new Set([...sqlOnly(up9).matchAll(/'error', '(\w+)'/g)].map((m) => m[1]))].filter((w) => w !== 'bad_request');
ok(`every refusal of 219 has its own sentence (${words9.length})`, words9.length >= 8 && words9.every((w) => LINKS.includes(`case '${w}'`)), words9.filter((w) => !LINKS.includes(`case '${w}'`)).join());
const admin9 = [...up9.matchAll(/create or replace function public\.(admin_\w+)/g)].map((m) => m[1]);
ok('every admin function asks is_platform_admin() first', admin9.length === 5 && admin9.every((f) => /^\s*(declare [^\n]*\n)?begin\n\s*if not public\.is_platform_admin\(\)/.test(fn(up9, f))));
ok('the public form returns nothing about the email', !/auth\.users|_firm_bearer_email_ok|society_users/.test(fn(up9, 'firm_apply')));
ok('219 down gives back 214', ['firm_staff_invite_read', 'firm_staff_invite_accept'].every((f) => fn(down9, f) === fn(up4, f)));
ok('the trial rule leaves every other plan alone', /^\s*declare v_end timestamptz;\nbegin\n\s*if new\.plan is distinct from 'trial' then return new; end if;/.test(fn(up9, '_firm_pilot_trial')));
ok('the 60 days are those of the terms', /interval '60 days'/.test(fn(up9, '_firm_pilot_end')) && /60 दिन/.test(up8));

// ── migration 220: the admin is told of an application ──
const up10 = read('supabase/migrations/220_firm_application_mail.sql'), down10 = read('supabase/migrations/220_firm_application_mail_down.sql');
ok('220 changes one thing in claim_outbox: the template it lets through', fn(up10, 'claim_outbox').replace(/\s*--[^\n]*/g, '').replace(", 'firm_application')", ')') === fn(up4, 'claim_outbox').replace(/\s*--[^\n]*/g, ''));
ok('220 down gives back the claim_outbox of 214', fn(down10, 'claim_outbox') === fn(up4, 'claim_outbox'));
ok('a mail that fails does not lose the application, and the address comes from platform_admins', /exception when others then/.test(fn(up10, '_firm_application_mail')) && /from public\.platform_admins/.test(fn(up10, '_firm_application_mail')));
ok('the mail carries no phone and no email of the applicant', !/new\.(phone|email)/.test(fn(up10, '_firm_application_mail')));

// ── migration 221: 2FA is optional for a firm, and suggested ──
const up11 = read('supabase/migrations/221_firm_2fa_optional.sql'), down11 = read('supabase/migrations/221_firm_2fa_optional_down.sql');
const gates11 = ['_firm_session_society', 'firm_open_society', 'firm_my_societies', '_firm_user', '_firm_owner', '_firm_signed_in'];
ok('every firm gate asks the one session rule, and none asks for 2FA by itself', gates11.every((f) => fn(up11, f).includes('public._firm_session_ok(') && !/mfa_enabled|mfa_verified_sessions/.test(fn(up11, f))));
ok('a token whose 2FA state cannot be read owes a code', /\(is_firm and coalesce\(firm_mfa, true\)\)/.test(fn(up11, 'custom_access_token_hook')) && /pending := em is not null;/.test(fn(up11, 'custom_access_token_hook')));
ok('a cut-off also ends sessions without 2FA', /set mfa_reset_at = now\(\)/.test(fn(up11, '_firm_end_sessions')));
ok('221 down gives back 218 and 219', ['_firm_user', '_firm_owner', '_firm_signed_in'].every((f) => fn(down11, f) === fn(up8, f)) && fn(down11, 'firm_staff_invite_accept') === fn(up9, 'firm_staff_invite_accept'));
ok('a firm password: 8 characters, on the server and in the form', /< 8 then/.test(fn(up11, 'firm_staff_invite_accept')) && read('src/pages/FirmInvite.tsx').includes('minLength={8}') && LINKS.includes("case 'firm_password_short'"));
const two = read('src/components/firm/FirmTwoFactor.tsx');
ok('2FA is suggested with both links to Google Authenticator', two.includes('id=com.google.android.apps.authenticator2') && two.includes('/google-authenticator/id388497605') && /suggest2fa=\{!view\.mfaEnabled\}/.test(read('src/pages/FirmHome.tsx')));
ok('no firm text still says 2FA is required', [read('src/pages/FirmInvite.tsx'), read('src/pages/FirmHome.tsx'), read('supabase/functions/_shared/email-outbox.mjs'), read('src/content/help/index.ts'), read('src/content/help/en/part2.ts')].every((s) => !/2FA (ज़रूरी है|is required|लगाना होगा)|must set up 2FA/.test(s)));

// ── a firm is not offered a delete ──
const css = read('src/index.css');
ok('trash buttons are hidden from a firm, unsaved form lines are not', /\[data-firm\] button:has\(\.lucide-trash2[^{]*:not\(\[data-unsaved-row\]\)/.test(css) && /\[data-firm\] button\[data-delete\]/.test(css) && /toggleAttribute\('data-firm', isFirm\)/.test(read('src/components/firm/FirmGuard.tsx')));
const { Trash2 } = await import('lucide-react'); const { renderToStaticMarkup } = await import('react-dom/server'); const { createElement } = await import('react');
ok('the icon still carries the class the rule looks for', /lucide-trash-?2/.test(renderToStaticMarkup(createElement(Trash2))));
const formFiles = ['pages/PurchaseManagement.tsx', 'pages/SaleManagement.tsx', 'pages/consumer/PurchaseOrders.tsx', 'pages/consumer/RetailCounter.tsx', 'pages/marketing/AgencyOps.tsx', 'pages/Members.tsx'];
ok('lines of an unsaved sale, purchase, order, cart, bill and nominee list can be removed', formFiles.every((f) => read('src/' + f).includes('data-unsaved-row')));

// A later migration may not quietly undo the two things that keep firms out.
for (const f of readdirSync(dir).filter((x) => /^\d{3}_/.test(x) && Number(x.slice(0, 3)) > 211 && !x.includes('_down')).sort()) {
  const sql = read(`supabase/migrations/${f}`).replace(/--.*$/gm, '');
  for (const m of sql.matchAll(/create table (?:if not exists )?public\.(\w+)\s*\((.*?)\n\);/gs)) if (/\bsociety_id\b/.test(m[2])) ok(`${f}: ${m[1]} has the firm delete guard`, sql.includes(`_firm_guard_table('${m[1]}')`));
  for (const h of ['get_current_society_id', 'current_user_society_ids', 'custom_access_token_hook']) if (new RegExp(`function public\\.${h}\\b`).test(sql)) ok(`${f}: ${h} keeps the firm gate`, /_firm_(open|session)_society/.test(fn(sql, h)));
}
console.log(`\nfirm-workspace: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
