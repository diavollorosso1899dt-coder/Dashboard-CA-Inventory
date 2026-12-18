import { unstable_cache, revalidateTag } from 'next/cache';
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
import {
  projectRequestOrdersForDistribution,
  projectRequestOrdersForSla,
} from '@/lib/distribution/ro-projections';
import { listDistributionCancellations } from '@/lib/distribution/cancellation-store';

/**
 * Cache bersama (Next Data Cache) untuk data berat.
 *
 * Berbeda dari cache in-memory `global.*` yang hanya hidup di satu instance
 * Vercel, cache ini dipakai lintas instance. TTL pendek (20-30 detik) supaya
 * perubahan user tetap terlihat cepat, tetapi navigasi tidak memicu full fetch
 * berulang.
 */
export const HEAVY_READS_TAG = 'heavy-reads';

/**
 * Panggil setelah operasi tulis (RO, transfer, surat jalan, katalog) agar
 * daftar langsung segar dan tidak menunggu TTL habis.
 */
export function invalidateHeavyReads() {
  revalidateTag(HEAVY_READS_TAG);
}

export const getRequestOrdersCached = unstable_cache(
  async () => getRequestOrders(true),
  ['heavy:request-orders:v1'],
  { revalidate: 20, tags: [HEAVY_READS_TAG] }
);

/**
 * RO untuk antrean distribusi: hanya RO yang masih relevan yang membawa item
 * penuh, sisanya stub ringkas. Memotong ±60% payload halaman transfer.
 */
export const getRequestOrdersForDistributionCached = unstable_cache(
  async () => projectRequestOrdersForDistribution(await getRequestOrders(true)),
  ['heavy:request-orders-distribution:v1'],
  { revalidate: 20, tags: [HEAVY_READS_TAG] }
);

/** RO untuk dashboard SLA: field yang tidak ditampilkan dibuang. */
export const getRequestOrdersForSlaCached = unstable_cache(
  async () => projectRequestOrdersForSla(await getRequestOrders(true)),
  ['heavy:request-orders-sla:v1'],
  { revalidate: 20, tags: [HEAVY_READS_TAG] }
);

export const getAssetTransfersCached = unstable_cache(
  async () => getAssetTransfers(true),
  ['heavy:asset-transfers:v1'],
  { revalidate: 20, tags: [HEAVY_READS_TAG] }
);

export const getAssetTransfersLiteCached = unstable_cache(
  async () => getAssetTransfersLite(true),
  ['heavy:asset-transfers-lite:v1'],
  { revalidate: 20, tags: [HEAVY_READS_TAG] }
);

export const getSuratJalanListCached = unstable_cache(
  async () => getSuratJalanList(true, { allowTransferFetch: false }),
  ['heavy:surat-jalan:v1'],
  { revalidate: 20, tags: [HEAVY_READS_TAG] }
);

export const getOutletsCached = unstable_cache(
  async () => getOutlets(),
  ['heavy:outlets:v1'],
  { revalidate: 300, tags: [HEAVY_READS_TAG] }
);

export const getAssetsCached = unstable_cache(
  async (region: RegionType) =>
    getAssetRequests({ region, limit: 10000, fresh: true }),
  ['heavy:asset-requests:v1'],
  { revalidate: 30, tags: [HEAVY_READS_TAG] }
);

export const getMasterAssetCatalogCached = unstable_cache(
  async () => getMasterAssetCatalog(),
  ['heavy:master-catalog:v1'],
  { revalidate: 60, tags: [HEAVY_READS_TAG] }
);

/**
 * Metrik dan ringkasan cabang dihitung dari daftar aset yang sama. Tanpa cache,
 * halaman SLA menarik daftar aset tiga kali (metrik, ringkasan, dan tabel).
 */
export const getDashboardMetricsCached = unstable_cache(
  async (region: RegionType) => calculateDashboardMetrics(region),
  ['heavy:dashboard-metrics:v1'],
  { revalidate: 30, tags: [HEAVY_READS_TAG] }
);

export const getBranchOpeningSummariesCached = unstable_cache(
  async (region: RegionType) => getBranchOpeningSummaries(region),
  ['heavy:branch-summaries:v1'],
  { revalidate: 30, tags: [HEAVY_READS_TAG] }
);

/** Item yang dibatalkan dari antrean distribusi (aktif + riwayat). */
export const getDistributionCancellationsCached = unstable_cache(
  async () => listDistributionCancellations(),
  ['heavy:distribution-cancellations:v1'],
  { revalidate: 20, tags: [HEAVY_READS_TAG] }
);