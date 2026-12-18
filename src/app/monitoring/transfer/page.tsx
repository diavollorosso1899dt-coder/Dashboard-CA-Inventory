import React from 'react';
import {
  getAssetsCached,
  getAssetTransfersCached,
  getDistributionCancellationsCached,
  getOutletsCached,
  getRequestOrdersForDistributionCached,
} from '@/lib/cache/heavy-reads';
import { stripTransferProofPayload } from '@/lib/supabase/server';
import { ArrowRightLeft } from 'lucide-react';
import { TransferAssetView } from '@/components/monitoring/TransferAssetView';

export const dynamic = 'force-dynamic';

export default async function TransferAssetPage() {
  const [transfers, outlets, assetsRes, requestOrders, cancellations] = await Promise.all([
    getAssetTransfersCached(),
    getOutletsCached(),
    getAssetsCached('ALL'),
    getRequestOrdersForDistributionCached(),
    getDistributionCancellationsCached(),
  ]);

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="border-b border-[#e0e2ec] dark:border-[#444746] pb-4">
        <div className="flex items-center gap-2">
          <ArrowRightLeft className="h-5 w-5 text-[#0b57d0] dark:text-[#a8c7fa]" />
          <h1 className="text-xl md:text-2xl font-bold text-[#1f1f1f] dark:text-[#e3e3e3] tracking-tight">
            Pemantauan Pendistribusian
          </h1>
        </div>
        <p className="text-xs sm:text-sm text-[#444746] dark:text-[#c4c7c5] mt-1">
          Pencatatan dan pemantauan distribusi aset siap antar ke outlet, penerbitan Surat Jalan Distribusi, hingga konfirmasi penerimaan di cabang.
        </p>
      </div>

      <TransferAssetView
        initialTransfers={stripTransferProofPayload(transfers)}
        outlets={outlets}
        initialAssets={assetsRes.data}
        initialRequestOrders={requestOrders}
        initialCancellations={cancellations}
      />
    </div>
  );
}
