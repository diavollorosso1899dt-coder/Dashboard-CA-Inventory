import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isTransferReceived,
  resolveOutletReceivedDate,
} from './sla-received-date.ts';

function match(overrides = {}) {
  return {
    transfer: {
      status: 'RECEIVED',
      received_date: '2026-12-07',
      transfer_date: '2026-12-05',
      ...overrides,
    },
    item: { item_name: 'saringan mie' },
  };
}

test('transfer RECEIVED memakai tanggal terima outlet', () => {
  assert.equal(resolveOutletReceivedDate(match()), '2026-12-07');
  assert.equal(isTransferReceived(match()), true);
});

test('transfer RECEIVED tanpa tanggal terima memakai tanggal kirim', () => {
  assert.equal(
    resolveOutletReceivedDate(match({ received_date: null })),
    '2026-12-05'
  );
});

test('transfer belum diterima tidak menghasilkan tanggal terima outlet', () => {
  for (const status of ['IN_TRANSIT', 'SHIPPED', 'PENDING', 'CANCELLED']) {
    assert.equal(resolveOutletReceivedDate(match({ status })), null, status);
    assert.equal(isTransferReceived(match({ status })), false, status);
  }
});

test('tanpa dokumen transfer tidak ada tanggal terima outlet', () => {
  assert.equal(resolveOutletReceivedDate(null), null);
  assert.equal(resolveOutletReceivedDate(undefined), null);
});

test('status DELIVERED dan COMPLETED dianggap diterima', () => {
  assert.equal(isTransferReceived(match({ status: 'DELIVERED' })), true);
  assert.equal(isTransferReceived(match({ status: 'COMPLETED' })), true);
});