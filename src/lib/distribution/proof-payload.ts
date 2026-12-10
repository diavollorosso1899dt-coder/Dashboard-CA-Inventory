import type { AssetTransfer, SuratJalan } from '../supabase/types';

const PROOF_FIELD_KEYS = [
  'photo_url',
  'foto_bukti_url',
  'signature_url',
  'tanda_tangan_url',
] as const;

/**
 * Buang field bukti dari daftar transfer. Halaman Pemantauan Distribusi tidak
 * menampilkan foto/TTD dari dokumen transfer, jadi payload tidak perlu
 * membawa URL (apalagi base64 lama).
 */
export function stripTransferProofPayload(transfers: AssetTransfer[]): AssetTransfer[] {
  let changed = false;

  const lightTransfers = transfers.map((transfer) => {
    const items = Array.isArray(transfer.items) ? transfer.items : [];
    let itemChanged = false;

    const lightItems = items.map((rawItem) => {
      const item = rawItem as unknown as Record<string, unknown>;
      const hasProof = PROOF_FIELD_KEYS.some(
        (key) => typeof item[key] === 'string' && (item[key] as string).length > 0
      );
      if (!hasProof) return rawItem;

      itemChanged = true;
      const copy: Record<string, unknown> = { ...item };
      for (const key of PROOF_FIELD_KEYS) delete copy[key];
      return copy as unknown as typeof rawItem;
    });

    if (!itemChanged) return transfer;
    changed = true;
    return { ...transfer, items: lightItems };
  });

  return changed ? lightTransfers : transfers;
}

/** `inline` = base64 lama (berat), `remote` = URL Storage (ringan, aman dikirim). */
function proofValueKind(value: unknown): 'inline' | 'remote' | 'none' {
  if (typeof value !== 'string' || value.length === 0) return 'none';
  if (value.startsWith('data:')) return 'inline';
  if (/^https?:\/\//i.test(value)) return 'remote';
  return 'none';
}

export function stripSuratJalanProofPayload(docs: SuratJalan[]): SuratJalan[] {
  return docs.map((doc) => {
    const rawDoc = doc as unknown as Record<string, unknown>;
    const rawItems = Array.isArray(doc.items)
      ? (doc.items as unknown as Record<string, unknown>[])
      : [];

    let hasProof = PROOF_FIELD_KEYS.some(
      (key) => proofValueKind(rawDoc[key]) !== 'none'
    );

    // Base64 dibuang, tetapi URL Storage dipertahankan supaya daftar SJ bisa
    // langsung menampilkan thumbnail tanpa permintaan tambahan.
    const lightItems = rawItems.map((item) => {
      const kinds = PROOF_FIELD_KEYS.map(
        (key) => [key, proofValueKind(item[key])] as const
      );
      if (kinds.some(([, kind]) => kind !== 'none')) hasProof = true;
      if (!kinds.some(([, kind]) => kind === 'inline')) return item;

      const copy = { ...item };
      for (const [key, kind] of kinds) {
        if (kind === 'inline') delete copy[key];
      }
      return copy;
    });

    const lightDoc: Record<string, unknown> = { ...rawDoc, items: lightItems };
    for (const key of PROOF_FIELD_KEYS) {
      if (proofValueKind(lightDoc[key]) === 'inline') delete lightDoc[key];
    }
    if (hasProof) lightDoc.has_proof = true;
    return lightDoc as unknown as SuratJalan;
  });
}