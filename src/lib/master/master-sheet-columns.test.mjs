import test from 'node:test';
import assert from 'node:assert/strict';
import { detectMasterSheetColumns } from './master-sheet-columns.ts';

const KALBAR_HEADER = [
  'Outlet', 'Bulan', 'Golongan Item', 'Kategori Permintaan', 'Status Item',
  'Barang siang antar', '', 'No', 'Gabungan Perlengkapan dan Aset',
  'Kategori Area', 'Satuan', 'Akun', 'Gambar', 'Spesifikasi', 'gambar yg pernah di beli',
];

const JABO_HEADER = [
  'Outlet', 'Bulan', 'Golongan Item', 'Kategori Permintaan', 'Status Item',
  'Barang siang antar', '', 'No', 'Gabungan Perlengkapan dan Aset',
  'Kategori Area', 'Satuan', 'Akun', 'Gambar', 'Spesifikasi',
];

const LEGACY_HEADER = [
  'Outlet', 'Bulan', 'Golongan Item', 'Kategori Permintaan', 'Status Item',
  'Barang siang antar', '', 'Gabungan Perlengkapan dan Aset',
  'Satuan', 'Akun', 'Gambar', 'Spesifikasi',
];

test('sheet Kalbar memetakan nama, satuan, akun, dan gambar dengan benar', () => {
  assert.deepEqual(detectMasterSheetColumns(KALBAR_HEADER), {
    nameIdx: 8,
    unitIdx: 10,
    classificationIdx: 11,
    photoIdx: 12,
    specIdx: 13,
    detected: true,
  });
});

test('sheet Jabo memakai kolom yang sama tanpa kolom spesifikasi sheet', () => {
  const cols = detectMasterSheetColumns(JABO_HEADER);
  assert.equal(cols.nameIdx, 8);
  assert.equal(cols.unitIdx, 10);
  assert.equal(cols.classificationIdx, 11);
  assert.equal(cols.photoIdx, 12);
  assert.equal(cols.specIdx, 13);
});

test('kolom Akun dipilih sebagai klasifikasi, bukan Kategori Area', () => {
  assert.equal(detectMasterSheetColumns(JABO_HEADER).classificationIdx, 11);
});

test('layout master lama tetap memakai indeks 7/8/9/10/11', () => {
  assert.deepEqual(detectMasterSheetColumns(LEGACY_HEADER), {
    nameIdx: 7,
    unitIdx: 8,
    classificationIdx: 9,
    photoIdx: 10,
    specIdx: 11,
    detected: true,
  });
});

test('layout baru tanpa header satuan/akun/gambar tidak memakai offset lama', () => {
  const header = [
    'Outlet', '', '', '', '', '', '', 'No', 'Gabungan Perlengkapan dan Aset',
  ];
  assert.deepEqual(detectMasterSheetColumns(header), {
    nameIdx: 8,
    unitIdx: -1,
    classificationIdx: -1,
    photoIdx: -1,
    specIdx: -1,
    detected: true,
  });
});

test('header kosong jatuh ke layout lama tanpa error', () => {
  const cols = detectMasterSheetColumns([]);
  assert.equal(cols.nameIdx, 7);
  assert.equal(cols.unitIdx, 8);
  assert.equal(cols.classificationIdx, 9);
  assert.equal(cols.detected, false);
});