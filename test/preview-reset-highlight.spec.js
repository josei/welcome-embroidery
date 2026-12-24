import {test,expect} from '@playwright/test';
import {open3d} from './open3d.js';

// After Reset the 3D camera is back at its start pose and the turntable is stopped, so no 3D control is shown as pressed.
// Pressing the Turntable tile again starts the spin and shows it pressed.

test.use({hasTouch:true});
test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

test('1280x900 en: Reset stops the turntable and clears its pressed state', async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setViewportSize({width:1280,height:900});
 await page.goto('/?lang=en');
 await page.locator('#preview3d').waitFor({state:'attached'});
 await open3d(page);
 const canvas=page.locator('#preview3d');
 const turn=page.locator('#previewTurn');
 const pressed=()=>page.locator('#previewTiles button').evaluateAll(
  els=>els.filter(e=>e.getAttribute('aria-pressed')==='true').map(e=>e.id||e.textContent));

 await turn.click();
 await expect(canvas).toHaveAttribute('data-turn','on');
 await expect(turn).toHaveAttribute('aria-pressed','true');

 await page.locator('#previewReset').click();
 await expect(canvas).toHaveAttribute('data-turn','off');
 await expect(turn).toHaveAttribute('aria-pressed','false');
 expect(await pressed()).toEqual([]);

 // Pressing the tile again starts the spin.
 await turn.click();
 await expect(turn).toHaveAttribute('aria-pressed','true');
 expect(errors).toEqual([]);
});
