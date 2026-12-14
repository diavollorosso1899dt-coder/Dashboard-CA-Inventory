import { unstable_cache } from 'next/cache';
import type { RegionType } from '@/lib/supabase/types';
import {
  calculateDashboardMetrics,
  getAssetRequests,
  getAssetTransfers,
  getAssetTransfersLite,
  getBranchOpeningSummaries,
  getMasterAssetCatalog,
  getOutlets,
  getRequestOrders,
  getSuratJalanList,
} from '@/lib/supabase/server';

/**
 * Cache bersama (Next Data Cache) untuk data berat.
 *
 * Berbeda dari cache in-memory `global.*` yang hanya hidup di satu instance
 * Vercel, cache ini dipakai lintas instance. TTL pendek (20-30 detik) supaya
 * perubahan user tetap terlihat cepat, tetapi navigasi tidak memicu full fetch
 * berulang.
 */
export const getRequestOrdersCached = unstable_cache(
  async () => getRequestOrders(true),
  ['heavy:request-orders:v1'],
  { revalidate: 20 }
);

export const getAssetTransfersCached = unstable_cache(
  async () => getAssetTransfers(true),
  ['heavy:asset-transfers:v1'],
  { revalidate: 20 }
);

export const getAssetTransfersLiteCached = unstable_cache(
  async () => getAssetTransfersLite(true),
  ['heavy:asset-transfers-lite:v1'],
  { revalidate: 20 }
);

export const getSuratJalanListCached = unstable_cache(
  async () => getSuratJalanList(true, { allowTransferFetch: false }),
  ['heavy:surat-jalan:v1'],
  { revalidate: 20 }
);

export const getOutletsCached = unstable_cache(
  async () => getOutlets(),
  ['heavy:outlets:v1'],
  { revalidate: 300 }
);

export const getAssetsCached = unstable_cache(
  async (region: RegionType) =>
    getAssetRequests({ region, limit: 10000, fresh: true }),
  ['heavy:asset-requests:v1'],
  { revalidate: 30 }
);

export const getMasterAssetCatalogCached = unstable_cache(
  async () => getMasterAssetCatalog(),
  ['heavy:master-catalog:v1'],
  { revalidate: 60 }
);

/**
 * Metrik dan ringkasan cabang dihitung dari daftar aset yang sama. Tanpa cache,
 * halaman SLA menarik daftar aset tiga kali (metrik, ringkasan, dan tabel).
 */
export const getDashboardMetricsCached = unstable_cache(
  async (region: RegionType) => calculateDashboardMetrics(region),
  ['heavy:dashboard-metrics:v1'],
  { revalidate: 30 }
);

export const getBranchOpeningSummariesCached = unstable_cache(
  async (region: RegionType) => getBranchOpeningSummaries(region),
  ['heavy:branch-summaries:v1'],
  { revalidate: 30 }
);