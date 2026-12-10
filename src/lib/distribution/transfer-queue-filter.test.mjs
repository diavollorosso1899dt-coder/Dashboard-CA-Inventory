import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildBranchItemKey,
  buildBranchRoItemKey,
  buildTransferredKeyIndex,
  extractRoRefFromNotes,
  isDistributionBranchHidden,
  isMonitoringAssetReadyForQueue,
  shouldHideHiddenBranch,
  isReadyAssetTransferred,
  linkManualTransferItems,
} from './transfer-queue-filter.ts';

const BRANCH = 'Bebek Boedjang Sumatra';

function makeAsset(overrides = {}) {
  return {
    id: 'ro-ba701511-c50d-494b-a0f7-c91f1383c830-roi-108651-8-7',
    external_id: 'RO-108651',
    branch_name: BRANCH,
    item_name: 'selang gas',
    ...overrides,
  };
}

test('extractRoRefFromNotes menormalkan berbagai penulisan RO', () => {
  assert.equal(extractRoRefFromNotes('No. RO: RO-108651 • Pemohon: Logistik'), '108651');
  assert.equal(extractRoRefFromNotes('RO 108.651'), '108651');
  assert.equal(extractRoRefFromNotes('tanpa referensi'), '');
  assert.equal(extractRoRefFromNotes(null), '');
});

test('item nama sama dari RO berbeda tidak tersembunyi', () => {
  const index = buildTransferredKeyIndex([
    {
      to_location: BRANCH,
      status: 'RECEIVED',
      items: [
        {
          asset_id: 'ro-bc5f567a-d533-46d2-982c-1b8b98bb10dc-roi-104259-7-4',
          item_name: 'selang gas',
          notes: 'No. RO: RO-104259 • Pemohon: Logistik Kalbar via Spreadsheet',
        },
      ],
    },
  ]);

  assert.equal(isReadyAssetTransferred(makeAsset(), index), false);
});

test('asset ID yang sama tetap tersembunyi', () => {
  const index = buildTransferredKeyIndex([
    {
      to_location: BRANCH,
      status: 'RECEIVED',
      items: [
        {
          asset_id: 'ro-ba701511-c50d-494b-a0f7-c91f1383c830-roi-108651-2-1',
          item_name: 'cekak selang gas',
          notes: 'No. RO: RO-108651 • Pemohon: Logistik Kalbar via Spreadsheet',
        },
      ],
    },
  ]);

  assert.equal(
    isReadyAssetTransferred(
      makeAsset({
        id: 'ro-ba701511-c50d-494b-a0f7-c91f1383c830-roi-108651-2-1',
        item_name: 'cekak selang gas',
      }),
      index
    ),
    true
  );
});

test('kunci cabang + RO + item yang sama tetap tersembunyi', () => {
  const index = buildTransferredKeyIndex([
    {
      to_location: BRANCH,
      status: 'IN_TRANSIT',
      items: [
        {
          asset_id: null,
          item_name: 'selang gas',
          notes: 'No. RO: RO-108651',
        },
      ],
    },
  ]);

  assert.equal(isReadyAssetTransferred(makeAsset(), index), true);
});

test('RO berbeda dengan nama item sama tidak tersembunyi meski kunci lama ada', () => {
  const index = buildTransferredKeyIndex(
    [],
    [buildBranchItemKey(BRANCH, 'selang gas'), buildBranchRoItemKey(BRANCH, 'RO-104259', 'selang gas')]
  );

  assert.equal(isReadyAssetTransferred(makeAsset(), index), false);
});

test('transfer legacy tanpa asset ID dan tanpa RO memakai fallback nama item', () => {
  const index = buildTransferredKeyIndex([
    {
      to_location: BRANCH,
      status: 'RECEIVED',
      items: [{ asset_id: null, item_name: 'selang gas', notes: null }],
    },
  ]);

  assert.equal(
    isReadyAssetTransferred(makeAsset({ id: null, external_id: null }), index),
    true
  );
  // Aset yang punya referensi RO tidak boleh tersembunyi oleh fallback legacy.
  assert.equal(isReadyAssetTransferred(makeAsset(), index), false);
});

test('transfer CANCELLED tidak menyembunyikan item', () => {
  const index = buildTransferredKeyIndex([
    {
      to_location: BRANCH,
      status: 'CANCELLED',
      items: [
        {
          asset_id: 'ro-ba701511-c50d-494b-a0f7-c91f1383c830-roi-108651-8-7',
          item_name: 'selang gas',
          notes: 'No. RO: RO-108651',
        },
      ],
    },
  ]);

  assert.equal(isReadyAssetTransferred(makeAsset(), index), false);
});

test('item manual dihubungkan ke satu aset antrean yang cocok', () => {
  const linked = linkManualTransferItems(
    [{ item_name: 'selang gas', notes: null }],
    [makeAsset({ notes: 'No. RO: RO-108651 • Pemohon: Logistik' })],
    BRANCH
  );

  assert.equal(linked[0].asset_id, makeAsset().id);
  assert.equal(extractRoRefFromNotes(linked[0].notes), '108651');
  assert.equal(isReadyAssetTransferred(makeAsset(), buildTransferredKeyIndex([], [linked[0].asset_id])), true);
});

test('item manual tidak dihubungkan bila kandidat lebih dari satu', () => {
  const linked = linkManualTransferItems(
    [{ item_name: 'selang gas', notes: null }],
    [
      makeAsset({ id: 'asset-a', external_id: 'RO-1' }),
      makeAsset({ id: 'asset-b', external_id: 'RO-2' }),
    ],
    BRANCH
  );

  assert.equal(linked[0].asset_id, undefined);
});

