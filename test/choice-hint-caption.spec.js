import {test,expect} from '@playwright/test';
import {revealMenuRow} from './menu-reveal.js';

// A choice's hint is in its tile's title, which touch never shows. On phone and tablet the checked tile's hint is also written
// as one caption under the open grid; on desktop the title alone carries it.
test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

const PHONE_TABLET=[[360,640],[390,844],[844,390],[768,1024]];

async function openProperties(page,width,height){
 if(width>=1024||(width>=768&&height>width))return;
 const sheet=page.locator('#inspector');
 if(await sheet.evaluate(el=>el.classList.contains('sheet-open')))return;
 if(await page.locator('#barProperties').isVisible())await page.locator('#barProperties').click();
 else{await page.locator('#phoneMenu').click();await (await revealMenuRow(page.locator('#phoneMenuList'),'menuProperties')).click();}
 await expect(sheet).toHaveClass(/sheet-open/);
}

async function draw(page,tool,fractions){
 await page.locator(`#${tool}`).click();
 const box=await page.locator('#art').boundingBox();
 if(tool==='line'){
  const [a,b]=fractions;
  await page.mouse.move(box.x+box.width*a[0],box.y+box.height*a[1]);
  await page.mouse.down();
  await page.mouse.move(box.x+box.width*b[0],box.y+box.height*b[1],{steps:4});
  await page.mouse.up();
  return;
 }
 for(const [fx,fy] of fractions)await page.mouse.click(box.x+box.width*fx,box.y+box.height*fy);
 if(tool==='path')await page.keyboard.press('Enter');
}

async function openChoice(page,width,lang,choice){
 await page.setViewportSize({width:width[0],height:width[1]});
 await page.goto(lang==='en'?'/':`/?lang=${lang}`);
 if(await page.locator('#restoreDialog[open]').count())await page.locator('#restoreNo').click();
 if(await page.locator('#discardDialog[open]').count())await page.locator('#discardDiscard').click();
 if(choice==='join'){
  await draw(page,'path',[[0.3,0.6],[0.5,0.4],[0.7,0.6]]);
  await openProperties(page,width[0],width[1]);
  await page.locator('#type').selectOption('satin');
 } else if(choice==='runStyle'){
  await draw(page,'line',[[0.3,0.5],[0.7,0.5]]);
  await openProperties(page,width[0],width[1]);
 } else {
  await page.locator('#rect').click();
  await openProperties(page,width[0],width[1]);
 }
 await page.locator(`#${choice}Choice`).click();
 await expect(page.locator('.form-choice-pop .tile[aria-checked="true"]').first()).toBeVisible();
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
 await page.locator('#fillMethodChoice').click();
 await expect(page.locator('.form-choice-pop .tile-hint')).toBeHidden();
});
