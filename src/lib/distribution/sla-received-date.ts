export interface SlaTransferLike {
  transfer?: {
    status?: string | null;
    received_date?: string | null;
    transfer_date?: string | null;
  } | null;
  item?: unknown;
}

export type SlaTransferMatch = SlaTransferLike | null | undefined;

const RECEIVED_STATUSES = new Set(['RECEIVED', 'COMPLETED', 'DELIVERED']);

export function isTransferReceived(matched: SlaTransferMatch): boolean {
  const status = String(matched?.transfer?.status || '').toUpperCase();
  return RECEIVED_STATUSES.has(status);
}

/**
 * Tanggal diterima outlet hanya berasal dari dokumen transfer yang benar-benar
 * diterima. `arrival_datetime` RO adalah kedatangan barang di gudang/checklist,
 * bukan serah terima ke outlet.
 */
export function resolveOutletReceivedDate(matched: SlaTransferMatch): string | null {
  if (!isTransferReceived(matched)) return null;
  return matched?.transfer?.received_date || matched?.transfer?.transfer_date || null;
}