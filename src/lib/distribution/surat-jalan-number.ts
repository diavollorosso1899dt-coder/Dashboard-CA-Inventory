interface SuratJalanNumberLike {
  nomor_sj?: string | null;
  sj_number?: string | null;
  delivery_date?: string | null;
  tanggal_kirim?: string | null;
}

/** Nomor untuk tampilan saja; nomor tersimpan dan referensi dokumen tidak diubah. */
export function getSuratJalanDisplayNumber(doc: SuratJalanNumberLike): string {
  const number = doc.nomor_sj || doc.sj_number || '';
  const legacy = /^SJ-DIST\/(\d{4})\/(\d+)$/i.exec(number);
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

  return `SJ-DIST/${legacy[1]}/${day}${month}/${legacy[2]}`;
}
