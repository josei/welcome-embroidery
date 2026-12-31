// Preview the stitches: open Stitches, play and pause, open 3D, orbit and pinch, pan to another part of the design with two fingers, pan down,
// pinch in, pinch to the full zoom, zoom in to the limit, choose the turntable, pause it, toggle Pull, reset the camera, press the cloth,
// wave it, go back to 2D.
import {viewStep, openPanel, closePanel, stemSatinEndSpot, drawnStitchSpot} from '../walk-helpers.mjs';

// Sends one touch event with a point per finger, ids in the order given, over the browser's DevTools session.
async function touch(cdp, type, points) {
  await cdp.send('Input.dispatchTouchEvent', {type, touchPoints: points.map((p, id) => ({x: p.x, y: p.y, id}))});
}

// Moves two fingers from one pair of points to another in steps, the way a two-finger drag or pinch lands on screen.
async function twoFingers(page, from, to, steps = 12) {
  const cdp = await page.context().newCDPSession(page);
  await touch(cdp, 'touchStart', from);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    await touch(cdp, 'touchMove', from.map((p, k) => ({
      x: p.x + (to[k].x - p.x) * t,
      y: p.y + (to[k].y - p.y) * t,
    })));
    await page.waitForTimeout(16);
  }
  await touch(cdp, 'touchEnd', []);
}

// Zooms the 3D view, toward the centre of the canvas, until its view is viewHmm mm tall. Mirrors the wheel the camera reads.
async function zoomToViewHeight(page, viewHmm) {
  const c = await canvasCentre(page);
  await page.mouse.move(c.x, c.y);
  await page.evaluate(([viewHmm, x, y]) => {
    const canvas = document.getElementById('preview3d');
    const z = 0.6115 * Number(canvas.dataset.distance) / viewHmm;
    canvas.dispatchEvent(new WheelEvent('wheel', {deltaY: -Math.log(z) / 0.0015, clientX: x, clientY: y, bubbles: true, cancelable: true}));
  }, [viewHmm, c.x, c.y]);
  await page.waitForTimeout(120);
}

// Every point the walk aims at keeps at least this share of the canvas height from each canvas edge, so a press or a
// pinch never sits on the edge of the view.
const EDGE_SHARE = 0.15;
// A press keeps this many pixels from the nearest stitch end, so the dent lands on cloth beside the stitching, not on a thread.
const PRESS_CLEARANCE = 40;
// The press's footprint: the press point and the points around it at this radius must all be the canvas's own pixels, so
// no chip, legend or sheet sits under the dent.
const PRESS_RADIUS = 40;

// The press point: cloth on the 3D canvas, near the middle of the framed stitches, at least PRESS_CLEARANCE from any stitch
// end, at least EDGE_SHARE of the canvas height from each edge, and with its footprint on the canvas itself (no chip, legend
// or sheet over it). Among those, the point nearest the middle of the stitches wins, so the dent sits on the design.
// Returns the screen point, its distance to the nearest stitch end and its distance to the nearest canvas edge.
async function pressSpot(page) {
  return page.locator('#preview3d').evaluate((c, [edgeShare, clearance, radius]) => {
    const r = c.getBoundingClientRect();
    const inset = edgeShare * r.height;
    const {ends} = c.threadPreview.objectEnds();
    const stride = Math.max(1, Math.ceil(ends.length / 2000));
    const all = [];
    for (let i = 0; i < ends.length; i += stride) {
      const p = c.threadPreview.projectMm(ends[i].x, ends[i].y);
      if (p) all.push(p);
    }
    const onView = all.filter(p => p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom);
    if (!onView.length) return null;
    const cx = onView.reduce((s, p) => s + p.x, 0) / onView.length;
    const cy = onView.reduce((s, p) => s + p.y, 0) / onView.length;
    const footprint = [[0, 0]];
    for (let k = 0; k < 8; k++) footprint.push([radius * Math.cos(k * Math.PI / 4), radius * Math.sin(k * Math.PI / 4)]);
    let best = null;
    for (let x = r.left + inset; x <= r.right - inset; x += 4) {
      for (let y = r.top + inset; y <= r.bottom - inset; y += 4) {
        const score = (x - cx) ** 2 + (y - cy) ** 2;
        if (best && score >= best.score) continue;
        if (!c.threadPreview.clothUnder(x, y)) continue;
        let d = Infinity;
        for (const p of all) d = Math.min(d, (p.x - x) ** 2 + (p.y - y) ** 2);
        if (Math.sqrt(d) < clearance) continue;
        if (footprint.some(([dx, dy]) => document.elementFromPoint(x + dx, y + dy) !== c)) continue;
        best = {x, y, score, clearance: Math.sqrt(d)};
      }
    }
    if (!best) return null;
    const edge = Math.min(best.x - r.left, r.right - best.x, best.y - r.top, r.bottom - best.y);
    return {x: best.x, y: best.y, clearance: best.clearance, edge, edgeShare: edge / r.height};
  }, [EDGE_SHARE, PRESS_CLEARANCE, PRESS_RADIUS]);
}

