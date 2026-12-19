import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCloth, clothIndices, CLOTH_RIM} from '../src/clothSim.js';
import {createTensaCloth, createSueltaCloth, clothForMode} from '../src/clothSurface.js';

test('the default drape mode is the flat Tensa cloth, and Suelta selects the hanging sheet', () => {
  assert.equal(clothForMode(), createTensaCloth);
  assert.equal(clothForMode('tensa'), createTensaCloth);
  assert.equal(clothForMode('suelta'), createSueltaCloth);
});

const hoop = {hoopW: 110, hoopH: 110};
// One stitch segment per 8 numbers: start x, y, then end x, y, and the rest of the piece's fields.
const segments = new Float32Array([-20, -5, 20, 5, 0, 0, 0, 0, -10, 12, 15, -8, 0, 0, 0, 0]);

test('the Tensa cloth reports the same grid size and rim as the flat cloth', () => {
  const direct = createCloth(hoop);
  const surface = createTensaCloth(hoop);
  assert.equal(surface.n, direct.n);
  assert.equal(surface.count, direct.count);
  assert.equal(surface.rim, CLOTH_RIM);
});

test('the Tensa cloth returns the same indices as clothSim', () => {
  const surface = createTensaCloth(hoop);
  assert.deepEqual(surface.indices(), clothIndices(createCloth(hoop).n));
});

test('a press, a wave and a run of steps give the same heights, vertices and thread points as the flat cloth', () => {
  const direct = createCloth(hoop);
  const surface = createTensaCloth(hoop);
  direct.setThreadDensity(segments);
  surface.setThreadDensity(segments);

  const run = (c) => {
    c.press(-10, 0);
    for (let k = 0; k < 30; k++) c.step(1 / 60);
    c.wave();
    for (let k = 0; k < 30; k++) c.step(1 / 60);
    c.release();
    c.step(1 / 60);
  };
  run(direct);
  run(surface);

  for (const [px, py] of [[0, 0], [-10, 0], [15, -8], [40, 40], [-60, 3]]) {
    assert.equal(surface.heightAt(px, py), direct.heightAt(px, py), `height at ${px},${py}`);
  }
  assert.equal(surface.low(), direct.low());
  assert.equal(surface.active, direct.active);

  const a = direct.vertices(new Float32Array(direct.count * 6));
  const b = surface.vertices(new Float32Array(surface.count * 6));
  assert.deepEqual(b, a);

  assert.deepEqual(surface.threadPoints(segments, 2), direct.threadPoints(segments, 2));
});

test('the Tensa cloth press dents the cloth the same as the flat cloth', () => {
  const direct = createCloth(hoop);
  const surface = createTensaCloth(hoop);
  direct.press(0, 0);
  surface.press(0, 0);
  for (let k = 0; k < 60; k++) {
    direct.step(1 / 60);
    surface.step(1 / 60);
  }
  assert.equal(surface.low(), direct.low());
  assert.ok(surface.low() < -2, 'the press dents the cloth');
});

const SETTLE_FRAMES = 360;
const FRAME = 1 / 60;
const sheetSegments = new Float32Array([-20, -5, 20, 5, 0, 0, 0, 0, -10, 12, 15, -8, 0, 0, 0, 0]);

test('the hanging cloth keeps the 128 × 128 grid, its indices and its vertex layout', () => {
  const surface = createSueltaCloth(hoop);
  assert.equal(surface.n, 128);
  assert.equal(surface.count, 128 * 128);
  assert.deepEqual(surface.indices(), clothIndices(128));
  const out = surface.vertices(new Float32Array(surface.count * 6));
  assert.ok(out.every(Number.isFinite));
});

test('the hanging cloth falls: its bottom edge sits more than 15 mm below its top edge once settled', () => {
  const surface = createSueltaCloth(hoop);
  surface.setThreadDensity(sheetSegments);
  for (let f = 0; f < SETTLE_FRAMES; f++) surface.step(FRAME);
  const v = surface.vertices(new Float32Array(surface.count * 6));
  // The gathered sheet hangs in design y, so the drop is read on y: the hem lies further along +y than the top grip.
  const rowMean = (row) => { let s = 0; for (let k = 0; k < 128; k++) s += v[(row * 128 + k) * 6 + 1]; return s / 128; };
  // Rows 126 and 127 are the pinned grip; row 0 is the free hem.
  assert.ok(rowMean(0) - rowMean(127) > 15, `drop ${rowMean(0) - rowMean(127)}`);
});

