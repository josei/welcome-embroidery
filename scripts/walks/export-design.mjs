// Export a design: open Export, pick a format, tick the sewing worksheet option, close Export.
export default {
  name: 'export-design',
  // The desktop Export card is walked too: at 1440 it is the same form in a 460 px card.
  sizes: [[360, 640], [390, 844], [844, 390], [768, 1024], [1024, 768], [1440, 900]],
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
