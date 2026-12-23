import {test} from 'node:test';
import assert from 'node:assert/strict';
import {splitSegment, ribbonWidths, PIECE_MM, THREAD_MM, SATIN_OVERLAP, SATIN_MAX_MM, needleDip, shoulderHeight, SHOULDER_MM, fabricPull, fabricPullPatch, FABRIC_PULL_MM, FABRIC_PULL_RANGE_MM} from '../src/threadPieces.js';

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

test('a plain stitch keeps the thread width whatever its neighbours are', () => {
  const widths = [];
  splitSegment([], [], 0, 0, 9, 0, 0, 0, 0, 0.5, THREAD_MM, widths);
  assert.ok(widths.length > 0);
  for (const w of widths) assert.equal(w, THREAD_MM);
  // The default width is the thread width too.
  const plain = [];
  splitSegment([], [], 0, 0, 9, 0, 0, 0, 0, 0.5, undefined, plain);
  for (const w of plain) assert.equal(w, THREAD_MM);
});

test('a satin stitch ribbon is at least the lesser of its spacing times the overlap and SATIN_MAX_MM, for uneven spacing', () => {
  // A column of satin rungs across the x axis, each one 3 mm wide, at uneven steps along y.
  const ys = [0, 0.4, 1.5, 1.8, 3.6, 4.0];
  const xy = [], satin = [];
  for (let k = 0; k < ys.length; k++) {
    xy.push(0, ys[k], 3, ys[k]);
    satin.push(true);
  }
  const widths = ribbonWidths(xy, satin);
  for (let k = 0; k < ys.length - 1; k++) {
    const spacing = ys[k + 1] - ys[k];
    const least = Math.min(spacing * SATIN_OVERLAP, SATIN_MAX_MM);
    assert.ok(widths[k] >= least - 1e-9, `satin stitch ${k}: ${widths[k]} < ${least}`);
  }
  for (const w of widths) assert.ok(w <= SATIN_MAX_MM + 1e-9, `ribbon ${w} wider than ${SATIN_MAX_MM}`);
  // A satin stitch is never narrower than a thread.
  for (const w of widths) assert.ok(w >= THREAD_MM - 1e-9);
});

test('a satin stitch with no neighbour falls back to the thread width', () => {
  const widths = ribbonWidths([0, 0, 3, 0], [true]);
  assert.equal(widths[0], THREAD_MM);
});

test('ribbon widths leave non-satin segments at the thread width', () => {
  const xy = [0, 0, 3, 0, 0, 0.2, 3, 0.2, 0, 0.4, 3, 0.4];
  const widths = ribbonWidths(xy, [false, true, false]);
  assert.equal(widths[0], THREAD_MM);
  assert.equal(widths[2], THREAD_MM);
});

test('a stitch end sinks 0.2 mm below the cloth and the sink is gone by 0.3 mm along the thread', () => {
  assert.equal(needleDip(0), 0.2);
  assert.ok(Math.abs(needleDip(0.15) - 0.1) < 1e-12);
  assert.equal(needleDip(0.3), 0);
  assert.equal(needleDip(1), 0);
  // A satin shoulder is a quarter-round: 0 at the end, full height by SHOULDER_MM, and above the straight ramp in between.
  assert.equal(shoulderHeight(0), 0);
  assert.equal(shoulderHeight(SHOULDER_MM), 1);
  assert.equal(shoulderHeight(SHOULDER_MM * 3), 1);
  assert.ok(shoulderHeight(SHOULDER_MM / 2) > 0.5);
  assert.ok(shoulderHeight(0.05) < shoulderHeight(0.1));
});

test('the fabric pull is largest at the needle point and zero beyond 0.25 mm', () => {
  assert.ok(fabricPull(0.1) < fabricPull(0));
  assert.ok(fabricPull(0.1) > 0);
  assert.equal(fabricPull(0.25), 0);
  assert.equal(fabricPull(0.5), 0);
});

test('the fabric pull patch is nine vertices per segment, each with a unit normal', () => {
  const v = fabricPullPatch(0, 0, 0, 12);
  assert.equal(v.length, 9 * 12 * 6);
  for (let i = 0; i < v.length; i += 6) {
    assert.ok(Math.abs(Math.hypot(v[i + 3], v[i + 4], v[i + 5]) - 1) < 1e-9);
  }
});

test('the fabric pull patch lies within 0.25 mm of its point and meets the cloth at its edge', () => {
  const z0 = 0.4;
  const v = fabricPullPatch(3, -2, z0, 12);
  let edgeCount = 0;
  for (let i = 0; i < v.length; i += 6) {
    const d = Math.hypot(v[i] - 3, v[i + 1] + 2);
    assert.ok(d <= FABRIC_PULL_RANGE_MM + 1e-9);
    if (Math.abs(d - FABRIC_PULL_RANGE_MM) < 1e-9) {
      edgeCount++;
      assert.ok(Math.abs(v[i + 2] - z0) < 1e-12);
    }
  }
  assert.ok(edgeCount > 0);
});

test('the fabric pull patch is lowest at the point and its wall leans toward the point', () => {
  const v = fabricPullPatch(0, 0, 0, 12);
  const centre = v.slice(0, 6);
  assert.ok(Math.abs(centre[2] + FABRIC_PULL_MM) < 1e-12);
  assert.deepEqual(centre.slice(3, 6), [0, 0, 1]);
  for (let i = 0; i < v.length; i += 6) {
    const d = Math.hypot(v[i], v[i + 1]);
    if (d < 0.2) continue;
    assert.ok((v[i + 3] * v[i] + v[i + 4] * v[i + 1]) / d <= 0);
    assert.ok(v[i + 5] > 0);
  }
});

test('the twist phase runs on across the joints between pieces of one stitch', () => {
  // A 3.4 mm stitch is cut into three pieces. Each piece starts where the last one ended along the stitch,
  // so the groove keeps its phase across every joint.
  const out = [], caps = [], grooves = [];
  splitSegment(out, caps, 0, 0, 3.4, 0, 0, 0, 0, 0.5, THREAD_MM, null, grooves);
  const pieces = out.length / 8;
  assert.equal(grooves.length, pieces);
  for (let k = 0; k < pieces; k++) {
    const start = out[k * 8], end = out[k * 8 + 2];
    const length = end - start;
    assert.ok(Math.abs(grooves[k] - start) < 1e-9, 'a piece starts at its distance along the stitch');
    if (k + 1 < pieces) {
      const step = grooves[k + 1] - grooves[k];
      assert.ok(Math.abs(step - length) < 1e-9, 'the next piece starts where this one ends');
    }
  }
});

test('a stitch that is not split keeps a zero twist offset', () => {
  const grooves = [];
  splitSegment([], [], 0, 0, 1, 0, 0, 0, 0, 0.5, THREAD_MM, null, grooves);
  assert.deepEqual(grooves, [0]);
});
