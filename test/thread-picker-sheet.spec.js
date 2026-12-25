import {test,expect} from '@playwright/test';
import {captureAround,comparePixels} from '../scripts/chrome-controls.mjs';
import {revealMenuRow} from './menu-reveal.js';

// The thread picker is a sheet with the font picker's frame. At phone and tablet widths its swatches are 40 px touch targets,
// it sits inside the viewport below the top bar, and it has exactly one close control. On desktop it is a popover with swatches
// of at least 24 px. A selected swatch's ring is drawn inside the swatch's own box.
const TOUCH_SIZES=[[360,640],[390,844],[844,390],[768,1024]];
const DESKTOP=[1440,900];
const LANGS=[['es','/?lang=es'],['en','/']];

async function clearDialogs(page){
 if(await page.locator('#restoreDialog[open]').count())await page.locator('#restoreNo').click();
 if(await page.locator('#discardDialog[open]').count())await page.locator('#discardDiscard').click();
}

// Tablets (768 wide, taller than tall) and desktop keep Properties open beside the canvas; the other sizes open the sheet.
async function openProperties(page,width,height){
 if(width>=1024||(width>=768&&height>width))return;
 const sheet=page.locator('#inspector');
 if(await sheet.evaluate(el=>el.classList.contains('sheet-open')))return;
 if(await page.locator('#barProperties').isVisible())await page.locator('#barProperties').click();
 else{await page.locator('#phoneMenu').click();await (await revealMenuRow(page.locator('#phoneMenuList'),'menuProperties')).click();}
 await expect(sheet).toHaveClass(/sheet-open/);
}

// Draws a rectangle, which the editor selects, and opens Properties beside it.
async function drawRectangle(page,width,height){
 await page.locator('#rect').click();
 await openProperties(page,width,height);
 await expect(page.locator('#thread + .thread-btn')).toBeVisible();
}

// Opens the thread picker from the Thread button of the selected rectangle.
async function openThreadPicker(page){
 await page.locator('#thread + .thread-btn').click();
 await expect(page.locator('#threadPop')).toBeVisible();
}

async function swatchSizes(page){
 return page.locator('#threadPop .thread-swatch').evaluateAll(els=>els.map(el=>{const r=el.getBoundingClientRect();return [r.width,r.height];}));
}

async function topBarBottom(page){
 const bar=await page.locator('header.top').boundingBox();
 return bar.y+bar.height;
}

function setup(width,height,query){
 return async({page})=>{
  await page.setViewportSize({width,height});
  await page.goto(query);
  await clearDialogs(page);
  await page.locator('.canvas').waitFor();
  await drawRectangle(page,width,height);
 };
}

for(const [lang,query] of LANGS){
 for(const [w,h] of TOUCH_SIZES){
  test.describe(`thread picker sheet at ${w}x${h} (${lang})`,()=>{
   test.beforeEach(setup(w,h,query));

   test('every swatch is at least 40 by 40 pixels',async({page})=>{
    await openThreadPicker(page);
    const sizes=await swatchSizes(page);
    expect(sizes.length).toBeGreaterThanOrEqual(48);
    for(const [bw,bh] of sizes){expect(bw).toBeGreaterThanOrEqual(40);expect(bh).toBeGreaterThanOrEqual(40);}
   });

   // The landscape phone sheet is 380 px wide, which fits seven swatches a row.
   const COLUMNS={'390x844':7,'844x390':7};
   if(COLUMNS[`${w}x${h}`]){
    test('the palette grid has the expected number of swatches per row',async({page})=>{
     await openThreadPicker(page);
     const lefts=await page.locator('#threadPop .thread-swatch').evaluateAll(els=>els.map(el=>Math.round(el.getBoundingClientRect().left)));
     const columns=new Set(lefts).size;
     expect(columns).toBe(COLUMNS[`${w}x${h}`]);
    });
   }

   test('the picker is inside the viewport and below the top bar',async({page})=>{
    await openThreadPicker(page);
    const picker=await page.locator('#threadPop').boundingBox();
    const view=page.viewportSize();
    expect(picker.x).toBeGreaterThanOrEqual(0);
    expect(picker.y).toBeGreaterThanOrEqual(0);
    expect(picker.x+picker.width).toBeLessThanOrEqual(view.width);
    expect(picker.y+picker.height).toBeLessThanOrEqual(view.height);
    expect(picker.y).toBeGreaterThanOrEqual(await topBarBottom(page));
   });

   test('the picker takes the Properties sheet box, as the font picker does',async({page})=>{
    await openThreadPicker(page);
    const props=await page.locator('#inspector').boundingBox();
    const picker=await page.locator('#threadPop').boundingBox();
    expect(Math.round(picker.x)).toBe(Math.round(props.x));
    expect(Math.round(picker.y)).toBe(Math.round(props.y));
    expect(Math.round(picker.width)).toBe(Math.round(props.width));
    expect(Math.round(picker.height)).toBe(Math.round(props.height));
   });

   test('the picker has exactly one close control, the shared ×, and it closes the picker',async({page})=>{
    await openThreadPicker(page);
    await expect(page.locator('#threadPop [data-close-control]')).toHaveCount(1);
    await expect(page.locator('#threadPop .sheet-head button')).toHaveAttribute('data-close-control','true');
    await page.locator('#threadPop [data-close-control]').click();
    await expect(page.locator('#threadPop')).toBeHidden();
   });

   test('the selected swatch ring is drawn inside its own box',async({page})=>{
    await openThreadPicker(page);
    await page.locator('#threadPop .thread-swatch[data-hex="#c8281e"]').click();
    await openThreadPicker(page);
    const swatch=page.locator('#threadPop .thread-swatch[data-hex="#c8281e"]');
    await expect(swatch).toHaveAttribute('aria-pressed','true');
    const sb=await swatch.boundingBox();
    const box={left:sb.x,top:sb.y,right:sb.x+sb.width,bottom:sb.y+sb.height};
    const selected=await captureAround(page,box);
    // The same swatch with its ring off: the picker is opened on another colour, so nothing in the grid is selected.
    await page.keyboard.press('Escape');
    await openThreadPicker(page);
    await page.locator('#threadPop .thread-swatch[data-hex="#2f6fc4"]').click();
    await openThreadPicker(page);
    await expect(page.locator('#threadPop .thread-swatch[data-hex="#c8281e"]')).toHaveAttribute('aria-pressed','false');
    const rest=await captureAround(page,box);
    const {changed,outside}=await comparePixels(page,rest.png,selected.png,rest.clip,box,0);
    expect(changed,'the ring changes pixels').toBeGreaterThan(0);
    expect(outside,'pixels outside the swatch box').toEqual([]);
   });
  });
 }

 test(`desktop swatches are at least 24 by 24 pixels and the picker is a popover (${lang})`,async({page})=>{
  const [w,h]=DESKTOP;
  await page.setViewportSize({width:w,height:h});
  await page.goto(query);
  await clearDialogs(page);
  await page.locator('.canvas').waitFor();
  await drawRectangle(page,w,h);
  await openThreadPicker(page);
  const sizes=await swatchSizes(page);
  expect(sizes.length).toBeGreaterThanOrEqual(48);
  for(const [bw,bh] of sizes){expect(bw).toBeGreaterThanOrEqual(24);expect(bh).toBeGreaterThanOrEqual(24);}
  const picker=await page.locator('#threadPop').boundingBox();
  expect(picker.y).toBeGreaterThanOrEqual(await topBarBottom(page));
  await expect(page.locator('#threadPop [data-close-control]')).toHaveCount(1);
 });
}
