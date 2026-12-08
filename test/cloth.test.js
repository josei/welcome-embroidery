import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCloth} from '../src/cloth.js';

// The cloth is a grid of heights over the frame. These checks drive the simulation directly: a press dents the cloth where it
// lands, the dent ripples out and settles once released, a wave moves the piece, and stitched nodes move less than bare ones.

// Steps the simulation for the given seconds, one frame at a time, as the preview does.
function run(cloth, seconds) {
  for (let t = 0; t < seconds; t += 1 / 60) cloth.advance(1 / 60);
}

test('a press dents the cloth under it and the dent settles after release', () => {
  const cloth = createCloth(-60, -60, 120, 120);
  assert.equal(cloth.height(0, 0), 0);
  cloth.press(0, 0);
  run(cloth, 0.5);
  const dented = cloth.height(0, 0);
  assert.ok(dented < -1, `the cloth under the press should drop, got ${dented}`);
  cloth.release();
  run(cloth, 12);
  assert.ok(Math.abs(cloth.height(0, 0)) < 0.01, `the cloth should settle back, got ${cloth.height(0, 0)}`);
  assert.equal(cloth.active(), false);
});

test('a dent ripples out: points beside the press move too, and far points move less', () => {
  const cloth = createCloth(-60, -60, 120, 120);
  cloth.press(0, 0);
  run(cloth, 0.5);
  const near = Math.abs(cloth.height(4, 0));
  const far = Math.abs(cloth.height(40, 0));
  assert.ok(near > 0.05, `a point beside the dent should lift, got ${near}`);
  assert.ok(far < near, 'a point further off should move less than one near the dent');
});

test('stitched cloth moves less than bare cloth under the same press', () => {
  // A dense stitched square covering the press point, against a bare cloth pressed in the same place.
  const segs = [];
  for (let x = -10; x <= 10; x += 0.5) segs.push(x, -10, x, 10, 0, 0, 0, 0);
  const stitched = createCloth(-60, -60, 120, 120);
  stitched.setStitches(segs, 8);
  const bare = createCloth(-60, -60, 120, 120);
  stitched.press(0, 0);
  bare.press(0, 0);
  run(stitched, 0.5);
  run(bare, 0.5);
  assert.ok(Math.abs(stitched.height(0, 0)) < Math.abs(bare.height(0, 0)) * 0.6,
    `stitched ${stitched.height(0, 0)} should move well less than bare ${bare.height(0, 0)}`);
});

test('a wave moves the cloth across the piece and then it settles', () => {
  const cloth = createCloth(-60, -60, 120, 120);
  cloth.wave();
  assert.equal(cloth.active(), true);
  let peak = 0;
  for (let t = 0; t < 2.5; t += 1 / 60) {
    cloth.advance(1 / 60);
    for (let x = -50; x <= 50; x += 10) peak = Math.max(peak, Math.abs(cloth.height(x, 0)));
  }
  assert.ok(peak > 0.2, `the wave should move the cloth, peak ${peak}`);
  run(cloth, 12);
  assert.equal(cloth.active(), false);
});
