import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCloth, clothIndices} from '../src/clothSim.js';

// A 110 mm hoop, as the editor's default. Points are about 1 mm apart.
const hoop = {hoopW: 110, hoopH: 110};
// The nearest grid point to a spot, as an index.
function nearest(cloth, px, py) {
  let best = 0, bestD = Infinity;
  for (let i = 0; i < cloth.count; i++) {
    const d = (cloth.x[i] - px) ** 2 + (cloth.y[i] - py) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}
// Runs the simulation for `seconds` in 1/60 s frames, as the preview does.
function run(cloth, seconds) {
  for (let t = 0; t < seconds - 1e-9; t += 1 / 60) cloth.step(1 / 60);
}

test('a press dents bare cloth at least 2 mm and darkens nothing else', () => {
  const cloth = createCloth(hoop);
  cloth.press(0, 0);
  run(cloth, 0.3);
  const i = nearest(cloth, 0, 0);
  assert.ok(cloth.z[i] <= -2, `dent ${cloth.z[i]} mm`);
  // A point well away from the press stays near rest.
  assert.ok(Math.abs(cloth.z[nearest(cloth, 40, 40)]) < 0.5);
});

test('dense fill dents at most 40 % as far as bare cloth', () => {
  const bare = createCloth(hoop);
  bare.press(0, 0);
  run(bare, 0.3);
  const bareDepth = bare.z[nearest(bare, 0, 0)];

  // Fill: thread laid at 0.4 mm spacing over the whole plane around the press.
  const filled = createCloth(hoop);
  const segs = [];
  for (let y = -15; y <= 15; y += 0.4) segs.push(-15, y, 15, y, 0, 0, 0, 0);
  filled.setThreadDensity(segs);
  assert.ok(filled.stiffness[nearest(filled, 0, 0)] > 5.5, 'fill is about 6x stiffer');
  filled.press(0, 0);
  run(filled, 0.3);
  const fillDepth = filled.z[nearest(filled, 0, 0)];
  assert.ok(fillDepth / bareDepth <= 0.4, `fill ${fillDepth} vs bare ${bareDepth}`);
});

test('the surface springs back to within 0.1 mm of rest 1.5 s after release', () => {
  const cloth = createCloth(hoop);
  cloth.press(0, 0);
  run(cloth, 0.5);
  cloth.release();
  run(cloth, 1.5);
  let worst = 0;
  for (let i = 0; i < cloth.count; i++) worst = Math.max(worst, Math.abs(cloth.z[i]));
  assert.ok(worst < 0.1, `largest height ${worst} mm`);
});

test('a press dragged 40 px sends waves that reach 15 mm away and settle within 2 s', () => {
  const cloth = createCloth(hoop);
  cloth.press(-10, 0);
  run(cloth, 0.2);
  const far = nearest(cloth, 5, 0);
  const before = cloth.z[far];
  // Drag the tip across to the right over a quarter second, as a 40 px drag does on screen.
  for (let s = 1; s <= 15; s++) {
    cloth.press(-10 + s * 0.6, 0);
    cloth.step(1 / 60);
  }
  let moved = 0;
  for (let t = 0; t < 0.4 - 1e-9; t += 1 / 60) {
    cloth.step(1 / 60);
    moved = Math.max(moved, Math.abs(cloth.z[far] - before));
  }
  assert.ok(moved > 0.5, `wave moved ${moved} mm at 15 mm`);
  cloth.release();
  run(cloth, 2);
  let worst = 0;
  for (let i = 0; i < cloth.count; i++) worst = Math.max(worst, Math.abs(cloth.z[i]));
  assert.ok(worst < 0.1, `still ${worst} mm after 2 s`);
});

test('the pinned ring stays flat while the middle moves', () => {
  const cloth = createCloth(hoop);
  cloth.press(0, 0);
  run(cloth, 0.3);
  assert.equal(cloth.z[nearest(cloth, 60, 0)], 0);
  assert.equal(cloth.z[nearest(cloth, 0, 60)], 0);
});

test('heightAt interpolates the grid and is flat outside it', () => {
  const cloth = createCloth(hoop);
  cloth.press(0, 0);
  run(cloth, 0.3);
  const i = nearest(cloth, 0, 0);
  assert.ok(Math.abs(cloth.heightAt(cloth.x[i], cloth.y[i]) - cloth.z[i]) < 1e-4);
  assert.equal(cloth.heightAt(500, 0), 0);
});

test('the vertices carry each point and a normal of unit length', () => {
  const cloth = createCloth(hoop);
  cloth.press(0, 0);
  run(cloth, 0.3);
  const out = cloth.vertices(new Float32Array(cloth.count * 6));
  for (let i = 0; i < cloth.count; i++) {
    const o = i * 6;
    // The hem's outer rim is rolled over (see cloth-hem.test.js), so only the points off the rim keep their flat position.
    if (Math.abs(cloth.x[i]) > 57 || Math.abs(cloth.y[i]) > 57) continue;
    assert.equal(out[o], cloth.x[i]);
    assert.equal(out[o + 2], cloth.z[i]);
    assert.ok(Math.abs(Math.hypot(out[o + 3], out[o + 4], out[o + 5]) - 1) < 1e-5);
  }
});

test('the index list makes two triangles per grid cell', () => {
  const idx = clothIndices(4);
  assert.equal(idx.length, 3 * 3 * 6);
  assert.ok(Math.max(...idx) < 16);
});

test('the simulation time per frame is measured for the notes', () => {
  // One untimed run warms up the JIT, then the fastest of five timed runs is
  // compared with the frame budget. A cold run can include garbage collection
  // and first-call cost, and the other test files running in parallel add CPU
  // contention. Both only ever make a run slower, so the minimum is the cost
  // of the simulation itself.
  const timeOneSecond = () => {
    const cloth = createCloth(hoop);
    cloth.press(0, 0);
    const start = performance.now();
    run(cloth, 1);
    return (performance.now() - start) / 60;
  };
  timeOneSecond();
  const perFrame = Math.min(...[1, 2, 3, 4, 5].map(timeOneSecond));
  // Stays well inside a 16 ms frame on any machine that runs the test suite.
  assert.ok(perFrame < 16, `${perFrame.toFixed(2)} ms per frame (fastest of 5)`);
});

test('a wave moves the whole piece as a travelling swell, then settles', () => {
  const cloth = createCloth({hoopW: 110, hoopH: 110});
  cloth.wave();
  let peak = 0;
  for (let t = 0; t < 2; t += 1 / 60) {
    cloth.step(1 / 60);
    peak = Math.max(peak, Math.abs(cloth.low()));
  }
  assert.ok(peak > 0.05, `the swell should lift the cloth, peak ${peak}`);
  for (let t = 0; t < 8 && cloth.active; t += 1 / 60) cloth.step(1 / 60);
  assert.equal(cloth.active, false);
  assert.ok(Math.abs(cloth.low()) < 0.01, `the cloth should settle, got ${cloth.low()}`);
});
