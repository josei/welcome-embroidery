import {test} from 'node:test';
import assert from 'node:assert/strict';
import {designWarnings, layerBox} from '../src/designChecks.js';

// An imported stitch layer is checked against the hoop from the moment it is placed, the way the compile checks it, so its
// hoop tip exists before a compile runs.

const layer = (x, extra = {}) => ({id: 'L', name: 'Layer', kind: 'stitch_layer', x, y: 0, w: 40, h: 20, rotation: 0, ...extra});
const doc = (objects) => ({objects, hoop: 400, settings: {}});

test('a stitch layer past the hoop gets a hoop tip with no compile', () => {
  const tips = designWarnings(doc([layer(300)]));
  const hoop = tips.filter(t => t.category === 'hoop');
  assert.equal(hoop.length, 1);
  assert.equal(hoop[0].id, 'L');
});

test('a stitch layer inside the hoop gets no hoop tip', () => {
  assert.equal(designWarnings(doc([layer(0)])).filter(t => t.category === 'hoop').length, 0);
});

test('a rotated stitch layer is checked by its turned box', () => {
  // 40 × 20 mm centred at y = 182 lies within the 200 mm hoop flat (172 to 192 mm), but turned a quarter turn it is 40 mm tall
  // and reaches 202 mm, past the edge.
  const tips = designWarnings(doc([layer(0, {y: 172, rotation: 90})]));
  assert.equal(tips.filter(t => t.category === 'hoop').length, 1);
  const flat = designWarnings(doc([layer(0, {y: 172, rotation: 0})]));
  assert.equal(flat.filter(t => t.category === 'hoop').length, 0);
});

test('layerBox turns the placed rectangle about its centre', () => {
  // Centre (20, 10): turned a quarter turn, the 40 × 20 box becomes 20 wide and 40 tall.
  const [x0, y0, x1, y1] = layerBox({x: 0, y: 0, w: 40, h: 20, rotation: 90});
  const near = (a, b) => Math.abs(a - b) < 1e-9;
  assert.ok(near(x0, 10) && near(x1, 30));
  assert.ok(near(y0, -10) && near(y1, 30));
});

test('a satin column is checked by its rails, so a column that overruns only through them gets a hoop tip', () => {
  // On a 200 mm hoop the centre line sits at y = 98, inside the edge at 100 mm. A 6 mm column reaches 101 mm through its rails.
  const satin = (satinWidth) => ({id: 'S', name: 'Satin', kind: 'path', x: 0, y: 0, w: 0, h: 0, closed: false, smooth: false,
    points: [[-20, 98], [20, 98]], thread: '#cc3333', stitch: 'satin', satinWidth});
  const small = (objects) => ({objects, hoop: 200, settings: {}});
  assert.equal(designWarnings(small([satin(6)])).filter(t => t.category === 'hoop').length, 1);
  assert.equal(designWarnings(small([satin(2)])).filter(t => t.category === 'hoop').length, 0);
});
