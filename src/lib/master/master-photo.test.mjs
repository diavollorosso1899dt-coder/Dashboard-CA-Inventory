import test from 'node:test';
import assert from 'node:assert/strict';
import { isUsableMasterPhoto, pickMasterPhoto } from './master-photo.ts';

test('gambar DB tetap prioritas utama', () => {
  assert.equal(
    pickMasterPhoto({ db: 'https://db/x.png', sheet: 'https://sheet/x.png', local: '/uploads/x.png' }),
    'https://db/x.png'
  );
});

test('gambar manifest dipakai bila DB kosong', () => {
  assert.equal(
    pickMasterPhoto({ manifest: 'https://manifest/x.png', sheet: 'https://sheet/x.png' }),
    'https://manifest/x.png'
  );
});

test('gambar sheet dipakai sebelum placeholder lokal', () => {
  assert.equal(
    pickMasterPhoto({ sheet: 'https://sheet/x.png', local: '/uploads/x.png' }),
    'https://sheet/x.png'
  );
});

test('kolom Gambar berisi tanda hubung diabaikan', () => {
  for (const sheet of ['-', ' - ', '—', '–']) {
    assert.equal(isUsableMasterPhoto(sheet), false, sheet);
    assert.equal(
      pickMasterPhoto({ sheet, local: '/uploads/x.png' }),
      '/uploads/x.png',
      sheet
    );
  }
});

test('placeholder lokal dipakai bila tidak ada gambar lain', () => {
  assert.equal(pickMasterPhoto({ local: '/uploads/x.png' }), '/uploads/x.png');
});

test('tanpa sumber gambar menghasilkan null', () => {
  assert.equal(pickMasterPhoto({}), null);
  assert.equal(pickMasterPhoto({ sheet: '', local: '' }), null);
});

test('URL Google Drive dianggap gambar valid', () => {
  assert.equal(
    isUsableMasterPhoto('https://drive.google.com/file/d/abc123/view'),
    true
  );
  assert.equal(isUsableMasterPhoto('bukan-url'), false);
});