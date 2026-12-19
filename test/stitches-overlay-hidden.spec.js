import {test,expect} from '@playwright/test';
import {revealMenuRow} from './menu-reveal.js';

// The selection frame, its rotate handle and the start marker live in the overlay layer. In the Stitches view they must not
// draw over the simulation, paused or playing. They come back when the design view is chosen again.
const SIZES=[[360,640],[390,844],[844,390],[768,1024]];

async function openView(page,view){
 if(await page.locator('#phoneMenu').isVisible()){
  await page.locator('#phoneMenu').click();
  await (await revealMenuRow(page.locator('#phoneMenuList'),`menuView-${view}`)).click();
 }else await page.locator(`[data-view=${view}]`).click();
 await page.waitForTimeout(300);
}

for(const [w,h] of SIZES) for(const lang of ['es','en']) test(`selection overlay is hidden in Stitches and returns in design, ${w}x${h} (${lang})`,async({page})=>{
 page.on('dialog',d=>d.accept());
 await page.setViewportSize({width:w,height:h});
 await page.goto(`/?lang=${lang}`);
 if(await page.locator('#restoreDialog[open]').count())await page.locator('#restoreNo').click();
 await page.waitForLoadState('networkidle');
 await page.locator('.object-row[data-id="leaf"]').click();
 await expect(page.locator('#overlay .sel-box')).toHaveCount(1);
 await expect(page.locator('#overlay')).toBeVisible();

 await openView(page,'stitches');
 await expect(page.locator('#overlay')).toBeHidden();
 await expect(page.locator('#controls')).toBeHidden();

 await openView(page,'design');
 await expect(page.locator('#overlay')).toBeVisible();
 await expect(page.locator('#overlay .sel-box')).toHaveCount(1);
});
