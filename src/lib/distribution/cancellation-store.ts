import { getAdminClient } from '@/lib/supabase/server';
import type { ActorInfo } from '@/lib/auth/actor';
import type {
  DistributionCancellation,
  NormalizedCancellationRequest,
} from './cancellations';

const TABLE = 'distribution_cancellations';
const HISTORY_LIMIT = 300;

function isMissingTableError(error: any): boolean {
  const code = String(error?.code || '');
  const message = String(error?.message || '');
  return code === '42P01' || /does not exist|Could not find the table/i.test(message);
}

/**
 * Riwayat pembatalan (aktif + yang sudah dipulihkan).
 *
 * Tabel bisa belum dibuat di environment lama; dalam kondisi itu halaman tetap
 * berjalan seolah tidak ada pembatalan, bukan error 500.
 */
export async function listDistributionCancellations(): Promise<DistributionCancellation[]> {
  const admin = getAdminClient();
  if (!admin) return [];

  try {
    const { data, error } = await admin
      .from(TABLE)
      .select('*')
      .order('cancelled_at', { ascending: false })
      .limit(HISTORY_LIMIT);

    if (error) {
      if (isMissingTableError(error)) {
        console.warn('[distribution-cancellations] Tabel belum ada. Jalankan supabase/distribution-cancellations.sql.');
        return [];
      }
      console.warn('[distribution-cancellations] Gagal membaca riwayat:', error.message);
      return [];
    }

    return (data || []) as DistributionCancellation[];
  } catch (err: any) {
    console.warn('[distribution-cancellations] Gagal membaca riwayat:', err?.message);
    return [];
  }
}

/**
 * Simpan pembatalan baru. Item yang sudah punya pembatalan aktif dilewati agar
 * aksi ganda (double click / dua tab) tetap idempoten.
 */
export async function createDistributionCancellations(
  input: NormalizedCancellationRequest,
  actor: ActorInfo
): Promise<{ data: DistributionCancellation[]; error?: string; migrationRequired?: boolean }> {
  const admin = getAdminClient();
  if (!admin) return { data: [], error: 'Supabase admin belum dikonfigurasi.' };

  const cancelledAt = new Date().toISOString();
  const rows = input.items.map((item) => ({
    ...item,
    reason_code: input.reason_code,
    reason_note: input.reason_note,
    cancelled_by: actor.name,
    cancelled_by_role: actor.role,
    cancelled_at: cancelledAt,
    restored_at: null,
  }));

  try {
    const keys = rows.map((row) => row.queue_key);
    const { data: existing, error: existingError } = await admin
      .from(TABLE)
      .select('queue_key')
      .in('queue_key', keys)
      .is('restored_at', null);

    if (existingError) {
      if (isMissingTableError(existingError)) {
        return {
          data: [],
          error: 'Tabel pembatalan distribusi belum dibuat di Supabase.',
          migrationRequired: true,
        };
      }
      return { data: [], error: existingError.message };
    }

    const activeKeys = new Set((existing || []).map((row: any) => row.queue_key));
    const toInsert = rows.filter((row) => !activeKeys.has(row.queue_key));
    if (toInsert.length === 0) {
      return { data: [] };
    }

    const { data, error } = await admin.from(TABLE).insert(toInsert).select();
    if (error) {
      if (isMissingTableError(error)) {
        return {
          data: [],
          error: 'Tabel pembatalan distribusi belum dibuat di Supabase.',
          migrationRequired: true,
        };
      }
      return { data: [], error: error.message };
    }

    return { data: (data || []) as DistributionCancellation[] };
  } catch (err: any) {
    return { data: [], error: err?.message || 'Gagal menyimpan pembatalan.' };
  }
}

export async function restoreDistributionCancellation(
  id: string,
  actor: ActorInfo
): Promise<{ data: DistributionCancellation | null; error?: string }> {
  const admin = getAdminClient();
  if (!admin) return { data: null, error: 'Supabase admin belum dikonfigurasi.' };

  try {
    const { data, error } = await admin
      .from(TABLE)
      .update({
        restored_at: new Date().toISOString(),
        restored_by: actor.name,
        restored_by_role: actor.role,
      })
      .eq('id', id)
      .is('restored_at', null)
      .select()
      .maybeSingle();

    if (error) return { data: null, error: error.message };
    if (!data) {
      return { data: null, error: 'Pembatalan tidak ditemukan atau sudah dipulihkan.' };
    }
    return { data: data as DistributionCancellation };
  } catch (err: any) {
    return { data: null, error: err?.message || 'Gagal memulihkan item.' };
  }
}