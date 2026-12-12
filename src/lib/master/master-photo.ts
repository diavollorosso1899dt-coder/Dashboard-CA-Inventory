export interface MasterPhotoSources {
  db?: string | null;
  manifest?: string | null;
  sheet?: string | null;
  local?: string | null;
}

function clean(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** URL gambar yang layak dipakai (bukan tanda hubung/placeholder). */
export function isUsableMasterPhoto(value: unknown): boolean {
  const text = clean(value);
  if (!text) return false;
  if (/^[-–—]+$/.test(text)) return false;
  return /^https?:\/\//i.test(text) || /drive\.google\.com/i.test(text);
}

/**
 * Prioritas gambar master: hasil upload DB/manifest, lalu kolom Gambar sheet,
 * baru placeholder lokal. Placeholder lokal tidak boleh menutupi gambar sheet.
 */
export function pickMasterPhoto(sources: MasterPhotoSources): string | null {
  const db = clean(sources.db);
  if (db) return db;

  const manifest = clean(sources.manifest);
  if (manifest) return manifest;

  const sheet = clean(sources.sheet);
  if (isUsableMasterPhoto(sheet)) return sheet;

  const local = clean(sources.local);
  return local || null;
}