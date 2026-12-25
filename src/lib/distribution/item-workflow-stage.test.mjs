import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveItemWorkflowStage } from './item-workflow-stage.ts';

test('item yang sudah diterima outlet menampilkan DITERIMA OUTLET', () => {
  assert.equal(
    resolveItemWorkflowStage({
      stock_source: 'GUDANG_SCGA',
      quantity_ordered: 2,
      quantity_fulfilled: 2,
      received_quantity: 2,
      received_date: '2026-12-11',
      shipping_date: '2026-12-11',
    }),
    'DITERIMA OUTLET'
  );
});

test('item yang sudah dikirim tetapi belum diterima menampilkan DALAM PENGIRIMAN', () => {
  assert.equal(
    resolveItemWorkflowStage({
      stock_source: 'GUDANG_SCGA',
      quantity_ordered: 2,
      quantity_fulfilled: 2,
      shipping_date: '2026-12-11',
    }),
    'DALAM PENGIRIMAN'
  );
});

test('item terpenuhi tanpa Surat Jalan menampilkan SIAP KIRIM', () => {
  assert.equal(
    resolveItemWorkflowStage({
      stock_source: 'GUDANG_SCGA',
      quantity_ordered: 2,
      quantity_fulfilled: 2,
    }),
    'SIAP KIRIM'
  );
});

test('item ON_PROSES/PR_VENDOR menampilkan sumber pengadaannya', () => {
  assert.equal(
    resolveItemWorkflowStage({
      stock_source: 'ON_PROSES',
      quantity_ordered: 1,
      quantity_fulfilled: 0,
    }),
    'ON PROSES'
  );
  assert.equal(
    resolveItemWorkflowStage({
      stock_source: 'PR_VENDOR',
      quantity_ordered: 1,
      quantity_fulfilled: 0,
    }),
    'PR VENDOR'
  );
});

test('item Ready Stock yang belum terpenuhi menampilkan BELUM KIRIM', () => {
  assert.equal(
    resolveItemWorkflowStage({
      stock_source: 'GUDANG_SCGA',
      quantity_ordered: 2,
      quantity_fulfilled: 1,
    }),
    'BELUM KIRIM'
  );
});

test('received_quantity tanpa bukti transfer tidak dianggap diterima outlet', () => {
  assert.equal(
    resolveItemWorkflowStage({
      stock_source: 'GUDANG_SCGA',
      quantity_ordered: 1,
      quantity_fulfilled: 1,
      received_quantity: 1,
    }),
    'SIAP KIRIM'
  );
});

test('item CANCELLED menampilkan DIBATALKAN', () => {
  assert.equal(
    resolveItemWorkflowStage({
      stock_source: 'CANCELLED',
      quantity_ordered: 1,
      quantity_fulfilled: 0,
    }),
    'DIBATALKAN'
  );
});