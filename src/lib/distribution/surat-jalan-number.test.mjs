import test from 'node:test';
import assert from 'node:assert/strict';
import { getSuratJalanDisplayNumber } from './surat-jalan-number.ts';
import * as suratJalanNumbers from './surat-jalan-number.ts';

test('referensi DIST memakai tanggal SJ tercatat tanpa mengubah referensi tersimpan', () => {
  const doc = Object.freeze({
    ro_nomor: 'DIST/2026/6809',
    delivery_date: '2026-11-28',
    created_at: '2026-12-04T01:00:00Z',
  });

  assert.equal(suratJalanNumbers.getSuratJalanReferenceDisplayNumber(doc), 'DIST/2026/2811/6809');
  assert.equal(doc.ro_nomor, 'DIST/2026/6809');
});

test('referensi DIST mendukung alias dan tanggal pengiriman tanpa pergeseran zona waktu', () => {
  assert.equal(suratJalanNumbers.getSuratJalanReferenceDisplayNumber({
    ro_number: 'DIST/2026/0012', tanggal_kirim: '2026-01-09T00:00:00+07:00',
  }), 'DIST/2026/0901/0012');
  assert.equal(suratJalanNumbers.getSuratJalanReferenceDisplayNumber({
    transfer_number: 'DIST/2026/6809', delivery_date: '2026-11-28',
  }), 'DIST/2026/2811/6809');
});

test('nomor RO asli dan referensi DIST yang sudah bertanggal dipertahankan', () => {
  for (const ro_nomor of ['RO-108365', 'RO/2026/6809', 'TRF/2026/6809', 'DIST/2026/2811/6809', 'DIST/2026/6809, RO-108365']) {
    assert.equal(suratJalanNumbers.getSuratJalanReferenceDisplayNumber({
      ro_nomor, delivery_date: '2026-11-28',
    }), ro_nomor);
  }
  assert.equal(suratJalanNumbers.getSuratJalanReferenceDisplayNumber({ sj_number: 'SJ-DIST/2026/6809' }), '');
});

test('referensi DIST tanpa tanggal SJ valid tidak memakai tanggal dibuat sebagai pengganti', () => {
  for (const delivery_date of [null, '', 'invalid', '2026-02-30', '2026-13-01']) {
    assert.equal(suratJalanNumbers.getSuratJalanReferenceDisplayNumber({
      ro_nomor: 'DIST/2026/6809', delivery_date, created_at: '2026-12-04',
    }), 'DIST/2026/6809');
  }
});

test('referensi tiap dokumen gabungan memakai tanggal SJ masing-masing', () => {
  const docs = [
    { ro_nomor: 'DIST/2026/1111', delivery_date: '2026-11-28' },
    { ro_nomor: 'DIST/2026/2222', delivery_date: '2026-12-01' },
  ];
  assert.deepEqual(docs.map(suratJalanNumbers.getSuratJalanReferenceDisplayNumber), [
    'DIST/2026/2811/1111', 'DIST/2026/0112/2222',
  ]);
});

test('SJ 6809 memakai tanggal SJ tercatat 28 November, bukan tanggal hari ini', () => {
  const doc = Object.freeze({
    id: '71a58378-2366-46d8-8097-f1202cf5ac9b',
    nomor_sj: 'SJ-DIST/2026/6809',
    sj_number: 'SJ-DIST/2026/6809',
    delivery_date: '2026-11-28',
    tanggal_kirim: '2026-11-28',
    created_at: '2026-11-28T07:07:56.513+00:00',
  });

  assert.equal(getSuratJalanDisplayNumber(doc), 'SJ-DIST/2026/2811/6809');
  assert.equal(doc.nomor_sj, 'SJ-DIST/2026/6809');
  assert.equal(doc.sj_number, 'SJ-DIST/2026/6809');
});

test('nomor SJ menampilkan DDMM dari tanggal pengiriman, bukan tanggal dibuat', () => {
  const doc = Object.freeze({
    id: '5ecd2b01-05fc-4205-9aa1-d2b6189c0751',
    sj_number: 'SJ-DIST/2026/7631',
    delivery_date: '2026-12-01',
    created_at: '2026-12-03T04:25:20.229Z',
  });
  assert.equal(getSuratJalanDisplayNumber(doc), 'SJ-DIST/2026/0112/7631');
  assert.equal(doc.sj_number, 'SJ-DIST/2026/7631');
  assert.equal(doc.id, '5ecd2b01-05fc-4205-9aa1-d2b6189c0751');
});

test('alias nomor_sj dan tanggal_kirim memakai format yang sama', () => {
  assert.equal(getSuratJalanDisplayNumber({
    nomor_sj: 'SJ-DIST/2026/0012', tanggal_kirim: '2026-01-09',
  }), 'SJ-DIST/2026/0901/0012');
});

test('timestamp pengiriman tidak bergeser karena zona waktu', () => {
  assert.equal(getSuratJalanDisplayNumber({
    sj_number: 'SJ-DIST/2026/7631', delivery_date: '2026-12-01T00:00:00+07:00',
  }), 'SJ-DIST/2026/0112/7631');
});

test('nomor yang sudah memuat tanggal tidak ditambah tanggal dua kali', () => {
  assert.equal(getSuratJalanDisplayNumber({
    sj_number: 'SJ-DIST/2026/0112/7631', delivery_date: '2026-12-01',
  }), 'SJ-DIST/2026/0112/7631');
});

test('tanpa tanggal pengiriman valid nomor lama dipertahankan', () => {
  for (const delivery_date of [null, '', 'invalid', '2026-02-30', '2026-13-01']) {
    assert.equal(getSuratJalanDisplayNumber({
      sj_number: 'SJ-DIST/2026/7631', delivery_date, created_at: '2026-12-03',
    }), 'SJ-DIST/2026/7631');
  }
});

test('nomor non distribusi dan nomor gabungan tidak diubah', () => {
  for (const sj_number of ['SJ/SCGA/2026/12/1234', 'SJ-MUT/2026/1234', 'SJ-DIST/2026/1111, SJ-DIST/2026/2222']) {
    assert.equal(getSuratJalanDisplayNumber({ sj_number, delivery_date: '2026-12-01' }), sj_number);
  }
  assert.equal(getSuratJalanDisplayNumber({}), '');
});

test('setiap SJ dalam satu outlet memakai tanggal pengirimannya sendiri', () => {
  const docs = [
    { sj_number: 'SJ-DIST/2026/1111', delivery_date: '2026-11-30' },
    { sj_number: 'SJ-DIST/2026/2222', delivery_date: '2026-12-01' },
  ];
  assert.deepEqual(docs.map(getSuratJalanDisplayNumber), [
    'SJ-DIST/2026/3011/1111', 'SJ-DIST/2026/0112/2222',
  ]);
});
