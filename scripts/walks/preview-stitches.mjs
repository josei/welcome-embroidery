// Preview the stitches: open Stitches, play and pause, open 3D, choose Studio, orbit and pinch, choose Plain, pan to another part of the design with two fingers, pan down,
// pinch in, pinch to the full zoom, zoom in to the limit, choose the turntable, pause it, toggle Pull, reset the camera, press the cloth,
// wave it, go back to 2D.
import {viewStep, openPanel, closePanel, stemSatinEndSpot} from '../walk-helpers.mjs';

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

// The point on the 3D canvas farthest from every stitch end, so a press there lands on bare fabric and a dent shows. Returns
// the screen point and the distance in pixels to the nearest stitch end.
async function bareFabricSpot(page) {
  return page.locator('#preview3d').evaluate((c) => {
    const {ends} = c.threadPreview.objectEnds();
    const r = c.getBoundingClientRect();
    const stride = Math.max(1, Math.ceil(ends.length / 2000));
    const pts = [];
    for (let i = 0; i < ends.length; i += stride) {
      const p = c.threadPreview.projectMm(ends[i].x, ends[i].y);
      if (p) pts.push(p);
    }
    // Keep the press far enough from the canvas edge that its 100 px square stays on the canvas.
    const m = 50;
    let best = null;
    for (let x = r.left + m; x <= r.right - m; x += 8) {
      for (let y = r.top + m; y <= r.bottom - m; y += 8) {
        let d = Infinity;
        for (const p of pts) d = Math.min(d, (p.x - x) ** 2 + (p.y - y) ** 2);
        if (!best || d > best.d) best = {x, y, d};
      }
    }
    return best ? {x: best.x, y: best.y, clearance: Math.sqrt(best.d)} : null;
  });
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
      // satin and not the text fill. The turntable is off here (Front is held still).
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
// choose the first preset, Front, which holds still, so the zoom can settle on the limit the view reports.
async function holdStillView(page) {
  await page.locator('#previewView button').first().click();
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
    // The Studio environment is chosen beside the camera presets. The camera is the same one, so the orbit and the pinch made in
    // Studio are the 3D view's own gestures; Plain then puts the bare cloth back.
    {name: 'choose-studio', run: async page => {
      await page.locator('#previewEnvironment button').nth(1).click();
      await page.waitForFunction(() => document.querySelector('#preview3d')?.dataset.environment === 'studio');
    }},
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
    {name: 'choose-plain', run: async page => {
      await page.locator('#previewEnvironment button').nth(0).click();
      await page.waitForFunction(() => document.querySelector('#preview3d')?.dataset.environment === 'plain');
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
      // Reset the camera to the default view, where the stitched shape sits right of and above the view's centre. Pinch there
      // again and again until the camera reads its 100x limit, the closest a single stitch fills the view.
      await page.locator('#previewReset').click();
      await page.waitForTimeout(100);
      const c = await canvasCentre(page);
      const shape = {x: c.x + c.w * 0.1, y: c.y - c.h * 0.12};
      const canvas = page.locator('#preview3d');
      for (let i = 0; i < 12; i++) {
        if (await atLimit(canvas)) break;
        await twoFingers(page, [{x: shape.x - 30, y: shape.y}, {x: shape.x + 30, y: shape.y}], [{x: shape.x - 220, y: shape.y}, {x: shape.x + 220, y: shape.y}], 12);
        await page.waitForTimeout(60);
      }
    }},
    {name: 'zoom-in-to-the-limit', run: async page => {
      // The wheel zooms toward the pointer, so the pointer goes to the centre first. Wheel until the camera reads its limit,
      // 100x, so the screenshot shows the closest zoom rather than a partial one.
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
    {name: 'choose-turntable', run: async page => {
      // The preset is chosen by its name, which is Turntable or Giro depending on the language.
      const lang = await page.evaluate(() => document.documentElement.lang);
      await page.locator('#previewView').getByRole('button', {name: lang === 'es' ? 'Giro' : 'Turntable', exact: true}).click();
      await page.waitForTimeout(300);
    }},
    {name: 'pause-turntable', run: async page => {
      // The turntable's pause tile holds the angle the turntable has reached; the wait lets the spin reach a visible angle first.
      await page.waitForTimeout(400);
      await page.locator('#previewTurnPause').click();
      await page.waitForTimeout(200);
    }},
    {name: 'toggle-pull', run: async page => {
      await page.locator('#showPull').click();
    }},
    {name: 'reset', run: async page => {
      await page.locator('#previewReset').click();
    }},
    {name: 'press-cloth', run: async page => {
      // A press dents the fabric under the finger. Pull is switched off first, since Pull moves the stitches and hides the dent,
      // and the press goes on bare fabric, away from every stitch, so the dent is visible in the screenshot.
      const pull = page.locator('#showPull');
      if ((await pull.getAttribute('aria-pressed')) === 'true') await pull.click();
      await page.waitForTimeout(100);
      const spot = await bareFabricSpot(page);
      if (!spot) throw new Error('no point on the 3D canvas to press');
      console.log(`press-cloth: screen=${spot.x.toFixed(1)},${spot.y.toFixed(1)} clearance=${spot.clearance.toFixed(1)}`);
      await page.mouse.move(spot.x, spot.y);
      await page.mouse.down();
      await page.waitForTimeout(400);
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
    ...fabricSteps('woven'),
    ...fabricSteps('knit'),
    ...fabricSteps('towel'),
    {name: 'back-to-2d', run: async page => {
      // Back to 2D leaves no Menu open over the design: the walk fails here if the Menu is still drawn after the view changes.
      await viewStep(page, 'design');
      await page.waitForFunction(() => document.querySelector('#phoneMenu')?.getAttribute('aria-expanded') !== 'true');
      if (await page.locator('#phoneMenuList').count()) throw new Error('the phone Menu is still open after Back to 2D');
    }},
  ],
};
