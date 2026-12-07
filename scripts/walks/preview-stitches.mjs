// Preview the stitches: open Stitches, play and pause, open 3D, zoom in to the limit, choose the turntable, toggle Pull, reset the camera, go back to 2D.
import {viewStep} from '../walk-helpers.mjs';

export default {
  name: 'preview-stitches',
  steps: [
    {name: 'start', run: async () => {}},
    {name: 'open-stitches', run: page => viewStep(page, 'stitches')},
    {name: 'play', run: async page => {
      await page.locator('#play').click();
      await page.waitForTimeout(400);
    }},
    {name: 'pause', run: async page => {
      await page.locator('#play').click();
    }},
    {name: 'open-3d', run: page => viewStep(page, 'preview')},
    {name: 'zoom-in-to-the-limit', run: async page => {
      // The wheel zooms about the design's centre, so the centre is where the close view lands. Wheel until the
      // camera reads its limit, 8x, so the screenshot shows the closest zoom rather than a partial one.
      const box = await page.locator('#preview3d').boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      const canvas = page.locator('#preview3d');
      for (let i = 0; i < 20; i++) {
        if ((await canvas.getAttribute('data-zoom')) === '8.000') break;
        await page.mouse.wheel(0, -1500);
        await page.waitForTimeout(100);
      }
      await page.waitForFunction(() => document.querySelector('#preview3d')?.dataset.zoom === '8.000');
    }},
    {name: 'choose-turntable', run: async page => {
      await page.locator('#previewView button').nth(2).click();
      await page.waitForTimeout(300);
    }},
    {name: 'toggle-pull', run: async page => {
      await page.locator('#showPull').click();
    }},
    {name: 'reset', run: async page => {
      await page.locator('#previewReset').click();
    }},
    {name: 'back-to-2d', run: page => viewStep(page, 'design')},
  ],
};
