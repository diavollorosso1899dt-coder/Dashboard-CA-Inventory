import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isRemoteManifestUrl,
  normalizeMasterItemKey,
  setManifestUrl,
} from './manifest.ts';

test('kunci manifest menormalkan spasi dan huruf', () => {
  assert.equal(normalizeMasterItemKey('  Kuas   Bakaran  '), 'kuas bakaran');
  assert.equal(normalizeMasterItemKey('(Tambahan)Kuas Bakaran'), '(tambahan)kuas bakaran');
});

test('hanya URL remote yang dianggap gambar manifest valid', () => {
  assert.equal(isRemoteManifestUrl('https://storage/x.jpg'), true);
  assert.equal(isRemoteManifestUrl('/uploads/master-assets/item_1.png'), false);
  assert.equal(isRemoteManifestUrl(''), false);
});

test('setManifestUrl memakai kunci yang dinormalkan', () => {
  const manifest = {};
  setManifestUrl(manifest, 'Kuas  Bakaran', 'https://storage/kuas.jpg');
  assert.deepEqual(manifest, { 'kuas bakaran': 'https://storage/kuas.jpg' });
});