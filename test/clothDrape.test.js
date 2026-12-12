import {test} from 'node:test';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {createClothDrape, DRAPE_POINTS, DRAPE_STEP} from '../src/clothDrape.js';

const n = DRAPE_POINTS;
const SPACING = 130 / (n - 1);
const DIAGONAL = SPACING * Math.SQRT2;
const at = (row, col) => row * n + col;
const middle = 64;
const BEND_LENGTHS = [20, 30, 40, 55];
const SHEAR_CAP = 0.05;

// Bare cloth, and the dense fill patch as the thread preview lays it: a 50 x 40 mm patch that bends six times as stiffly.
function stiffnessWith(fill) {
  const stiff = new Float64Array(n * n).fill(1);
  if (!fill) return stiff;
  for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) {
    const x = -65 + k * SPACING, y = -65 + j * SPACING;
    if (Math.abs(x) < 25 && Math.abs(y - 10) < 20) stiff[j * n + k] = 6;
  }
  return stiff;
}

function hang(options, seconds) {
  const drape = createClothDrape(options);
  drape.startDrop();
  drape.advance(seconds);
  return drape;
}

// Worst structural (warp and weft) and shear stretch, as a fraction of rest length.
function stretchOf(drape) {
  const {x, y, z} = drape;
  const length = (a, b) => Math.hypot(x[b] - x[a], y[b] - y[a], z[b] - z[a]);
  let structural = 0, shear = 0;
  for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) {
    const i = at(j, k);
    if (k < n - 1) structural = Math.max(structural, Math.abs(length(i, i + 1) / SPACING - 1));
    if (j > 0) {
      structural = Math.max(structural, Math.abs(length(i, i - n) / SPACING - 1));
      if (k < n - 1) {
        shear = Math.max(shear, Math.abs(length(i, i - n + 1) / DIAGONAL - 1), Math.abs(length(i + 1, i - n) / DIAGONAL - 1));
      }
    }
  }
  return {structural, shear};
}

// Unit normal at a point, from its neighbours, pointing away from the sheet's underside.
function surfaceNormal(drape, row, col) {
  const i = at(row, col);
  const ux = drape.x[i + 1] - drape.x[i - 1], uy = drape.y[i + 1] - drape.y[i - 1], uz = drape.z[i + 1] - drape.z[i - 1];
  const vx = drape.x[i + n] - drape.x[i - n], vy = drape.y[i + n] - drape.y[i - n], vz = drape.z[i + n] - drape.z[i - n];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz);
  const s = nz < 0 ? -1 : 1;
  return [s * nx / len, s * ny / len, s * nz / len];
}

// The side-view bow: the greatest distance of the middle column's (y, z) points from the chord top to bottom, in mm.
function sideBow(drape) {
  const top = at(n - 1, middle), bottom = at(0, middle);
  const cy = drape.y[bottom] - drape.y[top], cz = drape.z[bottom] - drape.z[top];
  const chord = Math.hypot(cy, cz);
  let worst = 0;
  for (let j = 0; j < n; j++) {
    const i = at(j, middle);
    const d = Math.abs((drape.y[i] - drape.y[top]) * cz - (drape.z[i] - drape.z[top]) * cy) / chord;
    worst = Math.max(worst, d);
  }
  return worst;
}

// Press at (row 40, middle column): a 3 mm tip along the surface normal, with `depth` mm of it inside the cloth.
function pressAt(drape, rest, depth) {
  const i0 = at(40, middle), normal = surfaceNormal(drape, 40, middle), radius = 3;
  return {
    cx: rest.x[i0] + normal[0] * (radius - depth),
    cy: rest.y[i0] + normal[1] * (radius - depth),
    cz: rest.z[i0] + normal[2] * (radius - depth),
    radius, nx: normal[0], ny: normal[1], nz: normal[2],
  };
}

function snapshot(drape) {
  return {x: Float64Array.from(drape.x), y: Float64Array.from(drape.y), z: Float64Array.from(drape.z)};
}

