import {test} from 'node:test';
import assert from 'node:assert/strict';
import {satinFlatScale, satinSpacings, ribbonWidths, THREAD_MM} from '../src/threadPieces.js';

test('a satin tube keeps its full height when its neighbours are a thread apart or more', () => {
  assert.equal(satinFlatScale(THREAD_MM), 1);
  assert.equal(satinFlatScale(THREAD_MM * 2), 1);
});

test('a satin tube with no neighbour stays round', () => {
  assert.equal(satinFlatScale(0), 1);
});

test('a satin tube is pressed flat linearly as its neighbours close in below a thread', () => {
  // Halfway between a thread and half a thread: a third of the way to the 3:1 cap.
  assert.ok(Math.abs(satinFlatScale(THREAD_MM * 0.75) - (1 - (2 / 3) * 0.5)) < 1e-12);
  // 0.3 mm neighbours (0.2 mm under a thread, 0.25 mm span) press to about 0.47.
  assert.ok(Math.abs(satinFlatScale(0.3) - (1 - (2 / 3) * 0.8)) < 1e-12);
});

test('a satin tube reaches three to one when its neighbours are at most half a thread apart', () => {
  assert.ok(Math.abs(satinFlatScale(THREAD_MM / 2) - 1 / 3) < 1e-12);
  assert.ok(Math.abs(satinFlatScale(0.01) - 1 / 3) < 1e-12);
});

test('satin spacings are measured to the next satin segment, and plain segments have none', () => {
  // Two satin segments 0.3 mm apart across their direction, then a plain segment.
  const xy = [0, 0, 1, 0, 0, 0.3, 1, 0.3, 5, 5, 6, 5];
  const spacing = satinSpacings(xy, [true, true, false]);
  assert.ok(Math.abs(spacing[0] - 0.3) < 1e-12);
  assert.ok(Math.abs(spacing[1] - 0.3) < 1e-12);
  assert.equal(spacing[2], 0);
});

test('ribbon widths keep the rule that a satin ribbon is at least a thread wide', () => {
  const xy = [0, 0, 1, 0, 0, 0.3, 1, 0.3];
  assert.deepEqual(ribbonWidths(xy, [true, true]), [THREAD_MM, THREAD_MM]);
});
