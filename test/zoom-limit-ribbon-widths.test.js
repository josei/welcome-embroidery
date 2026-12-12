import {test} from 'node:test';
import assert from 'node:assert/strict';
import {maxZoom, viewHeightMm, LIMIT_DIAMETERS} from '../src/zoomLimit.js';
import {ribbonWidths, THREAD_MM} from '../src/threadPieces.js';

// The framed radius is the camera distance at zoom 1, as in zoom-limit.test.js.
const FRAMED_RADIUS = 110 * 0.5 / 0.72;

// A satin column of 3 mm rungs, stepped by `spacing` mm along y, with an optional folded rung at a tight bend.
function satinColumn(spacing, folded = false) {
  const xy = [], satin = [];
  for (let k = 0; k < 12; k++) {
    const y = k * spacing;
    const x1 = folded && k === 6 ? 6 : 3;
    xy.push(0, y, x1, y);
    satin.push(true);
  }
  return {xy, satin};
}

test('at the zoom limit every ribbon width in a design is 3 to 6 diameters', () => {
  const cases = [
    ...[0.25, 0.4, 0.6, 0.8, 1.0, 1.2].map((s) => ({name: `satin at ${s} mm spacing`, ...satinColumn(s)})),
    {name: 'satin at 0.6 mm spacing with a folded rung', ...satinColumn(0.6, true)},
    {name: 'satin at 1.2 mm spacing with a folded rung', ...satinColumn(1.2, true)},
  ];
  for (const {name, xy, satin} of cases) {
    // The 3D view sets its zoom limit from the design's widest ribbon, plain threads included.
    const all = [THREAD_MM, ...ribbonWidths(xy, satin)];
    const widest = Math.max(...all);
    const zoom = maxZoom(FRAMED_RADIUS, widest);
    const height = viewHeightMm(FRAMED_RADIUS, zoom);
    for (const w of all) {
      const diameters = height / w;
      assert.ok(diameters >= LIMIT_DIAMETERS && diameters <= 6, `${name}: ${w} mm ribbon is ${diameters} diameters`);
    }
  }
});
