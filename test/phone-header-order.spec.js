import {test,expect} from '@playwright/test';

// The phone header reads the same left to right in portrait and landscape: the Menu, Undo, Redo, the design name, then Export.
// The Stitches view hides the tool dock on a phone in both orientations, so the playback buttons stay clear.
const SIZES=[[390,844],[844,390]];

for(const [width,height] of SIZES) for(const lang of ['en','es']) {
 test(`phone header order is Menu, Undo, Redo, name, Export at ${width}x${height} (${lang})`,async({page})=>{
  await page.addInitScript(()=>{delete window.showSaveFilePicker;});
  await page.setViewportSize({width,height});
  await page.goto(lang==='en'?'/':'/?lang=es');
  await expect(page.locator('.tool-rail').first()).toBeVisible();
  const order=await page.evaluate(()=>[...document.querySelectorAll('header.top button, header.top input, header.top .export-split')]
   .filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(e).visibility!=='hidden';})
   .sort((a,b)=>a.getBoundingClientRect().left-b.getBoundingClientRect().left)
   .map(e=>e.id||(e.classList.contains('export-split')?'export-split':e.className)));
  expect(order.filter(id=>['phoneMenu','undo','redo','name','export-split'].includes(id))).toEqual(['phoneMenu','undo','redo','name','export-split']);
 });

 test(`Stitches hides the tool dock on a portrait phone and on a landscape phone (${width}x${height}, ${lang})`,async({page})=>{
  await page.addInitScript(()=>{delete window.showSaveFilePicker;});
  await page.setViewportSize({width,height});
  await page.goto(lang==='en'?'/':'/?lang=es');
  await expect(page.locator('.tool-rail').first()).toBeVisible();
  await page.evaluate(()=>document.querySelector('[data-view=stitches]').click());
  if(width<height){
   // The playback view has no drawing tools: the dock leaves the layout, as it does in 3D, and the playback bar keeps its slot.
   await expect(page.locator('.phone-dock')).toBeHidden();
   await expect(page.locator('#play')).toBeVisible();
  } else {
   await expect(page.locator('#play')).toBeVisible();
   await expect(page.locator('.tool-rail').first()).toBeHidden();
  }
 });
}
