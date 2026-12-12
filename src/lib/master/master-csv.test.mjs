import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCsvRecords } from './master-csv.ts';

test('record CSV memisahkan kolom dan baris biasa', () => {
  assert.deepEqual(parseCsvRecords('a,b,c\n1,2,3\n'), [
    ['a', 'b', 'c'],
    ['1', '2', '3'],
  ]);
});

test('koma dan kutip di dalam field dipertahankan', () => {
  assert.deepEqual(parseCsvRecords('a,"b, c","d ""x"" e"'), [
    ['a', 'b, c', 'd "x" e'],
  ]);
});

test('newline di dalam kutip tidak memecah record', () => {
  const text = 'name,spec\nitem,"baris 1\nbaris 2\nbaris 3"\nnext,ok\n';
  assert.deepEqual(parseCsvRecords(text), [
    ['name', 'spec'],
    ['item', 'baris 1\nbaris 2\nbaris 3'],
    ['next', 'ok'],
  ]);
});

test('newline CRLF di dalam kutip dinormalkan', () => {
  assert.deepEqual(parseCsvRecords('a,"x\r\ny"\r\nb,c\r\n'), [
    ['a', 'x\r\ny'],
    ['b', 'c'],
  ]);
});

test('field kosong di akhir baris tetap dipertahankan', () => {
  assert.deepEqual(parseCsvRecords('a,b,\n1,,3\n'), [
    ['a', 'b', ''],
    ['1', '', '3'],
  ]);
});