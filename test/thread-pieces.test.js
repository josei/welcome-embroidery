import {test} from 'node:test';
import assert from 'node:assert/strict';
import {splitSegment, PIECE_MM} from '../src/threadPieces.js';

// Splits one stitch and returns its pieces and their end flags.
function split(x0, y0, x1, y1) {
  const out = [], caps = [];
  splitSegment(out, caps, x0, y0, x1, y1, 0, 0, 0, 0.5);
  return {pieces: out.length / 8, out, caps};
}

test('a long stitch is cut into pieces no longer than the piece length', () => {
  const {pieces, out} = split(0, 0, 9, 0);
  assert.equal(pieces, 6);
  for (let p = 0; p < pieces; p++) {
    const len = Math.hypot(out[p * 8 + 2] - out[p * 8], out[p * 8 + 3] - out[p * 8 + 1]);
    assert.ok(len <= PIECE_MM + 1e-9, `piece ${p} is ${len} mm`);
  }
});

test('only the first piece start and the last piece end of a stitch are real ends', () => {
  const {pieces, caps} = split(0, 0, 9, 0);
  for (let p = 0; p < pieces; p++) {
    assert.equal(caps[p * 2], p === 0 ? 1 : 0, `start flag of piece ${p}`);
    assert.equal(caps[p * 2 + 1], p === pieces - 1 ? 1 : 0, `end flag of piece ${p}`);
  }
});

test('interior joints of a split long stitch get no end darkening', () => {
  const {pieces, caps} = split(0, 0, 9, 0);
  // Every boundary between two pieces is a joint: the earlier piece's end and the later piece's start are both 0.
  for (let p = 0; p < pieces - 1; p++) {
    assert.equal(caps[p * 2 + 1], 0, `end of piece ${p} is a joint`);
    assert.equal(caps[(p + 1) * 2], 0, `start of piece ${p + 1} is a joint`);
  }
});

test('a short stitch is one piece whose two ends both keep their darkening', () => {
  const {pieces, caps} = split(0, 0, 1, 0);
  assert.equal(pieces, 1);
  assert.deepEqual(caps, [1, 1]);
});

test('pieces cover the whole stitch from its start to its end', () => {
  const {pieces, out} = split(2, 3, 11, -4);
  assert.equal(out[0], 2);
  assert.equal(out[1], 3);
  assert.ok(Math.abs(out[(pieces - 1) * 8 + 2] - 11) < 1e-9);
  assert.ok(Math.abs(out[(pieces - 1) * 8 + 3] + 4) < 1e-9);
});
