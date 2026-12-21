import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canReopenDistributionItems,
  canReopenDistributionItem,
  hasDistributionTransferForItem,
  isReopenableItemShape,
  resetReopenItemFulfillment,
} from './reopen-item.ts';

function makeRo(overrides = {}) {
  return {
    id: 'ro-1',
    ro_number: 'RO-1',
    branch_name: 'Outlet A',
    region: 'KALBAR',
    status: 'CHECKLIST_DONE',
    current_stage: 'KELOLA_PR',
    request_date: '2026-12-09',
    target_delivery_date: '2026-12-19',
    items: [],
    ...overrides,
  };
}

function makeItem(overrides = {}) {
  return {
    id: 'item-1',
    item_name: 'Meja',
    stock_source: 'GUDANG_SCGA',
    quantity_ordered: 2,
    quantity_fulfilled: 2,
    notes: '',
    ...overrides,
  };
}

test('hanya role Super User yang boleh mengembalikan item', () => {
  assert.equal(canReopenDistributionItems('Super User'), true);
  assert.equal(canReopenDistributionItems('super_user'), true);
  assert.equal(canReopenDistributionItems('Admin'), false);
  assert.equal(canReopenDistributionItems('User'), false);
  assert.equal(canReopenDistributionItems('System'), false);
  assert.equal(canReopenDistributionItems(undefined), false);
});

test('item Ready Stock terpenuhi penuh pada RO final bisa dikembalikan', () => {
  assert.equal(isReopenableItemShape(makeRo(), makeItem()), true);
});

test('item parsial, bukan Ready Stock, atau RO batal tidak bisa dikembalikan', () => {
  assert.equal(
    isReopenableItemShape(makeRo(), makeItem({ quantity_fulfilled: 1 })),
    false
  );
  assert.equal(
    isReopenableItemShape(makeRo(), makeItem({ stock_source: 'PR_VENDOR' })),
    false
  );
  assert.equal(
    isReopenableItemShape(makeRo({ current_stage: 'DIBATALKAN' }), makeItem()),
    false
  );
  assert.equal(
    isReopenableItemShape(makeRo({ status: 'REJECTED' }), makeItem()),
    false
  );
});

test('RO yang masih berjalan tidak perlu dikembalikan karena sudah di antrean', () => {
  assert.equal(
    isReopenableItemShape(
      makeRo({ status: 'READY_STOCK', current_stage: 'READY_STOCK' }),
      makeItem()
    ),
    false
  );
});

test('item yang sudah punya transfer dengan asset_id sama tidak bisa dikembalikan', () => {
  const ro = makeRo();
  const item = makeItem();
  const transfers = [
    {
      to_location: 'Outlet A',
      status: 'RECEIVED',
      transfer_date: '2026-12-15',
      items: [{ asset_id: 'ro-ro-1-item-1', item_name: 'Meja' }],
    },
  ];

  assert.equal(hasDistributionTransferForItem(ro, item, transfers), true);
  assert.equal(canReopenDistributionItem(ro, item, transfers), false);
});

test('transfer dengan referensi RO pada catatan item dianggap sudah terdistribusi', () => {
  const ro = makeRo();
  const item = makeItem();
  const transfers = [
    {
      to_location: 'Outlet A',
      status: 'RECEIVED',
      transfer_date: '2026-12-15',
      items: [{ item_name: 'Meja', notes: 'No. RO: RO-1' }],
    },
  ];

  assert.equal(hasDistributionTransferForItem(ro, item, transfers), true);
});

test('transfer legacy tanpa ID dipakai hanya bila tanggalnya dalam rentang RO', () => {
  const ro = makeRo();
  const item = makeItem();

  const inRange = [
    {
      to_location: 'Outlet A',
      status: 'RECEIVED',
      transfer_date: '2026-12-15',
      items: [{ item_name: 'Meja' }],
    },
  ];
  const outsideRange = [
    {
      to_location: 'Outlet A',
      status: 'RECEIVED',
      transfer_date: '2026-11-04',
      items: [{ item_name: 'Meja' }],
    },
  ];

  assert.equal(hasDistributionTransferForItem(ro, item, inRange), true);
  assert.equal(hasDistributionTransferForItem(ro, item, outsideRange), false);
  assert.equal(canReopenDistributionItem(ro, item, outsideRange), true);
});

test('transfer batal tidak menghalangi pengembalian ke antrean', () => {
  const transfers = [
    {
      to_location: 'Outlet A',
      status: 'CANCELLED',
      transfer_date: '2026-12-15',
      items: [{ asset_id: 'ro-ro-1-item-1', item_name: 'Meja' }],
    },
  ];

  assert.equal(hasDistributionTransferForItem(makeRo(), makeItem(), transfers), false);
});

test('reset hanya mengubah kuantitas terpenuhi dan jejak penerimaan', () => {
  const reset = resetReopenItemFulfillment({
    id: 'item-1',
    item_name: 'Meja',
    quantity_ordered: 2,
    quantity_fulfilled: 2,
    received_qty: 2,
    received_from: ['ti-1'],
    stock_source: 'GUDANG_SCGA',
    unit: 'unit',
    notes: 'catatan asli',
  });

  assert.equal(reset.quantity_fulfilled, 0);
  assert.equal(reset.received_qty, 0);
  assert.deepEqual(reset.received_from, []);
  assert.equal(reset.item_name, 'Meja');
  assert.equal(reset.stock_source, 'GUDANG_SCGA');
  assert.equal(reset.unit, 'unit');
  assert.equal(reset.notes, 'catatan asli');
});