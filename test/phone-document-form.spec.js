import {test,expect} from '@playwright/test';
import {revealMenuRow} from './menu-reveal.js';

// The Document section on phones and tablets, with nothing selected: its hoop rows sit under one caption, the design's figures are
// rows, and the default stitch rows carry no sentence (it is their title) and no row-spacing slider beside the field.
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
 test(`Document form has one hoop caption, no stitch sentence and no slider at ${width}x${height} es`,async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.setViewportSize({width,height});
  await page.goto('/?lang=es');
  await clearDialogs(page);
  await openPropertiesOnPhone(page,width,height);
  const doc=page.locator('#secDocument');
  await expect(doc).toBeVisible();

  // The hoop rows sit under one "BASTIDOR · MM" caption, with Rotate beside Alto.
  // Scoped to the hoop form: the advanced stitch settings below it carry their own "AJUSTES DE PUNTADA · MM" caption.
  await expect(doc.locator('.hoop-form .form-caption',{hasText:'BASTIDOR · MM'})).toHaveCount(1);
  await expect(doc.locator('.hoop-form .form-label',{hasText:/^Bastidor$/})).toHaveCount(1);
  await expect(doc.locator('.hoop-form .form-label',{hasText:/^Ancho$/})).toHaveCount(1);
  await expect(doc.locator('.hoop-form .form-label',{hasText:/^Alto$/})).toHaveCount(1);
  await expect(doc.locator('#hoopRotate')).toBeVisible();
  await expect(doc.locator('.fabric-section')).toBeVisible();

  // The default stitch rows carry their caption once and no row-spacing slider; the number field stays.
  // The sentence says which objects the defaults reach; it is the form's title, not a line in the panel body.
  await expect(page.locator('.stitch-defaults-form')).toHaveAttribute('title','Para objetos sin valor propio');
  await expect(page.locator('.stitch-defaults-form .form-caption')).toHaveCount(0);
  await expect(page.getByText('Para objetos sin valor propio', {exact: true})).toHaveCount(0);
  await expect(page.locator('#spacingSlider')).toHaveCount(0);
  await expect(page.locator('#spacing')).toHaveCount(1);
  expect(errors).toEqual([]);
 });
}
