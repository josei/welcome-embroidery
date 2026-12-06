import {test,expect} from '@playwright/test';

// At tablet portrait (768x1024) the Layers panel takes the top of the right column, capped at 40% of that column's height.
// Its list scrolls inside the cap. With more rows than fit, the list's bottom edge fades (data-more="true"); when every row
// is visible, no fade shows.

test.use({hasTouch:true});
test.beforeEach(async({page})=>{
 await page.addInitScript(()=>{delete window.showSaveFilePicker;});
 page.on('dialog',d=>d.accept());
});

async function openTablet(page,lang){
 await page.setViewportSize({width:768,height:1024});
 await page.goto(`/?lang=${lang}`);
 await expect(page.locator('.canvas')).toBeVisible();
 if(await page.locator('#restoreDialog[open]').count())await page.locator('#restoreNo').click();
 await page.locator('#phoneMenu').click();
 if(await page.locator('#menuSection-File[aria-expanded="false"]').count())await page.locator('#menuSection-File').click();
 await page.locator('#menuNew').click();
 if(await page.locator('#discardDialog[open]').count())await page.locator('#discardDiscard').click();
 await expect(page.locator('#objects .object-row')).toHaveCount(0);
}

function geometry(){
 const sheet=document.getElementById('layersSheet');
 const list=document.getElementById('objects');
 const column=sheet.parentElement.getBoundingClientRect();
 const sb=sheet.getBoundingClientRect();
 const lb=list.getBoundingClientRect();
 const rows=[...list.querySelectorAll('.object-row')].filter(r=>r.offsetParent);
 return {
  columnHeight:column.height,
  sheetHeight:sb.height,
  listScrolls:list.scrollHeight>list.clientHeight+1,
  more:sheet.dataset.more,
  listBottom:Math.round(lb.bottom),
  rowsVisible:rows.filter(r=>{const b=r.getBoundingClientRect();return b.bottom<=lb.bottom+1;}).length,
  rowCount:rows.length,
 };
}

for(const lang of ['en','es']){
 test(`tablet Layers shows every row or a scroll cue, capped at 40% of the column, with eight objects at 768x1024 in ${lang}`,async({page})=>{
  await openTablet(page,lang);
  for(let i=0;i<8;i++) await page.locator('#rect').click();
  await expect(page.locator('#objects .object-row')).toHaveCount(8);
  const g=await page.evaluate(geometry);
  expect(g.sheetHeight,'Layers is capped at 40% of the column').toBeLessThanOrEqual(g.columnHeight*0.4+1);
  // Either every row is visible in the list, or the list scrolls and the fade cues the rest.
  expect(g.listScrolls,'eight rows overflow the 40% cap').toBe(true);
  if(g.listScrolls){
   // Read from the top of the list, the rows past the bottom edge show the cue; read to the end, the cue clears.
   await page.locator('#objects').evaluate(e=>{e.scrollTop=0;});
   await expect.poll(()=>page.evaluate(()=>document.getElementById('layersSheet').dataset.more)).toBe('true');
   await page.screenshot({path:`test-results/tablet-layers-cap-8-top-${lang}.png`,clip:{x:768-300,y:0,width:300,height:1024}});
   await page.locator('#objects').evaluate(e=>{e.scrollTop=e.scrollHeight;});
   await expect.poll(()=>page.evaluate(()=>document.getElementById('layersSheet').dataset.more)).toBe('false');
  }else{
   expect(g.rowsVisible,'every row visible').toBe(g.rowCount);
   expect(g.more,'no cue when every row is visible').toBe('false');
  }
  await page.screenshot({path:`test-results/tablet-layers-cap-8-end-${lang}.png`,clip:{x:768-300,y:0,width:300,height:1024}});
 });

 test(`tablet Layers shows no scroll cue with two objects at 768x1024 in ${lang}`,async({page})=>{
  await openTablet(page,lang);
  await page.locator('#rect').click();
  await page.locator('#rect').click();
  await expect(page.locator('#objects .object-row')).toHaveCount(2);
  await expect.poll(()=>page.evaluate(()=>document.getElementById('layersSheet').dataset.more)).toBe('false');
  const g=await page.evaluate(geometry);
  expect(g.listScrolls,'list does not scroll').toBe(false);
  expect(g.rowsVisible).toBe(2);
 });
}

test('tablet Layers row controls show hover, focus and pressed states at 768x1024', async({page})=>{
 await openTablet(page,'en');
 for(let i=0;i<3;i++) await page.locator('#rect').click();
 const eye=page.locator('#objects .row-eye').first();
 await eye.hover();
 await page.screenshot({path:'test-results/tablet-layers-row-hover.png',clip:{x:768-300,y:0,width:300,height:1024}});
 await eye.focus();
 await page.screenshot({path:'test-results/tablet-layers-row-focus.png',clip:{x:768-300,y:0,width:300,height:1024}});
 const box=await eye.boundingBox();
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
 await page.mouse.down();
 await page.screenshot({path:'test-results/tablet-layers-row-pressed.png',clip:{x:768-300,y:0,width:300,height:1024}});
 await page.mouse.up();
});
