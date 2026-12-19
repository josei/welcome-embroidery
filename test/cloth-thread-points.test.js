import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCloth} from '../src/clothSim.js';

const hoop = {hoopW: 110, hoopH: 110};

// Two stitch segments inside the hoop, in the eight-number layout of setThreadDensity.
const segments = new Float32Array([
  -20, -10, 15, 5, 0, 0, 0, 0,
  -30, 25, 30, 25, 0, 0, 0, 0,
]);

test('flat cloth: each stitch end is its own x and y, at the ride height from threadHeights', () => {
  const cloth = createCloth(hoop);
  const heights = cloth.threadHeights(segments, 1);
  const points = cloth.threadPoints(segments, 1);
  for (let s = 0; s < 2; s++) {
    for (let q = 0; q < 2; q++) {
      const o = (s * 2 + q) * 3;
      const ax = segments[s * 8 + (q === 0 ? 0 : 2)];
      const ay = segments[s * 8 + (q === 0 ? 1 : 3)];
      assert.ok(Math.abs(points[o] - ax) < 1e-9, `x of end ${s}.${q}`);
      assert.ok(Math.abs(points[o + 1] - ay) < 1e-9, `y of end ${s}.${q}`);
      assert.ok(Math.abs(points[o + 2] - heights[s * 2 + q]) < 1e-9, `z of end ${s}.${q}`);
    }
  }
});

test('flat cloth: z stays equal to threadHeights after the cloth has moved', () => {
  const cloth = createCloth(hoop);
  for (let t = 0; t < 2; t += 1 / 60) cloth.step(1 / 60);
  const heights = cloth.threadHeights(segments, 1);
  const points = cloth.threadPoints(segments, 1);
  for (let k = 0; k < 4; k++) {
    assert.ok(Math.abs(points[k * 3 + 2] - heights[k]) < 1e-9);
  }
});

test('moved sheet: each stitch end maps to the displaced sheet point beneath it, with the shifted y', () => {
  const cloth = createCloth(hoop);
  // Shift the whole sheet 10 mm in y, as a displaced cloth moves. Rest positions stay where they were.
  for (let i = 0; i < cloth.count; i++) cloth.y[i] += 10;
  const points = cloth.threadPoints(segments, 1);
  for (let s = 0; s < 2; s++) {
    for (let q = 0; q < 2; q++) {
      const o = (s * 2 + q) * 3;
      const ax = segments[s * 8 + (q === 0 ? 0 : 2)];
      const ay = segments[s * 8 + (q === 0 ? 1 : 3)];
      assert.ok(Math.abs(points[o] - ax) < 1e-6, `x of end ${s}.${q} is unchanged`);
      assert.ok(Math.abs(points[o + 1] - (ay + 10)) < 1e-6, `y of end ${s}.${q} follows the sheet by 10 mm`);
    }
  }
});
