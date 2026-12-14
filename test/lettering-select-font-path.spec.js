import {test,expect} from '@playwright/test';
import {mkdirSync} from 'node:fs';
import {revealMenuRow} from './menu-reveal.js';

// A phone user reaches the font picker from a lettering object they selected: the object's layer row is tapped,
// Properties opens, and the font button is visible. Picking an outline font shows the stitch-type row.
const SIZES=[[360,640],[390,844],[844,390],[768,1024]];
const SHOTS='test-results/font-path';

async function openProperties(page,width,height){
 const sheet=page.locator('#inspector');
 if(await sheet.evaluate(el=>el.classList.contains('sheet-open')).catch(()=>false))return;
 if(width>=1024||(width>=768&&height>width))return;
 if(await page.locator('#barProperties').isVisible())await page.locator('#barProperties').click();
 else{await page.locator('#phoneMenu').click();await (await revealMenuRow(page.locator('#phoneMenuList'),'menuProperties')).click();}
 await expect(sheet).toHaveClass(/sheet-open/);
}

for(const [width,height] of SIZES){
 test(`a selected lettering object opens the font picker and outline stitch row at ${width}x${height}`,async({page})=>{
  test.setTimeout(90000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setViewportSize({width,height});
  await page.goto('/');
  if(await page.locator('#restoreDialog[open]').count())await page.locator('#restoreNo').click();
  if(await page.locator('#discardDialog[open]').count())await page.locator('#discardDiscard').click();
  await page.locator('#letter').click();
  await openProperties(page,width,height);
  await page.locator('#letteringText').fill('Hola');
  await page.locator('#letteringText').press('Tab');
  await page.locator('.canvas').click({position:{x:20,y:20}}).catch(()=>{});
  // Select the committed lettering from its layer row, as a user does.
  await page.locator('.object-row',{hasText:'Hola'}).first().dispatchEvent('click');
  await openProperties(page,width,height);
  await expect(page.locator('#fontButton'),'font button visible for the selected lettering').toBeVisible();
  mkdirSync(SHOTS,{recursive:true});
  await page.locator('#fontButton').click();
  await expect(page.locator('#fontPanel')).toBeVisible();
  await page.screenshot({path:`${SHOTS}/picker-${width}x${height}.png`});
  await page.locator('#fontFilterChoice').click();await page.locator('.font-show-option[data-cat="tt"]').click();
  await page.locator('#fontSearch').fill('pacifico');
  await page.locator('#fontSearch').press('Enter');
  await expect(page.locator('#fontPanel')).toBeHidden();
  await expect(page.locator('#font')).toHaveValue('ttf/pacifico');
  await expect(page.locator('#textStitchRow'),'outline stitch row visible').toBeVisible();
  await openProperties(page,width,height);
  await page.locator('#textStitchRow').scrollIntoViewIfNeeded();
  await page.screenshot({path:`${SHOTS}/stitch-row-${width}x${height}.png`});
  expect(errors).toEqual([]);
 });
}
