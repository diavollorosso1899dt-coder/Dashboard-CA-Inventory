function normalizeKey(name: string): string {
  return String(name || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export interface MasterSpecItemLike {
  item_name: string;
  specification?: string | null;
}

/**
 * Cari spesifikasi item di katalog master (hasil sinkronisasi sheet).
 * Nama dicocokkan dengan normalisasi spasi/huruf yang sama seperti manifest.
 */
export function findMasterSpecification(
  items: MasterSpecItemLike[],
  itemName: string
): string | null {
  const key = normalizeKey(itemName);
  if (!key) return null;

  const item = items.find(
    (candidate) => normalizeKey(candidate.item_name) === key
  );
  const spec = String(item?.specification || '').trim();
  return spec || null;
}