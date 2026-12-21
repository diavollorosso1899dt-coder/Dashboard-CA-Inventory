import { isRoDistributionFinalized } from './ro-visibility.ts';
import type { ReopenItemLike, ReopenRoLike } from './reopen-item.ts';

/**
 * Aksi untuk item yang tertahan pada RO final: masih ON_PROSES / PR_VENDOR
 * (belum terpenuhi) padahal dokumen RO sudah dianggap selesai.
 *
 * Dua pilihan:
 * - CANCEL   : item tidak jadi diminta, ditandai CANCELLED.
 * - ALLOCATE : item diambil dari stok gudang, dimasukkan ke antrean distribusi.
 */

export type DistributionItemAction =
  | 'CANCEL'
  | 'ALLOCATE'
  | 'COMPLETE_REMAINDER'
  | 'CANCEL_REMAINDER';

const CANCELLED_STAGES = new Set(['DIBATALKAN', 'REJECTED', 'CANCELLED']);
const STUCK_SOURCES = new Set(['ON_PROSES', 'PR_VENDOR']);

export function isStuckDistributionItem(ro: ReopenRoLike, item: ReopenItemLike): boolean {
  if (!ro || !item) return false;

  const stage = ro.current_stage || ro.status;
  if (CANCELLED_STAGES.has(String(stage)) || CANCELLED_STAGES.has(String(ro.status))) {
    return false;
  }
  if (!isRoDistributionFinalized({ status: ro.status, current_stage: ro.current_stage })) {
    return false;
  }
  if (!STUCK_SOURCES.has(String(item.stock_source))) return false;

  const ordered = Math.max(1, Number(item.quantity_ordered) || 1);
  const fulfilled = Math.max(0, Number(item.quantity_fulfilled) || 0);
  return fulfilled < ordered;
}

/**
 * Item Ready Stock yang sudah diterima sebagian (0 < terpenuhi < dipesan) pada
 * RO final. Sisa qty perlu diselesaikan atau dibatalkan agar RO bisa ditutup.
 */
export function isPartialReadyDistributionItem(
  ro: ReopenRoLike,
  item: ReopenItemLike
): boolean {
  if (!ro || !item) return false;

  const stage = ro.current_stage || ro.status;
  if (CANCELLED_STAGES.has(String(stage)) || CANCELLED_STAGES.has(String(ro.status))) {
    return false;
  }
  if (!isRoDistributionFinalized({ status: ro.status, current_stage: ro.current_stage })) {
    return false;
  }
  if (item.stock_source !== 'GUDANG_SCGA') return false;

  const ordered = Math.max(1, Number(item.quantity_ordered) || 1);
  const fulfilled = Math.max(0, Number(item.quantity_fulfilled) || 0);
  return fulfilled > 0 && fulfilled < ordered;
}

export function isItemActionEligible(
  ro: ReopenRoLike,
  item: ReopenItemLike,
  action: DistributionItemAction
): boolean {
  if (action === 'COMPLETE_REMAINDER' || action === 'CANCEL_REMAINDER') {
    return isPartialReadyDistributionItem(ro, item);
  }
  return isStuckDistributionItem(ro, item);
}

export function normalizeItemActionNote(
  action: DistributionItemAction,
  note?: string | null
): { ok: true; note: string } | { ok: false; error: string } {
  const cleaned = String(note || '').trim();
  if (cleaned.length > 500) {
    return { ok: false, error: 'Catatan maksimal 500 karakter.' };
  }
  if ((action === 'CANCEL' || action === 'CANCEL_REMAINDER') && cleaned.length < 3) {
    return {
      ok: false,
      error:
        action === 'CANCEL_REMAINDER'
          ? 'Catatan pembatalan sisa wajib diisi (minimal 3 karakter).'
          : 'Catatan pembatalan wajib diisi (minimal 3 karakter).',
    };
  }
  return { ok: true, note: cleaned };
}

export interface ApplyItemActionOptions {
  actorName: string;
  at?: string;
}

/** Salinan item setelah aksi diterapkan; field lain dipertahankan. */
export function applyDistributionItemAction<T extends ReopenItemLike>(
  item: T,
  action: DistributionItemAction,
  note: string,
  options: ApplyItemActionOptions
): T {
  const at = options.at || new Date().toISOString();
  const ordered = Math.max(1, Number(item.quantity_ordered) || 1);
  const fulfilled = Math.max(0, Number(item.quantity_fulfilled) || 0);

  if (action === 'COMPLETE_REMAINDER') {
    return {
      ...item,
      quantity_fulfilled: ordered,
      received_qty: ordered,
      delivery_stage: 'RECEIVED',
      completed_by: options.actorName,
      completed_at: at,
      notes: [item.notes, note ? `Sisa diselesaikan: ${note}` : null]
        .filter(Boolean)
        .join(' • '),
    } as T;
  }

  if (action === 'CANCEL_REMAINDER') {
    const remaining = Math.max(0, ordered - fulfilled);
    return {
      ...item,
      // Pesanan disesuaikan dengan qty yang benar-benar diterima; sisa dicatat
      // sebagai dibatalkan agar RO bisa ditutup tanpa kehilangan riwayat.
      quantity_ordered: fulfilled,
      received_qty: fulfilled,
      delivery_stage: fulfilled > 0 ? 'RECEIVED' : 'CANCELLED',
      cancelled_remainder_qty: remaining,
      cancel_reason: note,
      cancelled_by: options.actorName,
      cancelled_at: at,
      notes: [item.notes, `Sisa ${remaining} dibatalkan: ${note}`]
        .filter(Boolean)
        .join(' • '),
    } as T;
  }

  if (action === 'CANCEL') {
    return {
      ...item,
      stock_source: 'CANCELLED',
      notes: [item.notes, note ? `Dibatalkan: ${note}` : null]
        .filter(Boolean)
        .join(' • '),
      cancel_reason: note,
      cancelled_by: options.actorName,
      cancelled_at: at,
    } as T;
  }

  // Alokasi dari stok: item masuk antrean sebagai Ready Stock dan belum
  // terpenuhi sampai Surat Jalan dikonfirmasi diterima outlet.
  return {
    ...item,
    stock_source: 'GUDANG_SCGA',
    quantity_fulfilled: 0,
    received_qty: 0,
    received_from: [],
    allocated_from_procurement: true,
    allocated_by: options.actorName,
    allocated_at: at,
    notes: [item.notes, note ? `Alokasi stok: ${note}` : null]
      .filter(Boolean)
      .join(' • '),
  } as T;
}