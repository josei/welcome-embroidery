// Set up the document: with nothing selected, open Properties, rotate the hoop, choose a hoop preset, type a width and a height,
// then close, and rename the design. The rotate and preset steps come first, as the issue orders them; the later steps are the document's own settings.
import {openPanel, closePanel, showMenu, hideMenu} from '../walk-helpers.mjs';

export default {
  name: 'set-up-document',
  // The desktop panel is walked too: its Documento section is the same form as the phone's.
  sizes: [[360, 640], [390, 844], [844, 390], [768, 1024], [1024, 768], [1280, 800], [1440, 900]],
  steps: [
    {name: 'start', run: async () => {}},
    // The Menu with File open, before any row is tapped: New must show in full, with nothing selected.
    {name: 'menu-nothing-selected', run: page => showMenu(page)},
    {name: 'menu-close', run: page => hideMenu(page)},
    {name: 'open-properties', run: async page => { await openPanel(page, 'properties'); await page.locator('#hoopPreset').scrollIntoViewIfNeeded(); }},
    {name: 'rotate-hoop-first', run: page => page.locator('#hoopRotate').click()},
    {name: 'choose-preset', run: page => page.locator('#hoopPreset').selectOption('5x7in')},
    {name: 'type-width-height', run: async page => {
      for (const [id, v] of [['#hoopW', '150'], ['#hoopH', '200']]) { await page.locator(id).fill(v); await page.locator(id).press('Enter'); }
    }},
    {name: 'default-stitches', run: page => page.locator('#stitchTitle').scrollIntoViewIfNeeded()},
    {name: 'advanced-settings', run: async page => {
      await page.locator('#secDoc > summary').click();
      await page.locator('#trims').check();
    }},
    {name: 'thread-plan', run: page => page.locator('#secPlan > summary').click()},
    // The toast after the replace names the thread and agrees with the count: it never shows a hex code or the raw "1 objetos".
    {name: 'replace-thread', run: async page => {
      await page.locator('#planList .plan-thread-btn').first().click();
      await page.locator('#threadPop .thread-grid button').first().click();
      const toast = page.locator('#toast .toast-item').first();
      await toast.waitFor();
      const text = await toast.innerText();
      if (/#[0-9a-f]{6}/i.test(text) || /1 objetos/.test(text)) throw new Error(`replace toast reads "${text}"`);
    }},
    // The picker closes on its own after a pick; if a phone sheet still shows it, its close control shuts it.
    {name: 'close-thread-picker', run: async page => {
      if (await page.locator('#threadPop').isVisible()) await page.locator('#threadPop [data-close-control]').click();
      await page.locator('#threadPop').waitFor({state: 'hidden'});
    }},
    // The plan is closed again, so the Properties sheet shows its own sections and the close below is the last step.
    {name: 'close-thread-plan', run: page => page.locator('#secPlan > summary').click()},
    {name: 'close-properties', run: page => closePanel(page, '#inspector')},
    // A long design name, typed in the top bar: it shows whole or ends in the field's own ellipsis, and the bar keeps its controls.
    {name: 'rename-design', run: async page => {
      const name = page.locator('header.top #name');
      await name.fill('Un diseño con un nombre largo');
      await name.press('Tab');
    }},
    // Last, on a blank design: it shows the start hint on the canvas. New is hidden at phone widths, so it is pressed at desktop width first.
    {name: 'empty-design', run: async page => {
      const size = page.viewportSize();
      await page.setViewportSize({width: 1280, height: 800});
      await page.locator('#new').click();
      if (await page.locator('#discardDialog[open]').count()) await page.locator('#discardDiscard').click();
      await page.setViewportSize(size);
    }},
  ],
};