// Two-finger drag that carries the view so the drawn top of a Stem satin stitch end lands at the canvas centre. The
// zoom anchors on the cloth under the finger, and a stitch stands above the cloth, so at the zoom limit the stitch is drawn
// off the view until the view is panned to it. Returns false when no stitch end is found.
async function panStemThreadToCentre(page) {
  const move = await page.locator('#preview3d').evaluate((c) => {
    const r = c.getBoundingClientRect();
    const zTop = Number(c.dataset.threadTop) || 0;
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const {ends} = c.threadPreview.objectEnds();
    let best = null;
    for (const e of ends) {
      if (e.object !== 'stem' || !e.satin) continue;
      const p = c.threadPreview.projectMm(e.x, e.y, zTop);
      if (!p) continue;
      const d = (p.x - cx) ** 2 + (p.y - cy) ** 2;
      if (!best || d < best.d) best = {x: p.x, y: p.y, d};
    }
    if (!best) return null;
    // The drag carries the design by (dx, dy); the thread top at (best.x, best.y) lands on the centre.
    const dx = cx - best.x, dy = cy - best.y;
    if (Math.hypot(dx, dy) > r.height * 0.8) return null;
    return {startX: cx - dx / 2, startY: cy - dy / 2, dx, dy};
  });
  if (!move) return false;
  const from = [{x: move.startX - 30, y: move.startY}, {x: move.startX + 30, y: move.startY}];
  await twoFingers(page, from, [{x: from[0].x + move.dx, y: from[0].y + move.dy}, {x: from[1].x + move.dx, y: from[1].y + move.dy}]);
  // The stitches are drawn a few frames after the drag, so the view is given time to draw before the step is shot.
  await page.waitForTimeout(800);
  return true;
}

// Chooses a fabric in Properties, then looks at it in the 3D view at a 10 mm view and at the zoom limit.
function fabricSteps(fabric) {
  return [
    {name: `fabric-${fabric}-choose`, run: async page => {
      await viewStep(page, 'design');
      await openPanel(page, 'properties');
      await page.locator('#secDoc').evaluate(d => { d.open = true; });
      await page.locator('#fabric').selectOption(fabric);
      await closePanel(page, '#inspector');
      await viewStep(page, 'preview');
      // The fabric shots show the cloth, so the camera goes back to the default zoom first; an earlier zoom would hide it.
      await page.locator('#previewReset').click();
      await page.waitForTimeout(100);
      // The fabric shots show the cloth, so Pull is switched off first if an earlier step left it on.
      const pull = page.locator('#showPull');
      if ((await pull.getAttribute('aria-pressed')) === 'true') await pull.click();
      // The fabric change recompiles the plan, which puts the playback back at the start; the 3D view waits for that.
      await page.waitForTimeout(1500);
    }},
    {name: `fabric-${fabric}-10mm`, run: async page => {
      await resetCamera(page);
      await zoomToViewHeight(page, 10);
    }},
    {name: `fabric-${fabric}-limit`, run: async page => {
      await holdStillView(page);
      await resetCamera(page);
      const c = await canvasCentre(page);
      await page.mouse.move(c.x, c.y);
      const canvas = page.locator('#preview3d');
      for (let i = 0; i < 20; i++) {
        if (await atLimit(canvas)) break;
        await page.mouse.wheel(0, -1500);
        await page.waitForTimeout(100);
      }
      await waitAtZoomLimit(page, canvas);
    }},
    {name: `fabric-${fabric}-zoom-limit-on-satin`, run: async page => {
      // Resets the camera, then zooms with the pointer on the Stem's satin end the shared rule picks, so the limit shows
      // satin and not the text fill. The turntable is off here.
      await holdStillView(page);
      await page.locator('#previewReset').click();
      await page.waitForTimeout(100);
      const spot = await stemSatinEndSpot(page);
      if (!spot) throw new Error('no Stem satin end on screen');
      console.log(`zoom-limit-on-satin: object=${spot.object} bounds=${JSON.stringify(spot.bounds)} stitch=${spot.stitch} screen=${spot.x.toFixed(1)},${spot.y.toFixed(1)}`);
      const canvas = page.locator('#preview3d');
      await page.mouse.move(spot.x, spot.y);
      for (let i = 0; i < 20; i++) {
        if (await atLimit(canvas)) break;
        await page.mouse.wheel(0, -1500);
        await page.waitForTimeout(100);
      }
      await waitAtZoomLimit(page, canvas);
    }},
  ];
}

