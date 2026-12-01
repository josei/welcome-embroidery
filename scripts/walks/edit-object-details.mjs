// Edit an object's details: select an object, open Properties, change a value, close Properties.
import {openPanel, closePanel} from '../walk-helpers.mjs';

export default {
  name: 'edit-object-details',
  steps: [
    {name: 'start', run: async () => {}},
    {name: 'select-object', run: async page => {
      await openPanel(page, 'layers');
      await page.locator('.object-row[data-id="leaf"]').click();
      await closePanel(page, '#layersSheet');
      await page.locator('.sel-box').waitFor();
    }},
    {name: 'open-properties', run: page => openPanel(page, 'properties')},
    {name: 'change-width', run: async page => {
      const width = page.locator('#sizeW');
      await width.fill('30');
      await width.press('Enter');
    }},
    {name: 'move-past-hoop', run: async page => {
      // Moved so its right edge runs past the 400 mm hoop: the editor reports one issue, and the top bar shows it.
      const x = page.locator('#posX');
      await x.fill('390');
      await x.press('Enter');
      await page.locator('#issuesBtn').waitFor();
    }},
    // Arming the start point shows its hint over the canvas while the panel is open: the hint must clear the panel.
    {name: 'arm-start', run: async page => {
      await page.locator('#pinStart').click();
      await page.locator('#toast .toast-item').waitFor();
    }},
    {name: 'close-properties', run: page => closePanel(page, '#inspector')},
    // The stem is a satin column, so its Stitch section has the switches and choices: the walk goes to the section's end.
    {name: 'stitch-section-end', run: async page => {
      await openPanel(page, 'layers');
      await page.locator('.object-row[data-id="stem"]').click();
      await closePanel(page, '#layersSheet');
      await page.locator('.sel-box').waitFor();
      await openPanel(page, 'properties');
      await page.locator('#secStitch').waitFor();
      // The last control the section shows (hidden rows are skipped), brought into view.
      await page.evaluate(() => {
        const shown = [...document.querySelectorAll('#secStitch input, #secStitch select, #secStitch button')].filter(el => el.getBoundingClientRect().height > 0);
        shown.at(-1)?.scrollIntoView({block: 'center'});
      });
    }},
  ],
};
