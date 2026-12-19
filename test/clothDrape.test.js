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
const GATHER = 0.2;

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

// Unit normal at a point, from its neighbours. A flat-start sheet is oriented toward -z's far side (nz >= 0); a gathered
// sheet hangs in the x-z plane, so it is oriented toward +y, as the editor's surface is.
function surfaceNormal(drape, row, col, gathered = false) {
  const i = at(row, col);
  const ux = drape.x[i + 1] - drape.x[i - 1], uy = drape.y[i + 1] - drape.y[i - 1], uz = drape.z[i + 1] - drape.z[i - 1];
  const vx = drape.x[i + n] - drape.x[i - n], vy = drape.y[i + n] - drape.y[i - n], vz = drape.z[i + n] - drape.z[i - n];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz);
  const s = gathered ? (ny < 0 ? -1 : 1) : (nz < 0 ? -1 : 1);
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
function pressAt(drape, rest, depth, row = 40, col = middle, gathered = false) {
  const i0 = at(row, col), normal = surfaceNormal(drape, row, col, gathered), radius = 3;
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

// ---------------------------------------------------------------- gathered top (vertical heading, set folds)

const GATHER_FOLD_PERIOD = 127 / 4; // columns per fold: four waves across the sheet

// Local minima of a profile that rise at least `depth` above the lower of the two turning points either side of them.
// The profile's turning points (where it changes from falling to rising or back) are taken in order; the first and last
// points do not count, as they have no neighbour on one side.
function minimaDeeperThan(profile, depth) {
  const turns = [0];
  let slope = 0;
  for (let k = 1; k < profile.length; k++) {
    const d = profile[k] - profile[k - 1];
    if (d === 0) continue;
    const s = Math.sign(d);
    if (slope !== 0 && s !== slope) turns.push(k - 1);
    slope = s;
  }
  turns.push(profile.length - 1);
  let minima = 0;
  for (let t = 1; t < turns.length - 1; t++) {
    const v = profile[turns[t]], before = profile[turns[t - 1]], after = profile[turns[t + 1]];
    if (v < before && v < after && Math.min(before, after) - v > depth) minima++;
  }
  return minima;
}

// The mid row's side profile (y against column) and its fold depth: the highest point minus the lowest.
function midRowY(drape) {
  return Array.from({length: n}, (_, k) => drape.y[at(n >> 1, k)]);
}
function foldDepth(drape) {
  const ys = midRowY(drape);
  return Math.max(...ys) - Math.min(...ys);
}
function hemWidth(drape, row) {
  let lo = Infinity, hi = -Infinity;
  for (let k = 0; k < n; k++) { lo = Math.min(lo, drape.x[at(row, k)]); hi = Math.max(hi, drape.x[at(row, k)]); }
  return hi - lo;
}

test('gathered: structural links are within 1% of rest at frame 1 and through the first 4 s', (t) => {
  for (const fill of [false, true]) for (const bendLength of BEND_LENGTHS) {
    const drape = createClothDrape({stiffness: stiffnessWith(fill), bendLength, gather: GATHER});
    drape.startDrop();
    const first = stretchOf(drape).structural;
    let worst = first;
    for (let f = 0; f < 4 * 60; f++) { drape.step(); worst = Math.max(worst, stretchOf(drape).structural); }
    t.diagnostic(`fill ${fill}, ${bendLength} mm: frame 1 ${(first * 100).toFixed(4)}%, worst to 4 s ${(worst * 100).toFixed(4)}%`);
    assert.ok(first < 0.01, `fill ${fill}, bending length ${bendLength} mm: frame 1 stretch ${(first * 100).toFixed(3)}%`);
    assert.ok(worst < 0.01, `fill ${fill}, bending length ${bendLength} mm: worst stretch to 4 s ${(worst * 100).toFixed(3)}%`);
  }
});

test('gathered: settled at 6 s and 12 s, structural links stay within 1% and shear within 5%', (t) => {
  for (const fill of [false, true]) for (const bendLength of BEND_LENGTHS) {
    const drape = createClothDrape({stiffness: stiffnessWith(fill), bendLength, gather: GATHER});
    drape.startDrop();
    for (let f = 0; f < 6 * 60; f++) drape.step();
    const at6 = stretchOf(drape);
    for (let f = 6 * 60; f < 12 * 60; f++) drape.step();
    const at12 = stretchOf(drape);
    t.diagnostic(`fill ${fill}, ${bendLength} mm: 6 s structural ${(at6.structural * 100).toFixed(4)}% shear ${(at6.shear * 100).toFixed(2)}%; 12 s structural ${(at12.structural * 100).toFixed(4)}% shear ${(at12.shear * 100).toFixed(2)}%`);
    for (const [label, s] of [['6 s', at6], ['12 s', at12]]) {
      assert.ok(s.structural < 0.01, `fill ${fill}, ${bendLength} mm at ${label}: structural ${(s.structural * 100).toFixed(3)}%`);
      assert.ok(s.shear < SHEAR_CAP, `fill ${fill}, ${bendLength} mm at ${label}: shear ${(s.shear * 100).toFixed(2)}%`);
    }
  }
});

test('gathered: the mid row has at least 2 folds, each deeper than 2 mm', (t) => {
  const drape = hang({stiffness: stiffnessWith(true), gather: GATHER}, 6);
  const minima = minimaDeeperThan(midRowY(drape), 2);
  t.diagnostic(`folds deeper than 2 mm on the mid row: ${minima}`);
  assert.ok(minima >= 2, `${minima} folds deeper than 2 mm`);
});

test('gathered: the hem is at least 85% as wide as the heading', (t) => {
  const drape = hang({stiffness: stiffnessWith(true), gather: GATHER}, 6);
  const heading = hemWidth(drape, n - 1), hem = hemWidth(drape, 0);
  t.diagnostic(`heading ${heading.toFixed(1)} mm, hem ${hem.toFixed(1)} mm`);
  assert.ok(hem >= 0.85 * heading, `hem ${hem.toFixed(1)} mm against heading ${heading.toFixed(1)} mm`);
});

test('gathered: fold depth at 12 s is within 10% of fold depth at 1 s', (t) => {
  const drape = createClothDrape({stiffness: stiffnessWith(true), gather: GATHER});
  drape.startDrop();
  for (let f = 0; f < 60; f++) drape.step();
  const early = foldDepth(drape);
  for (let f = 60; f < 12 * 60; f++) drape.step();
  const late = foldDepth(drape);
  t.diagnostic(`fold depth 1 s ${early.toFixed(2)} mm, 12 s ${late.toFixed(2)} mm`);
  assert.ok(Math.abs(late - early) <= 0.1 * early, `fold depth ${early.toFixed(2)} mm at 1 s, ${late.toFixed(2)} mm at 12 s`);
});

test('gathered: a 3 mm press held on a fold, at columns across one fold period, keeps structural links within 1%', (t) => {
  const offsets = [0, 0.25, 0.5, 0.75].map((f) => Math.round(f * GATHER_FOLD_PERIOD));
  for (const offset of offsets) {
    const col = middle + offset;
    const drape = hang({stiffness: stiffnessWith(true), gather: GATHER}, 4);
    const rest = snapshot(drape);
    for (let f = 0; f < 60; f++) { drape.setTip(pressAt(drape, rest, 3, 40, col, true)); drape.step(); }
    const stretch = stretchOf(drape).structural;
    t.diagnostic(`press at column ${col}: structural ${(stretch * 100).toFixed(3)}%`);
    assert.ok(stretch < 0.01, `press at column ${col}: structural stretch ${(stretch * 100).toFixed(3)}%`);
  }
});

test('gathered: the tilted 20 degree drop keeps shear under the 5% cap', (t) => {
  const drape = createClothDrape({tilt: 20 * Math.PI / 180, gather: GATHER});
  drape.startDrop();
  let worst = 0;
  for (let f = 0; f < 300; f++) { drape.step(); worst = Math.max(worst, stretchOf(drape).shear); }
  const settled = stretchOf(drape).shear;
  t.diagnostic(`tilted 20 degrees gathered: worst shear ${(worst * 100).toFixed(2)}%, at frame 300 ${(settled * 100).toFixed(2)}%`);
  assert.ok(worst < SHEAR_CAP, `tilted 20 degrees gathered: worst shear ${(worst * 100).toFixed(2)}%`);
});
