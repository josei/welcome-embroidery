import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createCloth} from '../src/clothSim.js';
import {loadBundledFonts} from '../server-fonts.js';
import {initialDocument, compile, hoopSize} from '../src/engine.js';

// The cloth under the preview of the default design, built the way the preview builds it: the stitches come from the
// project's own compile, and the thread segments from those stitches as `setPlan` reads them. Stepped in 1/60 s frames.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
loadBundledFonts(ROOT);
const doc = initialDocument();
const plan = compile(doc);
const hoop = hoopSize(doc);
const segs = [];
{
  let last = null, colour = false;
  for (const s of plan.stitches) {
    if (s.cmd === 'color') { last = [s.x, s.y]; continue; }
    if (s.cmd === 'jump') { last = [s.x, s.y]; continue; }
    if (s.cmd === 'trim' || s.cmd === 'end') { last = null; continue; }
    if (s.cmd !== 'stitch') continue;
    if (last && (last[0] !== s.x || last[1] !== s.y)) segs.push(last[0], last[1], s.x, s.y, 0, 0, 0, 0);
    last = [s.x, s.y];
  }
}
const PRESS_RADIUS = 3;
const SETTLE_LIMIT_S = 120;

function designCloth() {
  const cloth = createCloth({hoopW: hoop.w, hoopH: hoop.h});
  cloth.setThreadDensity(segs);
  return cloth;
}
function bareCloth() {
  return createCloth({hoopW: hoop.w, hoopH: hoop.h});
}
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
// The densest grid point inside the design, nearest its middle: a press here lands on thread at full stiffness.
function densestPoint(cloth) {
  let best = -1, bestD = Infinity;
  for (let i = 0; i < cloth.count; i++) {
    if (cloth.stiffness[i] < 5.99) continue;
    const d = Math.hypot(cloth.x[i] + 7, cloth.y[i]);
    if (d < bestD) { bestD = d; best = i; }
  }
  assert.ok(best >= 0, 'the default design has a point at full thread stiffness');
  return {x: cloth.x[best], y: cloth.y[best]};
}

test('a press on dense thread in the default design dents the cloth more than 1 mm', () => {
  const spot = densestPoint(designCloth());
  const cloth = designCloth();
  cloth.press(spot.x, spot.y);
  run(cloth, 0.3);
  const dent = cloth.z[nearest(cloth, spot.x, spot.y)];
  assert.ok(dent < -1, `dent ${dent} mm at ${spot.x.toFixed(1)}, ${spot.y.toFixed(1)}`);
});

test('a press on dense thread dents wider than the press itself', () => {
  const spot = densestPoint(designCloth());
  const cloth = designCloth();
  cloth.press(spot.x, spot.y);
  run(cloth, 0.3);
  const depth = cloth.z[nearest(cloth, spot.x, spot.y)];
  // The reach, along the row through the press, of the points that sit at least half as deep as the centre.
  let reach = 0;
  for (let i = 0; i < cloth.count; i++) {
    if (Math.abs(cloth.y[i] - spot.y) < 0.5 && cloth.z[i] <= depth / 2) reach = Math.max(reach, Math.abs(cloth.x[i] - spot.x));
  }
  assert.ok(reach > PRESS_RADIUS, `dent reaches ${reach} mm, the press is ${PRESS_RADIUS} mm`);
});

test('a press on dense thread still dents under 40 % of bare cloth', () => {
  const bare = bareCloth();
  bare.press(40, 0);
  run(bare, 0.3);
  const bareDepth = bare.z[nearest(bare, 40, 0)];
  const spot = densestPoint(designCloth());
  const cloth = designCloth();
  cloth.press(spot.x, spot.y);
  run(cloth, 0.3);
  const depth = cloth.z[nearest(cloth, spot.x, spot.y)];
  assert.ok(depth / bareDepth <= 0.4, `dense ${depth} mm vs bare ${bareDepth} mm`);
});

test('the Wave on the default design settles to rest within 120 s', () => {
  const cloth = designCloth();
  cloth.wave();
  let t = 0;
  let moved = 0;
  while (cloth.active && t < SETTLE_LIMIT_S) {
    cloth.step(1 / 60);
    t += 1 / 60;
    moved = Math.max(moved, Math.abs(cloth.low()));
  }
  assert.ok(!cloth.active, `still moving after ${SETTLE_LIMIT_S} s`);
  assert.ok(moved > 0.05, `the wave moved the cloth ${moved} mm`);
  assert.ok(Math.abs(cloth.low()) < 0.01, `residual ${cloth.low()} mm at rest`);
});

for (const [px, py] of [[-22, 11], [-22, -11]]) {
  test(`a press off the centre at ${px}, ${py} dents deepest under the finger`, () => {
    const cloth = designCloth();
    cloth.press(px, py);
    run(cloth, 0.3);
    let deepest = 0;
    for (let i = 0; i < cloth.count; i++) if (cloth.z[i] < cloth.z[deepest]) deepest = i;
    const miss = Math.hypot(cloth.x[deepest] - px, cloth.y[deepest] - py);
    assert.ok(cloth.z[deepest] < -1, `dent ${cloth.z[deepest]} mm`);
    assert.ok(miss <= 2, `deepest point ${miss} mm from the press`);
  });
}
