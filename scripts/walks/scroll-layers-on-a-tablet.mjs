// Scroll Layers on a tablet: add rectangles until the list of objects is taller than its space, scroll it to the end, then select
// the last row. Each screenshot shows the Layers heading at the top of its panel. Runs at the two tablet sizes, in both languages.

const listOverflows = page => page.evaluate(() => {
  const list = document.getElementById('objects');
  return list.scrollHeight > list.clientHeight;
});

export default {
  name: 'scroll-layers-on-a-tablet',
  sizes: [[768, 1024], [1024, 768]],
  steps: [
    {name: 'start', run: async () => {}},
    // The Rectangle tile adds one rectangle per tap. Fifteen taps are enough at both sizes to overflow the list.
    {name: 'add-rows-until-list-scrolls', run: async page => {
      for (let i = 0; i < 15 && !(await listOverflows(page)); i++) {
        const before = await page.locator('.object-row').count();
        await page.locator('#rect').click();
        await page.locator('.object-row').nth(before).waitFor();
      }
      if (!(await listOverflows(page))) throw new Error('the Layers list does not scroll');
    }},
    {name: 'scroll-list-to-end', run: async page => {
      await page.locator('#objects').evaluate(e => { e.scrollTop = e.scrollHeight; });
      await page.waitForTimeout(150);
    }},
    {name: 'select-last-row', run: async page => {
      await page.locator('.object-row').last().click();
      await page.waitForTimeout(150);
    }},
  ],
};
