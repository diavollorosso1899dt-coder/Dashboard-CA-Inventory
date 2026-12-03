import { getRoDateByField } from './ro-date-filter.ts';

export interface RoDuplicateItemLike {
  item_name?: string | null;
  quantity_ordered?: number | null;
  unit?: string | null;
}

export interface RoDuplicateLike {
  id?: string | null;
  raw_ro_id?: string | null;
  ro_number?: string | null;
  request_date?: string | null;
  target_delivery_date?: string | null;
  branch_name?: string | null;
  items?: RoDuplicateItemLike[] | null;
}

/** Menormalkan RO ID agar `RO-108651`, `108651`, dan `RO 108.651` dianggap sama. */
export function normalizeDuplicateRoId(val?: string | null): string {
  return (val || '')
    .toLowerCase()
    .replace(/^ro[-_\s]*/i, '')
    .replace(/\./g, '')
    .trim();
}

function normalizeText(val?: string | null): string {
  return (val || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * Signature item RO: nama + qty + satuan, diurutkan agar perbedaan urutan baris
 * tidak membuat dua dokumen dianggap berbeda.
 */
export function buildRoItemSignature(items?: RoDuplicateItemLike[] | null): string {
  return (items || [])
    .filter((it) => normalizeText(it?.item_name))
    .map((it) => {
      const qty = Number(it.quantity_ordered);
      return [
        normalizeText(it.item_name),
        Number.isFinite(qty) ? String(qty) : '0',
        normalizeText(it.unit),
      ].join('::');
    })
    .sort()
    .join('|');
}

/**
 * Kunci duplikat RO. Dua RO hanya dianggap duplikat bila kelima komponen ini
 * sama: RO ID, tanggal Order, tanggal Permintaan, Cabang Outlet, dan item.
 */
export function buildRoDuplicateKey(ro: RoDuplicateLike): string {
  const roId = normalizeDuplicateRoId(ro.raw_ro_id || ro.ro_number || ro.id);
  const orderDate = getRoDateByField(ro, 'order_date') || '';
  const requestDate = getRoDateByField(ro, 'request_date') || '';
  const branch = normalizeText(ro.branch_name);
  const itemSignature = buildRoItemSignature(ro.items);

  return [roId, orderDate, requestDate, branch, itemSignature].join('||');
}

/** Mengelompokkan RO berdasarkan kunci duplikat lima komponen. */
export function buildRoDuplicateIndex<T extends RoDuplicateLike>(orders: T[]): Map<string, T[]> {
  const map = new Map<string, T[]>();

  for (const ro of orders) {
    const key = buildRoDuplicateKey(ro);
    const list = map.get(key);
    if (list) list.push(ro);
    else map.set(key, [ro]);
  }

  return map;
}
