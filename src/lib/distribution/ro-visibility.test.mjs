import test from 'node:test';
import assert from 'node:assert/strict';
import { isRoDistributionFinalized, isRoFinalizedForActiveList, isRoItemPendingForDistribution, isStaleUnprocessedSheetRo } from './ro-visibility.ts';

test('RO on proses tetap tampil di Kelola RO', () => {
  assert.equal(
    isRoFinalizedForActiveList({
      status: 'INPUT_SYSTEM',
      current_stage: 'REQUEST_ORDER',
      items: [{ stock_source: 'ON_PROSES' }],
    }),
    false
  );
});

test('RO dengan item Ready Stock tetap tampil di Kelola RO', () => {
  assert.equal(
    isRoFinalizedForActiveList({
      status: 'READY_STOCK',
      current_stage: 'READY_STOCK',
      items: [{ stock_source: 'GUDANG_SCGA' }],
    }),
    false
  );
});

test('RO dengan item butuh PR tetap tampil di Kelola RO', () => {
  assert.equal(
    isRoFinalizedForActiveList({
      status: 'NEED_PR',
      current_stage: 'KELOLA_PR',
      items: [{ stock_source: 'PR_VENDOR' }],
    }),
    false
  );
});

test('RO yang sudah Aset Sampai disembunyikan dari daftar aktif', () => {
  assert.equal(
    isRoFinalizedForActiveList({
      status: 'CHECKLIST_DONE',
      current_stage: 'ASET_SAMPAI',
      items: [{ stock_source: 'GUDANG_SCGA' }],
    }),
    true
  );
});

test('RO Aset Sampai dengan item ON_PROSES tetap tampil sampai dialokasikan', () => {
  assert.equal(
    isRoFinalizedForActiveList({
      status: 'CHECKLIST_DONE',
      current_stage: 'ASET_SAMPAI',
      items: [
        { stock_source: 'GUDANG_SCGA' },
        { stock_source: 'ON_PROSES', quantity_fulfilled: 0 },
      ],
    }),
    false
  );
});

test('RO final dengan item ON_PROSES tetap tampil untuk pembersihan', () => {
  assert.equal(
    isRoFinalizedForActiveList({
      status: 'COMPLETED',
      current_stage: 'SELESAI',
      items: [{ stock_source: 'ON_PROSES' }],
    }),
    false
  );
});

test('RO Aset Sampai yang hanya menyisakan item PR tetap disembunyikan', () => {
  assert.equal(
    isRoFinalizedForActiveList({
      status: 'CHECKLIST_DONE',
      current_stage: 'ASET_SAMPAI',
      items: [{ stock_source: 'PR_VENDOR' }],
    }),
    true
  );
});

test('RO batal tetap disembunyikan walau masih ada item ON_PROSES', () => {
  assert.equal(
    isRoFinalizedForActiveList({
      status: 'CANCELLED',
      current_stage: 'DIBATALKAN',
      items: [{ stock_source: 'ON_PROSES' }],
    }),
    true
  );
});

test('RO tahap checklist/update SLA juga keluar dari daftar aktif', () => {
  assert.equal(
    isRoFinalizedForActiveList({
      status: 'CHECKLIST_DONE',
      current_stage: 'CHECKLIST',
      items: [{ stock_source: 'GUDANG_SCGA' }],
    }),
    true
  );
  assert.equal(
    isRoFinalizedForActiveList({
      status: 'CHECKLIST_DONE',
      current_stage: 'UPDATE_SLA',
      items: [{ stock_source: 'GUDANG_SCGA' }],
    }),
    true
  );
});

test('RO yang masih Ready Antar tetap tampil sampai aset sampai', () => {
  assert.equal(
    isRoFinalizedForActiveList({
      status: 'IN_DELIVERY',
      current_stage: 'SURAT_JALAN',
      items: [{ stock_source: 'GUDANG_SCGA' }],
    }),
    false
  );
});

test('RO yang sudah selesai disembunyikan dari daftar aktif', () => {
  assert.equal(
    isRoFinalizedForActiveList({
      status: 'COMPLETED',
      current_stage: 'SELESAI',
      items: [{ stock_source: 'GUDANG_SCGA' }],
    }),
    true
  );
});

test('RO yang dibatalkan disembunyikan', () => {
  assert.equal(
    isRoFinalizedForActiveList({
      status: 'REJECTED',
      current_stage: 'DIBATALKAN',
      items: [{ stock_source: 'CANCELLED' }],
    }),
    true
  );
});

test('RO yang semua itemnya dibatalkan disembunyikan', () => {
  assert.equal(
    isRoFinalizedForActiveList({
      status: 'PENDING',
      current_stage: 'REQUEST_ORDER',
      items: [{ stock_source: 'CANCELLED' }, { stock_source: 'CANCELLED' }],
    }),
    true
  );
});

