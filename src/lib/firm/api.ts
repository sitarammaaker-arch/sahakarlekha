/**
 * Firm Workspace (migration 211): the calls the firm screens make. Every answer comes from a checked server function;
 * nothing here decides access. supabase-js RESOLVES a failed RPC as { data: null, error }, so `error` is read every time.
 */
import { getSupabase } from '@/lib/supabaseLazy';
import { firmClaims, isMfaPending } from '@/lib/auth/mfaPending';

export interface FirmStatus {
  name: string; email: string; role: 'owner' | 'staff'; firmName: string;
  mfaEnabled: boolean; mfaPending: boolean; signInAgain?: boolean; active: boolean; accessOn: boolean;
  open: { societyId: string; role: 'accountant' | 'auditor' | 'viewer'; societyName: string; setup?: boolean } | null;
}

/** null = this login is not a firm user; 'unreachable' = the question was not answered. */
export async function readFirmStatus(again = true): Promise<FirmStatus | null | 'unreachable'> {
  try {
    const { data, error } = await (await getSupabase()).rpc('firm_my_status');
    if (error) return 'unreachable';
    const s = data as FirmStatus | null;
    // 221: no 2FA on this login, but its token is older than that. A new token owes nothing.
    if (s && !s.mfaEnabled && s.mfaPending && again) { const t = await renewToken(); return t && !isMfaPending(t) ? readFirmStatus(false) : 'unreachable'; }
    return s;
  } catch { return 'unreachable'; }
}

/** New token for this session, so the hook reads its 2FA / open society again. */
async function renewToken(): Promise<string | null> {
  const { data, error } = await (await getSupabase()).auth.refreshSession();
  return error ? null : data.session?.access_token ?? null;
}

export type CodeResult = 'ok' | 'bad-code' | 'sign-in-again' | 'unreachable';
async function codeCall(fn: 'firm_mfa_enroll' | 'firm_mfa_verify' | 'firm_mfa_verify_recovery' | 'firm_mfa_disable', args: Record<string, string>): Promise<CodeResult> {
  try {
    const { data, error } = await (await getSupabase()).rpc(fn, args);
    if (error) return error.message.includes('firm_sign_in_again') ? 'sign-in-again' : 'unreachable';   // 214: after a 2FA reset
    if (data !== true) return 'bad-code';
    const token = await renewToken();
    return token && !isMfaPending(token) ? 'ok' : 'unreachable';
  } catch { return 'unreachable'; }
}
export const enrollFirmMfa = (secret: string, code: string): Promise<CodeResult> => codeCall('firm_mfa_enroll', { p_secret: secret, p_code: code });
export const verifyFirmMfa = (code: string): Promise<CodeResult> => codeCall('firm_mfa_verify', { p_code: code });
export const verifyFirmRecovery = (code: string): Promise<CodeResult> => codeCall('firm_mfa_verify_recovery', { p_code: code });

/** 221: turn one's own 2FA off, with a working code. */
export const disableFirmMfa = (code: string): Promise<CodeResult> => codeCall('firm_mfa_disable', { p_code: code });

export async function newFirmRecoveryCodes(code: string): Promise<string[] | null> {
  try {
    const { data, error } = await (await getSupabase()).rpc('firm_mfa_gen_recovery', { p_code: code });
    return error || !Array.isArray(data) ? null : (data as string[]);
  } catch { return null; }
}

/** Open one society: the server records it for this session, then the token is renewed with that society's role.
 *  'ok' only when the new token really names it. */
export async function openFirmSociety(societyId: string): Promise<{ ok: true; role: string; setup: boolean } | { ok: false; reason: 'no-access' | 'unreachable' }> {
  try {
    const { data, error } = await (await getSupabase()).rpc('firm_open_society', { p_society_id: societyId });
    if (error) return { ok: false, reason: /firm_(no_access|access_off|not_signed_in)/.test(error.message) ? 'no-access' : 'unreachable' };
    if (firmClaims(await renewToken()).societyId !== societyId) return { ok: false, reason: 'unreachable' };
    const d = data as { role: string; setup?: boolean };
    return { ok: true, role: d.role, setup: d.setup === true };
  } catch { return { ok: false, reason: 'unreachable' }; }
}
