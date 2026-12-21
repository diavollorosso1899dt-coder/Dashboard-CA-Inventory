import { NextRequest, NextResponse } from 'next/server';
import { resolveActor } from '@/lib/auth/actor';
import { auditMutation } from '@/lib/audit/record-change';
import { getAssetTransfersCached, invalidateHeavyReads } from '@/lib/cache/heavy-reads';
import { getRequestOrders, updateRequestOrder } from '@/lib/supabase/server';
import {
  canReopenDistributionItems,
  hasDistributionTransferForItem,
  isReopenableItemShape,
  resetReopenItemFulfillment,
} from '@/lib/distribution/reopen-item';
import type { ROItem } from '@/lib/supabase/types';

export const dynamic = 'force-dynamic';

/**
 * Kembalikan item Ready Stock yang sudah terpenuhi tetapi belum pernah
 * dikirim ke antrean distribusi.
 *
 * Hanya kuantitas terpenuhi pada item tersebut yang direset; alokasi gudang,
 * item lain, dan status dokumen RO tidak diubah.
 */
export async function POST(req: NextRequest) {
  try {
    const actor = resolveActor(req);
    if (!canReopenDistributionItems(actor.role)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Hanya Super User yang dapat mengembalikan item ke antrean distribusi.',
        },
        { status: 403 }
      );
    }

    const body = await req.json();
    const roId = String(body?.roId || body?.ro_id || '').trim();
    const itemId = String(body?.itemId || body?.item_id || '').trim();
    const itemName = String(body?.itemName || body?.item_name || '').trim();

    if (!roId || (!itemId && !itemName)) {
      return NextResponse.json(
        { success: false, error: 'RO dan item yang akan dikembalikan wajib diisi.' },
        { status: 400 }
      );
    }

    // Selalu baca RO terbaru: aksi ini menyentuh array items.
    const orders = await getRequestOrders(true);
    const ro = orders.find(
      (order) => order.id === roId || order.ro_number === roId
    );
    if (!ro) {
      return NextResponse.json(
        { success: false, error: 'Dokumen RO tidak ditemukan.' },
        { status: 404 }
      );
    }

    const item = (ro.items || []).find((row) =>
      itemId
        ? row.id === itemId
        : itemName &&
          row.item_name.trim().toLowerCase() === itemName.toLowerCase()
    );
    if (!item) {
      return NextResponse.json(
        { success: false, error: 'Item tidak ditemukan di dokumen RO ini.' },
        { status: 404 }
      );
    }

    if (!isReopenableItemShape(ro, item)) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Item tidak memenuhi syarat: harus Ready Stock, terpenuhi penuh, dan RO tidak dibatalkan.',
        },
        { status: 409 }
      );
    }

    const transfers = await getAssetTransfersCached();
    if (hasDistributionTransferForItem(ro, item, transfers)) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Item sudah memiliki Surat Jalan/transfer. Periksa dokumen distribusi sebelum mengembalikannya.',
        },
        { status: 409 }
      );
    }

    const nextItems = (ro.items || []).map((row) =>
      row === item ? (resetReopenItemFulfillment(row) as ROItem) : row
    );

    const updated = await updateRequestOrder(ro.id, { items: nextItems });
    if (!updated) {
      return NextResponse.json(
        { success: false, error: 'Gagal menyimpan perubahan ke database.' },
        { status: 500 }
      );
    }

    try {
      await auditMutation(req, {
        entityType: 'RO',
        entityTitle: `Kembalikan ke antrean: ${item.item_name} (${ro.ro_number})`,
        entityId: ro.id,
        actionType: 'UPDATE',
        details: `Mengembalikan item ${item.item_name} pada RO ${ro.ro_number} ke antrean distribusi karena belum memiliki Surat Jalan. Kuantitas terpenuhi direset dari ${item.quantity_fulfilled || 0} menjadi 0.`,
        previousState: { items: ro.items },
        newState: { items: nextItems },
      });
    } catch (auditErr) {
      console.error('[distribution/reopen-item] Gagal mencatat audit:', auditErr);
    }

    invalidateHeavyReads();

    return NextResponse.json({
      success: true,
      data: {
        roId: ro.id,
        roNumber: ro.ro_number,
        itemId: item.id,
        itemName: item.item_name,
        previousFulfilled: item.quantity_fulfilled || 0,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Gagal mengembalikan item ke antrean.' },
      { status: 500 }
    );
  }
}