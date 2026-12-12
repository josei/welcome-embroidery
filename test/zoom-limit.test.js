import {test} from 'node:test';
import assert from 'node:assert/strict';
import {maxZoom, viewHeightMm} from '../src/zoomLimit.js';
import {THREAD_MM} from '../src/threadPieces.js';

// The framed radius is the camera distance at zoom 1: a 110 mm design framed at 72% fills the view at about 76 mm.
const FRAMED_RADIUS = 110 * 0.5 / 0.72;

test('at the zoom limit the view is 3 to 6 plain-thread diameters tall', () => {
  const zoom = maxZoom(FRAMED_RADIUS, THREAD_MM);
  const diameters = viewHeightMm(FRAMED_RADIUS, zoom) / THREAD_MM;
  assert.ok(diameters >= 3 && diameters <= 6, `${THREAD_MM} mm thread: ${diameters} diameters`);
});

test('the zoom limit for the plain thread stays near the old fixed limit of 100', () => {
  const zoom = maxZoom(FRAMED_RADIUS, THREAD_MM);
  assert.ok(Math.abs(zoom - 100) < 5, `zoom ${zoom}`);
});

test('a wider thread lowers the zoom limit, and the view stays the same number of diameters', () => {
  const narrow = maxZoom(FRAMED_RADIUS, THREAD_MM), wide = maxZoom(FRAMED_RADIUS, 1);
  assert.ok(wide < narrow);
  assert.ok(Math.abs(viewHeightMm(FRAMED_RADIUS, wide) / 1 - viewHeightMm(FRAMED_RADIUS, narrow) / THREAD_MM) < 1e-9);
});
