import {test} from 'node:test';
import assert from 'node:assert/strict';
import {stackRises, segmentDistance, LAYER_LIFT_MM, UNDER_CLEARANCE_MM, THREAD_MM} from '../src/threadPieces.js';

// Each segment's rise and top come from the threads it lies on. These are checked on flat lists of segments.
const flat = (/** @type {number[][]} */ rows) => rows.flat();
const plain = (/** @type {number} */ n) => new Array(n).fill(THREAD_MM);
const none = (/** @type {number} */ n) => new Array(n).fill(false);
const ridge = (/** @type {number} */ w) => 0.18 * w;

test('a thread lies on the earlier thread it crosses; the earlier one stays on the cloth', () => {
  const segs = flat([[0, 0, 2, 2], [0, 2, 2, 0]]);
  const {rise} = stackRises(segs, plain(2), none(2), [-1, -1], none(2));
  assert.equal(rise[0], 0);
  assert.equal(rise[1].toFixed(4), LAYER_LIFT_MM.toFixed(4));
});

test('threads that only share an end do not stack', () => {
  // A stitch and the next stitch meet at (2, 0): a joint, not an overlap.
  const segs = flat([[0, 0, 2, 0], [2, 0, 4, 0]]);
  const {rise} = stackRises(segs, plain(2), none(2), [-1, -1], none(2));
  assert.deepEqual(Array.from(rise), [0, 0]);
});

test('a thread on many earlier threads takes the highest of them, not a sum', () => {
  // Six parallel threads lie under one later thread: the later one sits at the layer lift, not six lifts above.
  const rows = [];
  for (let k = 0; k < 6; k++) rows.push([k - 2.5, -1, k - 2.5, 1]);
  rows.push([-5, 0, 5, 0]);
  const segs = flat(rows);
  const {rise, top} = stackRises(segs, plain(7), none(7), new Array(7).fill(-1), none(7));
  assert.equal(rise[6].toFixed(4), LAYER_LIFT_MM.toFixed(4));
  assert.equal(top[6].toFixed(4), (LAYER_LIFT_MM + ridge(THREAD_MM)).toFixed(4));
});

test('a row of parallel threads stays level after its first row: no row climbs above the one before', () => {
  // Parallel rows 0.4 mm apart overlap their neighbours: the first row stays on the cloth, and every row after it sits at the
  // layer lift, so a fill reads as one solid surface.
  const row = [];
  for (let k = 0; k < 20; k++) row.push(0, k * 0.4, 3, k * 0.4);
  const {rise} = stackRises(row, plain(20), none(20), new Array(20).fill(-1), none(20));
  assert.equal(rise[0], 0);
  for (let k = 1; k < 20; k++) assert.equal(rise[k].toFixed(4), LAYER_LIFT_MM.toFixed(4));
});

test('the legs of one satin run do not stack on each other', () => {
  // Two satin legs that cross each other in one run, then the same two legs in two runs: only the second pair stacks.
  const segs = flat([[0, 0, 2, 2], [0, 2, 2, 0]]);
  const satin = [true, true];
  const same = stackRises(segs, [1, 1], satin, [0, 0], none(2));
  assert.deepEqual(Array.from(same.rise), [0, 0]);
  const apart = stackRises(segs, [1, 1], satin, [0, 1], none(2));
  assert.equal(apart.rise[1].toFixed(4), LAYER_LIFT_MM.toFixed(4));
});

test('a fill lies one thread diameter above the underlay under it, and underlay never lifts', () => {
  // Underlay first, then a fill row crossing it.
  const segs = flat([[0, 0, 2, 2], [0, 2, 2, 0]]);
  const r = stackRises(segs, plain(2), none(2), [-1, -1], [true, false]);
  assert.equal(r.rise[0], 0);
  assert.equal(r.top[0].toFixed(4), ridge(THREAD_MM).toFixed(4));
  assert.equal(r.top[1].toFixed(4), (ridge(THREAD_MM) + UNDER_CLEARANCE_MM).toFixed(4));
});

test('a travel run under a fill never climbs onto the threads it lies under', () => {
  // A fill row, then a travel run that crosses it: the travel stays on the cloth.
  const segs = flat([[0, 0, 2, 2], [0, 2, 2, 0]]);
  const r = stackRises(segs, plain(2), none(2), [-1, -1], [false, true]);
  assert.equal(r.rise[1], 0);
  assert.equal(r.top[1].toFixed(4), ridge(THREAD_MM).toFixed(4));
});

test('segments that share an end are not apart; crossing segments are', () => {
  assert.equal(segmentDistance([0, 0, 2, 0, 2, 0, 4, 0], 0, 1), Infinity);
  assert.equal(segmentDistance([0, 0, 2, 2, 0, 2, 2, 0], 0, 1), 0);
  assert.ok(Math.abs(segmentDistance([0, 0, 2, 0, 0, 0.5, 2, 0.5], 0, 1) - 0.5) < 1e-9);
});

test('for every pair of segments whose footprints overlap, the later one is at least as high as the earlier one', () => {
  // A deterministic scatter of plain and satin threads, some under: any later thread that overlaps an earlier one, and is not
  // itself underlay or travel, has a top at least as high as the earlier one's (underlay and travel are the exception: they lie
  // on the cloth, below the fill above them).
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const n = 300;
  const segs = [], widths = [], satin = [], group = [], under = [];
  let run = -1;
  for (let k = 0; k < n; k++) {
    const x = rnd() * 20, y = rnd() * 20, a = rnd() * Math.PI * 2, l = 1 + rnd() * 4;
    segs.push(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l);
    const sat = rnd() < 0.3;
    if (sat && (k === 0 || !satin[k - 1])) run++;
    satin.push(sat);
    group.push(sat ? run : -1);
    widths.push(sat ? 0.9 : THREAD_MM);
    under.push(!sat && rnd() < 0.15);
  }
  const {top} = stackRises(segs, widths, satin, group, under);
  let checked = 0;
  for (let j = 0; j < n; j++) {
    if (under[j]) continue;
    for (let i = 0; i < j; i++) {
      if (satin[i] && satin[j] && group[i] === group[j] && group[i] >= 0) continue;
      const gap = segmentDistance(segs, i, j);
      if (gap > (widths[i] + widths[j]) / 2) continue;
      checked++;
      const earlier = top[i] + (under[i] ? UNDER_CLEARANCE_MM : 0);
      assert.ok(top[j] >= earlier - 1e-9, `segment ${j} (top ${top[j]}) under segment ${i} (top ${top[i]})`);
    }
  }
  assert.ok(checked > 100, `the scatter overlaps enough pairs to test (${checked})`);
});

test('each half of a plain thread rests on the earlier thread under that half', () => {
  // The later thread sits half a width below an earlier one: its half toward the earlier thread overlaps it, the other half does not.
  const w = THREAD_MM;
  const near = w / 4 + w / 4;
  const segs = flat([[0, 0, 4, 0], [0, -near, 4, -near]]);
  const {rise, rest} = stackRises(segs, plain(2), none(2), [-1, -1], none(2));
  // rest[2] is the side away from the earlier thread, rest[3] the side toward it.
  assert.equal(rest[2], 0, 'the half away from the earlier thread lies on the cloth');
  assert.ok(rest[3] > rest[2], 'the half over the earlier thread rises');
  assert.equal(rise[1].toFixed(4), Math.max(rest[2], rest[3]).toFixed(4), 'the full rise is the higher half');
});