// Waits for the camera's zoom to settle on the limit it reports. On timeout it throws with both values, so a failure
// shows how far the zoom is from its limit.
async function waitAtZoomLimit(page, canvas) {
  try {
    await page.waitForFunction(() => {
      const c = document.querySelector('#preview3d');
      return Math.abs(Number(c?.dataset.zoom) - Number(c?.dataset.zoomLimit)) < 0.01;
    }, null);
  } catch {
    const zoom = await canvas.getAttribute('data-zoom');
    const limit = await canvas.getAttribute('data-zoom-limit');
    throw new Error(`zoom ${zoom} did not reach limit ${limit}`);
  }
}

// The zoom limit depends on the turntable's angle, so it moves on every frame while the turntable spins. The limit steps
// stop the turntable first, so the zoom can settle on the limit the view reports.
async function holdStillView(page) {
  const turn = page.locator('#previewTurn');
  if ((await turn.getAttribute('aria-pressed')) === 'true') await turn.click();
  await page.waitForTimeout(100);
}

// True once the 3D view has reached its zoom limit, which the view reports for its current aspect.
async function atLimit(canvas) {
  const zoom = Number(await canvas.getAttribute('data-zoom'));
  const limit = Number(await canvas.getAttribute('data-zoom-limit'));
  return Math.abs(zoom - limit) < 0.01;
}

// Presses Restablecer, the Reset tile, so the camera goes back to its default view before the next zoom.
async function resetCamera(page) {
  await page.locator('#previewReset').click();
  await page.waitForTimeout(100);
}

async function canvasCentre(page) {
  const box = await page.locator('#preview3d').boundingBox();
  return {x: box.x + box.width / 2, y: box.y + box.height / 2, w: box.width, h: box.height};
}

