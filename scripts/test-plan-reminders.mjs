// Emails before a trial / free period / plan ends (migration 224): the template, and guards on the migration.
// The stages themselves run on a real Postgres in scripts/db-harness/tests/h-224-plan-reminders.mjs.
import { readFileSync } from 'node:fs';
import { renderRow } from '../supabase/functions/_shared/email-outbox.mjs';

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.error(`  ✗ ${m}`); } };
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const P = { name: 'Ram', society_name: 'Kisan <PACS>', plan: 'legacy', last_day: '2027-03-31', days_left: 60, pause_day: '2027-04-07' };
const r = (o = {}, locale = 'hi') => renderRow({ template_key: 'plan_reminder', locale, payload: { ...P, ...o } }, { appUrl: 'https://x.in/' });

const a = r();
ok(a.subject.includes('मुफ़्त अवधि 31/03/2027 तक') && a.text.includes('की मुफ़्त अवधि 31/03/2027 तक है (60 दिन बाकी)'), 'legacy: free period, date, days');
ok(a.html.includes('https://x.in/plan-billing') && a.text.includes('https://x.in/plan-billing'), 'the button opens Plan & Billing');
ok(a.html.includes('Kisan &lt;PACS&gt;') && !a.html.includes('<PACS>'), 'society name is escaped');
ok(/quotation \(PDF\)/.test(a.text) && /डेटा सुरक्षित/.test(a.text), 'says the quotation is there and the data is safe');
ok(r({ plan: 'trial', days_left: 2 }).text.includes('का मुफ़्त trial') && r({ plan: 'plus', days_left: 15 }).text.includes('renew करें'), 'trial and paid wording');
ok(r({ days_left: 0 }).text.includes('(आज)') && r({ days_left: 1 }, 'en').text.includes('1 day left'), 'last day, one day');
const e = r({ days_left: -1 });
ok(e.text.includes('पूरी हो गई। 07/04/2027 से नई एंट्री रुक जाएगी') && /New entries pause from 07\/04\/2027/.test(e.text), 'after the end: when entries pause');
ok(!/[ऀ-ॿ]/.test(r({}, 'en').text + r({ days_left: -5 }, 'en').subject), 'English only when asked');
for (const bad of [{ last_day: 'x' }, { pause_day: null }, { days_left: null }, { days_left: 'a' }]) {
  let threw = false; try { r(bad); } catch { threw = true; }
  ok(threw, `bad payload refused ${JSON.stringify(bad)}`);
}
ok(!/₹|Rs\./.test(a.text + e.text), 'no amount in the email');

const m = read('supabase/migrations/224_plan_reminders.sql'), down = read('supabase/migrations/224_plan_reminders_down.sql');
ok(/revoke execute on function public\.enqueue_plan_reminders\(date\) from public, anon, authenticated;/.test(m), 'server only');
ok(/u\.role in \('admin', 'secretary'\)/.test(m) && /v\.verified_at is not null/.test(m), 'only who may buy, only verified addresses');
ok(/r\.last_day \+ 7/.test(m) && /GRACE_DAYS = 7;/.test(read('src/lib/plans.ts')), 'grace days equal the app');
ok(/LEGACY_NOTICE_DAYS = 60;/.test(read('src/lib/plans.ts')) && /array\[60, 30, 15, 3\]/.test(m), 'legacy starts the day the notice in the app starts');
ok(/cron\.schedule\('plan-reminders-daily', '0 4 \* \* \*'/.test(m) && /cron\.unschedule\('plan-reminders-daily'\)/.test(down) && /drop function if exists public\.enqueue_plan_reminders\(date\)/.test(down), 'daily job; down removes both');

console.log(`plan-reminders: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
