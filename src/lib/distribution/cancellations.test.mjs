import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildActiveCancellationKeySet,
  buildAssetQueueKey,
  buildQueueAssetCancellationKey,
  buildRoItemQueueKey,
  isQueueAssetCancelled,
  normalizeCancellationRequest,
  normalizeCancellationName,
} from './cancellations.ts';

test('kunci item RO stabil terhadap spasi dan huruf besar/kecil', () => {
  assert.equal(
    buildRoItemQueueKey(' ro-00055 ', 'Kursi   Playground '),
    buildRoItemQueueKey('RO-00055', 'kursi playground')
  );
  assert.equal(normalizeCancellationName('  Meja  Lipat '), 'meja lipat');
});

test('kunci aset Monitoring memakai id aset', () => {
  assert.equal(buildAssetQueueKey('abc-123'), 'asset:abc-123');
});

test('kunci baris antrean membedakan RO dan aset Monitoring', () => {
  assert.equal(
    buildQueueAssetCancellationKey({
      id: 'ro-ro1-item1',
      external_id: 'RO-00055',
      item_name: 'Kursi Playground',
    }),
    'ro:RO-00055:kursi playground'
  );
  assert.equal(
    buildQueueAssetCancellationKey({
      id: 'asset-uuid',
      external_id: 'SHEET-9',
      item_name: 'Meja',
    }),
    'asset:asset-uuid'
  );
});

test('hanya pembatalan aktif yang menyembunyikan item', () => {
  const set = buildActiveCancellationKeySet([
    { queue_key: 'ro:RO-1:meja', restored_at: null },
    { queue_key: 'ro:RO-1:kursi', restored_at: '2026-12-18T00:00:00.000Z' },
  ]);

  assert.equal(set.has('ro:RO-1:meja'), true);
  assert.equal(set.has('ro:RO-1:kursi'), false);

  const asset = { id: 'ro-ro1-item1', external_id: 'RO-1', item_name: 'Meja' };
  assert.equal(isQueueAssetCancelled(asset, set), true);
});

test('validasi pembatalan mewajibkan catatan dan item', () => {
  const noItems = normalizeCancellationRequest({ reason_note: 'Stok habis' });
  assert.equal(noItems.ok, false);

  const noNote = normalizeCancellationRequest({
    items: [{ queue_key: 'ro:RO-1:meja', item_name: 'Meja' }],
    reason_note: '   ',
  });
  assert.equal(noNote.ok, false);

  const ok = normalizeCancellationRequest({
    items: [
      {
        source_type: 'RO_ITEM',
        ro_number: 'RO-1',
        item_name: 'Meja',
        branch_name: 'Outlet A',
        quantity: 2,
      },
    ],
    reason_code: 'BARANG_RUSAK',
    reason_note: 'Kaki meja patah saat pengecekan gudang',
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.value.items[0].queue_key, 'ro:RO-1:meja');
    assert.equal(ok.value.reason_code, 'BARANG_RUSAK');
    assert.equal(ok.value.items[0].quantity, 2);
  }
});

test('kode alasan tak dikenal jatuh ke LAINNYA dan item duplikat diabaikan', () => {
  const result = normalizeCancellationRequest({
    items: [
      { source_type: 'RO_ITEM', ro_number: 'RO-1', item_name: 'Meja' },
      { source_type: 'RO_ITEM', ro_number: 'RO-1', item_name: 'meja' },
    ],
    reason_code: 'NGAWUR',
    reason_note: 'Batal kirim',
  });

  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.value.items.length, 1);
    assert.equal(result.value.reason_code, 'LAINNYA');
  }
});