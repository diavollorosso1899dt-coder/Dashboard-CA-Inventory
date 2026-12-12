import test from 'node:test';
import assert from 'node:assert/strict';
import { findMasterSpecification } from './find-spec.ts';

const items = [
  { item_name: 'Kuas Bakaran', specification: 'panjang 26 cm\nlarge' },
  { item_name: 'Kompor tekanan tinggi', specification: 'Merk Sunrise type SR 5 E' },
  { item_name: 'Tanpa Spek', specification: '' },
];

test('menemukan spesifikasi tanpa membedakan huruf dan spasi', () => {
  assert.equal(
    findMasterSpecification(items, '  kuas   bakaran '),
    'panjang 26 cm\nlarge'
  );
});

test('nama tidak ada menghasilkan null', () => {
  assert.equal(findMasterSpecification(items, 'item tidak ada'), null);
});

test('spesifikasi kosong dianggap tidak ditemukan', () => {
  assert.equal(findMasterSpecification(items, 'tanpa spek'), null);
  assert.equal(findMasterSpecification(items, ''), null);
});