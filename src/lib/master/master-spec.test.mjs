import test from 'node:test';
import assert from 'node:assert/strict';
import { pickMasterSpecification } from './master-spec.ts';

test('spesifikasi hasil upload DB tetap prioritas utama', () => {
  assert.equal(
    pickMasterSpecification({ db: 'DB spec', sheet: 'Sheet spec', local: 'Lokal' }),
    'DB spec'
  );
});

test('spesifikasi sheet dipakai sebelum spesifikasi lokal', () => {
  assert.equal(
    pickMasterSpecification({ sheet: 'Baris 1\nBaris 2', local: 'Spek lokal' }),
    'Baris 1\nBaris 2'
  );
});

test('spesifikasi lokal dipakai bila sheet kosong', () => {
  assert.equal(pickMasterSpecification({ sheet: '', local: 'Spek lokal' }), 'Spek lokal');
});

test('spesifikasi multi-baris dipertahankan', () => {
  assert.equal(
    pickMasterSpecification({
      sheet: 'Bingkai Foto Meja 2 sisi A911 - Putih\nLebar FOTO 10 cm\nTinggi FOTO 15 cm',
    }),
    'Bingkai Foto Meja 2 sisi A911 - Putih\nLebar FOTO 10 cm\nTinggi FOTO 15 cm'
  );
});

test('tanpa spesifikasi menghasilkan string kosong', () => {
  assert.equal(pickMasterSpecification({}), '');
  assert.equal(pickMasterSpecification({ db: '  ', sheet: '  ', local: '' }), '');
});