test('a press on the hanging cloth dents it at least 2 mm and springs back within 0.1 mm after 1.5 s', () => {
  const surface = createSueltaCloth(hoop);
  surface.setThreadDensity(sheetSegments);
  for (let f = 0; f < SETTLE_FRAMES; f++) surface.step(FRAME);
  const v0 = surface.vertices(new Float32Array(surface.count * 6));
  const idx = 64 * 128 + 64;
  const p0 = [v0[idx * 6], v0[idx * 6 + 1], v0[idx * 6 + 2]];
  // Picks are in the hoop plane, so the press uses the point's rest position.
  const rest = -65 + 64 * (130 / 127);
  surface.press(rest, rest);
  for (let f = 0; f < 120; f++) surface.step(FRAME);
  const v1 = surface.vertices(new Float32Array(surface.count * 6));
  const dented = Math.hypot(v1[idx * 6] - p0[0], v1[idx * 6 + 1] - p0[1], v1[idx * 6 + 2] - p0[2]);
  assert.ok(dented >= 2, `dent ${dented}`);
  surface.release();
  for (let f = 0; f < 90; f++) surface.step(FRAME);
  const v2 = surface.vertices(new Float32Array(surface.count * 6));
  const back = Math.hypot(v2[idx * 6] - p0[0], v2[idx * 6 + 1] - p0[1], v2[idx * 6 + 2] - p0[2]);
  assert.ok(back < 0.1, `springback ${back}`);
});

test('thread ends on the hanging cloth follow the sheet in 3D, and start on the sheet surface itself', () => {
  const surface = createSueltaCloth(hoop);
  surface.setThreadDensity(sheetSegments);
  const points = surface.threadPoints(sheetSegments, 1);
  assert.equal(points.length, 2 * 2 * 3);
  // Before any fall, every end sits on the sheet's own start surface. The gathered start is pleated, so the ends are
  // not all on the top edge. Each end must lie within half a grid cell's diagonal (130 / 127 mm square) of a start vertex.
  const start = surface.vertices(new Float32Array(surface.count * 6));
  const halfDiagonal = (130 / 127) * Math.SQRT2 / 2;
  for (let q = 0; q < points.length; q += 3) {
    let nearest = Infinity;
    for (let i = 0; i < surface.count; i++) {
      const d = Math.hypot(points[q] - start[i * 6], points[q + 1] - start[i * 6 + 1], points[q + 2] - start[i * 6 + 2]);
      if (d < nearest) nearest = d;
    }
    assert.ok(nearest <= halfDiagonal, `thread end ${q / 3} is ${nearest} mm from the start surface`);
  }
});

// The hanging cloth through the preview's own interface: step, then the same vertex upload the preview does each frame.
// Timing is wall-clock, so it runs on a quiet machine; the load average is printed with the figures. The first ten
// frames are the engine warming up (Node compiles the solver as it first runs) and are reported but not budgeted.
test('the hanging cloth falls through its interface with a bow, stretch under 1 % and a frame under 4 ms', async () => {
  const os = await import('node:os');
  const surface = createSueltaCloth(hoop);
  surface.setThreadDensity(sheetSegments);
  const out = new Float32Array(surface.count * 6);
  const rest = 130 / 127;
  const times = [];
  let worstStretch = 0;
  for (let f = 0; f < 600; f++) {
    const start = performance.now();
    surface.step(FRAME);
    surface.vertices(out);
    times.push(performance.now() - start);
    if (f < 360) {
      for (let j = 0; j < 128; j++) for (let k = 0; k < 128; k++) {
        const i = (j * 128 + k) * 6;
        if (k < 127) worstStretch = Math.max(worstStretch, Math.abs(Math.hypot(out[i + 6] - out[i], out[i + 7] - out[i + 1], out[i + 8] - out[i + 2]) / rest - 1));
        if (j < 127) worstStretch = Math.max(worstStretch, Math.abs(Math.hypot(out[i + 768] - out[i], out[i + 769] - out[i + 1], out[i + 770] - out[i + 2]) / rest - 1));
      }
    }
  }
  assert.ok(worstStretch < 0.01, `worst stretch ${worstStretch}`);
  // Silhouette: the middle column's (y, z) against the chord from its top to its hem. A real fold bows off the chord.
  const column = (row) => (row * 128 + 64) * 6;
  const top = column(127), hem = column(0);
  let bow = 0;
  for (let row = 1; row < 127; row++) {
    const t = (out[column(row) + 2] - out[hem + 2]) / (out[top + 2] - out[hem + 2]);
    const cy = out[hem + 1] + (out[top + 1] - out[hem + 1]) * t;
    bow = Math.max(bow, Math.abs(out[column(row) + 1] - cy));
  }
  assert.ok(bow > 1, `bow ${bow}`);
  const steady = times.slice(10).sort((a, b) => a - b);
  const mean = steady.reduce((a, b) => a + b, 0) / steady.length;
  const p95 = steady[Math.floor(steady.length * 0.95)];
  console.log(`hanging cloth, frames 10-600: step + vertices mean ${mean.toFixed(2)} ms, p95 ${p95.toFixed(2)} ms, load ${os.loadavg()[0].toFixed(2)}`);
  assert.ok(p95 < 4, `p95 ${p95} ms`);
});
