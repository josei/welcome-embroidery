// Manage layers: open Layers, hide and show an object, group two objects, collapse and expand the group, reorder the objects, close Layers.
import {openPanel, closePanel} from '../walk-helpers.mjs';

// The Group command is on the desktop's toolbar when it is shown there; a phone reaches it through the Menu.
async function groupSelected(page) {
  if (await page.locator('#group').isVisible().catch(() => false)) {
    await page.locator('#group').click();
    return;
  }
  await page.locator('#phoneMenu').click();
  const row = page.locator('#phoneMenuList #menuGroup');
  for (;;) {
    if (await row.count()) break;
    const folded = page.locator('#phoneMenuList .menu-section[aria-expanded="false"]').first();
    if (!(await folded.count())) break;
    await folded.click();
  }
  await row.click();
}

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
    {name: 'group-two', run: async page => {
      const rows = page.locator('.object-row');
      if (await rows.count() < 2) return;
      await rows.nth(0).click();
      await rows.nth(1).click({modifiers: ['Shift']});
      await groupSelected(page);
      // A phone's Menu closes the Layers sheet when it runs a command, so the sheet is opened again to show the group.
      await openPanel(page, 'layers');
    }},
    {name: 'collapse-group', run: async page => {
      const caret = page.locator('.group-caret[aria-expanded="true"]').first();
      if (await caret.count()) await caret.click();
    }},
    {name: 'expand-group', run: async page => {
      const caret = page.locator('.group-caret[aria-expanded="false"]').first();
      if (await caret.count()) await caret.click();
    }},
    {name: 'reorder', run: async page => {
      const rows = page.locator('.object-row');
      if (await rows.count() < 2) return;
      await rows.nth(1).dragTo(rows.nth(0));
    }},
    {name: 'close-layers', run: page => closePanel(page, '#layersSheet')},
  ],
};
