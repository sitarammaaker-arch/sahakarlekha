/**
 * Firm Workspace phases 2 and 3 (migrations 212, 214): linking, removing, setting up a society, joining it, the firm's staff. Who may do what is decided
 * by the database; these calls only carry the answer. A refusal arrives as { ok: false, error: <word> }; a call that did
 * not get an answer is 'unreachable' and is never shown as done.
 */
import { getSupabase } from '@/lib/supabaseLazy';
import { tr } from '@/lib/uiLang';
import type { SocietySummary } from '@/lib/firm/overview';

export type LinkKind = 'write' | 'audit';
export interface ConsentText { version: string; hi: string; en: string }
export interface FirmPreview { firmName: string; firmKind: string; linked: boolean; wroteBefore: boolean; consent: Record<LinkKind, ConsentText> }
export interface SocietyFirmLink {
  id: string; firmName: string; firmKind: string; kind: LinkKind; status: 'active' | 'ended';
  approvedBy: string | null; approvedAt: string; consentVersion: string | null; endedBy: string | null; endedAt: string | null;
}
export interface SocietyFirms { accessOn: boolean; canChange: boolean; links: SocietyFirmLink[] }
export interface WaitingSociety { societyId: string; societyName: string; bearerName: string; bearerEmail: string; setupUntil: string; viewOnly: boolean; linkExpiresAt: string }
export interface FirmDeskData { code: string; waiting: WaitingSociety[] }
export interface SocietyInvite { societyName: string; registrationNo: string; firmName: string; firmKind: string; name: string; email: string; consent: ConsentText }

export interface StaffUser { id: string; name: string; email: string; active: boolean; mfa: boolean; societies: string[] }
export interface StaffInvite { id: string; name: string; email: string; expiresAt: string }
export interface StaffData { limit: number; used: number; staff: StaffUser[]; invites: StaffInvite[] }
export interface StaffInvitation { firmName: string; firmKind: string; name: string; email: string; owner?: boolean }

export type Answer<T> = ({ ok: true } & T) | { ok: false; error: string };

async function ask<T>(fn: string, args: Record<string, unknown> = {}): Promise<Answer<T>> {
  try {
    const { data, error } = await (await getSupabase()).rpc(fn, args);
    if (error) return { ok: false, error: /\b(firm_(?:not_admin|not_owner|not_signed_in|access_off|terms))\b/.exec(error.message)?.[1] ?? 'unreachable' };
    const d = data as ({ ok?: boolean; error?: string } & T) | null;
    if (d === null || d === undefined) return { ok: false, error: 'nothing' };
    return d.ok === false ? { ok: false, error: d.error ?? 'unreachable' } : { ...d, ok: true };
  } catch { return { ok: false, error: 'unreachable' }; }
}

export const lookUpFirm = (code: string) => ask<FirmPreview>('society_firm_lookup', { p_code: code });
export const linkFirm = (code: string, kind: LinkKind, version: string) => ask<{ firmName: string }>('society_firm_link', { p_code: code, p_kind: kind, p_consent_version: version });
export const removeFirm = (linkId: string) => ask<{ firmName: string }>('society_firm_remove', { p_link_id: linkId });
export const listSocietyFirms = () => ask<SocietyFirms>('society_firm_list');
export const readFirmDesk = () => ask<FirmDeskData>('firm_my_desk');
export const createSociety = (args: Record<string, unknown>) => ask<{ societyId: string; setupUntil: string }>('firm_create_society', args);
export const resendInvite = (societyId: string, email?: string, name?: string) =>
  ask<object>('firm_invite_resend', { p_society_id: societyId, p_bearer_email: email ?? null, p_bearer_name: name ?? null });
export const readInvite = (token: string) => ask<SocietyInvite>('society_invite_read', { p_token: token });
export const acceptInvite = (token: string, name: string, password: string, keepFirm: boolean, version: string) =>
  ask<{ email: string }>('society_invite_accept', { p_token: token, p_name: name, p_password: password, p_keep_firm: keepFirm, p_consent_version: keepFirm ? version : null });

// 214
export const readOverview = () => ask<{ societies: SocietySummary[] }>('firm_society_overview');
/** 216: the society's own "filed" mark, set without opening the society. */
export const markFiled = (societyId: string, itemId: string, on: boolean) => ask<{ already?: boolean }>('firm_mark_filed', { p_society_id: societyId, p_item_id: itemId, p_on: on });
// 219: a firm applies, the platform admin decides
export interface FirmApplication { id: string; at: string; firmName: string; kind: string; ownerName: string; email: string; phone: string; place: string; societies: number; status: 'new' | 'declined'; emailFree: boolean }
export interface FirmRow {
  id: string; name: string; kind: string; code: string; active: boolean; at: string; termsAt: string | null; staff: number; societies: number;
  owner: { name: string; email: string } | null; invited: { name: string; email: string; expiresAt: string } | null;
}
export interface FirmBoardData { switchOn: boolean; switchNote: string | null; applications: FirmApplication[]; firms: FirmRow[] }
export const applyForFirm = (f: { firm: string; kind: string; owner: string; email: string; phone: string; place: string; societies: number }) =>
  ask<object>('firm_apply', { p_firm_name: f.firm, p_kind: f.kind, p_owner_name: f.owner, p_email: f.email, p_phone: f.phone, p_place: f.place, p_societies: f.societies });
