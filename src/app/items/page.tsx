import React from 'react';
import { getMasterAssetCatalogCached } from '@/lib/cache/heavy-reads';
import ItemMasterView from '@/components/items/ItemMasterView';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Kelola Item & Master Aset | Dashboard CA & Inventory',
  description: 'Daftar item baru dan master katalog aset standar HANTARAN dengan gambar dan spesifikasi',
};

export default async function ItemsPage() {
  const catalog = await getMasterAssetCatalogCached();

  return <ItemMasterView initialItems={catalog} />;
}
