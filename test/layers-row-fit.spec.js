import {test,expect} from '@playwright/test';
import {revealMenuRow} from './menu-reveal.js';

// A layer row has one trailing slot. Its name takes the rest of the row, so a name is cut only when it is longer than the column,
// and no empty run opens between a cut name and the slot. The slot keeps its width on hover, and the Layers header stays on one line.

test.beforeEach(async({page})=>{
 await page.addInitScript(()=>{delete window.showSaveFilePicker;});
 page.on('dialog',d=>d.accept());
});

const SIZES=[[1440,900],[1280,800],[1024,768],[768,1024],[844,390],[390,844]];
const LANGS=['es','en'];
const SAMPLES=['Flor silvestre','Centro de la flor','Texto "Welcome"'];

async function openDesign(page,lang,name){
 await page.goto(`/?lang=${lang}`);
 await expect(page.locator('header.top')).toBeVisible();
 if(await page.locator('#restoreDialog[open]').count())await page.locator('#restoreNo').click();
 if(await page.locator('#discardDialog[open]').count())await page.locator('#discardDiscard').click();
 await page.locator('#rect').click();
 const c=await page.locator('.canvas').boundingBox();
 await page.mouse.move(c.x+c.width*0.3,c.y+c.height*0.3);
 await page.mouse.down();
 await page.mouse.move(c.x+c.width*0.6,c.y+c.height*0.6,{steps:5});
 await page.mouse.up();
 // A phone or narrow tablet keeps the Layers list in its sheet, so the sheet opens from the Menu first.
 if(!(await page.locator('.object-row').first().isVisible().catch(()=>false))){
  await page.locator('#phoneMenu').click();
  await (await revealMenuRow(page.locator('#phoneMenuList'),'menuLayers')).click();
 }
 await expect(page.locator('.object-row').first()).toBeVisible();
 await page.locator('.object-row').first().locator('.row-name').dblclick();
 await page.locator('.row-rename').fill(name);
 await page.locator('.row-rename').press('Enter');
 await expect(page.locator('.object-row').first().locator('.row-name')).toHaveText(name);
}

// Every visible layer row: the name's box, the trailing slot's left edge, and whether the name is cut.
function rows(){
 const r=(el)=>el?el.getBoundingClientRect():null;
 return [...document.querySelectorAll('.object-line:not(.group-line)')].filter(l=>l.offsetParent).map(l=>{
  const name=l.querySelector('.row-name');
  const slotParts=[l.querySelector('.row-tag'),l.querySelector('.row-eye'),l.querySelector('.row-lock')].map(r);
  const slotLeft=Math.min(...slotParts.map(b=>b.left));
  const nameBox=r(name);
  return {
   text:name.textContent.trim(),
   cut:name.scrollWidth>name.clientWidth,
   gap:slotLeft-nameBox.right,
  };
 });
}

function headChildren(){
 const head=document.querySelector('.layers-head');
 if(!head||!head.offsetParent)return null;
 return [...head.children].filter(c=>c.offsetParent).map(c=>{
  const fs=parseFloat(getComputedStyle(c).fontSize);
  return {tag:c.tagName,text:c.textContent.trim(),height:c.getBoundingClientRect().height,fs,hasText:c.textContent.trim().length>0};
 });
}

for(const [w,h] of SIZES){
 for(const lang of LANGS){
  test(`layer names fit their column without a gap to the slot at ${w}x${h} in ${lang}`,async({page})=>{
   await page.setViewportSize({width:w,height:h});
   await openDesign(page,lang,SAMPLES[1]);
   const list=await page.evaluate(rows);
   test.skip(list.length===0,'the Layers list is not shown at this size without opening the sheet');
   for(const row of list){
    if(row.cut)expect(row.gap,`gap after cut name "${row.text}"`).toBeLessThanOrEqual(12);
   }
  });

  test(`the Layers header is one line at ${w}x${h} in ${lang}`,async({page})=>{
   await page.setViewportSize({width:w,height:h});
   await openDesign(page,lang,SAMPLES[0]);
   const kids=await page.evaluate(headChildren);
   test.skip(kids===null,'the Layers header is not shown at this size');
   // Text children are one line of type; an icon button is held to the 44 px touch floor instead.
   for(const k of kids){
    if(k.hasText)expect(k.height,`${k.tag} "${k.text}" is one line high`).toBeLessThanOrEqual(k.fs*1.8);
    else expect(k.height,`${k.tag} button is no taller than a touch target`).toBeLessThanOrEqual(44);
   }
  });

  test(`the Layers count is not clipped at ${w}x${h} in ${lang}`,async({page})=>{
   await page.setViewportSize({width:w,height:h});
   await openDesign(page,lang,SAMPLES[0]);
   const count=page.locator('.layers-head .layers-count').filter({visible:true}).first();
   test.skip(await count.count()===0,'the Layers header count is not shown at this size');
   const fit=await count.evaluate(el=>({scroll:el.scrollWidth,client:el.clientWidth,text:el.textContent.trim()}));
   expect(fit.scroll,`"${fit.text}" fits its header slot`).toBeLessThanOrEqual(fit.client);
  });
 }
}

for(const [w,h] of SIZES.filter(([w])=>w>=1280)){
 for(const lang of LANGS){
  for(const name of SAMPLES){
   test(`"${name}" is not cut off at ${w}x${h} in ${lang}`,async({page})=>{
    await page.setViewportSize({width:w,height:h});
    await openDesign(page,lang,name);
    const list=await page.evaluate(rows);
    test.skip(list.length===0,'the Layers list is not shown at this size');
    const row=list.find(r=>r.text===name);
    expect(row,'the sample row is listed').toBeTruthy();
    expect(row.cut,`"${name}" is cut off in ${lang}`).toBe(false);
   });
  }
 }
}

for(const lang of LANGS){
 test(`the trailing slot does not move when a desktop row is hovered in ${lang} at 1440x900`,async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await openDesign(page,lang,SAMPLES[1]);
  const line=page.locator('.object-line:not(.group-line)').first();
  const box=async()=>page.evaluate(()=>{
   const l=document.querySelector('.object-line:not(.group-line)');
   const b=el=>{const r=el.getBoundingClientRect();return [r.left,r.top,r.width,r.height].map(Math.round);};
   return {tag:b(l.querySelector('.row-tag')),eye:b(l.querySelector('.row-eye')),lock:b(l.querySelector('.row-lock'))};
  });
  const rest=await box();
  await line.hover();
  const hovered=await box();
  expect(hovered).toEqual(rest);
 });
}
