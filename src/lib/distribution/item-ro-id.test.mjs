import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveItemRoId } from './item-ro-id.ts';

test('RO ID memakai nomor RO pada item', () => {
  assert.equal(resolveItemRoId({ ro_nomor: 'RO-109714' }, {}), 'RO-109714');
  assert.equal(resolveItemRoId({ ro_number: 'RO-108651' }, {}), 'RO-108651');
});

test('RO ID dari catatan item diutamakan daripada referensi DIST dokumen', () => {
  assert.equal(
    resolveItemRoId(
      {
        ro_nomor: 'DIST/2026/1109',
        notes: 'No. RO: RO-109714 • Pemohon: Logistik',
      },
      { ro_nomor: 'DIST/2026/1109' }
    ),
    'RO-109714'
  );
});

test('nomor RO pada catatan tanpa prefix dinormalkan', () => {
  assert.equal(resolveItemRoId({ notes: 'RO 108.651' }, {}), 'RO-108.651');
});

test('referensi DIST saja bukan RO ID', () => {
  assert.equal(
    resolveItemRoId(
      { ro_nomor: 'DIST/2026/9118', ro_number: 'DIST/2026/9118', notes: 'RO ulang' },
      { ro_nomor: 'DIST/2026/9118', ro_number: 'DIST/2026/9118' }
    ),
    '-'
  );
});

test('tanpa data RO menghasilkan tanda hubung', () => {
  assert.equal(resolveItemRoId({}, {}), '-');
  assert.equal(resolveItemRoId({ notes: 'tanpa referensi' }, {}), '-');
});

test('source_ro_number hasil server dipakai bila ada', () => {
  assert.equal(
    resolveItemRoId({ source_ro_number: 'RO-108651', ro_nomor: 'DIST/2026/9118' }, {}),
    'RO-108651'
  );
});