test('item manual tidak dihubungkan bila cabang tujuan berbeda', () => {
  const linked = linkManualTransferItems(
    [{ item_name: 'selang gas', notes: null }],
    [makeAsset()],
    'Outlet Lain'
  );

  assert.equal(linked[0].asset_id, undefined);
});

test('branch GA disembunyikan dari antrean distribusi', () => {
  for (const branch of ['GA', 'ga', ' GA ', 'Ga']) {
    assert.equal(isDistributionBranchHidden(branch), true, `${branch} harus disembunyikan`);
  }
});

test('branch lain tetap tampil di antrean distribusi', () => {
  for (const branch of ['Gudang Pusat SCGA', 'Bebek Boedjang Sumatra', 'GAP', 'Soto Semar Ayani 2']) {
    assert.equal(isDistributionBranchHidden(branch), false, `${branch} harus tetap tampil`);
  }
  assert.equal(isDistributionBranchHidden(null), false);
  assert.equal(isDistributionBranchHidden(''), false);
});

test('RO ditutup transfer legacy tanpa link bila tanggal kirim dalam rentang RO', () => {
  const index = buildTransferredKeyIndex([
    {
      to_location: 'Bebek Boedjang Merdeka',
      status: 'RECEIVED',
      transfer_date: '2026-11-20',
      items: [{ item_name: 'Sapu sawang', quantity: 1 }],
    },
  ]);

  assert.equal(
    isReadyAssetTransferred(
      {
        id: 'ro-123-roi-107124-4-1',
        external_id: 'RO-107124',
        branch_name: 'Bebek Boedjang Merdeka',
        item_name: 'Sapu sawang',
        request_date: '2026-11-20',
        target_delivery_date: '2026-11-24',
      },
      index
    ),
    true
  );
});

test('transfer legacy di luar rentang RO tidak menutup re-order baru', () => {
  const index = buildTransferredKeyIndex([
    {
      to_location: 'Bebek Boedjang Merdeka',
      status: 'RECEIVED',
      transfer_date: '2026-11-20',
      items: [{ item_name: 'Sapu sawang', quantity: 1 }],
    },
  ]);

  const reorder = {
    id: 'ro-456-roi-109999-1-1',
    external_id: 'RO-109999',
    branch_name: 'Bebek Boedjang Merdeka',
    item_name: 'Sapu sawang',
    request_date: '2026-12-10',
    target_delivery_date: '2026-12-15',
  };
  assert.equal(isReadyAssetTransferred(reorder, index), false);

  assert.equal(
    isReadyAssetTransferred(
      { ...reorder, request_date: '2026-11-21', target_delivery_date: '2026-11-24' },
      index
    ),
    false,
    'tanggal kirim sebelum request tidak dianggap cocok'
  );
});

test('transfer legacy tanpa tanggal RO tetap tidak menutup item ber-external ID', () => {
  const index = buildTransferredKeyIndex([
    {
      to_location: 'Bebek Boedjang Merdeka',
      status: 'RECEIVED',
      items: [{ item_name: 'Sapu sawang', quantity: 1 }],
    },
  ]);

  assert.equal(
    isReadyAssetTransferred(
      {
        id: 'ro-123-roi-107124-4-1',
        external_id: 'RO-107124',
        branch_name: 'Bebek Boedjang Merdeka',
        item_name: 'Sapu sawang',
      },
      index
    ),
    false
  );
});

test('branch GA disembunyikan untuk non-superuser', () => {
  for (const showHidden of [true, false]) {
    assert.equal(shouldHideHiddenBranch('GA', { isSuperUser: false, showHidden }), true);
  }
  assert.equal(shouldHideHiddenBranch('GA', {}), true);
});

test('superuser dapat menampilkan branch GA', () => {
  assert.equal(shouldHideHiddenBranch('GA', { isSuperUser: true, showHidden: false }), true);
  assert.equal(shouldHideHiddenBranch('GA', { isSuperUser: true, showHidden: true }), false);
});

test('branch biasa tidak pernah disembunyikan', () => {
  for (const branch of ['Bebek Boedjang Sumatra', 'Gudang Pusat SCGA', null]) {
    assert.equal(shouldHideHiddenBranch(branch, { isSuperUser: false }), false);
    assert.equal(shouldHideHiddenBranch(branch, { isSuperUser: true, showHidden: false }), false);
  }
});

test('aset monitoring berstatus Ready Antar masuk antrean', () => {
  assert.equal(isMonitoringAssetReadyForQueue({ item_delivery_status: 'Ready Antar' }), true);
  assert.equal(isMonitoringAssetReadyForQueue({ item_delivery_status: ' ready antar ' }), true);
});

test('aset monitoring bertanda is_system_transfer masuk antrean', () => {
  assert.equal(isMonitoringAssetReadyForQueue({ item_delivery_status: '', is_system_transfer: true }), true);
});

test('aset monitoring biasa tidak masuk antrean', () => {
  assert.equal(isMonitoringAssetReadyForQueue({ item_delivery_status: 'Terima Outlet', is_system_transfer: false }), false);
  assert.equal(isMonitoringAssetReadyForQueue({}), false);
  assert.equal(isMonitoringAssetReadyForQueue({ item_delivery_status: 'Ready Gudang SCGA' }), false);
});

test('item yang sudah punya asset_id tidak diubah', () => {
  const linked = linkManualTransferItems(
    [{ item_name: 'selang gas', asset_id: 'asset-asli', notes: 'catatan' }],
    [makeAsset()],
    BRANCH
  );

  assert.equal(linked[0].asset_id, 'asset-asli');
  assert.equal(linked[0].notes, 'catatan');
});
