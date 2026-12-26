import {test} from 'node:test';
import assert from 'node:assert/strict';
import {STUDIO_ROOM} from '../src/studio.js';
import {rayAt, LOWEST_CAMERAS} from './studio-room-geometry.js';

// The studio room is a painted picture sampled by view direction. At the 3D view's lowest orbit the work table hides most of it, so
// only a horizon strip above the table and a near strip below the cloth show. A window's sill and a softbox face must fill a share of
// the visible room at each size, not a sliver, or the room cannot be read from the lowest orbit.

// The share of the visible room a feature must fill. The 844x390 canvas is short, so its horizon strip is thin and a sill fills only a few percent of
// what is visible there. These floors are the least the room can show at each size and still read.
const MIN_SILL_SHARE = 0.03;
const MIN_SOFTBOX_SHARE = 0.05;
const N = 96;

// Whether a longitude lies in [lo, hi] (degrees), allowing for the wrap at 180.
function lonIn(lon, lo, hi) {
  for (const k of [-360, 0, 360]) if (lon + k >= lo && lon + k <= hi) return true;
  return false;
}

// The room directions the lowest-orbit camera sees at a size: every screen point the table does not hide.
function visibleDirections(cam) {
  const out = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const r = rayAt(-1 + 2 * (i + 0.5) / N, -1 + 2 * (j + 0.5) / N, cam.D, cam.aspect, cam.aim);
    if (!r.hidden) out.push({lat: r.lat, lon: r.lon});
  }
  return out;
}

for (const [size, cam] of Object.entries(LOWEST_CAMERAS)) {
  test(`the lowest orbit at ${size} sees a window sill and a softbox face over a share of the room`, () => {
    const seen = visibleDirections(cam);
    assert.ok(seen.length > 0, 'some of the room is visible');
    const share = (hit) => seen.filter(hit).length / seen.length;
    const sill = share((s) => STUDIO_ROOM.windows.some((win) =>
      s.lat >= win.sillBottom && s.lat <= win.sillTop && lonIn(s.lon, win.lon - win.half, win.lon + win.half)));
    const box = share((s) => STUDIO_ROOM.softboxes.some((sb) =>
      s.lat <= sb.top && s.lat >= sb.bottom && lonIn(s.lon, sb.lon - sb.half, sb.lon + sb.half)));
    assert.ok(sill >= MIN_SILL_SHARE, `a window sill fills ${(sill * 100).toFixed(1)}% of the visible room, at least ${MIN_SILL_SHARE * 100}% needed`);
    assert.ok(box >= MIN_SOFTBOX_SHARE, `a softbox face fills ${(box * 100).toFixed(1)}% of the visible room, at least ${MIN_SOFTBOX_SHARE * 100}% needed`);
  });
}
