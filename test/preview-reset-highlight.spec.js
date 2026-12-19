import {test,expect} from '@playwright/test';
import {open3d} from './open3d.js';

// After Reset the 3D camera is back at the default view and the turntable is off, so no view or turntable control is shown as
// pressed. Choosing a view again highlights it.

test.use({hasTouch:true});
test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

test('1280x900 en: Reset turns the turntable off and clears the view highlight', async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setViewportSize({width:1280,height:900});
 await page.goto('/?lang=en');
 await page.locator('#preview3d').waitFor({state:'attached'});
 await open3d(page);
 const canvas=page.locator('#preview3d');
 const preset=name=>page.locator('#previewView').getByRole('button',{name,exact:true});
 const pressed=()=>page.locator('#previewView button, #previewTiles button').evaluateAll(
  els=>els.filter(e=>e.getAttribute('aria-pressed')==='true').map(e=>e.id||e.textContent));

 await preset('Turntable').click();
 await expect(canvas).toHaveAttribute('data-view','turntable');
 await expect(preset('Turntable')).toHaveAttribute('aria-pressed','true');

 await page.locator('#previewReset').click();
 await expect(canvas).toHaveAttribute('data-view','front');
 await expect(preset('Turntable')).toHaveAttribute('aria-pressed','false');
 await expect(preset('Front ¾')).toHaveAttribute('aria-pressed','false');
 await expect(preset('Close-up')).toHaveAttribute('aria-pressed','false');
 expect(await pressed()).toEqual([]);

 // Choosing a view again highlights it.
 await preset('Close-up').click();
 await expect(preset('Close-up')).toHaveAttribute('aria-pressed','true');
 expect(errors).toEqual([]);
});
