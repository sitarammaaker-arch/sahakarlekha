/** The photos of an answer (migration 217): ordinary bill copies (207) kept under "voucherId" = freq-<request id>. */
import { supabase } from '@/lib/supabase';
import type { VoucherAttachment } from '@/types';
import { requestFilesKey } from './links';

/** Fired after an answer, so the line at the top of the app counts again. */
export const FIRM_REQUESTS_CHANGED = 'sl:firm-requests';

/** null = could not be read (never shown as "no files"). */
export async function listRequestFiles(ids: string[]): Promise<VoucherAttachment[] | null> {
  if (ids.length === 0) return [];
  const { data, error } = await supabase.from('voucher_attachments').select('*').in('voucherId', ids.map(requestFilesKey)).eq('isDeleted', false).order('uploadedAt');
  return error ? null : (data ?? []).map((r): VoucherAttachment => ({
    id: r.id, voucherId: r.voucherId, path: r.path, uploadedAt: r.uploadedAt, fileName: r.fileName ?? undefined, mimeType: r.mimeType ?? undefined,
    sizeBytes: r.sizeBytes ?? undefined, uploadedBy: r.uploadedBy ?? undefined,
  }));
}
