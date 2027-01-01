import {test} from 'node:test';
import assert from 'node:assert/strict';
import {roundBends, stackRises, bendStationRises, bendRises, THREAD_MM} from '../src/threadPieces.js';

// Rises along a rounded bend are checked against the legs either side of it. A leg is a straight piece with a rise at each
// of its two halves, so each half's end must meet the bend's first and last station at that half's height. The tolerance is
// a thousandth of a millimetre.
const TOL_MM = 1e-3;
const seg = (x0, y0, x1, y1, o, extra = {}) => ({x0, y0, x1, y1, o, key: '1,2,3', satin: false, under: false, cs: 1, ce: 1, group: -1, r: 1, g: 2, b: 3, ...extra});

// Lay the segments out the way the preview does: rounded, then each one's rise from the threads it overlaps.
function layout(rows) {
  const out = roundBends(rows);
  const flat = out.flatMap(s => [s.x0, s.y0, s.x1, s.y1]);
  const widths = out.map(() => THREAD_MM);
  const satin = out.map(s => s.satin), group = out.map(s => s.group), under = out.map(s => s.under);
  const {rise, rest} = stackRises(flat, widths, satin, group, under);
  return {out, rise, rest};
}

test('each half of a bend meets its leg at the same rise, across a crossing', () => {
  // A thread sewn first, crossing the bend's arc; the bend, sewn after it, lies on it and so rises.
  const {out, rise, rest} = layout([seg(3.6, -1, 3.6, 1, 0), seg(0, 0, 4, 0, 1), seg(4, 0, 4, 4, 2)]);
  const arc = out.map((s, k) => k).filter(k => out[k].arc > 0);
  assert.ok(arc.length > 2, 'the corner is replaced by chords');
  const first = arc[0], last = arc[arc.length - 1];
  const chordRises = arc.map(k => rise[k]);
  assert.ok(Math.max(...chordRises) > 0, 'a chord of the bend lies on the crossing thread');
  const fractions = Array.from({length: 61}, (_, i) => i / 60);
  const [near, far] = bendRises(rest, chordRises, first - 1, last + 1, fractions);
  for (const [h, along] of [[0, near], [1, far]]) {
    const legIn = rest[2 * (first - 1) + h], legOut = rest[2 * (last + 1) + h];
    assert.ok(Math.abs(along[0] - legIn) < TOL_MM, `half ${h}: the rise at the leg in (${along[0]}) is the leg's (${legIn})`);
    assert.ok(Math.abs(along[60] - legOut) < TOL_MM, `half ${h}: the rise at the leg out (${along[60]}) is the leg's (${legOut})`);
  }
});

test('a leg whose two halves differ keeps each half at its own rise into the bend', () => {
  // A thread sewn parallel to the leg on one side only, so the leg's near and far halves rest at different heights.
  const {out, rise, rest} = layout([seg(0, 0.15, 4, 0.15, 0), seg(0, 0, 4, 0, 1), seg(4, 0, 4, 4, 2)]);
  const arc = out.map((s, k) => k).filter(k => out[k].arc > 0);
  assert.ok(arc.length > 2, 'the corner is replaced by chords');
  const first = arc[0], last = arc[arc.length - 1];
  const legIn = [rest[2 * (first - 1)], rest[2 * (first - 1) + 1]];
  const legOut = [rest[2 * (last + 1)], rest[2 * (last + 1) + 1]];
  assert.ok(Math.abs(legIn[0] - legIn[1]) > 0.01, `the leg's halves differ (${legIn})`);
  // The chord rises are shared by both halves, so each half's arc is its own leg's rise at the ends and the same in the middle.
  const chordRises = arc.map(k => rise[k]);
  const fractions = Array.from({length: 61}, (_, i) => i / 60);
  const [near, far] = bendRises(rest, chordRises, first - 1, last + 1, fractions);
  for (const [h, along] of [[0, near], [1, far]]) {
    assert.ok(Math.abs(along[0] - legIn[h]) < TOL_MM, `half ${h} meets the leg in at its own rise`);
    assert.ok(Math.abs(along[60] - legOut[h]) < TOL_MM, `half ${h} meets the leg out at its own rise`);
  }
});

test('the rise changes gradually along a bend, with no step between neighbouring stations', () => {
  // Stations 1/200 of the arc apart differ by well under a hundredth of a millimetre across a 0.3 mm rise.
  const chordRises = [0, 0.12, 0.12, 0.3, 0.3];
  const fractions = Array.from({length: 201}, (_, i) => i / 200);
  const r = bendStationRises(0, chordRises, 0.3, fractions);
  let worst = 0;
  for (let i = 1; i < r.length; i++) worst = Math.max(worst, Math.abs(r[i] - r[i - 1]));
  assert.ok(worst < 0.02, `largest step between stations is ${worst} mm`);
  assert.ok(Math.abs(r[0]) < TOL_MM && Math.abs(r[200] - 0.3) < TOL_MM, 'the ends hold the leg rises');
});

test('with no chords the rise runs straight from the leg in to the leg out', () => {
  const r = bendStationRises(0.2, [], 0.6, [0, 0.5, 1]);
  assert.deepEqual(Array.from(r, v => Math.round(v * 1e9) / 1e9), [0.2, 0.4, 0.6]);
});

test('with the bend\'s length, the rise bends smoothly through each station and still meets its legs', () => {
  // A 1 mm bend: the rise steps from 0 to 0.3 mm and on to 0.6 mm at its chords' middles, and the ramp spreads each change over its width (RISE_RAMP_MM).
  const chordRises = [0, 0.3, 0.6];
  const fractions = Array.from({length: 401}, (_, i) => i / 400);
  const straight = bendStationRises(0, chordRises, 0.6, fractions);
  const eased = bendStationRises(0, chordRises, 0.6, fractions, 1);
  assert.ok(Math.abs(eased[0] - 0) < TOL_MM, 'the rise at the leg in is the leg\'s');
  assert.ok(Math.abs(eased[400] - 0.6) < TOL_MM, 'the rise at the leg out is the leg\'s');
  // The sharpest change of slope between neighbouring stations: a kink in the straight line, where the eased rise bends smoothly.
  const largestKink = r => Math.max(...r.slice(2).map((v, i) => Math.abs(v - 2 * r[i + 1] + r[i])));
  assert.ok(largestKink(eased) < largestKink(straight) / 2, 'the eased rise has no kink as sharp as the straight line\'s');
});
