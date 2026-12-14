import {test,expect} from '@playwright/test';
import {revealMenuRow} from './menu-reveal.js';

// The hoop's Width and Height fields share one control width at every size and in both languages: Height carries the rotate
// action beside it, and Width keeps the same action column empty, so the two fields line up.
const SIZES=[[360,640],[390,844],[844,390],[768,1024],[1440,900]];

async function clearDialogs(page){
 if(await page.locator('#restoreDialog[open]').count())await page.locator('#restoreNo').click();
 if(await page.locator('#discardDialog[open]').count())await page.locator('#discardDiscard').click();
}

// The stacked layouts (phones, tablets in portrait, and phones in landscape) keep Properties in a sheet or beside the canvas.
async function openProperties(page,width,height){
 if(width>=1101)return;
 if(width>=768&&height>width)return;
 const sheet=page.locator('#inspector');
 if(await sheet.evaluate(el=>el.classList.contains('sheet-open')))return;
 if(await page.locator('#barProperties').isVisible())await page.locator('#barProperties').click();
 else{await page.locator('#phoneMenu').click();await (await revealMenuRow(page.locator('#phoneMenuList'),'menuProperties')).click();}
 await expect(sheet).toHaveClass(/sheet-open/);
}

for(const lang of ['es','en']){
 for(const [width,height] of SIZES){
  test(`Ancho and Alto share one control width at ${width}x${height} ${lang}`,async({page})=>{
   const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
   await page.setViewportSize({width,height});
   await page.goto(lang==='es'?'/?lang=es':'/?lang=en');
   await clearDialogs(page);
   await openProperties(page,width,height);
   const hoopW=page.locator('#hoopW'),hoopH=page.locator('#hoopH');
   await expect(hoopW).toBeVisible();await expect(hoopH).toBeVisible();
   const wW=(await hoopW.boundingBox()).width,wH=(await hoopH.boundingBox()).width;
   expect(Math.abs(wW-wH)).toBeLessThan(0.5);
   expect(errors).toEqual([]);
  });
 }
}
