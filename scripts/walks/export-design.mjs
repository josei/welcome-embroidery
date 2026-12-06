// Export a design: open Export, pick a format, tick the sewing worksheet option, close Export.
export default {
  name: 'export-design',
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
  ],
};
