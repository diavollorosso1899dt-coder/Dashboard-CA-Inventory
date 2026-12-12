import React from 'react';
import RoManagerView from '@/components/distribution/RoManagerView';
import { getOutletsCached, getRequestOrdersCached } from '@/lib/cache/heavy-reads';
import { isRoFinalizedForActiveList, isStaleUnprocessedSheetRo } from '@/lib/distribution/ro-visibility';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Kelola Request Order (RO) | Dashboard CA & Inventory',
  description: 'Manajemen permohonan pengadaan dan distribusi aset cabang ke gudang pusat',
};

export default async function RoPage() {
  const [orders, outlets] = await Promise.all([
    getRequestOrdersCached(),
    getOutletsCached(),
  ]);

  // RO yang itemnya sudah dialokasikan (Ready Stock / PR) tetap tampil.
  // RO final dan RO sheet stale tanpa progres keluar dari daftar aktif.
  const activeOrders = orders.filter(
    (o) => !isRoFinalizedForActiveList(o) && !isStaleUnprocessedSheetRo(o)
  );

  return <RoManagerView initialOrders={activeOrders} outlets={outlets} />;
}
