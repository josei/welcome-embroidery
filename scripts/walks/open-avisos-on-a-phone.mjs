// Open Avisos on a phone: a design with an object past the hoop shows one problem badge on the Menu, and the sheet it opens
// offers Corregir and Ignorar. Corregir clears the problem, and the badge and the Avisos row go with it.
import {closePanel} from '../walk-helpers.mjs';

// A 20 mm square placed past the 40 mm hoop's edge, saved as the tab's autosave so the walk starts with that design.
async function seedPastTheHoop(page) {
  const {initialDocument, applyOperations} = await import('../../src/engine.js');
  const doc = initialDocument();
  doc.objects = []; doc.hoop = 400; doc.name = 'Avisos'; doc.revision = 1;
  applyOperations(doc, [{op: 'add_shape', id: 's0', kind: 'rect', x: 300, y: 0, width: 20, height: 15.1, thread: '#cc3333', stitch: 'fill'}]);
  await page.evaluate(d => localStorage.setItem('welcome.autosave:' + sessionStorage.getItem('welcome.tabId'), JSON.stringify({doc: d, clean: false, savedAt: Date.now()})), doc);
  await page.reload();
  await page.locator('#restoreYes').click();
  await page.locator('#phoneMenu .chrome-badge').waitFor();
}

export default {
  name: 'open-avisos-on-a-phone',
  sizes: [[360, 640], [390, 844], [844, 390]],
  steps: [
    {name: 'start', run: seedPastTheHoop},
    {name: 'menu-badge', run: async page => {
      const badge = page.locator('#phoneMenu .chrome-badge');
      // The problem's badge appears when the first compile finishes, so wait for its warning mark before reading it.
      await badge.locator('svg use[href="#i-issues"]').waitFor();
      if (await badge.textContent() !== '1') throw new Error(`badge reads "${await badge.textContent()}", not "1"`);
      if (await page.locator('#issuesBtn').count()) throw new Error('a second issues indicator is on screen');
    }},
    {name: 'open-avisos', run: async page => {
      await page.locator('#phoneMenu').click();
      await page.locator('#menuIssues').click();
      await page.locator('#issuesSheet[open]').waitFor();
      const es = await page.evaluate(() => document.documentElement.lang === 'es');
      const fix = es ? 'Corregir' : 'Fix tip', ignore = es ? 'Ignorar' : 'Ignore';
      await page.locator('#issuesSheet .tip-fix', {hasText: fix}).waitFor();
      await page.locator('#issuesSheet .tip-ignore', {hasText: ignore}).waitFor();
    }},
    // Corregir moves the object inside the hoop. That clears the problem, so the badge goes and the sheet closes itself.
    {name: 'press-corregir', run: async page => {
      const es = await page.evaluate(() => document.documentElement.lang === 'es');
      await page.locator('#issuesSheet .tip-fix', {hasText: es ? 'Corregir' : 'Fix tip'}).click();
      await page.locator('#phoneMenu .chrome-badge').waitFor({state: 'detached'});
      await page.locator('#issuesSheet[open]').waitFor({state: 'detached'});
    }},
    {name: 'avisos-cleared', run: async page => {
      if (await page.locator('#menuIssues').count()) throw new Error('the Avisos row is still in the Menu');
      await closePanel(page, '#issuesSheet');
    }},
  ],
};
