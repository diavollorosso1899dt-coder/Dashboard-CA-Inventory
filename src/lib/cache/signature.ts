export interface CacheSignature {
  count: number;
  maxUpdatedAt: string | null;
}

/**
 * Signature ringan untuk cache tabel besar (`count` + `updated_at` terbaru).
 * Dipakai saat halaman meminta data "fresh": kalau signature DB masih sama
 * dengan signature saat cache diisi, cache pasti belum berubah sehingga tidak
 * perlu menarik ribuan baris lagi.
 */
export function computeCacheSignature(
  rows: Array<{ updated_at?: string | null }> | null | undefined
): CacheSignature {
  const list = rows || [];
  let maxUpdatedAt: string | null = null;
  for (const row of list) {
    const value = row?.updated_at;
    if (!value) continue;
    const text = String(value);
    if (!maxUpdatedAt || text > maxUpdatedAt) maxUpdatedAt = text;
  }
  return { count: list.length, maxUpdatedAt };
}

export function isSameCacheSignature(
  a: CacheSignature | undefined | null,
  b: CacheSignature | null
): boolean {
  if (!a || !b) return false;
  return a.count === b.count && (a.maxUpdatedAt || null) === (b.maxUpdatedAt || null);
}