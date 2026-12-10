import { normalizeDuplicateRoId } from './ro-duplicate.ts';

export interface TransferQueueItemLike {
  asset_id?: string | null;
  item_name?: string | null;
  notes?: string | null;
}

export interface TransferQueueDocLike {
  to_location?: string | null;
  status?: string | null;
  transfer_date?: string | null;
  items?: TransferQueueItemLike[] | null;
}

export interface ReadyAssetLike {
  id?: string | null;
  external_id?: string | null;
  branch_name?: string | null;
  item_name?: string | null;
  notes?: string | null;
  request_date?: string | null;
  target_delivery_date?: string | null;
}

export interface TransferredKeyIndex {
  /** Asset ID unik atau kombinasi cabang + RO + item. */
  strongKeys: Set<string>;
  /** Fallback lama: cabang + nama item, hanya untuk aset tanpa RO/external ID. */
  legacyBranchItemKeys: Set<string>;
  /** Tanggal kirim transfer legacy per cabang + item (tanpa asset ID/ref RO). */
  legacyTransferDates: Map<string, string[]>;
}

/**
 * Branch internal yang tidak boleh masuk antrean Pemantauan Distribusi.
 * GA adalah gudang internal, bukan outlet tujuan pengiriman.
 */
const HIDDEN_DISTRIBUTION_BRANCHES = new Set(['ga']);

export function isDistributionBranchHidden(branch?: string | null): boolean {
  const key = (branch || '').trim().toLowerCase();
  return key.length > 0 && HIDDEN_DISTRIBUTION_BRANCHES.has(key);
}

export interface HiddenBranchVisibility {
  isSuperUser?: boolean | null;
  showHidden?: boolean | null;
}

/**
 * Hanya superuser yang boleh menampilkan branch tersembunyi. Selain itu,
 * branch tersebut selalu disaring dari tampilan.
 */
export function shouldHideHiddenBranch(
  branch?: string | null,
  visibility: HiddenBranchVisibility = {}
): boolean {
  if (!isDistributionBranchHidden(branch)) return false;
  return !(visibility.isSuperUser && visibility.showHidden);
}

export interface MonitoringAssetReadyLike {
  item_delivery_status?: string | null;
  is_system_transfer?: boolean | null;
}

/**
 * Aset Monitoring masuk antrean distribusi hanya bila statusnya Ready Antar
 * atau ditandai sebagai transfer sistem. Sumber kebenaran adalah kolom DB,
 * bukan daftar ID di localStorage per browser.
 */
export function isMonitoringAssetReadyForQueue(asset: MonitoringAssetReadyLike): boolean {
  const status = (asset.item_delivery_status || '').trim().toLowerCase();
  return status === 'ready antar' || Boolean(asset.is_system_transfer);
}

export function extractRoRefFromNotes(notes?: string | null): string {
  const match = (notes || '').match(/RO[:\-\s]*([A-Za-z0-9.\-]*\d[A-Za-z0-9.\-]*)/i);
  return match?.[1] ? normalizeDuplicateRoId(match[1]) : '';
}

export function buildBranchItemKey(branch?: string | null, itemName?: string | null): string {
  const branchKey = (branch || '').toLowerCase().trim();
  const itemKey = (itemName || '').toLowerCase().trim();
  return branchKey && itemKey ? `${branchKey}:::${itemKey}` : '';
}

export function buildBranchRoItemKey(
  branch?: string | null,
  roRef?: string | null,
  itemName?: string | null
): string {
  const branchKey = (branch || '').toLowerCase().trim();
  const roKey = normalizeDuplicateRoId(roRef);
  const itemKey = (itemName || '').toLowerCase().trim();
  return branchKey && roKey && itemKey ? `${branchKey}:::${roKey}:::${itemKey}` : '';
}

/**
 * Membangun indeks item yang sudah pernah didistribusikan.
 *
 * Kunci kuat memakai asset ID atau cabang + RO + item. Kunci lama cabang + item
 * hanya dipakai untuk transfer yang tidak punya asset ID maupun referensi RO,
 * supaya item dengan nama sama dari RO berbeda tidak ikut tersembunyi.
 */
