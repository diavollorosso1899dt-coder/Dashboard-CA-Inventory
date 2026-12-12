export interface MasterSheetColumns {
  nameIdx: number;
  unitIdx: number;
  classificationIdx: number;
  photoIdx: number;
  specIdx: number;
  detected: boolean;
}

const LEGACY: MasterSheetColumns = {
  nameIdx: 7,
  unitIdx: 8,
  classificationIdx: 9,
  photoIdx: 10,
  specIdx: 11,
  detected: false,
};

function findIndex(header: string[], patterns: RegExp[]): number {
  for (let i = 0; i < header.length; i += 1) {
    const value = String(header[i] || '').trim();
    if (!value) continue;
    if (patterns.some((pattern) => pattern.test(value))) return i;
  }
  return -1;
}

/**
 * Deteksi kolom sheet Master Aset berdasarkan header, bukan indeks tetap.
 * Layout baru (Kalbar/Jabo) menaruh No di kolom 7 dan nama barang di kolom 8;
 * layout lama langsung menaruh nama barang di kolom 7.
 */
export function detectMasterSheetColumns(header: string[]): MasterSheetColumns {
  const nameIdx = findIndex(header, [
    /gabungan perlengkapan/i,
    /nama\s+(barang|item|aset)/i,
    /^item$/i,
  ]);
  if (nameIdx < 0) return { ...LEGACY };

  const unitIdx = findIndex(header, [/^satuan$/i, /^unit$/i]);
  // "Akun" lebih tepat sebagai klasifikasi aset daripada "Kategori Area".
  const classificationIdx =
    findIndex(header, [/^akun$/i]) >= 0
      ? findIndex(header, [/^akun$/i])
      : findIndex(header, [/klasifikasi/i, /kategori/i]);
  const photoIdx = findIndex(header, [/^gambar$/i, /foto/i]);
  const specIdx = findIndex(header, [/spesifikasi/i, /spek/i]);

  return {
    nameIdx,
    unitIdx: unitIdx >= 0 ? unitIdx : LEGACY.unitIdx,
    classificationIdx:
      classificationIdx >= 0 ? classificationIdx : LEGACY.classificationIdx,
    photoIdx: photoIdx >= 0 ? photoIdx : LEGACY.photoIdx,
    specIdx,
    detected: true,
  };
}