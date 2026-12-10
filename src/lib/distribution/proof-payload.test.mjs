import test from 'node:test';
import assert from 'node:assert/strict';
import {
  stripSuratJalanProofPayload,
  stripTransferProofPayload,
} from './proof-payload.ts';

test('daftar transfer membuang field bukti agar payload ringan', () => {
  const items = [
    {
      id: 'it-1',
      item_name: 'gelas',
      quantity: 2,
      photo_url: 'data:image/png;base64,AAAA',
      tanda_tangan_url: 'https://storage.example/proof.png',
    },
    { id: 'it-2', item_name: 'piring', quantity: 1 },
  ];

  const light = stripTransferProofPayload([{ id: 'tr-1', items }]);
  const lightItems = light[0].items;

  assert.deepEqual(lightItems[0], { id: 'it-1', item_name: 'gelas', quantity: 2 });
  assert.deepEqual(lightItems[1], items[1]);
  assert.equal(items[0].photo_url, 'data:image/png;base64,AAAA');
});

test('daftar transfer tanpa bukti tidak membuat salinan', () => {
  const transfers = [{ id: 'tr-1', items: [{ id: 'it-1', item_name: 'gelas' }] }];
  assert.equal(stripTransferProofPayload(transfers), transfers);
});

test('daftar surat jalan membuang base64 tetapi mempertahankan URL bukti', () => {
  const docs = [
    {
      id: 'sj-1',
      items: [
        {
          id: 'it-1',
          item_name: 'gelas',
          photo_url: 'data:image/png;base64,BBBB',
          tanda_tangan_url: 'https://storage.example/ttd.png',
        },
      ],
    },
  ];

  const [light] = stripSuratJalanProofPayload(docs);

  assert.equal(light.items[0].photo_url, undefined);
  assert.equal(light.items[0].tanda_tangan_url, 'https://storage.example/ttd.png');
  assert.equal(light.has_proof, true);
  assert.equal(docs[0].items[0].photo_url, 'data:image/png;base64,BBBB');
});