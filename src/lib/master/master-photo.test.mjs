import test from 'node:test';
import assert from 'node:assert/strict';
import { isLikelyImageUrl, isUsableMasterPhoto, pickMasterPhoto } from './master-photo.ts';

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

test('path lokal dari manifest tidak menutupi gambar sheet', () => {
  assert.equal(
    pickMasterPhoto({ manifest: '/uploads/master-assets/item_4.png', sheet: 'https://sheet/x.png' }),
    'https://sheet/x.png'
  );
});

test('path lokal dari DB tidak menutupi gambar sheet', () => {
  assert.equal(
    pickMasterPhoto({ db: '/uploads/master-assets/item_4.png', sheet: 'https://sheet/x.png' }),
    'https://sheet/x.png'
  );
});

test('path lokal tetap dipakai bila sheet tidak punya gambar', () => {
  assert.equal(
    pickMasterPhoto({ manifest: '/uploads/master-assets/item_4.png', sheet: '-' }),
    '/uploads/master-assets/item_4.png'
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

test('URL gambar dari host umum dianggap gambar', () => {
  for (const url of [
    'https://encrypted-tbn0.gstatic.com/shopping?q=tbn:abc',
    'https://lw-cdn.com/images/x/5522197.jpg',
    'https://images.tokopedia.net/img/cache/700/product.jpg',
    'https://ywsndzqhtguwytwslvxm.supabase.co/storage/v1/object/public/x.jpg',
  ]) {
    assert.equal(isLikelyImageUrl(url), true, url);
  }
});

test('halaman produk bukan URL gambar', () => {
  for (const url of [
    'https://s.shopee.co.id/abc123',
    'https://id.shp.ee/xyz',
    'https://www.tokopedia.com/shop/product-name',
  ]) {
    assert.equal(isLikelyImageUrl(url), false, url);
  }
});

test('URL produk di kolom Gambar tidak menutupi placeholder lokal', () => {
  assert.equal(
    pickMasterPhoto({ sheet: 'https://s.shopee.co.id/abc123', local: '/uploads/x.png' }),
    '/uploads/x.png'
  );
});

test('URL Google Drive dianggap gambar valid', () => {
  assert.equal(
    isUsableMasterPhoto('https://drive.google.com/file/d/abc123/view'),
    true
  );
  assert.equal(isUsableMasterPhoto('bukan-url'), false);
});