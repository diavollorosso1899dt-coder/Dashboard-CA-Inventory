export interface ItemWorkflowStageInput {
  stock_source?: string | null;
  quantity_ordered?: number | null;
  quantity_fulfilled?: number | null;
  received_quantity?: number | null;
  received_date?: string | null;
  shipping_date?: string | null;
  transfer_status?: string | null;
}

/**
 * Tahap per item untuk tabel SLA.
 *
 * Berbeda dari `request_orders.current_stage` yang bersifat level dokumen, nilai
 * ini menunjukkan posisi item itu sendiri: sudah diterima, sedang dikirim, siap
 * kirim, masih diproses, atau belum pernah dikirim.
 */
export function resolveItemWorkflowStage(input: ItemWorkflowStageInput): string {
  const stockSource = String(input.stock_source || '').toUpperCase();
  if (stockSource === 'CANCELLED') return 'DIBATALKAN';

  const ordered = Math.max(1, Number(input.quantity_ordered) || 1);
  const fulfilled = Math.max(0, Number(input.quantity_fulfilled) || 0);

  // Hanya bukti serah terima nyata (tanggal terima atau status transfer
  // RECEIVED) yang dianggap diterima outlet. received_quantity bisa berasal
  // dari qty terpenuhi stok, jadi tidak cukup sebagai bukti.
  if (
    input.received_date ||
    String(input.transfer_status || '').toUpperCase() === 'RECEIVED'
  ) {
    return 'DITERIMA OUTLET';
  }

  if (input.shipping_date) return 'DALAM PENGIRIMAN';

  if (fulfilled >= ordered) return 'SIAP KIRIM';

  if (stockSource === 'PR_VENDOR') return 'PR VENDOR';
  if (stockSource === 'ON_PROSES') return 'ON PROSES';

  return 'BELUM KIRIM';
}