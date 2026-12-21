import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getPendingDeliveryItems,
  validateDeliveryFinalization,
} from './ro-finalize-guard.ts';

test('RO boleh final bila semua item aktif sudah diterima penuh', () => {
  const result = validateDeliveryFinalization([
    { item_name: 'Meja', stock_source: 'GUDANG_SCGA', quantity_ordered: 2, quantity_fulfilled: 2 },
    { item_name: 'Kursi', stock_source: 'GUDANG_SCGA', quantity_ordered: 3, quantity_fulfilled: 3 },
  ]);
  assert.equal(result.ok, true);
});

test('item yang dibatalkan tidak menghalangi RO final', () => {
  const result = validateDeliveryFinalization([
    { item_name: 'Meja', stock_source: 'GUDANG_SCGA', quantity_ordered: 2, quantity_fulfilled: 2 },
    { item_name: 'Spatula', stock_source: 'CANCELLED', quantity_ordered: 1, quantity_fulfilled: 0 },
  ]);
  assert.equal(result.ok, true);
});

test('RO ditolak final bila ada item yang belum terpenuhi', () => {
  const result = validateDeliveryFinalization([
    { item_name: 'Meja', stock_source: 'GUDANG_SCGA', quantity_ordered: 2, quantity_fulfilled: 2 },
    { item_name: 'Spatula silikon', stock_source: 'ON_PROSES', quantity_ordered: 1, quantity_fulfilled: 0 },
  ]);
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.match(result.error, /Spatula silikon/);
    assert.deepEqual(result.pendingItemNames, ['Spatula silikon']);
  }
});

test('received_qty juga dihitung sebagai bukti penerimaan', () => {
  const result = validateDeliveryFinalization([
    { item_name: 'Meja', stock_source: 'GUDANG_SCGA', quantity_ordered: 2, quantity_fulfilled: 0, received_qty: 2 },
  ]);
  assert.equal(result.ok, true);
});

test('daftar pending mengabaikan item CANCELLED dan item yang sudah penuh', () => {
  const pending = getPendingDeliveryItems([
    { item_name: 'A', stock_source: 'ON_PROSES', quantity_ordered: 1, quantity_fulfilled: 0 },
    { item_name: 'B', stock_source: 'CANCELLED', quantity_ordered: 1, quantity_fulfilled: 0 },
    { item_name: 'C', stock_source: 'GUDANG_SCGA', quantity_ordered: 1, quantity_fulfilled: 1 },
  ]);
  assert.deepEqual(pending.map((item) => item.item_name), ['A']);
});