// Draw on a tablet: add a rectangle from the tool rail, select it, duplicate it, arrange it, and zoom with the context bar.
// Runs at the two tablet sizes, in both languages.

export default {
  name: 'Draw on a tablet',
  sizes: [[768, 1024], [1024, 768]],
  steps: [
    {name: 'start', run: async () => {}},
    // On the tablet rail the Rectangle tile adds a 24 × 16 mm rectangle and selects it. A drag on the canvas only selects, so the
    // step taps the tile.
    {name: 'add-rectangle', run: page => page.locator('#rect').click()},
    // The new rectangle is already selected. The selection is cleared first, so the tap selects the rectangle alone, not the sample's
    // objects that were selected before the walk began.
    {name: 'select-rectangle', run: async page => {
      await page.locator('#select').click();
      await page.keyboard.press('Escape');
      const box = await page.locator('#art .shape').last().boundingBox();
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await page.locator('.sel-box').waitFor();
    }},
    {name: 'duplicate', run: async page => {
      await page.locator('#barDuplicate').click();
      await page.waitForTimeout(150);
    }},
    // Duplicate puts the copy at the front, so sending the selection to the back is a visible change. The step fails if the
    // layer order does not change, rather than passing without arranging anything.
    {name: 'arrange-send-to-back', run: async page => {
      const order = () => page.locator('#art .shape').evaluateAll(els => els.map(e => e.outerHTML));
      const before = await order();
      await page.locator('#arrangeBtn').click();
      await page.locator('#arrangeSheet [data-arrange="back"]').click();
      await page.locator('#arrangeSheet').waitFor({state: 'detached'});
      const after = await order();
      if (before.length === after.length && before.every((s, i) => s === after[i])) throw new Error('send to back did not change the layer order');
    }},
    // The context bar's zoom tiles show when nothing is selected, so the selection is cleared first.
    {name: 'clear-selection', run: async page => {
      await page.keyboard.press('Escape');
      await page.locator('#zoomIn').waitFor();
    }},
    {name: 'zoom-in', run: async page => {
      await page.locator('#zoomIn').click();
    }},
    {name: 'zoom-fit-all', run: async page => {
      await page.locator('#zoomAll').click();
    }},
  ],
};
