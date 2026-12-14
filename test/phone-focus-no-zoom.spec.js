import {test,expect} from '@playwright/test';
import {revealMenuRow} from './menu-reveal.js';

// Focusing a Properties field on a phone must not zoom the page: iOS Safari zooms any field whose text is under 16 px. The form's
// text is the label size, so the page's viewport stops that zoom itself (the canvas does its own pan and zoom).
test.use({viewport:{width:390,height:844},hasTouch:true,isMobile:true});

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

test('focusing a Properties field leaves the page at scale 1',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('/');
 if(await page.locator('#restoreDialog[open]').count())await page.locator('#restoreNo').click();
 await page.keyboard.press('Escape');
 await page.locator('#phoneMenu').click();
 await (await revealMenuRow(page.locator('#phoneMenuList'),'menuProperties')).click();
 await expect(page.locator('#inspector')).toHaveClass(/sheet-open/);
 const field=page.locator('#inspector input.form-field:visible').first();
 await field.tap();
 await expect(field).toBeFocused();
 const scale=await page.evaluate(()=>window.visualViewport.scale);
 expect(scale,'page scale after focusing a field').toBe(1);
 expect(errors).toEqual([]);
});
