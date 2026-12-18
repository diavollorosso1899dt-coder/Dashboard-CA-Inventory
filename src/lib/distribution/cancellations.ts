export type DistributionCancellationSourceType = 'RO_ITEM' | 'ASSET';

export interface DistributionCancellation {
  id: string;
  queue_key: string;
  source_type: DistributionCancellationSourceType;
  ro_number?: string | null;
  item_name: string;
  branch_name?: string | null;
  region?: string | null;
  quantity?: number | null;
  reason_code?: string | null;
  reason_note: string;
  cancelled_by: string;
  cancelled_by_role?: string | null;
  cancelled_at: string;
  restored_by?: string | null;
  restored_by_role?: string | null;
  restored_at?: string | null;
}

export interface CancellationDraftInput {
  queue_key?: string | null;
  source_type?: string | null;
  asset_id?: string | null;
  ro_number?: string | null;
  item_name?: string | null;
  branch_name?: string | null;
  region?: string | null;
  quantity?: number | null;
}

export interface CancellationRequestInput {
  items?: CancellationDraftInput[] | null;
  reason_code?: string | null;
  reason_note?: string | null;
}

export const CANCELLATION_REASONS = [
  { code: 'SALAH_INPUT', label: 'Salah input / duplikat data' },
  { code: 'STOK_TIDAK_TERSEDIA', label: 'Stok tidak tersedia' },
  { code: 'BARANG_RUSAK', label: 'Barang rusak' },
  { code: 'OUTLET_TUTUP', label: 'Outlet tutup / belum siap' },
  { code: 'JADWAL_DITUNDA', label: 'Pengiriman ditunda' },
  { code: 'LAINNYA', label: 'Lainnya' },
] as const;

export type CancellationReasonCode = (typeof CANCELLATION_REASONS)[number]['code'];

const REASON_CODES = new Set<string>(CANCELLATION_REASONS.map((reason) => reason.code));

export function getCancellationReasonLabel(code?: string | null): string {
  return CANCELLATION_REASONS.find((reason) => reason.code === code)?.label || 'Lainnya';
}

export function normalizeCancellationName(name?: string | null): string {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function normalizeRoNumber(roNumber?: string | null): string {
  return String(roNumber || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
}

/** Kunci item antrean yang berasal dari item RO. */
export function buildRoItemQueueKey(
  roNumber?: string | null,
  itemName?: string | null
): string {
  const ro = normalizeRoNumber(roNumber);
  const item = normalizeCancellationName(itemName);
  if (!ro || !item) return '';
  return `ro:${ro}:${item}`;
}

/** Kunci aset yang berasal dari tabel Monitoring Aset. */
export function buildAssetQueueKey(assetId?: string | null): string {
  const id = String(assetId || '').trim();
  return id ? `asset:${id}` : '';
}

/**
 * Kunci pembatalan dari baris antrean.
 *
 * Baris RO memakai id sintetis `ro-<roId>-<itemId>` dan `external_id` berisi
 * nomor RO. Baris Monitoring memakai id aset asli.
 */
export function buildQueueAssetCancellationKey(asset: {
  id?: string | null;
  external_id?: string | null;
  item_name?: string | null;
}): string {
  const id = String(asset.id || '').trim();
  if (id.startsWith('ro-')) {
    return buildRoItemQueueKey(asset.external_id, asset.item_name);
  }
  return buildAssetQueueKey(id || asset.external_id);
}

export function buildActiveCancellationKeySet(
  cancellations: DistributionCancellation[] = []
): Set<string> {
  const keys = new Set<string>();
  for (const cancellation of cancellations) {
    if (!cancellation.restored_at && cancellation.queue_key) {
      keys.add(cancellation.queue_key);
    }
  }
  return keys;
}

export function isQueueAssetCancelled(
  asset: { id?: string | null; external_id?: string | null; item_name?: string | null },
  activeKeys: Set<string>
): boolean {
  const key = buildQueueAssetCancellationKey(asset);
  return Boolean(key && activeKeys.has(key));
}

export interface NormalizedCancellationRequest {
  items: Array<{
    queue_key: string;
    source_type: DistributionCancellationSourceType;
    ro_number: string | null;
    item_name: string;
    branch_name: string | null;
    region: string | null;
    quantity: number | null;
  }>;
  reason_code: CancellationReasonCode;
  reason_note: string;
}

/**
 * Validasi payload pembatalan. Alasan catatan wajib diisi karena menjadi
 * jejak audit mengapa barang tidak jadi dikirim.
 */
export function normalizeCancellationRequest(
  input: CancellationRequestInput
): { ok: true; value: NormalizedCancellationRequest } | { ok: false; error: string } {
  const rawItems = Array.isArray(input.items) ? input.items : [];
  if (rawItems.length === 0) {
    return { ok: false, error: 'Pilih minimal satu item yang akan dibatalkan.' };
  }
  if (rawItems.length > 200) {
    return { ok: false, error: 'Maksimal 200 item sekali pembatalan.' };
  }

  const reasonCode = String(input.reason_code || 'LAINNYA').toUpperCase();
  const normalizedReasonCode: CancellationReasonCode = REASON_CODES.has(reasonCode)
    ? (reasonCode as CancellationReasonCode)
    : 'LAINNYA';

  const reasonNote = String(input.reason_note || '').trim();
  if (reasonNote.length < 3) {
    return {
      ok: false,
      error: 'Catatan pembatalan wajib diisi (minimal 3 karakter).',
    };
  }
  if (reasonNote.length > 500) {
    return { ok: false, error: 'Catatan pembatalan maksimal 500 karakter.' };
  }

  const items: NormalizedCancellationRequest['items'] = [];
  const seen = new Set<string>();

  for (const raw of rawItems) {
    const itemName = String(raw?.item_name || '').trim();
    if (!itemName) {
      return { ok: false, error: 'Ada item tanpa nama. Muat ulang antrean lalu coba lagi.' };
    }

    const sourceType: DistributionCancellationSourceType =
      String(raw?.source_type || '').toUpperCase() === 'ASSET' ? 'ASSET' : 'RO_ITEM';

    const queueKey =
      String(raw?.queue_key || '').trim() ||
      (sourceType === 'ASSET'
        ? buildAssetQueueKey(raw?.asset_id || raw?.queue_key)
        : buildRoItemQueueKey(raw?.ro_number, itemName));

    if (!queueKey) {
      return { ok: false, error: `Kunci antrean untuk "${itemName}" tidak valid.` };
    }
    if (seen.has(queueKey)) continue;
    seen.add(queueKey);

    const quantityRaw = Number(raw?.quantity);
    items.push({
      queue_key: queueKey,
      source_type: sourceType,
      ro_number: raw?.ro_number ? String(raw.ro_number).trim() : null,
      item_name: itemName,
      branch_name: raw?.branch_name ? String(raw.branch_name).trim() : null,
      region: raw?.region ? String(raw.region).trim() : null,
      quantity: Number.isFinite(quantityRaw) && quantityRaw > 0 ? quantityRaw : null,
    });
  }

  if (items.length === 0) {
    return { ok: false, error: 'Tidak ada item valid untuk dibatalkan.' };
  }

  return {
    ok: true,
    value: { items, reason_code: normalizedReasonCode, reason_note: reasonNote },
  };
}