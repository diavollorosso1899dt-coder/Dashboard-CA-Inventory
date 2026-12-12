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

const IMAGE_HOSTS =
  /(^|\.)(gstatic\.com|googleusercontent\.com|lw-cdn\.com|tokopedia\.net|susercontent\.com|magnific\.com|cloudinary\.com|supabase\.co)$/i;

/**
 * URL kolom Gambar harus benar-benar gambar. Banyak sel berisi halaman produk
 * (Shopee/Tokopedia) yang tidak bisa dirender sebagai <img>.
 */
export function isLikelyImageUrl(value: unknown): boolean {
  const text = clean(value);
  if (!/^https?:\/\//i.test(text)) return false;
  if (/\.(png|jpe?g|webp|gif|bmp|avif)([?#]|$)/i.test(text)) return true;
  try {
    const host = new URL(text).hostname.toLowerCase();
    return IMAGE_HOSTS.test(host);
  } catch {
    return false;
  }
}

/**
 * Prioritas gambar master: hasil upload DB/manifest, lalu kolom Gambar sheet,
 * baru placeholder lokal. Placeholder lokal tidak boleh menutupi gambar sheet.
 */
export function pickMasterPhoto(sources: MasterPhotoSources): string | null {
  const db = clean(sources.db);
  const manifest = clean(sources.manifest);
  const sheet = clean(sources.sheet);
  const local = clean(sources.local);

  // Hasil upload user (URL remote) selalu menang.
  if (isUsableMasterPhoto(db)) return db;
  if (isUsableMasterPhoto(manifest)) return manifest;

  // Gambar sheet mengalahkan path lokal lama, tetapi hanya bila URL gambar.
  if (isLikelyImageUrl(sheet)) return sheet;

  return db || manifest || local || null;
}