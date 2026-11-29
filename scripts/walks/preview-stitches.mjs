// Preview the stitches: open Stitches, play and pause, open 3D, choose the turntable, toggle Pull, reset the camera, go back to 2D.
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
