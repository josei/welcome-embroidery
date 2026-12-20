import {test,expect} from '@playwright/test';
import {open3d} from './open3d.js';

// The 3D Reset tooltip names the gesture the device has: double-tap on a touch screen, double-click with a mouse. The pointer is
// read at load, so the first tooltip is already right.

// WELCOME_CHROME_PATH, when set, is a Chromium executable to use instead of the one Playwright downloads.
test.use({launchOptions:process.env.WELCOME_CHROME_PATH?{executablePath:process.env.WELCOME_CHROME_PATH}:{}});
test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

const expected={
 touch:{en:'Double-tap to reset',es:'Doble toque para restablecer'},
 mouse:{en:'Double-click to reset',es:'Doble clic para restablecer'},
};

for (const pointer of ['touch','mouse']) {
 for (const lang of ['en','es']) {
  test(`${pointer} pointer, ${lang}: the Reset tooltip before any input names the matching gesture`,async({browser})=>{
   const context=pointer==='touch'
    ? await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
    : await browser.newContext({viewport:{width:1440,height:900}});
   const page=await context.newPage();
   await page.addInitScript(()=>{delete window.showSaveFilePicker;});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto(`/?lang=${lang}`);
   await open3d(page);
   const reset=page.locator('#previewReset');
   await expect(reset).toBeAttached();
   await expect(reset,'the Reset tooltip is read before the first touch or click').toHaveAttribute('title',expected[pointer][lang]);
   expect(errors).toEqual([]);
   await context.close();
  });
 }
}
