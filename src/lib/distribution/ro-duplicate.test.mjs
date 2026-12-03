import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildRoDuplicateIndex,
  buildRoDuplicateKey,
  buildRoItemSignature,
  normalizeDuplicateRoId,
} from './ro-duplicate.ts';

function makeRo(overrides = {}) {
  return {
    id: 'ro-1',
    ro_number: 'RO-108651',
    raw_ro_id: '108651',
    branch_name: 'Bebek Boedjang Sumatra',
    request_date: '2026-11-28',
    target_delivery_date: '2026-12-02',
    items: [
      { item_name: 'selang gas', quantity_ordered: 10, unit: 'pcs' },
      { item_name: 'garpu', quantity_ordered: 60, unit: 'pcs' },
    ],
    ...overrides,
  };
}

test('normalizeDuplicateRoId menyamakan variasi penulisan RO ID', () => {
  assert.equal(normalizeDuplicateRoId('RO-108651'), '108651');
  assert.equal(normalizeDuplicateRoId('108651'), '108651');
  assert.equal(normalizeDuplicateRoId('RO 108.651'), '108651');
  assert.equal(normalizeDuplicateRoId('ro_108651'), '108651');
});

test('buildRoItemSignature mengabaikan urutan, huruf besar, dan spasi berlebih', () => {
  const a = buildRoItemSignature([
    { item_name: 'Selang Gas', quantity_ordered: 10, unit: 'PCS' },
    { item_name: '  garpu ', quantity_ordered: 60, unit: 'pcs' },
  ]);
  const b = buildRoItemSignature([
    { item_name: 'garpu', quantity_ordered: 60, unit: 'pcs' },
    { item_name: 'selang gas', quantity_ordered: 10, unit: 'pcs' },
  ]);

  assert.equal(a, b);
});

test('RO dengan kelima komponen sama dianggap duplikat', () => {
  const a = makeRo();
  const b = makeRo({ id: 'ro-2', ro_number: '108651', raw_ro_id: '108.651' });

  assert.equal(buildRoDuplicateKey(a), buildRoDuplicateKey(b));
});

test('RO ID sama tetapi tanggal Order berbeda bukan duplikat', () => {
  const a = makeRo();
  const b = makeRo({ request_date: '2026-11-29' });

  assert.notEqual(buildRoDuplicateKey(a), buildRoDuplicateKey(b));
});

test('RO ID sama tetapi tanggal Permintaan berbeda bukan duplikat', () => {
  const a = makeRo();
  const b = makeRo({ target_delivery_date: '2026-12-03' });

  assert.notEqual(buildRoDuplicateKey(a), buildRoDuplicateKey(b));
});

test('RO ID dan tanggal sama tetapi Cabang Outlet berbeda bukan duplikat', () => {
  const a = makeRo();
  const b = makeRo({ branch_name: 'Bebek Boedjang Ketapang' });

  assert.notEqual(buildRoDuplicateKey(a), buildRoDuplicateKey(b));
});

test('RO ID, tanggal, dan cabang sama tetapi item berbeda bukan duplikat', () => {
  const a = makeRo();
  const b = makeRo({
    items: [
      { item_name: 'selang gas', quantity_ordered: 10, unit: 'pcs' },
      { item_name: 'garpu', quantity_ordered: 59, unit: 'pcs' },
    ],
  });
  const c = makeRo({
    items: [
      { item_name: 'selang gas', quantity_ordered: 10, unit: 'pcs' },
      { item_name: 'garpu', quantity_ordered: 60, unit: 'unit' },
    ],
  });
  const d = makeRo({
    items: [
      { item_name: 'selang gas', quantity_ordered: 10, unit: 'pcs' },
      { item_name: 'sendok makan', quantity_ordered: 60, unit: 'pcs' },
    ],
  });

  assert.notEqual(buildRoDuplicateKey(a), buildRoDuplicateKey(b));
  assert.notEqual(buildRoDuplicateKey(a), buildRoDuplicateKey(c));
  assert.notEqual(buildRoDuplicateKey(a), buildRoDuplicateKey(d));
});

test('format tanggal yang berbeda tetap dianggap sama setelah dinormalisasi', () => {
  const a = makeRo({ request_date: '2026-11-28', target_delivery_date: '2026-12-02' });
  const b = makeRo({ request_date: '28/11/2026', target_delivery_date: '02/12/2026' });

  assert.equal(buildRoDuplicateKey(a), buildRoDuplicateKey(b));
});

test('buildRoDuplicateIndex hanya mengelompokkan RO dengan lima komponen sama', () => {
  const first = makeRo();
  const exactCopy = makeRo({ id: 'ro-2', ro_number: 'RO-108651' });
  const differentBranch = makeRo({ id: 'ro-3', branch_name: 'Bebek Boedjang Ketapang' });
  const differentDate = makeRo({ id: 'ro-4', target_delivery_date: '2026-12-05' });

  const index = buildRoDuplicateIndex([first, exactCopy, differentBranch, differentDate]);
  const duplicateGroups = [...index.values()].filter((group) => group.length > 1);

  assert.equal(index.size, 3);
  assert.equal(duplicateGroups.length, 1);
  assert.deepEqual(
    duplicateGroups[0].map((ro) => ro.id),
    ['ro-1', 'ro-2']
  );
});