export const readFirmBoard = () => ask<FirmBoardData>('admin_firm_board');
export const decideFirm = (id: string, approve: boolean) => ask<object>('admin_firm_decide', { p_id: id, p_approve: approve });
export const resendFirmOwner = (firmId: string) => ask<object>('admin_firm_resend', { p_firm_id: firmId });
export const setFirmActive = (firmId: string, on: boolean) => ask<object>('admin_firm_set_active', { p_firm_id: firmId, p_on: on });
export const setFirmSwitch = (on: boolean, note: string) => ask<object>('admin_firm_switch', { p_on: on, p_note: note });

// 218: the terms a firm accepts at its first login
export interface FirmTermsData { accepted: boolean; version?: string; hi?: string; en?: string; by?: string | null; at?: string | null }
export const readTerms = () => ask<FirmTermsData>('firm_terms_read');
export const acceptTerms = (version: string) => ask<object>('firm_terms_accept', { p_version: version });

// 217: the month-closing checklist, and asking the society
export type MonthItem = 'bills' | 'cash' | 'review' | 'done';
export interface MonthView { month: string; pending: number; difference: number; banks: { name: string; ok: boolean }[]; marks: { item: MonthItem; by: string; at: string }[] }
export interface FirmRequest {
  id: string; body: string; askedBy: string; askedAt: string; status: 'open' | 'answered' | 'closed';
  answer: string | null; answeredBy: string | null; answeredAt: string | null; files?: number; firm?: string;
}
export const readMonth = (societyId: string, month: string) => ask<MonthView>('firm_month_view', { p_society_id: societyId, p_month: month });
export const tickMonth = (societyId: string, month: string, item: MonthItem, on: boolean) => ask<object>('firm_month_tick', { p_society_id: societyId, p_month: month, p_item: item, p_on: on });
export const listRequests = (societyId: string) => ask<{ requests: FirmRequest[] }>('firm_request_list', { p_society_id: societyId });
export const addRequest = (societyId: string, body: string) => ask<{ id: string }>('firm_request_add', { p_society_id: societyId, p_body: body });
export const closeRequest = (societyId: string, id: string) => ask<object>('firm_request_close', { p_society_id: societyId, p_id: id });
export const listSocietyRequests = () => ask<{ canAnswer: boolean; requests: FirmRequest[] }>('society_request_list');
export const answerRequest = (id: string, answer: string) => ask<object>('society_request_answer', { p_id: id, p_answer: answer });
/** The photos of an answer are ordinary bill copies kept under this "voucher" (migrations 207, 217). */
export const requestFilesKey = (id: string): string => `freq-${id}`;

export const listStaff = () => ask<StaffData>('firm_staff_list');
export const inviteStaff = (name: string, email: string) => ask<object>('firm_staff_invite', { p_name: name, p_email: email });
export const cancelStaffInvite = (id: string) => ask<object>('firm_staff_invite_cancel', { p_invite_id: id });
export const setStaffActive = (id: string, on: boolean) => ask<object>('firm_staff_set_active', { p_user_id: id, p_on: on });
export const setStaffAccess = (id: string, societyId: string, on: boolean) => ask<object>('firm_staff_set_access', { p_user_id: id, p_society_id: societyId, p_on: on });
export const resetStaff2fa = (id: string) => ask<object>('firm_staff_reset_2fa', { p_user_id: id });
export const readStaffInvite = (token: string) => ask<StaffInvitation>('firm_staff_invite_read', { p_token: token });
export const acceptStaffInvite = (token: string, name: string, password: string) =>
  ask<{ email: string }>('firm_staff_invite_accept', { p_token: token, p_name: name, p_password: password });

export const firmKindLabel = (k: string): string =>
  k === 'accountant' ? tr('बाहरी accountant', 'Outside accountant') : k === 'ca' ? tr('CA firm', 'CA firm') : k === 'advocate' ? tr('Advocate', 'Advocate') : 'Firm';
export const linkKindLabel = (k: LinkKind): string =>
  k === 'write' ? tr('लेखन: एंट्री, सुधार और रिपोर्ट', 'Writing: entries, corrections and reports') : tr('ऑडिट: देखना, रिपोर्ट और आपत्ति', 'Audit: view, reports and objections');

