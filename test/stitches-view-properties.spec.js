import {test,expect} from '@playwright/test';
import {revealMenuRow} from './menu-reveal.js';

// In the Stitches view an object is picked by its stitches (or its Layers row), and its Properties are edited there. Each edit
// redraws the stitches at once: the stitch count and the drawn thread change without leaving the view.
const SIZES=[[390,844],[768,1024],[1440,900]];
const LANGS=['en','es'];

async function openEditor(page,width,height,lang){
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('dialog',d=>d.accept());
 await page.setViewportSize({width,height});
 await page.goto(`/?lang=${lang}`);
 if(await page.locator('#restoreDialog[open]').count())await page.locator('#restoreNo').click();
 await page.waitForLoadState('networkidle');
 return errors;
}

async function openView(page,view){
 const sw=page.locator(`[data-view=${view}]:visible`).first();
 if(await sw.count())await sw.click();
 else{
  await page.locator('#phoneMenu').click();
  await (await revealMenuRow(page.locator('#phoneMenuList'),`menuView-${view}`)).click();
 }
}

// The sample lettering "Welcome" is the object with id letters. Its centre is a point over its stitches.
async function letteringPoint(page){
 const box=await page.locator('#shapes [data-id="letters"]').boundingBox();
 return {x:box.x+box.width/2,y:box.y+box.height/2};
}

// The stitch count of the lettering, read from its Layers row ("… · 885 stitches"); the digits after the separator.
async function letteringCount(page){
 const text=await page.locator('.object-row[data-id="letters"]').textContent();
 return Number(text.split('·')[1].replace(/\D/g,''));
}

// What the Stitches view draws: the thread colours in use and the stitch path data length.
const drawn=page=>page.locator('#stitches path.stitch-path').evaluateAll(ps=>({
 strokes:[...new Set(ps.map(p=>p.style.stroke))],
 data:ps.reduce((n,p)=>n+(p.getAttribute('d')||'').length,0),
}));

async function expectLetteringProperties(page){
 await expect(page.locator('#inspector #letteringText')).toHaveValue('Welcome');
}

// Sets the lettering's row spacing in its Properties and checks the stitches are redrawn with more or fewer stitches.
async function changeRowSpacing(page){
 const before=await drawn(page);
 const count=await letteringCount(page);
 await page.locator('#inspector #spacing').fill('0.6');
 await page.locator('#inspector #spacing').press('Tab');
 await expect.poll(()=>letteringCount(page)).not.toBe(count);
 await expect.poll(()=>drawn(page).then(d=>d.data)).not.toBe(before.data);
}

// The colour a swatch shows, in the same form the stitch paths report their stroke in.
const swatchColour=locator=>locator.evaluate(b=>{const s=b.querySelector('.sw')||b;return getComputedStyle(s).backgroundColor;});

// Picks a different thread from the lettering's thread button and checks the new colour is the one drawn.
async function changeThread(page){
 const current=await swatchColour(page.locator('#inspector .thread-btn:visible').first());
 await page.locator('#inspector .thread-btn:visible').first().click();
 const pop=page.locator('#threadPop');
 await expect(pop).toBeVisible();
 const options=page.locator('#threadPop .thread-grid button');
 let picked=null;
 for(let i=0;i<await options.count()&&!picked;i++){
  const colour=await swatchColour(options.nth(i));
  if(colour!==current&&colour!=='rgba(0, 0, 0, 0)'&&!picked){picked={index:i,colour};}
 }
 await options.nth(picked.index).click();
 await expect(pop).toBeHidden();
 await expect.poll(()=>drawn(page).then(d=>d.strokes.includes(picked.colour))).toBe(true);
}

for(const [width,height] of SIZES) for(const lang of LANGS) test.describe(`${width}x${height} ${lang}`,()=>{
 test(`click the stitches in Stitches view, then edit row spacing and thread (${width}x${height}, ${lang})`,async({page})=>{
  const errors=await openEditor(page,width,height,lang);
  await openView(page,'stitches');
  await page.waitForTimeout(300);
  const point=await letteringPoint(page);
  await page.mouse.click(point.x,point.y);
  await expect(page.locator('#inspector')).toBeVisible();
  await expectLetteringProperties(page);
  await changeRowSpacing(page);
  await changeThread(page);
  // The view is still the Stitches view after the edits.
  await expect(page.locator('#stitches')).toBeAttached();
  expect(errors).toEqual([]);
 });
});

test.describe('touch on phones', ()=>{
 test.use({hasTouch:true});
 for(const [width,height] of [[390,844],[844,390]]) for(const lang of LANGS) test(`tap the stitches in Stitches view opens Properties for that object (${width}x${height}, ${lang})`,async({page})=>{
  const errors=await openEditor(page,width,height,lang);
  await openView(page,'stitches');
  await page.waitForTimeout(300);
  const point=await letteringPoint(page);
  await page.touchscreen.tap(point.x,point.y);
  await expect(page.locator('#inspector')).toHaveClass(/sheet-open/);
  await expect(page.locator('#inspector')).toBeVisible();
  await expectLetteringProperties(page);
  await changeRowSpacing(page);
  expect(errors).toEqual([]);
 });
});

test.describe('Layers in the Stitches view', ()=>{
 test.use({hasTouch:true});
 for(const lang of LANGS) test(`selecting a layer in Stitches view opens the same Properties (390x844, ${lang})`,async({page})=>{
  const errors=await openEditor(page,390,844,lang);
  await openView(page,'stitches');
  await page.locator('#phoneMenu').click();
  await (await revealMenuRow(page.locator('#phoneMenuList'),'menuLayers')).click();
  await page.locator('.object-row[data-id="letters"]').click();
  await expect(page.locator('#inspector')).toHaveClass(/sheet-open/);
  await expectLetteringProperties(page);
  await changeRowSpacing(page);
  expect(errors).toEqual([]);
 });
});
