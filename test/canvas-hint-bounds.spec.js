import {test,expect} from '@playwright/test';

// The empty-design hint lies fully inside the canvas at every phone and tablet size, in English and Spanish. It clears the tool rail
// when the tools run down the left, and it names the tools' place for the layout: "on the left", or "below" when they run along the bottom.
const SIZES=[[768,1024],[844,390],[390,844],[360,640]];

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

for(const lang of ['en','es']) for(const [w,h] of SIZES) test(`the start hint stays inside the canvas and clear of the tools at ${w}x${h} (${lang})`,async({page})=>{
 page.on('dialog',d=>d.accept());
 await page.setViewportSize({width:1280,height:800});
 await page.goto(lang==='en'?'/':`/?lang=${lang}`);
 await page.locator('#new').click();
 if(await page.locator('#discardDialog[open]').count()) await page.locator('#discardDiscard').click();
 await expect(page.locator('.object-row')).toHaveCount(0);
 await page.setViewportSize({width:w,height:h});
 const hint=page.locator('#canvasHint');
 await expect(hint).toBeVisible();
 const box=await hint.boundingBox();
 const canvas=await page.locator('.canvas').first().boundingBox();
 expect(box.x,'left edge inside the canvas').toBeGreaterThanOrEqual(canvas.x);
 expect(box.x+box.width,'right edge inside the canvas').toBeLessThanOrEqual(canvas.x+canvas.width);
 expect(box.y,'top edge inside the canvas').toBeGreaterThanOrEqual(canvas.y);
 expect(box.y+box.height,'bottom edge inside the canvas').toBeLessThanOrEqual(canvas.y+canvas.height);
 const rail=page.locator('.canvas .tool-rail');
 if(await rail.isVisible()){
  const r=await rail.boundingBox();
  const overlaps=box.x<r.x+r.width&&box.x+box.width>r.x&&box.y<r.y+r.height&&box.y+box.height>r.y;
  expect(overlaps,'the hint is not under the tool rail').toBe(false);
 }
 const text=await hint.textContent();
 const belowLayout=w<=600;
 if(lang==='en') expect(text).toContain(belowLayout?'pick a tool below':'pick a tool on the left');
 else expect(text).toContain(belowLayout?'elige una herramienta abajo':'elige una herramienta a la izquierda');
});
