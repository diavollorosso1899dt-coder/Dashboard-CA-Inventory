import {
  buildTransferredKeyIndex,
  isReadyAssetTransferred,
  type TransferQueueDocLike,
} from './transfer-queue-filter.ts';
import { isRoDistributionFinalized } from './ro-visibility.ts';

/**
 * Item Ready Stock yang sudah ditandai terpenuhi tetapi belum pernah punya
 * dokumen distribusi (Surat Jalan/transfer) bisa dikembalikan ke antrean.
 *
 * Aksi ini hanya mereset kuantitas terpenuhi pada item tersebut, bukan
 * mengubah alokasi gudang atau item lain dalam RO.
 */

export interface ReopenItemLike {
  id?: string | null;
  item_name?: string | null;
  stock_source?: string | null;
  quantity_ordered?: number | null;
  quantity_fulfilled?: number | null;
  notes?: string | null;
}

export interface ReopenRoLike {
  id?: string | null;
  ro_number?: string | null;
  branch_name?: string | null;
  region?: string | null;
  status?: string | null;
  current_stage?: string | null;
  request_date?: string | null;
  target_delivery_date?: string | null;
  items?: ReopenItemLike[] | null;
}

const CANCELLED_STAGES = new Set(['DIBATALKAN', 'REJECTED', 'CANCELLED']);

/**
 * Aksi mengembalikan item ke antrean hanya untuk Super User, karena menyentuh
 * kuantitas pemenuhan yang dipakai laporan SLA/PR.
 */
export function canManageDistributionItems(role?: string | null): boolean {
  return role === 'Super User' || role === 'super_user';
}

export function canReopenDistributionItems(role?: string | null): boolean {
  return canManageDistributionItems(role);
}

/** Syarat bentuk data: Ready Stock, terpenuhi penuh, RO tidak batal. */
export function isReopenableItemShape(ro: ReopenRoLike, item: ReopenItemLike): boolean {
  if (!ro || !item) return false;

  const stage = ro.current_stage || ro.status;
  if (CANCELLED_STAGES.has(String(stage)) || CANCELLED_STAGES.has(String(ro.status))) {
    return false;
  }
  if (item.stock_source !== 'GUDANG_SCGA') return false;

  // Hanya RO yang sudah final yang perlu dikembalikan; RO yang masih berjalan
  // sudah otomatis tampil di antrean distribusi.
  if (!isRoDistributionFinalized({ status: ro.status, current_stage: ro.current_stage })) {
    return false;
  }

  const ordered = Math.max(1, Number(item.quantity_ordered) || 1);
  const fulfilled = Math.max(0, Number(item.quantity_fulfilled) || 0);
  return fulfilled >= ordered;
}

/**
 * Bentuk baris antrean yang sama dengan yang dibuat `TransferAssetView`, supaya
 * pencocokan transfer memakai aturan yang identik.
 */
export function buildReopenQueueAsset(ro: ReopenRoLike, item: ReopenItemLike) {
  return {
    id: `ro-${ro.id || ro.ro_number || ''}-${item.id || encodeURIComponent(item.item_name || '')}`,
    external_id: ro.ro_number || null,
    branch_name: ro.branch_name || null,
    item_name: item.item_name || null,
    notes: item.notes || null,
    request_date: ro.request_date || null,
    target_delivery_date: ro.target_delivery_date || null,
  };
}

export function hasDistributionTransferForItem(
  ro: ReopenRoLike,
  item: ReopenItemLike,
  transfers: TransferQueueDocLike[] = []
): boolean {
  const index = buildTransferredKeyIndex(transfers);
  return isReadyAssetTransferred(buildReopenQueueAsset(ro, item), index);
}

/** Item boleh dikembalikan hanya bila belum punya transfer/Surat Jalan. */
export function canReopenDistributionItem(
  ro: ReopenRoLike,
  item: ReopenItemLike,
  transfers: TransferQueueDocLike[] = []
): boolean {
  return isReopenableItemShape(ro, item) && !hasDistributionTransferForItem(ro, item, transfers);
}

/**
 * Salinan item dengan kuantitas terpenuhi direset. Field lain dipertahankan.
 */
export function resetReopenItemFulfillment<T extends ReopenItemLike>(item: T): T {
  return {
    ...item,
    quantity_fulfilled: 0,
    received_qty: 0,
    received_from: [],
  } as T;
}