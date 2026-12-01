import {test,expect} from '@playwright/test';

// A tool that is armed shows its hint as a toast over the canvas. The canvas runs under the open Properties panel,
// so the hint must not cover the panel's heading or the start and end row. It must also stay visible inside the window.
const SIZES=[[844,390],[390,844],[360,640],[768,1024]];
const overlaps=(a,b)=>a.x<b.x+b.width&&b.x<a.x+a.width&&a.y<b.y+b.height&&b.y<a.y+a.height;

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

for(const [w,h] of SIZES) for(const lang of ['es','en']) test(`the armed-tool hint at ${w}x${h} (${lang}) stays clear of the open Properties panel`,async({page})=>{
 page.on('dialog',d=>d.accept());
 await page.setViewportSize({width:1280,height:800});
 await page.goto(lang==='en'?'/':'/?lang=es');
 await page.locator('#new').click();
 if(await page.locator('#discardDialog[open]').count()) await page.locator('#discardDiscard').click();
 await page.locator('#rect').click();
 await page.setViewportSize({width:w,height:h});
 if(!(await page.locator('#inspector').isVisible())) await page.locator('#barProperties').click();
 await expect(page.locator('#pinStart')).toBeVisible();
 await page.locator('#pinStart').click();
 const toast=page.locator('#toast .toast-item').first();
 await expect(toast).toBeVisible();
 const box=await toast.boundingBox();
 expect(box.x,'hint left edge inside the window').toBeGreaterThanOrEqual(0);
 expect(box.x+box.width,'hint right edge inside the window').toBeLessThanOrEqual(w);
 expect(box.y,'hint top edge inside the window').toBeGreaterThanOrEqual(0);
 expect(box.y+box.height,'hint bottom edge inside the window').toBeLessThanOrEqual(h);
 const panel=await page.locator('#inspector').boundingBox();
 expect(panel,'Properties panel is open').not.toBeNull();
 expect(overlaps(box,panel),'hint does not overlap the Properties panel').toBe(false);
 expect(overlaps(box,await page.locator('#pinRow').boundingBox()),'hint does not overlap the start and end row').toBe(false);
 const heading=await page.locator('#inspector .sheet-title, #inspector h2, #inspector h3').first().boundingBox();
 if(heading) expect(overlaps(box,heading),'hint does not overlap the panel heading').toBe(false);
});
