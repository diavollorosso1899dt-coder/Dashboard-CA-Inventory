import React from 'react';
import {
  getAssetsCached,
  getAssetTransfersLiteCached,
  getBranchOpeningSummariesCached,
  getDashboardMetricsCached,
  getRequestOrdersForSlaCached,
} from '@/lib/cache/heavy-reads';
import { RegionType } from '@/lib/supabase/types';
import InteractiveSlaDashboard from '@/components/sla/InteractiveSlaDashboard';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Monitoring SLA & Ketepatan Pemenuhan RO | Dashboard CA & Inventory',
  description: 'Pemantauan durasi waktu dari input order permohonan hingga barang diterima di lokasi outlet sesuai target permintaan',
};

interface PageProps {
  searchParams: Promise<{ region?: string }>;
}

export default async function SlaAnalyticsPage({ searchParams }: PageProps) {
  const { region: rawRegion } = await searchParams;
  const region = (rawRegion as RegionType) || 'ALL';

  const [metrics, assetResponse, roOrders, branchSummaries, transfers] = await Promise.all([
    getDashboardMetricsCached(region),
    getAssetsCached(region),
    getRequestOrdersForSlaCached(),
    getBranchOpeningSummariesCached(region),
    getAssetTransfersLiteCached(),
  ]);

  return (
    <InteractiveSlaDashboard
      initialRoOrders={roOrders}
      initialAssetRequests={assetResponse.data}
      initialBranchSummaries={branchSummaries}
      initialTransfers={transfers}
      metrics={metrics}
      initialRegion={region}
    />
  );
}
