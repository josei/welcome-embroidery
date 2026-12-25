// Issues on a tablet: an object past the hoop shows its problem on the card under the selection heading, worded as the Avisos
// dialog words it, with Corregir and Ignorar. Corregir clears the problem, and the card and the badge go with it.
import {openPanel, closePanel} from '../walk-helpers.mjs';

// A 20 mm square placed past the 40 mm hoop's edge, saved as the tab's autosave so the walk starts with that design.
async function seedPastTheHoop(page) {
  const {initialDocument, applyOperations} = await import('../../src/engine.js');
  const doc = initialDocument();
  doc.objects = []; doc.hoop = 400; doc.name = 'Tarjeta'; doc.revision = 1;
  applyOperations(doc, [{op: 'add_shape', id: 's0', kind: 'rect', x: 300, y: 0, width: 20, height: 15.1, thread: '#cc3333', stitch: 'fill'}]);
  await page.evaluate(d => localStorage.setItem('welcome.autosave:' + sessionStorage.getItem('welcome.tabId'), JSON.stringify({doc: d, clean: false, savedAt: Date.now()})), doc);
  await page.reload();
  await page.locator('#restoreYes').click();
  await page.locator('.object-row').waitFor();
}

export default {
  name: 'issue-card-on-a-tablet',
  sizes: [[768, 1024]],
  steps: [
    {name: 'start', run: seedPastTheHoop},
    {name: 'select-object', run: async page => {
      await openPanel(page, 'layers');
      await page.locator('.object-row').first().click();
      await closePanel(page, '#layersSheet');
    }},
    // The card's heading is Avisos, because one of its rows is a problem; its row carries the problem glyph.
    {name: 'card-with-issue', run: async page => {
      // The problem's row appears when the first compile finishes; until then the card lists only tips.
      await page.locator('#sewTips .issue-glyph.issue').waitFor();
      const heading = await page.locator('#sewTips > b').textContent();
      if (heading !== (await page.evaluate(() => document.documentElement.lang === 'es') ? 'Avisos' : 'Issues')) throw new Error(`card heading reads "${heading}"`);
      if (await page.locator('#sewTips .issue-glyph.issue').count() !== 1) throw new Error('the card has no problem row');
    }},
    {name: 'press-corregir', run: async page => {
      const es = await page.evaluate(() => document.documentElement.lang === 'es');
      await page.locator('#sewTips .tip-fix', {hasText: es ? 'Corregir' : 'Fix tip'}).click();
      await page.locator('#sewTips').waitFor({state: 'hidden'});
    }},
    {name: 'cleared', run: async page => {
      if (await page.locator('#phoneMenu .chrome-badge').count()) throw new Error('a badge is still on the Menu');
    }},
  ],
};
