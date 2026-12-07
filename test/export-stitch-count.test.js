import test from 'node:test';
import assert from 'node:assert/strict';
import {differingStitchCount, readBackFormat} from '../src/exportStitchCount.js';

test('the export dialog shows the writer count when it differs from the preview', () => {
  assert.deepEqual(differingStitchCount({revision: 1, written: 166, preview: 244}), {written: 166, preview: 244});
});

test('the export dialog shows nothing when the writer count matches the preview', () => {
  assert.equal(differingStitchCount({revision: 1, written: 244, preview: 244}), null);
});

test('the written PES6 file is read back with the PES reader', () => {
  assert.equal(readBackFormat('pes6'), 'pes');
});

test('the other formats are read back with their own reader', () => {
  assert.equal(readBackFormat('jef'), 'jef');
  assert.equal(readBackFormat('dst'), 'dst');
});
