import { NextRequest, NextResponse } from 'next/server';
import { resolveActor } from '@/lib/auth/actor';
import { auditMutation } from '@/lib/audit/record-change';
import { invalidateHeavyReads } from '@/lib/cache/heavy-reads';
import { getRequestOrders, updateRequestOrder } from '@/lib/supabase/server';
import { canManageDistributionItems } from '@/lib/distribution/reopen-item';
import {
  applyDistributionItemAction,
  isItemActionEligible,
  normalizeItemActionNote,
  type DistributionItemAction,
} from '@/lib/distribution/item-actions';
import type { ROItem } from '@/lib/supabase/types';

export const dynamic = 'force-dynamic';

/**
 * Aksi untuk item yang tertahan pada RO final:
 * - CANCEL   : batalkan item (tidak jadi diminta).
 * - ALLOCATE : ambil dari stok dan masukkan ke antrean distribusi.
 *
 * Hanya Super User.
 */
export async function POST(req: NextRequest) {
  try {
    const actor = resolveActor(req);
    if (!canManageDistributionItems(actor.role)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Hanya Super User yang dapat memproses item ini.',
        },
        { status: 403 }
      );
    }

    const body = await req.json();
    const roId = String(body?.roId || body?.ro_id || '').trim();
    const itemId = String(body?.itemId || body?.item_id || '').trim();
    const itemName = String(body?.itemName || body?.item_name || '').trim();
    const rawAction = String(body?.action || '').trim().toUpperCase();
    const action = rawAction as DistributionItemAction;

    if (
      !roId ||
      (!itemId && !itemName) ||
      !['CANCEL', 'ALLOCATE', 'COMPLETE_REMAINDER', 'CANCEL_REMAINDER'].includes(action)
    ) {
      return NextResponse.json(
        {
          success: false,
          error: 'RO, item, dan aksi (CANCEL/ALLOCATE/COMPLETE_REMAINDER/CANCEL_REMAINDER) wajib diisi.',
        },
        { status: 400 }
      );
    }

    const noteResult = normalizeItemActionNote(action, body?.note);
    if (!noteResult.ok) {
      return NextResponse.json({ success: false, error: noteResult.error }, { status: 400 });
    }

    const orders = await getRequestOrders(true);
    const ro = orders.find((order) => order.id === roId || order.ro_number === roId);
    if (!ro) {
      return NextResponse.json(
        { success: false, error: 'Dokumen RO tidak ditemukan.' },
        { status: 404 }
      );
    }

    const item = (ro.items || []).find((row) =>
      itemId
        ? row.id === itemId
        : itemName && row.item_name.trim().toLowerCase() === itemName.toLowerCase()
    );
    if (!item) {
      return NextResponse.json(
        { success: false, error: 'Item tidak ditemukan di dokumen RO ini.' },
        { status: 404 }
      );
    }

    if (!isItemActionEligible(ro, item, action)) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Item tidak memenuhi syarat untuk aksi ini. Periksa sumber stok, qty terpenuhi, dan tahap RO.',
        },
        { status: 409 }
      );
    }

    const nextItem = applyDistributionItemAction(item, action, noteResult.note, {
      actorName: actor.name,
    });
    const nextItems = (ro.items || []).map((row) =>
      row === item ? (nextItem as ROItem) : row
    );

    const updated = await updateRequestOrder(ro.id, { items: nextItems });
    if (!updated) {
      return NextResponse.json(
        { success: false, error: 'Gagal menyimpan perubahan ke database.' },
        { status: 500 }
      );
    }

    const actionLabel =
      action === 'CANCEL'
        ? 'Membatalkan item'
        : action === 'ALLOCATE'
          ? 'Mengalokasikan item dari stok'
          : action === 'COMPLETE_REMAINDER'
            ? 'Menyelesaikan sisa item'
            : 'Membatalkan sisa item';
    try {
      await auditMutation(req, {
        entityType: 'RO',
        entityTitle: `${actionLabel}: ${item.item_name} (${ro.ro_number})`,
        entityId: ro.id,
        actionType: 'UPDATE',
        details:
          `${actionLabel} ${item.item_name} pada RO ${ro.ro_number}. ` +
          (noteResult.note ? `Catatan: ${noteResult.note}` : ''),
        previousState: { items: ro.items },
        newState: { items: nextItems },
      });
    } catch (auditErr) {
      console.error('[distribution/item-action] Gagal mencatat audit:', auditErr);
    }

    invalidateHeavyReads();

    return NextResponse.json({
      success: true,
      data: {
        roId: ro.id,
        roNumber: ro.ro_number,
        itemId: item.id,
        itemName: item.item_name,
        action,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Gagal memproses item.' },
      { status: 500 }
    );
  }
}