/** After any invitation (migration 215 sends it at once; the 5-minute run is the fallback). */
export const mailSoonText = (): string =>
  tr('ईमेल आम तौर पर एक-दो मिनट में पहुँचता है। 10 मिनट में न मिले तो Spam भी देखें।', 'The mail usually arrives in a minute or two. If it is not there in 10 minutes, check Spam too.');

/** Every error word of migrations 212 to 219, in the reader's language. */
export function linkErrorText(error: string): string {
  switch (error) {
    case 'code_not_found': return tr('इस code की कोई firm नहीं मिली। Firm से code दोबारा पूछें।', 'No firm has this code. Please check it with the firm.');
    case 'too_many_tries': return tr('कई बार गलत code डाला गया। एक घंटे बाद कोशिश करें।', 'Too many wrong codes. Please try again in an hour.');
    case 'already_linked': return tr('यह firm पहले से जुड़ी है। काम का प्रकार बदलने के लिए पहले उसे हटाएँ।', 'This firm is already linked. Remove it first to change its type of work.');
    case 'consent_outdated': return tr('सहमति के शब्द बदल गए हैं। पेज दोबारा खोलकर नए शब्द पढ़ें।', 'The consent wording has changed. Open this page again and read the new text.');
    case 'not_linked': return tr('यह firm अब जुड़ी नहीं है।', 'This firm is no longer linked.');
    case 'not_available': return tr('इस समिति में firm जोड़ना अभी चालू नहीं है। सहकार लेखा support से बात करें।', 'Linking a firm is not available for this society yet. Please contact SahakarLekha support.');
    case 'access_off': case 'firm_access_off': return tr('Firm की सुविधा अभी रोकी गई है। थोड़ी देर बाद देखें।', 'Firm access is paused for now. Please check later.');
    case 'firm_not_admin': return tr('यह काम सिर्फ़ समिति का Admin कर सकता है।', 'Only the society Admin can do this.');
    case 'firm_not_owner': case 'firm_not_signed_in': return tr('यह काम सिर्फ़ firm का मालिक 2FA के बाद कर सकता है।', 'Only the firm owner can do this, after 2FA.');
    case 'too_many_waiting': return tr('5 समितियाँ पहले से पदाधिकारी का इंतज़ार कर रही हैं। उनमें से किसी के जुड़ने के बाद नई बनाएँ।', 'Five societies are already waiting for their office-bearer. Create another after one of them joins.');
    case 'bearer_email': return tr('इस ईमेल पर न्योता नहीं भेजा जा सकता। पदाधिकारी का ऐसा ईमेल दें जिससे सहकार लेखा पर कोई login न हो।', 'This email cannot be invited. Use an address of the office-bearer that has no SahakarLekha login.');
    case 'registration_exists': return tr('यह पंजीकरण संख्या पहले से दर्ज है। समिति सहकार लेखा पर पहले से हो तो उसके Admin को अपना code दें।', 'This registration number already exists. If the society is already here, give your code to its Admin.');
    case 'bad_names': return tr('नाम और पंजीकरण संख्या ठीक से भरें। नाम में link या < > न लिखें।', 'Please fill the names and registration number properly, without links or < >.');
    case 'too_many_sends': return tr('एक दिन में 3 बार से ज़्यादा न्योता नहीं भेजा जा सकता। कल कोशिश करें।', 'An invitation can be sent 3 times a day. Please try tomorrow.');
    case 'not_waiting': return tr('यह समिति अब न्योते का इंतज़ार नहीं कर रही।', 'This society is no longer waiting for an invitation.');
    case 'staff_exists': return tr('यह ईमेल आपकी firm में पहले से है। बंद हो तो नीचे की सूची से चालू करें।', 'This email is already in your firm. If it is switched off, switch it on in the list below.');
    case 'staff_email': return tr('इस ईमेल पर staff का login नहीं बन सकता। ऐसा सही ईमेल दें जिससे सहकार लेखा पर कोई login न हो।', 'A staff login cannot be made for this email. Give a valid email that has no login on SahakarLekha.');
    case 'staff_name': return tr('नाम ठीक से भरें, कम से कम 2 अक्षर। नाम में link या < > न लिखें।', 'Please fill the name properly: at least 2 letters, without links or < >.');
    case 'staff_limit': return tr('Staff की सीमा पूरी है। किसी को बंद करें या कोई रुका न्योता वापस लें।', 'The staff limit is reached. Switch someone off or withdraw a waiting invitation.');
    case 'staff_gone': return tr('यह staff या न्योता अब सूची में नहीं है। सूची दोबारा देखें।', 'This person or invitation is no longer in the list. Please check the list again.');
    case 'society_gone': return tr('यह समिति अब आपकी firm से जुड़ी नहीं है।', 'This society is no longer linked to your firm.');
    case 'mark_not_writer': return tr('निशान वही firm लगा सकती है जो इस समिति के खाते लिखती है।', 'Only a firm that writes this society\'s books can mark a date.');
    case 'mark_not_yours': return tr('आप सिर्फ़ अपना, आज लगाया निशान हटा सकते हैं। बाकी समिति का Admin अनुपालन कैलेंडर से हटा सकता है।', 'You can take back only a mark you made today. The society Admin can remove others in the compliance calendar.');
    case 'fy_locked': return tr('इस समिति का वित्तीय वर्ष audit के लिए बंद है, इसलिए निशान नहीं बदला जा सकता।', 'This society\'s financial year is locked for audit, so the mark cannot be changed.');
    case 'apply_names': return tr('नाम और शहर ठीक से भरें। Link या < > न लिखें।', 'Please fill the names and the city properly, without links or < >.');
    case 'apply_email': return tr('ईमेल ठीक से भरें।', 'Please enter a valid email.');
    case 'apply_phone': return tr('10 अंकों का मोबाइल नंबर भरें।', 'Please enter a 10-digit mobile number.');
    case 'apply_busy': return tr('अभी बहुत आवेदन आ रहे हैं। एक घंटे बाद कोशिश करें।', 'Too many applications right now. Please try again in an hour.');
    case 'apply_gone': return tr('यह काम पहले हो चुका है। सूची दोबारा देखें।', 'This has already been done. Please check the list again.');
    case 'switch_note': return tr('कारण लिखें, कम से कम 3 अक्षर।', 'Write a reason, at least 3 letters.');
    case 'terms_changed': return tr('शर्तें बदल गई हैं। पेज दोबारा खोलकर नई शर्तें पढ़ें।', 'The terms have changed. Open the page again and read the new ones.');
    case 'firm_terms': return tr('पहले firm का मालिक शर्तें मंज़ूर करे। पेज दोबारा खोलें।', 'The firm owner must accept the terms first. Open the page again.');
    case 'month_not_ready': return tr('पहले ऊपर के तीनों काम पर निशान लगाएँ।', 'Tick the three points above first.');
    case 'request_text': return tr('3 से 500 अक्षर में लिखें। Link या < > न लिखें।', 'Write 3 to 500 letters, without links or < >.');
    case 'request_nobody': return tr('इस समिति में अभी कोई पदाधिकारी नहीं जुड़ा है, इसलिए जवाब देने वाला कोई नहीं है।', 'No office-bearer has joined this society yet, so nobody could answer.');
    case 'request_limit': return tr('30 सवाल पहले से खुले हैं। पहले उनमें से कुछ निपटाएँ।', '30 questions are already open. Please settle some of them first.');
    case 'request_gone': return tr('यह सवाल अब खुला नहीं है। सूची दोबारा देखें।', 'This question is no longer open. Please check the list again.');
    case 'request_not_yours': return tr('जवाब सिर्फ़ समिति का वह user दे सकता है जिसे एंट्री की अनुमति है।', 'Only a user of the society who may make entries can answer.');
    case 'answer_empty': return tr('जवाब लिखें या फ़ोटो जोड़ें।', 'Write an answer or add a photo.');
    case 'answer_long': return tr('जवाब 1000 अक्षर से छोटा रखें।', 'Keep the answer under 1000 letters.');
    case 'nothing': case 'bad_link': return tr('यह link अब काम का नहीं है। 7 दिन पूरे हो गए, नया न्योता भेजा गया, या इसे इस्तेमाल कर लिया गया है। Firm से नया न्योता मँगाएँ, या login करें।', 'This link no longer works. Seven days have passed, a newer invitation was sent, or it was already used. Ask the firm for a new one, or sign in.');
    case 'firm_password_short': return tr('पासवर्ड कम से कम 8 अक्षर का रखें।', 'The password must have at least 8 characters.');
    case 'password_short': return tr('पासवर्ड कम से कम 6 अक्षर का रखें।', 'The password must have at least 6 characters.');
    case 'choose_firm': return tr('चुनें कि firm को रखना है या नहीं।', 'Choose whether to keep the firm.');
    case 'firm_session': return tr('इस browser में firm का login खुला है। न्योता सिर्फ़ पदाधिकारी स्वीकार कर सकता है। पहले logout करें।', 'A firm is signed in on this browser. Only the office-bearer can accept the invitation. Please sign out first.');
    default: return tr('काम पूरा नहीं हुआ। इंटरनेट देखकर दोबारा कोशिश करें।', 'This could not be completed. Check the internet and try again.');
  }
}
