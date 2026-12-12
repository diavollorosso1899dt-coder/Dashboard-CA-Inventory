/** Kunci manifest gambar master: trim, rapikan spasi, huruf kecil. */
export function normalizeMasterItemKey(name: string): string {
  return String(name || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function isRemoteManifestUrl(value: unknown): boolean {
  return typeof value === 'string' && /^https?:\/\//i.test(value.trim());
}

export function setManifestUrl(
  manifest: Record<string, string>,
  name: string,
  url: string
): void {
  const key = normalizeMasterItemKey(name);
  if (!key || !url) return;
  manifest[key] = url;
}