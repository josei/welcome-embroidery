
import {test,expect} from '@playwright/test';

// On a tablet the Layers panel is docked beside the canvas. Its heading row stays at the panel's top while the list of objects
// scrolls, in portrait and in landscape. Close is not checked here: a docked Layers panel has no close control.

test.beforeEach(async({page})=>{
 await page.addInitScript(()=>{delete window.showSaveFilePicker;});
 page.on('dialog',d=>d.accept());
});

async function openEditor(page,lang,w,h){
 await page.setViewportSize({width:w,height:h});
 await page.goto(`/?lang=${lang}`);
 await expect(page.locator('header.top')).toBeVisible();
 if(await page.locator('#restoreDialog[open]').count())await page.locator('#restoreNo').click();
 if(await page.locator('#discardDialog[open]').count())await page.locator('#discardDiscard').click();
 await expect(page.locator('#layersSheet .layers-head')).toBeVisible();
}

// Adds rectangles with the tool rail's Rectangle tile until the list of objects is taller than its space.
async function addUntilListScrolls(page){
 for(let i=0;i<15;i++){
  if(await page.evaluate(()=>{const l=document.getElementById('objects');return l.scrollHeight>l.clientHeight;}))break;
  const before=await page.locator('.object-row').count();
  await page.locator('#rect').click();
  await expect(page.locator('.object-row')).toHaveCount(before+1);
 }
 expect(await page.evaluate(()=>{const l=document.getElementById('objects');return l.scrollHeight>l.clientHeight;}),'list overflows its space').toBe(true);
}

function headingGeometry(){
 const sheet=document.getElementById('layersSheet');
 const head=sheet.querySelector('.layers-head');
 const sb=sheet.getBoundingClientRect();
 const hb=head.getBoundingClientRect();
 return {
  panelTop:Math.round(sb.top),
  headTop:Math.round(hb.top),
  headInside:hb.top>=sb.top-1&&hb.bottom<=sb.bottom+1&&hb.left>=sb.left-1&&hb.right<=sb.right+1,
 };
}

for(const [w,h] of [[768,1024],[1024,768]])for(const lang of ['en','es']){
 test(`Layers heading does not move when the list scrolls to its end and a row is selected at ${w}x${h} in ${lang}`,async({page})=>{
  await openEditor(page,lang,w,h);
  await addUntilListScrolls(page);
  const before=await page.evaluate(headingGeometry);
  expect(Math.abs(before.headTop-before.panelTop),'heading starts at panel top').toBeLessThanOrEqual(1);

  await page.locator('#objects').evaluate(e=>{e.scrollTop=e.scrollHeight;});
  await expect.poll(()=>page.evaluate(()=>document.getElementById('objects').scrollTop)).toBeGreaterThan(0);
  await page.locator('.object-row').last().click();

  const end=await page.evaluate(headingGeometry);
  expect(Math.abs(end.headTop-before.headTop),'heading top unchanged by scrolling the list').toBeLessThanOrEqual(1);
  expect(Math.abs(end.headTop-end.panelTop),'heading top equals panel top').toBeLessThanOrEqual(1);
  expect(end.headInside,'heading fully inside the panel').toBe(true);
 });
}
