import { NextRequest, NextResponse } from 'next/server';
import { getMasterAssetCatalog } from '@/lib/supabase/server';
import { findMasterSpecification } from '@/lib/master/find-spec';

export const dynamic = 'force-dynamic';

/** Ambil spesifikasi item dari katalog Master Aset hasil sinkronisasi sheet. */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const itemName = String(body?.itemName || '').trim();
    if (!itemName) {
      return NextResponse.json(
        { success: false, message: 'Nama item wajib diisi.' },
        { status: 400 }
      );
    }

    const catalog = await getMasterAssetCatalog();
    const specification = findMasterSpecification(catalog, itemName);

    if (!specification) {
      return NextResponse.json({
        success: false,
        message: `Spesifikasi "${itemName}" tidak ditemukan di sheet.`,
      });
    }

    return NextResponse.json({ success: true, itemName, specification });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err?.message || 'Gagal mengambil spesifikasi dari sheet.' },
      { status: 500 }
    );
  }
}