test('hanging cloth falls until its bottom edge is over 15 mm below its top edge', (t) => {
  for (const fill of [false, true]) {
    const drape = hang({stiffness: stiffnessWith(fill)}, 4);
    let top = 0, bottom = 0;
    for (let k = 0; k < n; k++) { top += drape.z[at(n - 1, k)]; bottom += drape.z[at(0, k)]; }
    const drop = (top - bottom) / n;
    t.diagnostic(`fill ${fill}: bottom edge ${drop.toFixed(2)} mm below the top`);
    assert.ok(drop > 15, `bottom edge ${drop.toFixed(1)} mm below the top (fill ${fill})`);
  }
});

test('a hanging sheet bows more than 1 mm from its chord in side view', (t) => {
  const bow = sideBow(hang({stiffness: stiffnessWith(true)}, 4));
  t.diagnostic(`side bow ${bow.toFixed(2)} mm`);
  assert.ok(bow > 1, `bow ${bow.toFixed(2)} mm`);
});

test('structural links stay within 1% of rest through the whole fall at each bending length', (t) => {
  for (const fill of [false, true]) for (const bendLength of BEND_LENGTHS) {
    const drape = createClothDrape({stiffness: stiffnessWith(fill), bendLength});
    drape.startDrop();
    let worst = 0, worstFrame = 0;
    for (let f = 0; f < 4 * 60; f++) {
      drape.step();
      const s = stretchOf(drape).structural;
      if (s > worst) { worst = s; worstFrame = f; }
    }
    t.diagnostic(`fill ${fill}, ${bendLength} mm: fall structural ${(worst * 100).toFixed(2)}% (frame ${worstFrame})`);
    assert.ok(worst < 0.01, `fill ${fill}, bending length ${bendLength} mm: worst fall stretch ${(worst * 100).toFixed(3)}%`);
  }
});

test('settled cloth keeps structural links within 1% of rest at each bending length', (t) => {
  for (const bendLength of BEND_LENGTHS) {
    const drape = hang({stiffness: stiffnessWith(true), bendLength}, 4);
    const stretch = stretchOf(drape).structural;
    t.diagnostic(`${bendLength} mm: settled structural ${(stretch * 100).toFixed(3)}%`);
    assert.ok(stretch < 0.01, `bending length ${bendLength} mm: settled stretch ${(stretch * 100).toFixed(3)}%`);
  }
});

test('a 3 mm tip held 3 mm deep keeps structural links within 1% of rest at frame end', (t) => {
  for (const bendLength of BEND_LENGTHS) {
    const drape = hang({stiffness: stiffnessWith(true), bendLength}, 4);
    const rest = snapshot(drape);
    for (let f = 0; f < 60; f++) { drape.setTip(pressAt(drape, rest, 3)); drape.step(); }
    const stretch = stretchOf(drape).structural;
    t.diagnostic(`${bendLength} mm: held press structural at frame end ${(stretch * 100).toFixed(3)}%`);
    assert.ok(stretch < 0.01, `bending length ${bendLength} mm: held press stretch ${(stretch * 100).toFixed(3)}%`);
  }
});

test('shear stays under the 5% cap through the fall and once settled at each bending length', (t) => {
  for (const bendLength of BEND_LENGTHS) {
    const drape = createClothDrape({stiffness: stiffnessWith(true), bendLength});
    drape.startDrop();
    let worst = 0;
    for (let f = 0; f < 4 * 60; f++) { drape.step(); worst = Math.max(worst, stretchOf(drape).shear); }
    const settled = stretchOf(drape).shear;
    t.diagnostic(`${bendLength} mm: worst fall shear ${(worst * 100).toFixed(2)}%, settled ${(settled * 100).toFixed(2)}%`);
    assert.ok(worst < SHEAR_CAP, `bending length ${bendLength} mm: worst fall shear ${(worst * 100).toFixed(2)}%`);
  }
});

