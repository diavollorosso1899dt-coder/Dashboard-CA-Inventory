export interface DeliveryFinalizeItemLike {
  item_name?: string | null;
  stock_source?: string | null;
  quantity_ordered?: number | null;
  quantity_fulfilled?: number | null;
  received_qty?: number | null;
}

/** Tahap yang menandakan barang sudah sampai / selesai di outlet. */
export const FINAL_DELIVERY_STAGES = new Set([
  'ASET_SAMPAI',
  'CHECKLIST',
  'UPDATE_SLA',
  'SELESAI',
]);

/**
 * Item aktif yang belum diterima penuh. Item CANCELLED tidak dihitung karena
 * memang tidak akan dikirim.
 */
export function getPendingDeliveryItems(
  items: DeliveryFinalizeItemLike[] = []
): DeliveryFinalizeItemLike[] {
  return (items || []).filter((item) => {
    if (!item || item.stock_source === 'CANCELLED') return false;
    const ordered = Math.max(1, Number(item.quantity_ordered) || 1);
    const fulfilled = Math.max(
      Number(item.quantity_fulfilled) || 0,
      Number(item.received_qty) || 0
    );
    return fulfilled < ordered;
  });
}

/**
 * RO hanya boleh masuk tahap final (ASET_SAMPAI ke atas / COMPLETED) bila
 * seluruh item aktif sudah diterima penuh atau dibatalkan.
 */
export function validateDeliveryFinalization(
  items: DeliveryFinalizeItemLike[] = []
): { ok: true } | { ok: false; error: string; pendingItemNames: string[] } {
  const pending = getPendingDeliveryItems(items);
  if (pending.length === 0) return { ok: true };

  const names = pending
    .map((item) => String(item.item_name || 'Item tanpa nama').trim())
    .filter(Boolean);
  const shown = names.slice(0, 3).join(', ');
  const suffix = names.length > 3 ? ` +${names.length - 3} item lain` : '';

  return {
    ok: false,
    error: `RO belum bisa dianggap selesai. Masih ada ${pending.length} item yang belum diterima penuh atau dibatalkan: ${shown}${suffix}.`,
    pendingItemNames: names,
  };
}