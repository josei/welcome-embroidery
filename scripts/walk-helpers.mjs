// Opens and closes the panels the way a user does. On a phone a panel is a sheet that opens from the Menu and closes with its ×
// control. On a tablet the same panels sit beside the canvas and are already open, so opening one is a no-op there.
const SHEETS = {layers: '#layersSheet', properties: '#inspector'};
const MENU_ROW = {layers: '#menuLayers', properties: '#menuProperties'};

async function onScreen(page, selector) {
  return page.locator(selector).evaluate(el => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.top < window.innerHeight && getComputedStyle(el).visibility !== 'hidden';
  });
}

// While an object is selected the Menu hides its Properties row, and the selection bar's Properties control opens the sheet instead.
const BAR_BUTTON = {properties: '#barProperties'};

export async function openPanel(page, which) {
  const sheet = SHEETS[which];
  if (await onScreen(page, sheet)) return;
  const bar = BAR_BUTTON[which];
  if (bar && await page.locator(bar).isVisible()) {
    await page.locator(bar).click();
  } else {
    await page.locator('#phoneMenu').click();
    // A Menu row can sit in a group that starts folded: open the folded groups until the row shows, as a user would.
    const row = page.locator('#phoneMenuList').locator(MENU_ROW[which]);
    for (;;) {
      if (await row.count()) break;
      const folded = page.locator('#phoneMenuList .menu-section[aria-expanded="false"]').first();
      if (!(await folded.count())) break;
      await folded.click();
    }
    await row.click();
  }
  await page.waitForFunction(s => document.querySelector(s)?.classList.contains('sheet-open'), sheet);
}

export async function closePanel(page, sheet) {
  const close = page.locator(`${sheet} [data-close-control]`);
  if (await close.count() && await close.first().isVisible()) await close.first().click();
}

// Chooses a view the way a user does: the 2D / Stitches / 3D switch where it is drawn, otherwise the Menu's View rows.
export async function viewStep(page, view) {
  const segment = page.locator(`button[data-view="${view}"]:visible`);
  if (await segment.count()) {
    await segment.first().click();
  } else {
    await page.locator('#phoneMenu').click();
    // The Menu folds most of its groups, so the View row is opened by tapping its group heading first.
    const row = page.locator('#phoneMenuList').locator(`#menuView-${view}`);
    for (;;) {
      if (await row.count()) break;
      const folded = page.locator('#phoneMenuList .menu-section[aria-expanded="false"]').first();
      if (!(await folded.count())) break;
      await folded.click();
    }
    await row.click();
  }
}

// Opens the phone Menu with its File group open, as a first-time user sees it, and leaves it open for the screenshot.
// On a tablet the Menu button is not drawn, so the step does nothing there.
export async function showMenu(page) {
  if (!(await page.locator('#phoneMenu').isVisible())) return;
  if (!(await page.locator('#phoneMenuList').isVisible())) await page.locator('#phoneMenu').click();
}

// Closes the phone Menu again, so the next step starts from the editor.
export async function hideMenu(page) {
  if (await page.locator('#phoneMenuList').isVisible()) await page.keyboard.press('Escape');
}

// The Stem satin end nearest the middle of the default 3/4 view, so the zoom limit lands on visible satin, not on the text
// fill. Candidates are the satin stitch ends of the object whose id is 'stem' that lie inside its needle bounds, and that
// project inside the canvas. Ties go to the lower stitch index. Call with the turntable off and the view reset.
// Returns the chosen end's design position and screen point, with its object and bounds, or null.
export async function stemSatinEndSpot(page) {
  return page.locator('#preview3d').evaluate((c) => {
    const {objects, ends} = c.threadPreview.objectEnds();
    const obj = objects.find((o) => o.id === 'stem');
    if (!obj) return null;
    const b = obj.bounds;
    const r = c.getBoundingClientRect();
    const mx = r.left + r.width / 2;
    const my = r.top + r.height / 2;
    let best = null;
    for (const e of ends) {
      if (e.object !== 'stem' || !e.satin) continue;
      if (e.x < b.x0 || e.x > b.x1 || e.y < b.y0 || e.y > b.y1) continue;
      const p = c.threadPreview.projectMm(e.x, e.y);
      if (!p || p.x < r.left || p.x > r.right || p.y < r.top || p.y > r.bottom) continue;
      const d = Math.hypot(p.x - mx, p.y - my);
      if (!best || d < best.d || (d === best.d && e.stitch < best.stitch)) best = {x: e.x, y: e.y, stitch: e.stitch, d, p};
    }
    if (!best) return null;
    return {
      object: obj.id,
      bounds: b,
      stitch: best.stitch,
      design: {x: best.x, y: best.y},
      x: best.p.x,
      y: best.p.y,
    };
  });
}

// A point on thread that is drawn at the playback position the walk is at, for the 3D zoom steps to aim at. Only stitches the
// playback has already sewn count: the position is read from the playback slider, and everything counts once it is at its
// end. Each candidate is the midpoint of two consecutive stitch ends of one object, which lies on the thread. Points are
// projected onto the cloth's rest plane and kept only where the 3D canvas is the topmost element.
// mode 'nearest' picks the candidate nearest the canvas centre; 'latest' picks the one on the most recently drawn stitch,
// where the needle stopped. Returns the screen point, design point and stitch index, or null.
export async function drawnStitchSpot(page, mode) {
  return page.evaluate(([mode]) => {
    const canvas = document.querySelector('#preview3d');
    const seek = document.querySelector('#seek');
    if (!canvas || !seek) return null;
    const shown = Number(seek.value);
    const all = Number(seek.max) === shown;
    const {ends} = canvas.threadPreview.objectEnds();
    const r = canvas.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    let best = null;
    for (let i = 0; i + 1 < ends.length; i++) {
      const a = ends[i];
      const b = ends[i + 1];
      if (a.object !== b.object || b.stitch !== a.stitch + 1) continue;
      if (!all && b.stitch >= shown) continue;
      const m = {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2};
      const p = canvas.threadPreview.projectMm(m.x, m.y);
      if (!p || p.x < r.left || p.x > r.right || p.y < r.top || p.y > r.bottom) continue;
      if (document.elementFromPoint(p.x, p.y) !== canvas) continue;
      const d = Math.hypot(p.x - cx, p.y - cy);
      const better = !best
        || (mode === 'latest' ? b.stitch > best.stitch || (b.stitch === best.stitch && d < best.d)
                              : d < best.d || (d === best.d && b.stitch < best.stitch));
      if (better) best = {x: p.x, y: p.y, design: m, stitch: b.stitch, d};
    }
    return best ? {x: best.x, y: best.y, design: best.design, stitch: best.stitch} : null;
  }, [mode]);
}
