// Replace a thread: with nothing selected, open the thread plan in Properties and look at its rows; select an object and look at
// its Transform section, where the Pivot row is; then open a plan row's thread button and close the picker.
// The steps that look at the controls also check them: every thread button and the Pivot pair share one left edge and one
// height, the Pivot pair is two equal cells, and nothing runs past the screen. A failed check fails the walk.
import {openPanel, closePanel} from '../walk-helpers.mjs';

const SAME_PX = 1;

async function boxes(locator) {
  const count = await locator.count();
  const out = [];
  for (let i = 0; i < count; i++) out.push(await locator.nth(i).boundingBox());
  return out;
}

function expectClose(what, values, tolerance = SAME_PX) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (max - min > tolerance) throw new Error(`${what} differ: ${values.map(v => v.toFixed(1)).join(', ')}`);
}

async function noSidewaysScroll(page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (overflow > SAME_PX) throw new Error(`the page is ${overflow.toFixed(0)} px wider than the screen`);
}

export default {
  name: 'replace-thread',
  sizes: [[360, 640], [390, 844], [844, 390], [768, 1024]],
  steps: [
    {name: 'start', run: async () => {}},
    {name: 'open-properties', run: page => openPanel(page, 'properties')},
    {name: 'thread-plan', run: async page => {
      const plan = page.locator('#secPlan');
      if (!(await plan.evaluate(el => el.open))) await plan.locator('> summary').click();
      await page.locator('#planList .form-row').first().waitFor();
      await page.locator('#planList .form-row').first().evaluate(el => el.scrollIntoView({block: 'center'}));
      const buttons = await boxes(page.locator('#planList .plan-thread-btn'));
      if (!buttons.length) throw new Error('the thread plan has no thread buttons');
      expectClose('thread buttons\' left edges', buttons.map(b => b.x));
      expectClose('thread buttons\' heights', buttons.map(b => b.height));
      await noSidewaysScroll(page);
    }},
    {name: 'open-plan-thread', run: async page => {
      await page.locator('#planList .plan-thread-btn').first().click();
      await page.locator('#threadPop').waitFor();
    }},
    {name: 'close-plan-thread', run: async page => {
      await page.locator('#threadPop [data-close-control]').click();
      await page.locator('#threadPop').waitFor({state: 'hidden'});
    }},
    {name: 'select-object', run: async page => {
      await closePanel(page, '#inspector');
      await openPanel(page, 'layers');
      await page.locator('.object-row[data-id="leaf"]').click();
      await closePanel(page, '#layersSheet');
      await page.locator('.sel-box').waitFor();
    }},
    {name: 'transform-pivot', run: async page => {
      await openPanel(page, 'properties');
      await page.locator('#pivotPick').waitFor();
      await page.locator('#pivotPick').evaluate(el => el.closest('.form-row').scrollIntoView({block: 'center'}));
      const [pick, reset] = await boxes(page.locator('#pivotPick, #pivotReset'));
      const thread = (await boxes(page.locator('#planList .plan-thread-btn')))[0];
      expectClose('Pivot buttons\' heights', [pick.height, reset.height, thread?.height ?? pick.height]);
      expectClose('Pivot buttons\' tops', [pick.y, reset.y]);
      expectClose('Pivot pair\'s cell widths', [pick.width, reset.width]);
      await noSidewaysScroll(page);
    }},
  ],
};
