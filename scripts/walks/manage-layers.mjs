// Manage layers: open Layers, hide and show an object, reorder the objects, close Layers.
import {openPanel, closePanel} from '../walk-helpers.mjs';

export default {
  name: 'manage-layers',
  // The desktop size is added so the mouse row design is looked at: its trailing slot and the hover state.
  sizes: [[360, 640], [390, 844], [844, 390], [768, 1024], [1024, 768], [1440, 900]],
  steps: [
    {name: 'start', run: async () => {}},
    {name: 'open-layers', run: page => openPanel(page, 'layers')},
    {name: 'hover-row', run: async page => {
      await page.locator('.object-line').first().hover();
    }},
    {name: 'hide-object', run: async page => {
      await page.locator('.object-line .row-eye').first().click();
    }},
    {name: 'show-object', run: async page => {
      await page.locator('.object-line .row-eye').first().click();
    }},
    {name: 'reorder', run: async page => {
      const rows = page.locator('.object-row');
      if (await rows.count() < 2) return;
      await rows.nth(1).dragTo(rows.nth(0));
    }},
    {name: 'close-layers', run: page => closePanel(page, '#layersSheet')},
  ],
};