export function buildTransferredKeyIndex(
  transfers: TransferQueueDocLike[] = [],
  dispatchedKeys: string[] = []
): TransferredKeyIndex {
  const strongKeys = new Set<string>();
  const legacyBranchItemKeys = new Set<string>();
  const legacyTransferDates = new Map<string, string[]>();

  for (const transfer of transfers) {
    if ((transfer.status || '').toUpperCase() === 'CANCELLED') continue;
    const dest = (transfer.to_location || '').toLowerCase().trim();
    const transferDate = String(transfer.transfer_date || '').slice(0, 10);

    for (const item of transfer.items || []) {
      const assetId = (item.asset_id || '').toLowerCase().trim();
      const itemName = (item.item_name || '').toLowerCase().trim();
      const roRef = extractRoRefFromNotes(item.notes);

      if (assetId) strongKeys.add(assetId);

      if (dest && roRef && itemName) {
        strongKeys.add(buildBranchRoItemKey(dest, roRef, itemName));
      }

      if (dest && itemName && !assetId && !roRef) {
        const key = buildBranchItemKey(dest, itemName);
        legacyBranchItemKeys.add(key);
        if (/^\d{4}-\d{2}-\d{2}$/.test(transferDate)) {
          legacyTransferDates.set(key, [
            ...(legacyTransferDates.get(key) || []),
            transferDate,
          ]);
        }
      }
    }
  }

  for (const rawKey of dispatchedKeys) {
    const key = (rawKey || '').toLowerCase().trim();
    if (!key) continue;

    const parts = key.split(':::');
    if (parts.length >= 3) {
      const normalized = buildBranchRoItemKey(parts[0], parts[1], parts.slice(2).join(':::'));
      if (normalized) strongKeys.add(normalized);
    } else if (parts.length === 2) {
      const normalized = buildBranchItemKey(parts[0], parts[1]);
      if (normalized) legacyBranchItemKeys.add(normalized);
    } else {
      strongKeys.add(key);
    }
  }

  return { strongKeys, legacyBranchItemKeys, legacyTransferDates };
}

/** True bila aset Ready Stock sudah pernah masuk dokumen distribusi. */
export function isReadyAssetTransferred(
  asset: ReadyAssetLike,
  index: TransferredKeyIndex
): boolean {
  const assetId = (asset.id || '').toLowerCase().trim();
  const extId = (asset.external_id || '').toLowerCase().trim();
  const branch = (asset.branch_name || '').toLowerCase().trim();
  const itemName = (asset.item_name || '').toLowerCase().trim();

  if (assetId && index.strongKeys.has(assetId)) return true;

  if (extId && branch && itemName) {
    const roItemKey = buildBranchRoItemKey(branch, extId, itemName);
    if (roItemKey && index.strongKeys.has(roItemKey)) return true;
  }

  // Fallback lama hanya untuk aset yang tidak punya referensi RO/external ID.
  if (!extId && branch && itemName) {
    const legacyKey = buildBranchItemKey(branch, itemName);
    if (legacyKey && index.legacyBranchItemKeys.has(legacyKey)) return true;
  }

  // Transfer legacy tanpa asset ID/ref RO dapat menutup item RO bila tanggal
  // kirimnya masuk rentang permintaan..target RO. Ini mencegah item yang sudah
  // diterima menggantung tanpa menutup re-order baru di luar rentang.
  const requestDate = String(asset.request_date || '').slice(0, 10);
  const targetDate = String(asset.target_delivery_date || '').slice(0, 10);
  if (extId && branch && itemName && /^\d{4}-\d{2}-\d{2}$/.test(requestDate)) {
    const legacyKey = buildBranchItemKey(branch, itemName);
    const dates = (legacyKey && index.legacyTransferDates?.get(legacyKey)) || [];
    const hasDateInRange = dates.some(
      (date) =>
        date >= requestDate &&
        (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate) || date <= targetDate)
    );
    if (hasDateInRange) return true;
  }

  return false;
}

/**
 * Melengkapi item surat jalan manual dengan identitas aset dari antrean.
 *
 * Form distribusi masih mengizinkan item diketik bebas. Tanpa `asset_id`,
 * item tidak bisa dicocokkan kembali saat antrean dihitung ulang. Bila nama
 * item dan cabang tujuan hanya cocok ke satu aset Ready Stock, identitas itu
 * diisi otomatis beserta referensi RO (bila ada).
 *
 * Bila ada lebih dari satu kandidat, item dibiarkan apa adanya supaya item
 * bernama sama dari RO berbeda tidak tertukar.
 */
export function linkManualTransferItems<
  T extends { asset_id?: string | null; item_name?: string | null; notes?: string | null },
>(items: T[], readyAssets: ReadyAssetLike[], destination?: string | null): T[] {
  const destLower = (destination || '').toLowerCase().trim();
  if (!destLower) return items;

  return items.map((item) => {
    if (item.asset_id) return item;

    const itemName = (item.item_name || '').toLowerCase().trim();
    if (!itemName) return item;

    const matches = readyAssets.filter(
      (asset) =>
        (asset.branch_name || '').toLowerCase().trim() === destLower &&
        (asset.item_name || '').toLowerCase().trim() === itemName
    );
    if (matches.length !== 1) return item;

    const asset = matches[0];
    const assetId = (asset.id || asset.external_id || '').trim();
    if (!assetId) return item;

    const roRef =
      extractRoRefFromNotes(asset.notes) ||
      (/^RO[\s-]/i.test(asset.external_id || '') ? asset.external_id || '' : '');
    let notes = item.notes || '';
    if (roRef && !extractRoRefFromNotes(notes)) {
      notes = [notes.trim(), `No. RO: ${roRef}`].filter(Boolean).join(' • ');
    }

    return { ...item, asset_id: assetId, notes: notes || item.notes || null };
  });
}
