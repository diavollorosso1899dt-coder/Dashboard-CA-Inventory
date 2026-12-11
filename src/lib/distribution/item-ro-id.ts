export interface RoIdItemLike {
  ro_nomor?: string | null;
  ro_number?: string | null;
  source_ro?: string | null;
  source_ro_number?: string | null;
  notes?: string | null;
}

export interface RoIdDocLike {
  ro_nomor?: string | null;
  ro_number?: string | null;
}

const RO_PREFIX = /^RO[-\s]/i;

function extractRoFromNotes(notes?: string | null): string {
  const match = String(notes || '').match(
    /RO[:\-\s]*([A-Za-z0-9.\-]*\d[A-Za-z0-9.\-]*)/i
  );
  const value = match?.[1]?.trim();
  if (!value) return '';
  return RO_PREFIX.test(value) ? value : `RO-${value}`;
}

/**
 * Nomor RO asli untuk tampilan. Referensi distribusi (DIST/TRF/SJ) bukan RO,
 * jadi tidak dipakai sebagai RO ID; bila RO tidak diketahui hasilnya '-'.
 */
export function resolveItemRoId(item: RoIdItemLike, doc: RoIdDocLike): string {
  const noteRo = extractRoFromNotes(item.notes);
  const candidates = [
    item.source_ro_number,
    item.ro_nomor,
    item.ro_number,
    item.source_ro,
    noteRo,
    doc.ro_nomor,
    doc.ro_number,
  ].filter(Boolean) as string[];

  return candidates.find((value) => RO_PREFIX.test(value.trim())) || '-';
}