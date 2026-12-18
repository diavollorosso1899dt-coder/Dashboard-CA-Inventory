import { NextRequest, NextResponse } from 'next/server';
import { resolveActor } from '@/lib/auth/actor';
import { auditMutation } from '@/lib/audit/record-change';
import { getDistributionCancellationsCached, invalidateHeavyReads } from '@/lib/cache/heavy-reads';
import {
  getCancellationReasonLabel,
  normalizeCancellationRequest,
} from '@/lib/distribution/cancellations';
import {
  createDistributionCancellations,
  restoreDistributionCancellation,
} from '@/lib/distribution/cancellation-store';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const data = await getDistributionCancellationsCached();
    return NextResponse.json({ success: true, data });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Gagal memuat pembatalan distribusi.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const normalized = normalizeCancellationRequest(body);
    if (!normalized.ok) {
      return NextResponse.json({ success: false, error: normalized.error }, { status: 400 });
    }

    const actor = resolveActor(req);
    const result = await createDistributionCancellations(normalized.value, actor);

    if (result.error) {
      return NextResponse.json(
        {
          success: false,
          error: result.error,
          migrationRequired: Boolean(result.migrationRequired),
        },
        { status: result.migrationRequired ? 503 : 500 }
      );
    }

    if (result.data.length > 0) {
      const names = result.data.map((row) => row.item_name).slice(0, 8).join(', ');
      try {
        await auditMutation(req, {
          entityType: 'TRANSFER',
          entityTitle: `Pembatalan distribusi: ${names}${result.data.length > 8 ? ` +${result.data.length - 8} item` : ''}`,
          entityId: result.data.map((row) => row.id).join(','),
          actionType: 'UPDATE',
          details: `Membatalkan ${result.data.length} item dari antrean distribusi (${getCancellationReasonLabel(normalized.value.reason_code)}): ${normalized.value.reason_note}`,
          newState: {
            items: result.data.map((row) => ({
              queue_key: row.queue_key,
              item_name: row.item_name,
              branch_name: row.branch_name,
              ro_number: row.ro_number,
            })),
            reason_code: normalized.value.reason_code,
            reason_note: normalized.value.reason_note,
          },
        });
      } catch (auditErr) {
        console.error('[distribution-cancellations] Gagal mencatat audit pembatalan:', auditErr);
      }
      invalidateHeavyReads();
    }

    return NextResponse.json({ success: true, data: result.data });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Gagal membatalkan distribusi.' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const id = String(body?.id || '').trim();
    const action = String(body?.action || '').trim();

    if (!id || action !== 'restore') {
      return NextResponse.json(
        { success: false, error: 'Aksi restore dan id pembatalan wajib diisi.' },
        { status: 400 }
      );
    }

    const actor = resolveActor(req);
    const result = await restoreDistributionCancellation(id, actor);
    if (result.error || !result.data) {
      return NextResponse.json(
        { success: false, error: result.error || 'Gagal memulihkan item.' },
        { status: 404 }
      );
    }

    await auditMutation(req, {
      entityType: 'TRANSFER',
      entityTitle: `Pulihkan distribusi: ${result.data.item_name}`,
      entityId: result.data.id,
      actionType: 'RESTORE',
      details: `Mengembalikan item ${result.data.item_name}${result.data.ro_number ? ` (RO ${result.data.ro_number})` : ''} ke antrean distribusi.`,
      previousState: {
        queue_key: result.data.queue_key,
        reason_note: result.data.reason_note,
        cancelled_by: result.data.cancelled_by,
        cancelled_at: result.data.cancelled_at,
      },
      newState: { restored_at: result.data.restored_at, restored_by: result.data.restored_by },
    }).catch((auditErr) => {
      console.error('[distribution-cancellations] Gagal mencatat audit pemulihan:', auditErr);
    });

    invalidateHeavyReads();
    return NextResponse.json({ success: true, data: result.data });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Gagal memulihkan item.' },
      { status: 500 }
    );
  }
}