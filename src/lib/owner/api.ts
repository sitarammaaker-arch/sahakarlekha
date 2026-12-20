/** The owner's pages: the four calls of migration 222. Every one is checked on the server (is_platform_admin). */
import { dbRowAs } from '@/lib/dbRow';
import { getSupabase } from '@/lib/supabaseLazy';
import type { CallReason, CallResult, OwnerBoard } from './board';

type Answer<T> = ({ ok: true } & T) | { ok: false; error: string };
async function ask<T>(fn: string, args: Record<string, unknown> = {}): Promise<Answer<T>> {
  try {
    const { data, error } = await (await getSupabase()).rpc(fn as never, args as never);
    if (error) return { ok: false, error: /admin_owner_|PGRST202/.test(`${error.message} ${error.code}`) ? 'not_ready' : /not_platform_admin/.test(error.message) ? 'not_admin' : 'unreachable' };
    return (data as Answer<T> | null) ?? { ok: false, error: 'unreachable' };
  } catch { return { ok: false, error: 'unreachable' }; }
}
export interface OwnerCounts { firms: number; invoices: number; feedback: number }
export const readOwnerBoard = () => ask<OwnerBoard>('admin_owner_board');
export const readOwnerCounts = () => ask<OwnerCounts>('admin_owner_counts');
export const markDemo = (societyId: string, on: boolean) => ask<object>('admin_owner_demo', { p_society_id: societyId, p_on: on });
export const noteCall = (societyId: string, reason: CallReason, result: CallResult, note: string) =>
  ask<{ nextOn: string }>('admin_owner_called', { p_society_id: societyId, p_reason: reason, p_result: result, p_note: note });

export interface Health { level: 'ok' | 'warn' | 'alert'; backup_stale_24h?: number | null; integrity_errors_6h?: number | null }
/** The reading behind the alert mails (192). null = not read. */
export async function readHealth(): Promise<Health | null> {
  try { const { data, error } = await (await getSupabase()).rpc('admin_email_health'); return error ? null : dbRowAs<Health | null>(data); } catch { return null; }
}
export const ownerErrorText = (e: string, L: (hi: string, en: string) => string): string =>
  e === 'not_ready' ? L('यह पन्ना अभी database में चालू नहीं है (migration 222)।', 'This page is not switched on in the database yet (migration 222).')
    : e === 'not_admin' ? L('यह पन्ना सिर्फ़ platform का मालिक देख सकता है। Logout करके दोबारा login करें।', 'Only the platform owner can see this page. Log out and sign in again.')
      : e === 'owner_society_gone' ? L('यह समिति अब नहीं मिली। पन्ना ताज़ा करें।', 'This society was not found. Refresh the page.')
        : L('सर्वर से जवाब नहीं मिला। इंटरनेट देखकर दोबारा कोशिश करें।', 'The server did not answer. Check the internet and try again.');
