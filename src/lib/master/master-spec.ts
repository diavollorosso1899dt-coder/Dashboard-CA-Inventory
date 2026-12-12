export interface MasterSpecSources {
  db?: string | null;
  sheet?: string | null;
  local?: string | null;
}

function clean(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * Prioritas spesifikasi master: upload DB, lalu kolom Spesifikasi sheet, lalu
 * spesifikasi lokal. Teks multi-baris dari sheet dipertahankan.
 */
export function pickMasterSpecification(sources: MasterSpecSources): string {
  const db = clean(sources.db);
  if (db) return db;

  const sheet = clean(sources.sheet);
  if (sheet) return sheet;

  return clean(sources.local);
}