import {test,expect} from '@playwright/test';
import {revealMenuRow} from './menu-reveal.js';

// The font picker is a sheet in the place of the Properties sheet at phone and tablet sizes. Its box is the Properties sheet's
// box, its header holds only the shared close control, nothing in it scrolls sideways, and it never covers the top bar.
const SIZES=[[360,640],[390,844],[844,390],[768,1024]];
const LANGS=[['es','/?lang=es'],['en','/']];

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

// Opens Properties the way a user does, as the no-sideways-scroll spec does: a tablet and the desktop already show it.
async function openProperties(page,width,height){
 if((width>=768&&height>width)||(width>=901&&height>=501))return;
 const sheet=page.locator('#inspector');
 if(await sheet.evaluate(el=>el.classList.contains('sheet-open')))return;
 if(await page.locator('#barProperties').isVisible())await page.locator('#barProperties').click();
 else{await page.locator('#phoneMenu').click();await (await revealMenuRow(page.locator('#phoneMenuList'),'menuProperties')).click();}
 await expect(sheet).toHaveClass(/sheet-open/);
}

// Makes a lettering object the way a user does, selects it from its layer row, and opens Properties.
async function selectLettering(page,width,height){
 await page.locator('#letter').click();
 await openProperties(page,width,height);
 await page.locator('#letteringText').fill('Hola');
 await page.locator('#letteringText').press('Tab');
 await page.locator('.canvas').click({position:{x:20,y:20}}).catch(()=>{});
 await page.locator('.object-row',{hasText:'Hola'}).first().dispatchEvent('click');
 await openProperties(page,width,height);
 await expect(page.locator('#fontButton')).toBeVisible();
}

// Selects a lettering object, then opens the font picker from its Font button.
async function openLetteringFontPicker(page,width,height){
 await selectLettering(page,width,height);
 await page.locator('#fontButton').click();
 await expect(page.locator('#fontPanel')).toBeVisible();
}

for(const [w,h] of SIZES)for(const [lang,query] of LANGS){
 test.describe(`font picker sheet at ${w}x${h} (${lang})`,()=>{
  test.beforeEach(async({page})=>{
   await page.setViewportSize({width:w,height:h});
   await page.goto(query);
   await page.locator('.canvas').waitFor();
  });

  test('the picker takes the Properties sheet box',async({page})=>{
   await selectLettering(page,w,h);
   const props=await page.locator('#inspector').boundingBox();
   await page.locator('#fontButton').click();
   await expect(page.locator('#fontPanel')).toBeVisible();
   const picker=await page.locator('#fontPanel').boundingBox();
   expect(picker,'picker box').not.toBeNull();
   expect(Math.round(picker.x)).toBe(Math.round(props.x));
   expect(Math.round(picker.y)).toBe(Math.round(props.y));
   expect(Math.round(picker.width)).toBe(Math.round(props.width));
   expect(Math.round(picker.height)).toBe(Math.round(props.height));
  });

  test('nothing in the picker scrolls sideways',async({page})=>{
   await openLetteringFontPicker(page,w,h);
   const wide=await page.evaluate(()=>[...document.querySelectorAll('#fontPanel, #fontPanel *')]
    .filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>`${el.tagName}#${el.id} .${el.getAttribute('class')}: ${el.scrollWidth} > ${el.clientWidth}`));
   expect(wide).toEqual([]);
  });

  test('the header holds one button, the shared close control, and it is on screen',async({page})=>{
   await openLetteringFontPicker(page,w,h);
   const header=page.locator('#fontPanel .sheet-head button');
   await expect(header).toHaveCount(1);
   await expect(header).toHaveAttribute('data-close-control','true');
   const close=await header.boundingBox();
   const view=page.viewportSize();
   expect(close.x).toBeGreaterThanOrEqual(0);
   expect(close.y).toBeGreaterThanOrEqual(0);
   expect(close.x+close.width).toBeLessThanOrEqual(view.width);
   expect(close.y+close.height).toBeLessThanOrEqual(view.height);
   const list=await page.locator('#fontList').boundingBox();
   expect(list,'font list').not.toBeNull();
   expect(list.y).toBeGreaterThanOrEqual(0);
   expect(list.y+list.height).toBeLessThanOrEqual(view.height);
   const row=page.locator('#fontList .font-row.active').first();
   const active=await (await row.count()?row:page.locator('#fontList .font-row').first()).boundingBox();
   expect(active,'visible font row').not.toBeNull();
   expect(active.y).toBeGreaterThanOrEqual(0);
   expect(active.y+active.height).toBeLessThanOrEqual(view.height);
  });

  test('the picker does not cover Export in the top bar',async({page})=>{
   await openLetteringFontPicker(page,w,h);
   const box=await page.locator('#export').boundingBox();
   const hit=await page.evaluate(([x,y])=>{const el=document.elementFromPoint(x,y);return el?.closest('#export')?.id||null;},
    [box.x+box.width/2,box.y+box.height/2]);
   expect(hit).toBe('export');
  });

  test('the footer is one pair of commands',async({page})=>{
   await openLetteringFontPicker(page,w,h);
   await expect(page.locator('#fontPanel .font-foot button')).toHaveCount(2);
   await expect(page.locator('#fontPanel .font-foot')).not.toContainText(/OFL|licen/i);
  });
 });
}
