import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDistributionItemAction,
  isStuckDistributionItem,
  normalizeItemActionNote,
} from './item-actions.ts';

function makeRo(overrides = {}) {
  return {
    id: 'ro-1',
    ro_number: 'RO-1',
    branch_name: 'Outlet A',
    status: 'CHECKLIST_DONE',
    current_stage: 'ASET_SAMPAI',
    items: [],
    ...overrides,
  };
}

function makeItem(overrides = {}) {
  return {
    id: 'item-1',
    item_name: 'Spatula silikon',
    stock_source: 'ON_PROSES',
    quantity_ordered: 1,
    quantity_fulfilled: 0,
    notes: 'masih validasi',
    ...overrides,
  };
}

test('item ON_PROSES/PR yang belum terpenuhi pada RO final dianggap tertahan', () => {
  assert.equal(isStuckDistributionItem(makeRo(), makeItem()), true);
  assert.equal(
    isStuckDistributionItem(makeRo(), makeItem({ stock_source: 'PR_VENDOR' })),
    true
  );
});

test('item yang sudah Ready Stock, sudah terpenuhi, atau RO belum final tidak termasuk', () => {
  assert.equal(
    isStuckDistributionItem(makeRo(), makeItem({ stock_source: 'GUDANG_SCGA' })),
    false
  );
  assert.equal(
    isStuckDistributionItem(makeRo(), makeItem({ quantity_fulfilled: 1 })),
    false
  );
  assert.equal(
    isStuckDistributionItem(
      makeRo({ status: 'READY_STOCK', current_stage: 'READY_STOCK' }),
      makeItem()
    ),
    false
  );
  assert.equal(
    isStuckDistributionItem(makeRo({ status: 'DIBATALKAN' }), makeItem()),
    false
  );
});

test('catatan wajib untuk pembatalan, opsional untuk alokasi', () => {
  assert.equal(normalizeItemActionNote('CANCEL', '  ').ok, false);
  assert.equal(normalizeItemActionNote('CANCEL', 'tidak jadi').ok, true);
  assert.equal(normalizeItemActionNote('ALLOCATE', '').ok, true);
  assert.equal(normalizeItemActionNote('ALLOCATE', 'x'.repeat(501)).ok, false);
});

test('pembatalan menandai item CANCELLED dan menyimpan alasan', () => {
  const next = applyDistributionItemAction(makeItem(), 'CANCEL', 'tidak jadi', {
    actorName: 'Super User',
    at: '2026-12-21T00:00:00.000Z',
  });

  assert.equal(next.stock_source, 'CANCELLED');
  assert.equal(next.cancel_reason, 'tidak jadi');
  assert.equal(next.cancelled_by, 'Super User');
  assert.match(String(next.notes), /Dibatalkan: tidak jadi/);
  assert.equal(next.item_name, 'Spatula silikon');
});

test('alokasi mengubah item menjadi Ready Stock dan masuk antrean', () => {
  const next = applyDistributionItemAction(makeItem(), 'ALLOCATE', 'stok tersedia', {
    actorName: 'Super User',
    at: '2026-12-21T00:00:00.000Z',
  });

  assert.equal(next.stock_source, 'GUDANG_SCGA');
  assert.equal(next.quantity_fulfilled, 0);
  assert.equal(next.received_qty, 0);
  assert.deepEqual(next.received_from, []);
  assert.equal(next.allocated_from_procurement, true);
  assert.equal(next.allocated_by, 'Super User');
  assert.match(String(next.notes), /Alokasi stok: stok tersedia/);
});