test('RO sheet stale tanpa progres disembunyikan dari daftar aktif', () => {
  assert.equal(
    isStaleUnprocessedSheetRo({
      source_type: 'GOOGLE_SHEET',
      is_stale: true,
      status: 'INPUT_SYSTEM',
      current_stage: 'REQUEST_ORDER',
      items: [{ stock_source: 'ON_PROSES', quantity_fulfilled: 0 }],
    }),
    true
  );
});

test('RO sheet stale yang sudah dialokasikan tetap tampil', () => {
  assert.equal(
    isStaleUnprocessedSheetRo({
      source_type: 'GOOGLE_SHEET',
      is_stale: true,
      status: 'READY_STOCK',
      current_stage: 'READY_STOCK',
      items: [{ stock_source: 'GUDANG_SCGA', quantity_fulfilled: 2 }],
    }),
    false
  );
});

test('RO sheet fresh dan RO manual tidak terpengaruh filter stale', () => {
  assert.equal(
    isStaleUnprocessedSheetRo({
      source_type: 'GOOGLE_SHEET',
      is_stale: false,
      status: 'INPUT_SYSTEM',
      current_stage: 'REQUEST_ORDER',
      items: [{ stock_source: 'ON_PROSES' }],
    }),
    false
  );
  assert.equal(
    isStaleUnprocessedSheetRo({
      source_type: 'MANUAL',
      is_stale: true,
      status: 'INPUT_SYSTEM',
      current_stage: 'REQUEST_ORDER',
      items: [{ stock_source: 'ON_PROSES' }],
    }),
    false
  );
});

test('antrean distribusi mengecualikan RO yang sudah sampai outlet walau item masih On Proses', () => {
  assert.equal(
    isRoDistributionFinalized({
      status: 'CHECKLIST_DONE',
      current_stage: 'ASET_SAMPAI',
      items: [
        { stock_source: 'GUDANG_SCGA' },
        { stock_source: 'ON_PROSES', quantity_fulfilled: 0 },
      ],
    }),
    true
  );
  assert.equal(
    isRoDistributionFinalized({
      status: 'COMPLETED',
      current_stage: 'SELESAI',
      items: [{ stock_source: 'GUDANG_SCGA' }],
    }),
    true
  );
});

test('antrean distribusi tetap memuat RO yang belum sampai outlet', () => {
  for (const stage of ['REQUEST_ORDER', 'KELOLA_PR', 'READY_STOCK', 'SURAT_JALAN']) {
    assert.equal(
      isRoDistributionFinalized({
        status: stage,
        current_stage: stage,
        items: [{ stock_source: 'GUDANG_SCGA' }],
      }),
      false,
      `tahap ${stage} harus tetap tampil`
    );
  }
});

test('antrean distribusi mengecualikan RO batal dan semua tahap final', () => {
  for (const stage of ['ASET_SAMPAI', 'CHECKLIST', 'CHECKLIST_DONE', 'UPDATE_SLA', 'SELESAI', 'COMPLETED', 'DIBATALKAN', 'REJECTED', 'CANCELLED']) {
    assert.equal(
      isRoDistributionFinalized({ status: stage, current_stage: stage }),
      true,
      `tahap ${stage} harus keluar dari antrean`
    );
  }
});
test('item Ready Stock pada RO final tetap tampil bila belum pernah didistribusikan', () => {
  assert.equal(
    isRoItemPendingForDistribution(
      { status: 'CHECKLIST_DONE', current_stage: 'ASET_SAMPAI' },
      { stock_source: 'GUDANG_SCGA', quantity_fulfilled: 0 }
    ),
    true
  );
  assert.equal(
    isRoItemPendingForDistribution(
      { status: 'COMPLETED', current_stage: 'SELESAI' },
      { stock_source: 'GUDANG_SCGA' }
    ),
    true
  );
});

test('item Ready Stock pada RO final yang sudah terpenuhi tidak tampil lagi', () => {
  assert.equal(
    isRoItemPendingForDistribution(
      { status: 'CHECKLIST_DONE', current_stage: 'ASET_SAMPAI' },
      { stock_source: 'GUDANG_SCGA', quantity_fulfilled: 2 }
    ),
    false
  );
});

test('item non Ready Stock dan RO batal tidak masuk antrean distribusi', () => {
  assert.equal(
    isRoItemPendingForDistribution(
      { status: 'READY_STOCK', current_stage: 'READY_STOCK' },
      { stock_source: 'PR_VENDOR', quantity_fulfilled: 0 }
    ),
    false
  );
  assert.equal(
    isRoItemPendingForDistribution(
      { status: 'DIBATALKAN', current_stage: 'DIBATALKAN' },
      { stock_source: 'GUDANG_SCGA', quantity_fulfilled: 0 }
    ),
    false,
    'RO batal tetap tidak tampil'
  );
});
