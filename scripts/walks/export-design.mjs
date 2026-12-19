// Export a design: open Export, pick a format, tick the sewing worksheet option, close Export.
import {openPanel, closePanel} from '../walk-helpers.mjs';

export default {
  name: 'export-design',
  // The desktop Export card is walked too: at 1440 it is the same form in a 460 px card.
  sizes: [[360, 640], [390, 844], [844, 390], [768, 1024], [1024, 768], [1440, 900]],
  steps: [
    {name: 'start', run: async () => {}},
    {name: 'open-export', run: async page => {
      await page.evaluate(() => document.querySelector('#export').click());
      await page.locator('#exportDialog[open]').waitFor();
    }},
    {name: 'pick-format', run: async page => {
      await page.locator('#format').selectOption('dst');
    }},
    {name: 'check-sheet', run: async page => {
      await page.locator('#withWorksheet').check();
    }},
    {name: 'close-export', run: async page => {
      await page.locator('#exportDialog [data-close-control]').click();
      await page.locator('#exportDialog').waitFor({state: 'hidden'});
    }},
    // Adds a rectangle, then moves it with its X in Properties so its right edge runs past the 400 mm hoop. Then Export is
    // opened and its body scrolled to the end: the footer must name the reason export is blocked, and the header's × stays in view.
    {name: 'draw-past-hoop', run: async page => {
      await page.locator('#rect').click();
      await page.locator('.canvas').click({position: {x: 200, y: 200}});
      await openPanel(page, 'layers');
      await page.locator('.object-row').first().click();
      await closePanel(page, '#layersSheet');
      await openPanel(page, 'properties');
      const x = page.locator('#posX');
      await x.fill('390');
      await x.press('Enter');
      await closePanel(page, '#inspector');
    }},
    {name: 'export-blocked-scrolled', run: async page => {
      await page.evaluate(() => document.querySelector('#export').click());
      await page.locator('#exportDialog[open]').waitFor();
      await page.locator('#exportError').waitFor();
      await page.locator('#exportDialog .export-body').evaluate(el => { el.scrollTop = el.scrollHeight; });
    }},
  ],
};
