import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isRoRelevantForDistribution,
  projectRequestOrderForDistribution,
  projectRequestOrdersForDistribution,
  projectRequestOrderForSla,
} from './ro-projections.ts';

function makeRo(overrides = {}) {
  return {
    id: 'ro-1',
    ro_number: 'RO-CA-2026-0001',
    branch_name: 'Outlet Contoh',
    region: 'KALBAR',
    requester_name: 'Pemohon',
    request_date: '2026-01-02',
    target_delivery_date: '2026-01-20',
    status: 'PENDING',
    current_stage: 'REQUEST_ORDER',
    created_at: '2026-01-02T00:00:00.000Z',
    updated_at: '2026-01-02T00:00:00.000Z',
    items: [
      {
        id: 'item-1',
        item_name: 'Meja',
        quantity_ordered: 2,
        quantity_fulfilled: 0,
        stock_source: 'ON_PROSES',
        unit_price: 100000,
        item_type: 'FURNITURE',
      },
    ],
    ...overrides,
  };
}

test('RO ready stock relevan untuk antrean distribusi', () => {
  const ro = makeRo({
    items: [{ ...makeRo().items[0], stock_source: 'GUDANG_SCGA' }],
  });
  assert.equal(isRoRelevantForDistribution(ro), true);
});

test('RO tahap lanjut tetap relevan walau item belum ready', () => {
  assert.equal(isRoRelevantForDistribution(makeRo({ current_stage: 'SURAT_JALAN' })), true);
  assert.equal(isRoRelevantForDistribution(makeRo({ current_stage: 'READY_STOCK' })), true);
  assert.equal(isRoRelevantForDistribution(makeRo({ status: 'IN_DELIVERY' })), true);
});

test('RO baru dan RO batal tidak relevan', () => {
  assert.equal(isRoRelevantForDistribution(makeRo()), false);
  assert.equal(
    isRoRelevantForDistribution(makeRo({ current_stage: 'DIBATALKAN' })),
    false
  );
});

test('proyeksi distribusi mempertahankan item penuh hanya untuk RO relevan', () => {
  const relevant = makeRo({
    id: 'ro-rel',
    items: [{ ...makeRo().items[0], stock_source: 'GUDANG_SCGA' }],
  });
  const irrelevant = makeRo({ id: 'ro-new', ro_number: 'RO-CA-2026-0002' });

  const [a, b] = projectRequestOrdersForDistribution([relevant, irrelevant]);

  assert.equal(a.items.length, 1);
  assert.equal(a.items[0].unit_price, 100000);
  assert.equal(b.items.length, 0);
  assert.equal(b.ro_number, 'RO-CA-2026-0002');
  assert.equal(b.branch_name, 'Outlet Contoh');
  assert.equal(b.region, 'KALBAR');
});

test('proyeksi distribusi tidak mengubah objek RO relevan', () => {
  const ro = makeRo({ items: [{ ...makeRo().items[0], stock_source: 'GUDANG_SCGA' }] });
  assert.equal(projectRequestOrderForDistribution(ro), ro);
});

test('proyeksi SLA hanya membawa field yang dipakai dashboard', () => {
  const ro = projectRequestOrderForSla(
    makeRo({
      items: [
        {
          ...makeRo().items[0],
          specification: 'Kayu jati',
          unit: 'unit',
          pr_vendor_name: 'Vendor A',
          received_qty: 1,
          pr_po_number: 'PO-99',
          total_price: 200000,
        },
      ],
    })
  );

  assert.equal(ro.ro_number, 'RO-CA-2026-0001');
  assert.equal(ro.items[0].specification, 'Kayu jati');
  assert.equal(ro.items[0].unit, 'unit');
  assert.equal(ro.items[0].pr_vendor_name, 'Vendor A');
  assert.equal(ro.items[0].received_qty, 1);
  assert.equal(ro.items[0].unit_price, undefined);
  assert.equal(ro.items[0].total_price, undefined);
  assert.equal(ro.items[0].pr_po_number, undefined);
  assert.equal(ro.items[0].item_type, undefined);
});