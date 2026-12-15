import {test,expect} from '@playwright/test';
import {revealMenuRow} from './menu-reveal.js';

// The Reference image section on phones and tablets: an empty caption with one full-row command, and once a picture is
// loaded the form rows in order. Opacity is the only slider, the two switches come next, then the position fields, the two
// commands, and the replace and remove pair. The fields are named in full words, never W and H.
const SIZES=[[360,640],[390,844],[844,390],[768,1024]];
const PICTURE='test/fixtures/thin-band.png';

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
 test(`reference picture form: empty state is one caption and one command at ${width}x${height} es`,async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.setViewportSize({width,height});
  await page.goto('/?lang=es');
  await clearDialogs(page);
  await openPropertiesOnPhone(page,width,height);
  const section=page.locator('#secRef');
  await section.locator('summary').click();
  await expect(page.locator('#refLoad')).toHaveAttribute('title',/Load a picture to draw over|Carga una imagen para dibujar encima/);
  await expect(section.locator('input[type=range]')).toHaveCount(0);
  await expect(section.locator('.form-command')).toHaveCount(1);
  await expect(section.locator('#refLoad')).toHaveClass(/form-command-full/);
  expect(errors).toEqual([]);
 });

 test(`reference picture form: the loaded picture lays out opacity, switches, fields, commands and the pair at ${width}x${height} es`,async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.setViewportSize({width,height});
  await page.goto('/?lang=es');
  await clearDialogs(page);
  await openPropertiesOnPhone(page,width,height);
  const section=page.locator('#secRef');
  await section.locator('summary').click();
  await page.locator('#refFile').setInputFiles(PICTURE);
  await expect(page.locator('#refControls')).toBeVisible();

  // Opacity is the one range input in the section, drawn in the product's teal.
  await expect(section.locator('input[type=range]')).toHaveCount(1);
  await expect(section.locator('#refOpacity')).toHaveClass(/form-range/);
  const accent=await section.locator('#refOpacity').evaluate(el=>getComputedStyle(el).accentColor);
  expect(accent).not.toBe('auto');

  // Two switches, then the four position fields under one caption, named in full.
  await expect(section.locator('input[type=checkbox][role=switch]')).toHaveCount(2);
  await expect(section.locator('#refW')).toHaveAttribute('aria-label','Ancho');
  await expect(section.locator('#refH')).toHaveAttribute('aria-label','Alto');
  await expect(section.locator('.form-label',{hasText:/^W$|^H$/})).toHaveCount(0);

  // Fit and Move are full-row commands; Replace and Remove sit together as a pair.
  await expect(section.locator('#refFit')).toHaveClass(/form-command-full/);
  await expect(section.locator('#refMove')).toHaveClass(/form-command-full/);
  const pair=section.locator('.form-button-pair');
  await expect(pair).toHaveCount(1);
  await expect(pair.locator('button')).toHaveCount(2);
  await expect(pair.locator('#refLoad')).toHaveText('Reemplazar…');
  await expect(pair.locator('#refRemove')).toHaveText('Quitar');
  expect(errors).toEqual([]);
 });
}
