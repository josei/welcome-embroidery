import {test,expect} from '@playwright/test';
import {revealMenuRow} from './menu-reveal.js';

// The Thread plan on phones and tablets: one form row per colour block, its thread button opens the shared picker without a
// "None" choice, and a pick changes the thread in every object that sews in it, with the count the edit reports.
const SIZES=[[360,640],[390,844],[844,390],[768,1024]];

async function clearDialogs(page){
 if(await page.locator('#restoreDialog[open]').count())await page.locator('#restoreNo').click();
 if(await page.locator('#discardDialog[open]').count())await page.locator('#discardDiscard').click();
}

// Tablets (768 wide, taller than tall) keep Properties open beside the canvas; the other sizes open the sheet.
async function openPropertiesOnPhone(page,width,height){
 if(width>=768&&height>width)return;
 const sheet=page.locator('#inspector');
 if(await sheet.evaluate(el=>el.classList.contains('sheet-open')))return;
 if(await page.locator('#barProperties').isVisible())await page.locator('#barProperties').click();
 else{await page.locator('#phoneMenu').click();await (await revealMenuRow(page.locator('#phoneMenuList'),'menuProperties')).click();}
 await expect(sheet).toHaveClass(/sheet-open/);
}

for(const [width,height] of SIZES){
 test(`thread plan rows are form rows and a pick changes every object in that thread at ${width}x${height} es`,async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.setViewportSize({width,height});
  await page.goto('/?lang=es');
  await clearDialogs(page);
  // Start from an empty design: where New is in the top bar use it, otherwise reach it through the Menu as a user does.
  if(await page.locator('#new').isVisible())await page.locator('#new').click();
  else{await page.locator('#phoneMenu').click();if(await page.locator('#menuSection-File[aria-expanded="false"]').count())await page.locator('#menuSection-File').click();await page.locator('#menuNew').click();}
  await clearDialogs(page);
  await page.locator('#rect').click();await page.locator('#rect').click();
  // The thread plan sits in the Document section, which shows with nothing selected.
  await page.keyboard.press('Escape');
  await openPropertiesOnPhone(page,width,height);
  await page.locator('#secPlan summary').click();

  await expect(page.locator('#secPlan .form-group-title',{hasText:'Cambiar en todo el diseño'})).toHaveCount(1);
  await expect(page.locator('#planList')).toHaveAttribute('title','Toca para cambiarlo en todo el diseño');
  const row=page.locator('#planList .plan-form-row').first();
  await expect(row.locator('.form-label')).toContainText(/^Color 1/);
  await expect(row.locator('.plan-caption')).toContainText(/[\d.]+ puntadas · \d+:\d{2}$/);
  await expect(page.locator('#planList .plan-replace')).toHaveCount(0);

  // The picker opened from the row has no "None" choice.
  await row.locator('.plan-thread-btn').click();
  await expect(page.locator('#threadPop')).toBeVisible();
  await expect(page.locator('#threadPop .none-btn')).toHaveCount(0);
  await page.locator('#threadPop .thread-grid button').nth(3).click();
  await expect(page.locator('#threadPop')).toBeHidden();

  // The toast reads the count replaceThread returned: both rectangles sew in the picked thread.
  await expect(page.locator('#toast')).toContainText('Se reemplazó Bosque en 2 objetos.');
  await expect(page.locator('#toast')).not.toContainText(/#[0-9a-f]{6}/i);
  await expect(page.locator('#planList .plan-form-row')).toHaveCount(1);
  await expect(page.locator('#planList .plan-form-row .plan-thread-btn')).not.toContainText('Bosque 1');
  // Each object's own thread select sits in its Properties, which the sheet covers here; the Document-level count above is the check.
  expect(errors).toEqual([]);
 });
}
