import {test,expect} from '@playwright/test';

// A choice's hint is in its tile's title, which touch never shows. On phone and tablet the checked tile's hint is also written
// as one caption under the open grid; on desktop the title alone carries it.
test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

const PHONE_TABLET=[[360,640],[390,844],[844,390],[768,1024]];

async function openChoice(page,width,lang,choice){
 await page.setViewportSize({width:width[0],height:width[1]});
 await page.goto(lang==='en'?'/':`/?lang=${lang}`);
 await page.locator('#rect').click();
 if(width[0]<=600){
  await page.locator('#barProperties').click();
  await expect(page.locator('#inspector')).toHaveClass(/sheet-open/);
 }
 if(choice==='fill') await page.locator('#type').selectOption('fill');
 await page.locator(`#${choice}Choice`).click();
}

for(const size of PHONE_TABLET) for(const lang of ['en','es']){
 test(`The checked choice's hint shows as a caption under its grid at ${size[0]}x${size[1]} (${lang})`,async({page})=>{
  page.on('dialog',d=>d.accept());
  for(const choice of ['join','runStyle','fillMethod']){
   await openChoice(page,size,lang,choice);
   const checked=page.locator('.form-choice-pop .tile[aria-checked="true"]');
   const title=await checked.getAttribute('title');
   const label=((await checked.textContent())||'').trim();
   const caption=page.locator('.form-choice-pop .tile-hint');
   const hint=title.startsWith(label+': ')?title.slice(label.length+2):null;
   if(hint){
    await expect(caption).toHaveText(hint);
    await expect(caption).toBeVisible();
    // Full text is rendered: nothing is clipped inside the caption.
    const fit=await caption.evaluate(el=>({sh:el.scrollHeight,ch:el.clientHeight,lh:parseFloat(getComputedStyle(el).lineHeight)}));
    expect(fit.sh).toBeLessThanOrEqual(fit.ch+1);
    // At most three lines.
    const box=await caption.boundingBox();
    expect(box.height).toBeLessThanOrEqual(3*fit.lh+1);
    // Inside the open sheet, not just inside the popover.
    const sheet=await page.locator('#inspector').boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(sheet.x-0.5);
    expect(box.x+box.width).toBeLessThanOrEqual(sheet.x+sheet.width+0.5);
    expect(box.y+box.height).toBeLessThanOrEqual(sheet.y+sheet.height+0.5);
    const sheetFit=await page.locator('#inspector').evaluate(el=>el.scrollWidth<=el.clientWidth+1);
    expect(sheetFit).toBe(true);
   } else {
    await expect(caption).toHaveCount(0);
   }
   await page.keyboard.press('Escape');
  }
 });
}

test('Desktop keeps the hint in the tile title and shows no caption',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto('/');
 await page.locator('#rect').click();
 await page.locator('#joinChoice').click();
 await expect(page.locator('.form-choice-pop .tile-hint')).toBeHidden();
});
