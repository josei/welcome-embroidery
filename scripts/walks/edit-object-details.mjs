// Edit an object's details: select an object, open Properties, change a value, close Properties.
import {openPanel, closePanel, showMenu, hideMenu} from '../walk-helpers.mjs';

// Opens a fold by its summary, the way a user taps it; a fold that is already open stays open.
async function openFold(page, selector) {
  if (!(await page.locator(selector).evaluate(el => el.open))) await page.locator(`${selector} > summary`).click();
}

export default {
  name: 'edit-object-details',
  steps: [
    {name: 'start', run: async () => {}},
    // The Menu with File open, before any row is tapped: New must show in full, with nothing selected.
    {name: 'menu-nothing-selected', run: page => showMenu(page)},
    {name: 'menu-close', run: page => hideMenu(page)},
    {name: 'select-object', run: async page => {
      await openPanel(page, 'layers');
      await page.locator('.object-row[data-id="leaf"]').click();
      await closePanel(page, '#layersSheet');
      await page.locator('.sel-box').waitFor();
    }},
    // The Menu with an object selected: View opens with Layers and the view switch, and New must still show in full.
    {name: 'menu-selected', run: page => showMenu(page)},
    {name: 'menu-selected-close', run: page => hideMenu(page)},
    {name: 'open-properties', run: page => openPanel(page, 'properties')},
    {name: 'change-width', run: async page => {
      const width = page.locator('#sizeW');
      await width.fill('30');
      await width.press('Enter');
    }},
    // The Array fold of the selected object: three names typed into the batch names field, one per line, as the batch export reads them.
    {name: 'type-batch-names', run: async page => {
      await openFold(page, '#secArray');
      await page.locator('#batchNames').fill('Ana\nBen\nCarla');
      await page.locator('#batchNames').scrollIntoViewIfNeeded();
    }},
    // The Stitch section (Puntadas) of the selected object: its labels, field values and thread button are seen side by side here.
    {name: 'stitch-section', run: async page => {
      await page.locator('#secStitch').waitFor();
      await page.locator('#secStitch').evaluate(el => el.scrollIntoView({block: 'start'}));
    }},
    // The thread picker opened from the object's Thread button: a sheet with its close control at phone and tablet sizes, and a
    // popover on the desktop. Its swatches and the Custom colour fold are seen at each size.
    {name: 'open-thread-picker', run: async page => {
      await page.locator('#thread + .thread-btn').click();
      await page.locator('#threadPop').waitFor();
    }},
    {name: 'close-thread-picker', run: async page => {
      await page.locator('#threadPop [data-close-control]').click();
      await page.locator('#threadPop').waitFor({state: 'hidden'});
    }},
    // The shape and path tools: the fold opens, and the sheet is scrolled back to its top so the fold's first row shows.
    {name: 'open-shape-tools', run: async page => {
      await openFold(page, '#secPath');
      await page.locator('#inspector').evaluate(el => el.scrollTo({top: 0}));
    }},
    // An offset of one millimetre, applied from the row's tick.
    {name: 'offset-shape', run: async page => {
      const offset = page.locator('#offsetMm');
      await offset.fill('1');
      await page.locator('#offsetBtn').click();
    }},
    // The button held down: its pressed fill is seen in the capture. The pointer then leaves the button before it is released,
    // so the release does not click it a second time.
    {name: 'press-offset-button', run: async page => {
      await page.locator('#offsetBtn').hover();
      await page.mouse.down();
    }},
    {name: 'release-offset-button', run: async page => {
      await page.mouse.move(0, 0);
      await page.mouse.up();
    }},
    // The shape tool commands, scrolled into view: the path pairs first, then the cleanup and stitch-building commands.
    {name: 'shape-tool-paths', run: async page => {
      await page.locator('#knife').scrollIntoViewIfNeeded();
    }},
    {name: 'shape-tool-commands', run: async page => {
      await page.locator('#selectSame').scrollIntoViewIfNeeded();
    }},
    {name: 'open-sewing-order', run: page => openFold(page, '#secOrder')},
    {name: 'move-past-hoop', run: async page => {
      // Moved so its right edge runs past the 400 mm hoop: the editor reports one issue, and the Menu badge shows it.
      const x = page.locator('#posX');
      await x.fill('390');
      await x.press('Enter');
      await page.locator('#phoneMenu .chrome-badge').waitFor();
    }},
    {name: 'close-properties', run: page => closePanel(page, '#inspector')},
    // The selected object's underlay takes its longest choice ("Base de relleno (filas anchas)"), so the walk shows a long select at
    // full length in the Stitch section. The leaf is still selected from the step above.
    {name: 'choose-long-underlay', run: async page => {
      await openPanel(page, 'properties');
      await page.locator('#secStitch').waitFor();
      await page.locator('#secStitch').evaluate(el => { if (!el.open) el.querySelector(':scope > summary')?.click(); });
      await page.locator('#underlayType').first().evaluate(el => {
        const option = [...el.options].find(o => /filas anchas|wide rows/i.test(o.text));
        if (!option) throw new Error('no wide-rows underlay choice');
        el.value = option.value;
        el.dispatchEvent(new Event('change', {bubbles: true}));
      });
      await page.locator('#underlayType').first().scrollIntoViewIfNeeded();
    }},
    {name: 'close-long-underlay', run: page => closePanel(page, '#inspector')},
    // The colour gradient fold, opened, with a blend thread picked: the colour rows appear under it, as they do for a user.
    {name: 'choose-blend-thread', run: async page => {
      await openPanel(page, 'properties');
      await openFold(page, '#blendRow');
      await page.locator('#blendThread').selectOption({index: 1});
      await page.locator('#blendPaletteRow').waitFor();
      await page.locator('#blendPaletteRow').scrollIntoViewIfNeeded();
    }},
    {name: 'close-blend-thread', run: page => closePanel(page, '#inspector')},
    // The stem is a satin column, so its Stitch section has the switches and choices: the walk goes to the section's end.
    {name: 'stitch-section-end', run: async page => {
      await openPanel(page, 'layers');
      await page.locator('.object-row[data-id="stem"]').click();
      await closePanel(page, '#layersSheet');
      await page.locator('.sel-box').waitFor();
      await openPanel(page, 'properties');
      await page.locator('#secStitch').waitFor();
      // Arming the start point on the stem shows its hint over the canvas while the panel is open: the hint must clear the panel.
      await page.locator('#pinStart').click();
      await page.locator('#toast .toast-item').waitFor();
      // The last control the section shows (hidden rows are skipped), brought into view.
      await page.evaluate(() => {
        const shown = [...document.querySelectorAll('#secStitch input, #secStitch select, #secStitch button')].filter(el => el.getBoundingClientRect().height > 0);
        shown.at(-1)?.scrollIntoView({block: 'center'});
      });
    }},
    // A stitch object takes a start and an end point: arm Inicio, tap the canvas, then choose a ripple centre on a filled leaf.
    // The start and end pair with Clear under it: the screenshot shows the whole row, from the pair to Clear.
    {name: 'start-and-end', run: async page => {
      await page.locator('#pinRow').scrollIntoViewIfNeeded();
      await page.locator('#pinClearRow').scrollIntoViewIfNeeded();
    }},
    // An earlier step may still have Inicio armed: pressing it again would disarm it, so only press it when it is off.
    {name: 'arm-start', run: async page => {
      if (await page.locator('#pinStart[aria-pressed="true"]').count() === 0) await page.locator('#pinStart').click();
      await page.locator('#pinStart[aria-pressed="true"]').waitFor();
    }},
    {name: 'place-start', run: async page => {
      // Tap a point on the selected shape itself: the middle of its outline, found from the drawing.
      const point = await page.evaluate(() => {
        const shape = document.querySelector('#art .shape.selected');
        if (!shape || !shape.getTotalLength) return null;
        const at = shape.getPointAtLength(shape.getTotalLength() / 2);
        const m = shape.getScreenCTM();
        return {x: at.x * m.a + at.y * m.c + m.e, y: at.x * m.b + at.y * m.d + m.f};
      });
      await page.mouse.click(point.x, point.y);
      await page.locator('#pinStart[data-set="true"]').waitFor();
    }},
    {name: 'ripple-center', run: async page => {
      await openPanel(page, 'layers');
      await page.locator('.object-row[data-id="leaf"]').click();
      await closePanel(page, '#layersSheet');
      await page.locator('.sel-box').waitFor();
      await openPanel(page, 'properties');
      await page.locator('#fillMethod').evaluate(el => {
        el.value = 'ripple';
        el.dispatchEvent(new Event('change', {bubbles: true}));
      });
      await page.locator('#pinCenterRow').scrollIntoViewIfNeeded();
    }},
    // The font picker: a lettering object is drawn, Fuente opens the picker as a sheet in Properties' place, the Show menu
    // filters to Manuscrita, and picking a font closes the picker.
    {name: 'draw-lettering', run: async page => {
      await closePanel(page, '#inspector');
      await page.locator('#letter').click();
      await openPanel(page, 'properties');
      await page.locator('#letteringText').fill('Hola');
      await page.locator('#letteringText').press('Tab');
      await page.locator('.canvas').click({position: {x: 20, y: 20}}).catch(() => {});
      await page.locator('.object-row', {hasText: 'Hola'}).first().dispatchEvent('click');
    }},
    {name: 'open-font-picker', run: async page => {
      await openPanel(page, 'properties');
      await page.locator('#fontButton').click();
      await page.locator('#fontPanel').waitFor();
    }},
    {name: 'filter-manuscrita', run: async page => {
      await page.locator('#fontFilterChoice').click();await page.locator('.font-show-option[data-cat="script"]').click();
    }},
    {name: 'pick-font', run: async page => {
      await page.locator('#fontList .font-row').first().click();
      await page.locator('#fontPanel').waitFor({state: 'hidden'});
    }},
    // Lettering: select Welcome, open its Texto section, change the size, toggle Negrita, and close.
    {name: 'select-welcome', run: async page => {
      await openPanel(page, 'layers');
      await page.locator('.object-row[data-id="letters"]').click();
      await closePanel(page, '#layersSheet');
      await page.locator('.sel-box').waitFor();
    }},
    {name: 'open-texto', run: async page => {
      await openPanel(page, 'properties');
      await page.locator('#secText').waitFor();
      await page.locator('#secText').evaluate(el => el.scrollIntoView({block: 'start'}));
    }},
    {name: 'change-size', run: async page => {
      const size = page.locator('#letteringHeight');
      await size.fill('20');
      await size.press('Enter');
    }},
    {name: 'toggle-bold', run: async page => {
      await page.locator('#textBold').click();
      await page.locator('#textBold[aria-pressed="true"]').waitFor();
    }},
    // Fuente on Welcome: the font button opens the picker in Properties' place, and a font picked there closes it.
    {name: 'welcome-open-font-picker', run: async page => {
      await page.locator('#fontButton').click();
      await page.locator('#fontPanel').waitFor();
    }},
    {name: 'welcome-pick-font', run: async page => {
      await page.locator('#fontList .font-row').first().click();
      await page.locator('#fontPanel').waitFor({state: 'hidden'});
    }},
    {name: 'welcome-texto-again', run: async page => {
      await openPanel(page, 'properties');
      await page.locator('#secText').waitFor();
      await page.locator('#fontButton').scrollIntoViewIfNeeded();
    }},
    {name: 'close-texto', run: page => closePanel(page, '#inspector')},
    // Welcome's Properties end at its own sections and its figures: the design total does not follow the object down the panel.
    {name: 'welcome-scroll-to-end', run: async page => {
      await openPanel(page, 'layers');
      await page.locator('.object-row[data-id="letters"]').click();
      await closePanel(page, '#layersSheet');
      await page.locator('.sel-box').waitFor();
      await openPanel(page, 'properties');
      await page.locator('#inspector').evaluate(el => { el.scrollTop = el.scrollHeight; });
    }},
    // New lettering typed as "Ana" keeps its casing. It runs last because clicking #letter selects the new object,
    // which would change the selection the steps above rely on. The field reads the stored text back after the commit.
    // On a phone Texto opens the on-canvas box instead of the Properties field, so the step types into whichever box is shown.
    {name: 'type-lettering-ana', run: async page => {
      await page.keyboard.press('Escape');
      await page.locator('#letter').first().click();
      const canvasBox = page.locator('#canvasText');
      if (await canvasBox.count()) {
        await canvasBox.fill('Ana');
        if ((await canvasBox.inputValue()) !== 'Ana') throw new Error('typed "Ana" was not kept as "Ana"');
        await canvasBox.press('Enter');
        await canvasBox.waitFor({state: 'detached'});
        return;
      }
      await page.locator('#letteringText').fill('Ana');
      await page.locator('#letteringText').press('Tab');
      if ((await page.locator('#letteringText').inputValue()) !== 'Ana') throw new Error('typed "Ana" was not kept as "Ana"');
    }},
  ],
};
