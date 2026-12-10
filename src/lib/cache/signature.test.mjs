import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCacheSignature,
  isSameCacheSignature,
} from './signature.ts';

test('signature memakai jumlah baris dan updated_at terbaru', () => {
  const rows = [
    { id: 'a', updated_at: '2026-12-01T00:00:00Z' },
    { id: 'b', updated_at: '2026-12-03T00:00:00Z' },
    { id: 'c', updated_at: null },
    { id: 'd' },
  ];

  assert.deepEqual(computeCacheSignature(rows), {
    count: 4,
    maxUpdatedAt: '2026-12-03T00:00:00Z',
  });
});

test('signature kosong memakai max null tanpa error', () => {
  assert.deepEqual(computeCacheSignature([]), { count: 0, maxUpdatedAt: null });
  assert.deepEqual(computeCacheSignature(null), { count: 0, maxUpdatedAt: null });
  assert.deepEqual(computeCacheSignature(undefined), { count: 0, maxUpdatedAt: null });
});

test('signature sama hanya bila jumlah dan updated_at terbaru sama', () => {
  const base = { count: 10, maxUpdatedAt: '2026-12-03T00:00:00Z' };

  assert.equal(isSameCacheSignature(base, { ...base }), true);
  assert.equal(isSameCacheSignature(base, { ...base, count: 11 }), false);
  assert.equal(isSameCacheSignature(base, { ...base, maxUpdatedAt: '2026-12-04T00:00:00Z' }), false);
});

test('signature tidak dianggap sama bila salah satu sisi belum ada', () => {
  const base = { count: 10, maxUpdatedAt: '2026-12-03T00:00:00Z' };

  assert.equal(isSameCacheSignature(undefined, base), false);
  assert.equal(isSameCacheSignature(base, null), false);
  assert.equal(isSameCacheSignature(undefined, null), false);
});