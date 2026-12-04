interface SuratJalanNumberLike {
  nomor_sj?: string | null;
  sj_number?: string | null;
  ro_nomor?: string | null;
  ro_number?: string | null;
  transfer_number?: string | null;
  delivery_date?: string | null;
  tanggal_kirim?: string | null;
}

/** Referensi untuk tampilan saja; nomor RO dan relasi dokumen tetap utuh. */
export function getSuratJalanReferenceDisplayNumber(doc: SuratJalanNumberLike): string {
  return formatDistributionNumber(doc.ro_nomor || doc.ro_number || doc.transfer_number || '', doc, 'DIST');
}

/** Nomor untuk tampilan saja; nomor tersimpan dan referensi dokumen tidak diubah. */
export function getSuratJalanDisplayNumber(doc: SuratJalanNumberLike): string {
  return formatDistributionNumber(doc.nomor_sj || doc.sj_number || '', doc, 'SJ-DIST');
}

function formatDistributionNumber(
  number: string,
  doc: SuratJalanNumberLike,
  prefix: 'SJ-DIST' | 'DIST'
): string {
  const legacy = new RegExp(`^${prefix}/(\\d{4})/(\\d+)$`, 'i').exec(number);
  const date = /^(\d{4})-(\d{2})-(\d{2})(?:$|T| )/.exec(
    doc.delivery_date || doc.tanggal_kirim || ''
  );
  if (!legacy || !date) return number;

  // Validasi kalender tanpa menggeser tanggal pengiriman karena zona waktu.
  const [, year, month, day] = date;
  const parsed = new Date(`${year}-${month}-${day}T00:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== `${year}-${month}-${day}`) {
    return number;
  }

  return `${prefix}/${legacy[1]}/${day}${month}/${legacy[2]}`;
}