test('shear stays under the 5% cap while the drop is tilted 20 degrees in the cloth plane', (t) => {
  const drape = createClothDrape({tilt: 20 * Math.PI / 180});
  drape.startDrop();
  let worst = 0;
  for (let f = 0; f < 300; f++) { drape.step(); worst = Math.max(worst, stretchOf(drape).shear); }
  const settled = stretchOf(drape).shear;
  t.diagnostic(`tilted 20 degrees: worst shear ${(worst * 100).toFixed(2)}%, at frame 300 ${(settled * 100).toFixed(2)}%`);
  assert.ok(worst < SHEAR_CAP, `tilted 20 degrees: worst shear ${(worst * 100).toFixed(2)}%`);
});

test('a 3 mm tip pressed 3 mm deep dents the cloth at least 2 mm, and only near the tip', (t) => {
  const drape = hang({stiffness: stiffnessWith(true)}, 4);
  const rest = snapshot(drape);
  const normal = surfaceNormal(drape, 40, middle);
  // How far a point has moved into the cloth, along the normal at the pressed point.
  const inward = (i) => -((drape.x[i] - rest.x[i]) * normal[0] + (drape.y[i] - rest.y[i]) * normal[1] + (drape.z[i] - rest.z[i]) * normal[2]);
  const moved = (i) => Math.hypot(drape.x[i] - rest.x[i], drape.y[i] - rest.y[i], drape.z[i] - rest.z[i]);
  for (let f = 0; f < 60; f++) { drape.setTip(pressAt(drape, rest, 3)); drape.step(); }
  const dent = inward(at(40, middle));
  const farCol = middle + Math.round(31 / SPACING);
  const far = moved(at(40, farCol));
  t.diagnostic(`dent ${dent.toFixed(2)} mm; point 31 mm away moved ${far.toFixed(2)} mm`);
  assert.ok(dent >= 2, `dent ${dent.toFixed(2)} mm`);
  assert.ok(far < dent / 2, `point 31 mm away moved ${far.toFixed(2)} mm of a ${dent.toFixed(2)} mm dent`);
});

test('a released press springs back to within 0.1 mm of rest 1.5 s later', (t) => {
  const drape = hang({stiffness: stiffnessWith(true)}, 4);
  const rest = snapshot(drape);
  for (let f = 0; f < 60; f++) { drape.setTip(pressAt(drape, rest, 3)); drape.step(); }
  drape.setTip(null);
  for (let f = 0; f < Math.round(1.5 / DRAPE_STEP); f++) drape.step();
  let offset = 0;
  for (let i = 0; i < drape.count; i++) {
    offset = Math.max(offset, Math.hypot(drape.x[i] - rest.x[i], drape.y[i] - rest.y[i], drape.z[i] - rest.z[i]));
  }
  t.diagnostic(`spring-back ${offset.toFixed(3)} mm from rest`);
  assert.ok(offset <= 0.1, `${offset.toFixed(3)} mm from rest after release`);
});

test('a frame, with fall ramp frames and a copy of the positions, averages and peaks under 4 ms', (t) => {
  const out = new Float32Array(n * n * 3);
  const times = [];
  for (const bendLength of [20, 55]) {
    const drape = createClothDrape({stiffness: stiffnessWith(true), bendLength});
    drape.startDrop();
    for (let f = 0; f < 240; f++) {
      const start = performance.now();
      drape.step();
      drape.copyPositions(out);
      times.push(performance.now() - start);
    }
  }
  times.sort((a, b) => a - b);
  const mean = times.reduce((sum, v) => sum + v, 0) / times.length;
  const p95 = times[Math.floor(times.length * 0.95)];
  t.diagnostic(`frame mean ${mean.toFixed(2)} ms, p95 ${p95.toFixed(2)} ms`);
  assert.ok(mean < 4, `mean ${mean.toFixed(2)} ms`);
  assert.ok(p95 < 4, `p95 ${p95.toFixed(2)} ms`);
});
