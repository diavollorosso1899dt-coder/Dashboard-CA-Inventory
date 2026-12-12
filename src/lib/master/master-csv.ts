/**
 * Parser CSV level-record untuk sheet Master Aset.
 *
 * Berbeda dari parser per baris, parser ini mempertahankan newline yang berada
 * di dalam tanda kutip. Kolom Spesifikasi di sheet berisi banyak teks
 * multi-baris; memecah CSV dengan `\n` membuat seluruh baris setelahnya
 * bergeser.
 */
export function parseCsvRecords(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cur += c;
      }
      continue;
    }

    if (c === '"') {
      inQuotes = true;
    } else if (c === ',') {
      row.push(cur);
      cur = '';
    } else if (c === '\n') {
      row.push(cur);
      rows.push(row);
      row = [];
      cur = '';
    } else if (c === '\r') {
      // Abaikan CR di luar kutip (CRLF).
    } else {
      cur += c;
    }
  }

  if (cur.length > 0 || row.length > 0) {
    row.push(cur);
    rows.push(row);
  }
  return rows;
}