export default {
  name: 'preview-stitches',
  // The walk's phone and tablet sizes, plus two desktop sizes, where the 3D tiles sit beside the playback bar. The runner has
  // one browser per size, and every step is shot at each size.
  sizes: [[360, 640], [390, 844], [844, 390], [768, 1024], [1024, 768], [1280, 800], [1440, 900]],
  steps: [
    {name: 'start', run: async () => {}},
    {name: 'open-stitches', run: page => viewStep(page, 'stitches')},
    {name: 'play', run: async page => {
      await page.locator('#play').click();
      await page.waitForTimeout(400);
    }},
    {name: 'pause', run: async page => {
      await page.locator('#play').click();
    }},
    {name: 'open-3d', run: page => viewStep(page, 'preview')},
    // Every 3D view is drawn in the studio, so the orbit and the pinch below are the 3D view's own gestures on the studio set.
    {name: 'orbit-in-studio', run: async page => {
      const c = await canvasCentre(page);
      await page.mouse.move(c.x, c.y);
      await page.mouse.down();
      await page.mouse.move(c.x + 70, c.y - 25, {steps: 8});
      await page.mouse.up();
      await page.waitForTimeout(100);
    }},
    {name: 'pinch-in-studio', run: async page => {
      const c = await canvasCentre(page);
      await twoFingers(page, [{x: c.x - 40, y: c.y}, {x: c.x + 40, y: c.y}], [{x: c.x - 90, y: c.y}, {x: c.x + 90, y: c.y}]);
      await page.waitForTimeout(120);
    }},
    {name: 'pan-to-another-part', run: async page => {
      // Two fingers moving up and left carry the view to the design's lower right, so the next pinch lands on another part.
      const c = await canvasCentre(page);
      const from = [{x: c.x - 40, y: c.y + 20}, {x: c.x + 40, y: c.y + 20}];
      await twoFingers(page, from, [{x: from[0].x - c.w * 0.28, y: from[0].y - c.h * 0.18}, {x: from[1].x - c.w * 0.28, y: from[1].y - c.h * 0.18}]);
    }},
    {name: 'pan-down', run: async page => {
      // Two fingers moving down carry the design down with them, so the top of the design comes into view.
      const c = await canvasCentre(page);
      const from = [{x: c.x - 40, y: c.y - 60}, {x: c.x + 40, y: c.y - 60}];
      await twoFingers(page, from, [{x: from[0].x, y: from[0].y + 120}, {x: from[1].x, y: from[1].y + 120}]);
    }},
    {name: 'pinch-in', run: async page => {
      // Two fingers spread around the view's centre, so the view closes in on that spot.
      const c = await canvasCentre(page);
      const from = [{x: c.x - 30, y: c.y}, {x: c.x + 30, y: c.y}];
      await twoFingers(page, from, [{x: c.x - 220, y: c.y}, {x: c.x + 220, y: c.y}], 16);
    }},
    {name: 'pinch-to-full-zoom', run: async page => {
      // Reset the camera to the default view, then pinch about a point on thread that is already drawn: the drawn stitch
      // midpoint nearest the canvas centre. Pinch there again and again until the camera reaches its zoom limit, the closest
      // a view can get to the thread.
      await page.locator('#previewReset').click();
      await page.waitForTimeout(100);
      const spot = await drawnStitchSpot(page, 'nearest');
      if (!spot) throw new Error('no drawn thread on the 3D canvas to pinch on');
      const shape = {x: spot.x, y: spot.y};
      const canvas = page.locator('#preview3d');
      for (let i = 0; i < 12; i++) {
        if (await atLimit(canvas)) break;
        await twoFingers(page, [{x: shape.x - 30, y: shape.y}, {x: shape.x + 30, y: shape.y}], [{x: shape.x - 220, y: shape.y}, {x: shape.x + 220, y: shape.y}], 12);
        await page.waitForTimeout(60);
      }
      // When a Stem satin stitch is drawn, the view is panned to bring its top to the middle. Playback may not have sewn it yet.
      await panStemThreadToCentre(page);
    }},
    {name: 'zoom-in-to-the-limit', run: async page => {
      // Reset the camera, then wheel toward the drawn thread of the latest stitch, where the needle stopped. The wheel zooms
      // toward the pointer. Wheel until the camera reaches its zoom limit, so the screenshot shows the closest zoom rather than
      // a partial one.
      await page.locator('#previewReset').click();
      await page.waitForTimeout(100);
      const spot = await drawnStitchSpot(page, 'latest');
      if (!spot) throw new Error('no drawn thread on the 3D canvas to zoom toward');
      await page.mouse.move(spot.x, spot.y);
      const canvas = page.locator('#preview3d');
      for (let i = 0; i < 20; i++) {
        if (await atLimit(canvas)) break;
        await page.mouse.wheel(0, -1500);
        await page.waitForTimeout(100);
      }
      await waitAtZoomLimit(page, canvas);
      // The 3D view draws the stitches a few frames after the camera settles; the screenshot waits for that frame.
      await page.waitForTimeout(800);
    }},
    {name: 'start-turntable', run: async page => {
      // The Turntable tile starts the spin; the wait lets the spin reach a visible angle first.
      await page.locator('#previewTurn').click();
      await page.waitForTimeout(400);
    }},
    {name: 'pause-turntable', run: async page => {
      // Pressing the Turntable tile again holds the angle the cloth has reached.
      await page.locator('#previewTurn').click();
      await page.waitForTimeout(200);
    }},
    {name: 'toggle-pull', run: async page => {
      await page.locator('#showPull').click();
    }},
    {name: 'reset', run: async page => {
      await page.locator('#previewReset').click();
    }},
    {name: 'press-cloth', run: async page => {
      // A press dents the fabric under the finger. Pull is switched off first, since Pull moves the stitches and hides the dent.
      // The press goes on cloth beside the framed stitches, clear of every overlay, and is held long enough for the ring to
      // settle before the screenshot, so the dent shows.
      const pull = page.locator('#showPull');
      if ((await pull.getAttribute('aria-pressed')) === 'true') await pull.click();
      await page.waitForTimeout(100);
      const spot = await pressSpot(page);
      if (!spot) throw new Error('no point on the 3D canvas to press');
      console.log(`press-cloth: screen=${spot.x.toFixed(1)},${spot.y.toFixed(1)} clearance=${spot.clearance.toFixed(1)} edge=${spot.edgeShare.toFixed(3)}`);
      await page.mouse.move(spot.x, spot.y);
      await page.mouse.down();
      await page.waitForTimeout(1200);
    }},
    {name: 'release-cloth', run: async page => {
      // Releasing lets the cloth ripple back to flat; the wait lets the ripple show before the screenshot.
      await page.mouse.up();
      await page.waitForTimeout(600);
    }},
    {name: 'wave-cloth', run: async page => {
      // The Wave tile sets the whole piece travelling; the wait catches the swell mid-way.
      await page.locator('#previewWave').click();
      await page.waitForTimeout(700);
    }},
    {name: 'satin-column-top-down', run: async page => {
      // Orbits the camera until it looks straight down, pans a Stem satin end to the canvas centre, then zooms about that
      // centre until the view is 20 mm tall, so the satin column reads as packed threads from above. The spec frames the
      // same 20 mm view with its target at the centre; here the centre is put on the stem first.
      await holdStillView(page);
      // Playback may stop before the Stem is sewn, and the 3D view draws only the stitches sewn so far. The seek slider
      // jumps to the end of the design, so the Stem is drawn whatever the earlier steps left.
      await page.evaluate(() => {
        const seek = document.querySelector('#seek');
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(seek, seek.max);
        seek.dispatchEvent(new Event('input', {bubbles: true}));
      });
      await page.waitForTimeout(200);
      await page.locator('#previewReset').click();
      await page.waitForTimeout(100);
      let c = await canvasCentre(page);
      await page.mouse.move(c.x, c.y);
      await page.mouse.down();
      await page.mouse.move(c.x, c.y + 200, {steps: 10});
      await page.mouse.up();
      await page.waitForTimeout(100);
      if (!(await panStemThreadToCentre(page))) throw new Error('no Stem satin end to centre on');
      c = await canvasCentre(page);
      await page.mouse.move(c.x, c.y);
      await page.evaluate(([viewHmm, x, y]) => {
        const canvas = document.getElementById('preview3d');
        const z = 0.6115 * Number(canvas.dataset.distance) / viewHmm;
        canvas.dispatchEvent(new WheelEvent('wheel', {deltaY: -Math.log(z) / 0.0015, clientX: x, clientY: y, bubbles: true, cancelable: true}));
      }, [20, c.x, c.y]);
      await page.waitForTimeout(800);
    }},
    ...fabricSteps('woven'),
    ...fabricSteps('knit'),
    ...fabricSteps('towel'),
    ...fabricSteps('denim'),
    {name: 'back-to-2d', run: async page => {
      // Back to 2D leaves no Menu open over the design: the walk fails here if the Menu is still drawn after the view changes.
      await viewStep(page, 'design');
      await page.waitForFunction(() => document.querySelector('#phoneMenu')?.getAttribute('aria-expanded') !== 'true');
      if (await page.locator('#phoneMenuList').count()) throw new Error('the phone Menu is still open after Back to 2D');
    }},
  ],
};
