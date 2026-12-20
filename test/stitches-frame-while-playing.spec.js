import {test,expect} from '@playwright/test';
import {revealMenuRow} from './menu-reveal.js';

// The stitch simulation draws over the design. The selection frame and its handles must not show through the thread while
// the simulation plays. The check compares the stitch region with a selection against the same region with none, at the same
// playback position, and expects identical pixels. The clock is faked so both runs advance by the same amount.

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

async function playedStitchRegion(page,{lang,size,select}){
 await page.clock.install();
 await page.setViewportSize(size);
 await page.goto(`/?lang=${lang}`);
 await expect(page.locator('#hoopRing')).toBeVisible();
 if(select){
  if(!(await page.locator('.object-row[data-id="leaf"]').isVisible())){
   if(await page.locator('#barLayers').isVisible())await page.locator('#barLayers').click();
   else{await page.locator('#phoneMenu').click();await (await revealMenuRow(page.locator('#phoneMenuList'),'menuLayers')).click();}
  }
  await page.locator('.object-row[data-id="leaf"]').click();
  await expect(page.locator('#overlay .sel-box')).toHaveCount(1);
 }
 const sw=page.locator('[data-view=stitches]:visible').first();
 if(await sw.count())await sw.click();
 else{await page.locator('#phoneMenu').click();await (await revealMenuRow(page.locator('#phoneMenuList'),'menuView-stitches')).click();}
 await expect(page.locator('#play')).toBeVisible();
 await page.locator('#play').click();
 await expect(page.locator('#play.playing')).toHaveCount(1);
 await page.clock.runFor(1000);
 // Freeze fake time so the two pages cannot drift while the screenshots are taken.
 const now=await page.evaluate(()=>Date.now());
 await page.clock.pauseAt(now+5000);
 // The extra selection click can cost one animation frame, so put both runs on the same stitch before comparing pixels.
 await page.locator('#seek').evaluate(el=>{el.value='500';el.dispatchEvent(new Event('input',{bubbles:true}));});
 if(!(await page.locator('#play').evaluate(el=>el.classList.contains('playing')))) await page.locator('#play').click();
 await expect(page.locator('#play.playing')).toHaveCount(1);
 if(select) await expect(page.locator('#overlay')).toBeHidden();
 await expect(page.locator('#seek')).toHaveValue('500');
 await expect(page.locator('#playbackStitches')).toContainText('496');
 await page.addStyleTag({content:'.floating,.context-bar{visibility:hidden!important}'});
 const shot=await page.locator('#art').screenshot({animations:'disabled',caret:'hide'});
 if(select){
  await page.locator('#play').click();
  // Pausing stays in the Stitches view, which keeps the overlay hidden. The design view brings it back.
  await expect(page.locator('#overlay')).toBeHidden();
  if(await page.locator('#phoneMenu').isVisible()){
   await page.locator('#phoneMenu').click();
   await (await revealMenuRow(page.locator('#phoneMenuList'),'menuView-design')).click();
  }else await page.locator('[data-view=design]').click();
  await expect(page.locator('#overlay')).toBeVisible();
  await expect(page.locator('#overlay .sel-box')).toHaveCount(1);
 }
 return shot;
}

for(const [name,size] of [['390x844',{width:390,height:844}],['1440x900',{width:1440,height:900}]]){
 for(const lang of ['es','en']){
  test(`${name} ${lang}: no selection-frame pixels are drawn over the playing stitch simulation`,async({browser})=>{
   const context=await browser.newContext({viewport:size});
   const pageA=await context.newPage();
   const pageB=await context.newPage();
   const errors=[];
   for(const p of [pageA,pageB]) p.on('pageerror',e=>errors.push(e.message));
   const withoutSelection=await playedStitchRegion(pageA,{lang,size,select:false});
   const withSelection=await playedStitchRegion(pageB,{lang,size,select:true});
   await context.close();
   expect(errors).toEqual([]);
   expect(withSelection.equals(withoutSelection)).toBe(true);
  });
 }
}
