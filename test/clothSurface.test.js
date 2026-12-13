import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCloth, clothIndices, CLOTH_RIM} from '../src/clothSim.js';
import {createTensaCloth} from '../src/clothSurface.js';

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
