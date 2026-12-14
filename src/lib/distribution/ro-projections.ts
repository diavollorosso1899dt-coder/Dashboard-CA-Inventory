import type { RequestOrder, ROItem } from '../supabase/types';

/**
 * Proyeksi payload Request Order untuk layar yang hanya butuh sebagian data.
 *
 * Halaman Pemantauan Distribusi dan SLA menerima seluruh daftar RO (1300+
 * dokumen) padahal hanya sebagian field yang dipakai. Memangkas field di sini
 * memotong ukuran HTML/RSC yang harus di-parse dan di-hydrate browser.
 *
 * Penting: proyeksi distribusi tetap mempertahankan `items` penuh untuk RO yang
 * relevan, karena halaman distribusi mengirim balik array item tersebut saat
 * konfirmasi surat jalan. Memangkas item di RO tersebut bisa menghapus harga,
 * tipe item, dan field PR saat RO diperbarui.
 */

const CANCELLED_STAGES = new Set(['DIBATALKAN', 'REJECTED', 'CANCELLED']);

/** Tahap yang masih mungkin menyisakan item untuk didistribusikan. */
const DISTRIBUTION_STAGES = new Set([
  'KELOLA_PR',
  'READY_STOCK',
  'SURAT_JALAN',
  'ASET_SAMPAI',
  'CHECKLIST',
  'CHECKLIST_DONE',
  'UPDATE_SLA',
  'SELESAI',
]);

export interface RoProjectionInput {
  id?: string | null;
  ro_number?: string | null;
  branch_name?: string | null;
  region?: string | null;
  status?: string | null;
  current_stage?: string | null;
  notes?: string | null;
  items?: Array<{ stock_source?: string | null }> | null;
}

/**
 * True bila RO mungkin menyumbang baris di antrean distribusi.
 *
 * Sama dengan filter antrean di `TransferAssetView`: item Ready Stock, RO yang
 * sudah diproses ke tahap lanjut, atau RO yang ditandai diproses dari RO.
 */
export function isRoRelevantForDistribution(ro: RoProjectionInput): boolean {
  const stage = ro.current_stage || ro.status;
  if (CANCELLED_STAGES.has(String(stage)) || CANCELLED_STAGES.has(String(ro.status))) {
    return false;
  }

  const items = Array.isArray(ro.items) ? ro.items : [];
  if (items.some((item) => item?.stock_source === 'GUDANG_SCGA')) return true;
  if ((ro.notes || '').includes('[PROCESSED_FROM_RO]')) return true;
  if (DISTRIBUTION_STAGES.has(String(stage))) return true;
  if (String(ro.status) === 'IN_DELIVERY') return true;

  return false;
}

/**
 * RO yang tidak relevan tetap dikirim sebagai stub ringkas supaya peta
 * cabang→region dan nomor RO tetap terbaca, tanpa membawa item.
 */
export function projectRequestOrderForDistribution(ro: RequestOrder): RequestOrder {
  if (isRoRelevantForDistribution(ro)) return ro;

  return {
    id: ro.id,
    ro_number: ro.ro_number,
    branch_name: ro.branch_name,
    region: ro.region,
    status: ro.status,
    current_stage: ro.current_stage,
    request_date: ro.request_date,
    target_delivery_date: ro.target_delivery_date,
    requester_name: ro.requester_name,
    created_at: ro.created_at,
    updated_at: ro.updated_at,
    items: [],
  } as RequestOrder;
}

export function projectRequestOrdersForDistribution(orders: RequestOrder[] = []): RequestOrder[] {
  return orders.map(projectRequestOrderForDistribution);
}

/**
 * Field item RO yang dipakai dashboard SLA: total pemenuhan, modal detail RO,
 * dan tabel rincian per item. Sisanya (harga, tipe, metadata sheet) tidak
 * ditampilkan sehingga tidak perlu dikirim.
 */
function projectRoItemForSla(item: ROItem): ROItem {
  return {
    id: item.id,
    item_name: item.item_name,
    specification: item.specification,
    quantity_ordered: item.quantity_ordered,
    quantity_fulfilled: item.quantity_fulfilled,
    stock_source: item.stock_source,
    unit: item.unit,
    pr_vendor_name: item.pr_vendor_name,
    received_qty: item.received_qty,
  } as ROItem;
}

export function projectRequestOrderForSla(ro: RequestOrder): RequestOrder {
  return {
    id: ro.id,
    ro_number: ro.ro_number,
    branch_name: ro.branch_name,
    region: ro.region,
    requester_name: ro.requester_name,
    request_date: ro.request_date,
    target_delivery_date: ro.target_delivery_date,
    status: ro.status,
    current_stage: ro.current_stage,
    arrival_datetime: ro.arrival_datetime,
    items: (Array.isArray(ro.items) ? ro.items : []).map(projectRoItemForSla),
  } as RequestOrder;
}

export function projectRequestOrdersForSla(orders: RequestOrder[] = []): RequestOrder[] {
  return orders.map(projectRequestOrderForSla);
}