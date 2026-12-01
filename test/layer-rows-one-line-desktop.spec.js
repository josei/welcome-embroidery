import {test,expect} from '@playwright/test';

// On a mouse desktop each Layers row is one line: the layer name, then its stitch count at the right end. The type word is
// hidden on the desktop, so the name and count share a line and the rows stay the height of one line of text.

test.beforeEach(async({page})=>{
 await page.addInitScript(()=>{delete window.showSaveFilePicker;});
 page.on('dialog',d=>d.accept());
});

// Starts from a new design and draws four shapes, then waits for the stitch counts to appear.
async function fourObjects(page,lang){
 await page.goto(`/?lang=${lang}`);
 await expect(page.locator('header.top')).toBeVisible();
 if(await page.locator('#restoreDialog[open]').count())await page.locator('#restoreNo').click();
 await page.locator('#new').click();
 if(await page.locator('#discardDialog[open]').count())await page.locator('#discardDiscard').click();
 const c=await page.locator('.canvas').boundingBox();
 const boxes=[[0.1,0.1,0.3,0.3],[0.4,0.1,0.6,0.3],[0.1,0.5,0.3,0.7],[0.4,0.5,0.6,0.7]];
 for(const [a,b,x,y] of boxes){
  await page.locator('#rect').click();
  await page.mouse.move(c.x+c.width*a,c.y+c.height*b);
  await page.mouse.down();
  await page.mouse.move(c.x+c.width*x,c.y+c.height*y,{steps:5});
  await page.mouse.up();
 }
 await expect(page.locator('.object-row')).toHaveCount(4);
 await expect(page.locator('.row-count').first()).toBeVisible();
}

// Each visible row: its height, the top of its name and of its count, and the height of one line of its name.
function measureRows(){
 return [...document.querySelectorAll('.object-row')].filter(r=>r.offsetParent).map(r=>{
  const name=r.querySelector('.row-name'),count=r.querySelector('.row-count');
  const nb=name.getBoundingClientRect(),cb=count.getBoundingClientRect();
  return {
   height:Math.round(r.getBoundingClientRect().height),
   lineHeight:parseFloat(getComputedStyle(name).lineHeight)||parseFloat(getComputedStyle(name).fontSize)*1.2,
   nameTop:nb.top,nameBottom:nb.bottom,
   countTop:cb.top,countBottom:cb.bottom,
   nameLines:Math.round(nb.height/(parseFloat(getComputedStyle(name).lineHeight)||parseFloat(getComputedStyle(name).fontSize)*1.2)),
  };
 });
}

for(const lang of ['en','es']){
 test(`desktop 1440x900 shows each layer on one line with its count beside the name in ${lang}`,async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await fourObjects(page,lang);
  const rows=await page.evaluate(measureRows);
  expect(rows.length,'row count').toBe(4);
  for(const row of rows){
   expect(row.nameLines,`name lines in ${lang}`).toBe(1);
   expect(row.height,`row height in ${lang}`).toBeLessThanOrEqual(Math.ceil(row.lineHeight)+20);
   // The name and the count share a line: their vertical spans overlap.
   expect(row.countTop<row.nameBottom&&row.nameTop<row.countBottom,`name and count share a line in ${lang}`).toBe(true);
  }
 });
}
