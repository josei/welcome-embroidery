import {test} from 'node:test';
import assert from 'node:assert/strict';
import {crossingRise, RISE_PER_CROSSING_MM, RISE_MAX_MM} from '../src/threadPieces.js';

test('a thread rises for each other thread it crosses, and no higher than the cap', () => {
  // Two threads that cross once in the middle: each rises one crossing.
  const cross = [0, 0, 2, 2, 0, 2, 2, 0];
  const r = crossingRise(cross);
  assert.equal(r[0].toFixed(4), RISE_PER_CROSSING_MM.toFixed(4));
  assert.equal(r[1].toFixed(4), RISE_PER_CROSSING_MM.toFixed(4));
});

test('threads that only share an end do not stack', () => {
  // A stitch and the next stitch meet at (2, 0): a joint, not a crossing.
  const joint = [0, 0, 2, 0, 2, 0, 4, 0];
  assert.deepEqual(Array.from(crossingRise(joint)), [0, 0]);
});

test('a thread crossed by many others is capped at the most a thread rises', () => {
  // One long thread with six threads each crossing it.
  const segs = [-5, 0, 5, 0];
  for (let k = 0; k < 6; k++) segs.push(k - 2.5, -1, k - 2.5 + 0.5, 1);
  const r = crossingRise(segs);
  assert.equal(r[0].toFixed(4), RISE_MAX_MM.toFixed(4));
});

test('a parallel row of stitches stays on the cloth', () => {
  const row = [];
  for (let k = 0; k < 20; k++) row.push(0, k * 0.4, 3, k * 0.4);
  const r = crossingRise(row);
  assert.ok(r.every((v) => v === 0));
});
