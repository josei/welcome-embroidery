import {test,expect} from '@playwright/test';
import {revealMenuRow} from './menu-reveal.js';

// A custom thread colour is typed into the Custom colour fold of the thread picker and added. It is applied to the thread,
// and it shows as a swatch in the picker the next time it opens. Checked at a phone and a landscape phone size, in both languages.
const SIZES=[[360,640],[844,390]];
const LANGS=[['es','/?lang=es','Añadir este color'],['en','/','Add this colour']];
const HEX='#3a7d44';

async function clearDialogs(page){
 if(await page.locator('#restoreDialog[open]').count())await page.locator('#restoreNo').click();
 if(await page.locator('#discardDialog[open]').count())await page.locator('#discardDiscard').click();
}

async function openProperties(page){
 const sheet=page.locator('#inspector');
 if(await sheet.evaluate(el=>el.classList.contains('sheet-open')))return;
 if(await page.locator('#barProperties').isVisible())await page.locator('#barProperties').click();
 else{await page.locator('#phoneMenu').click();await (await revealMenuRow(page.locator('#phoneMenuList'),'menuProperties')).click();}
 await expect(sheet).toHaveClass(/sheet-open/);
}

async function openPicker(page){
 await page.locator('#thread + .thread-btn').click();
 await expect(page.locator('#threadPop')).toBeVisible();
}

for(const [lang,query,addName] of LANGS){
 for(const [w,h] of SIZES){
  test(`a custom colour added through the Custom colour fold shows in the picker at ${w}x${h} (${lang})`,async({page})=>{
   await page.setViewportSize({width:w,height:h});
   await page.goto(query);
   await clearDialogs(page);
   await page.locator('.canvas').waitFor();
   await page.locator('#rect').click();
   await openProperties(page);
   await openPicker(page);
   await page.locator('#threadPop .thread-custom summary').click();
   await page.locator('#threadPop #threadHex').fill(HEX);
   await page.getByRole('button',{name:addName,exact:true}).click();
   await expect(page.locator('#threadPop')).toBeHidden();
   await expect(page.locator('#thread')).toHaveValue(HEX);

   await openPicker(page);
   await expect(page.locator(`#threadPop .thread-custom .thread-swatch[data-hex="${HEX}"]`)).toBeVisible();
   await expect(page.locator(`#threadPop .thread-swatch[data-hex="${HEX}"]`)).toHaveCount(1);
  });
 }
}
