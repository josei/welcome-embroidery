import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCloth, CLOTH_RIM, CLOTH_HEM} from '../src/clothSim.js';

// A 110 mm hoop, as the editor's default. The visible rim runs from 55 mm to 58 mm from the centre.
const hoop = {hoopW: 110, hoopH: 110};
const HALF = 55;

function run(cloth, seconds) {
  for (let t = 0; t < seconds - 1e-9; t += 1 / 60) cloth.step(1 / 60);
}
function nearest(cloth, px, py) {
  let best = 0, bestD = Infinity;
  for (let i = 0; i < cloth.count; i++) {
    const d = (cloth.x[i] - px) ** 2 + (cloth.y[i] - py) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

test('a thread end over a pressed point moves down with the cloth by at least 80 % of the dent', () => {
  const cloth = createCloth(hoop);
  cloth.press(0, 0);
  run(cloth, 0.3);
  // A stitch with one end on the press and the other 2 mm away.
  const segs = Float32Array.from([0, 0, 2, 0, 0, 0, 0, 0]);
  const ride = cloth.threadHeights(segs, 1);
  const dent = cloth.z[nearest(cloth, 0, 0)];
  assert.ok(dent <= -2, `dent ${dent} mm`);
  assert.ok(ride[0] <= 0.8 * dent, `thread end ${ride[0]} mm, dent ${dent} mm`);
});

test('thread middle samples follow the rippled cloth, not the flat lift', () => {
  const cloth = createCloth(hoop);
  // Drag a press across the cloth so it sends waves outward.
  for (let i = 0; i < 20; i++) {
    cloth.press(-20 + i * 2, 0);
    cloth.step(1 / 60);
  }
  cloth.release();
  run(cloth, 0.15);
  // A long thread from one side of the rippled area to the other, sampled at 8 points.
  const segs = Float32Array.from([-30, 0, 30, 0, 0, 0, 0, 0]);
  const samples = 8;
  const ride = cloth.threadHeights(segs, samples);
  let maxMid = 0;
  for (let q = 1; q < samples; q++) {
    const t = q / samples;
    const expected = cloth.heightAt(-30 + 60 * t, 0);
    assert.ok(Math.abs(ride[q] - expected) < 1e-6, `sample ${q}: ${ride[q]} vs ${expected}`);
    maxMid = Math.max(maxMid, Math.abs(ride[q]));
  }
  // The cloth is moving here, so a flat stitch would miss the heights entirely.
  assert.ok(maxMid > 0.05, `largest middle height ${maxMid} mm`);
});

test('the outer 1 mm of the visible rim drops below the cloth plane with normals pointing outward and down', () => {
  const cloth = createCloth(hoop);
  const out = cloth.vertices(new Float32Array(cloth.count * 6));
  let checked = 0;
  for (let i = 0; i < cloth.count; i++) {
    const ax = Math.abs(cloth.x[i]) - HALF, ay = Math.abs(cloth.y[i]) - HALF;
    const m = Math.max(ax, ay);
    // The band from CLOTH_RIM - CLOTH_HEM to CLOTH_RIM, excluding the point where the roll meets the flat cloth.
    if (m <= CLOTH_RIM - CLOTH_HEM + 1e-6 || m > CLOTH_RIM) continue;
    checked++;
    const o = i * 6;
    const z = out[o + 2], nx = out[o + 3], ny = out[o + 4], nz = out[o + 5];
    assert.ok(z < 0, `point ${i} at ${m.toFixed(2)} mm past the hoop has height ${z}`);
    assert.ok(nz <= 1e-9, `point ${i} normal z ${nz}`);
    const outward = ax >= ay ? nx * Math.sign(cloth.x[i]) : ny * Math.sign(cloth.y[i]);
    assert.ok(outward >= -1e-9, `point ${i} normal points inward`);
    assert.ok(Math.abs(Math.hypot(nx, ny, nz) - 1) < 1e-5);
  }
  assert.ok(checked > 10, `only ${checked} rim points checked`);
});

test('the hem ends where it meets the flat cloth, so the rolled edge does not tear away from the plane', () => {
  const cloth = createCloth(hoop);
  const out = cloth.vertices(new Float32Array(cloth.count * 6));
  // A point 2 mm past the hoop sits on the plane: its roll has not started.
  const i = nearest(cloth, HALF + CLOTH_RIM - CLOTH_HEM, 0);
  assert.ok(Math.abs(out[i * 6 + 2]) < 1e-6, `height ${out[i * 6 + 2]}`);
});
