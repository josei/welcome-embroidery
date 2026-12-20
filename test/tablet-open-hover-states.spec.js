import {test,expect} from '@playwright/test';
import {revealMenuRow} from './menu-reveal.js';

// At the tablet portrait size, every open, hover and selected state on the chrome is drawn as a change to the control's own
// pixels, checked against the rest state. Each state is read from the screenshot of the control's box, not from its CSS, so a
// rule that is overridden or never painted fails here. The Menu's open state is also checked through aria-expanded.
const VIEW={width:768,height:1024};
const LANGS=['es','en'];
const PRESETS={es:'Frontal ¾',en:'Front ¾'};
// A pixel counts as changed when its channels move by at least this much in total (0-765).
const PIXEL_MOVE=12;
// A state is visible when at least this share of the control's pixels changed: a fill covers most of a box, a glyph does not.
const SHARE=0.5;
test.setTimeout(90000);

// Reads the control's drawn pixels, then compares two captures and returns the share of pixels that changed.
async function capture(loc){return (await loc.screenshot()).toString('base64');}
async function changedShare(page,a,b){
 return page.evaluate(async ([x,y,move])=>{
  const load=async s=>{const im=new Image();im.src='data:image/png;base64,'+s;await im.decode();
   const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;
   const g=c.getContext('2d');g.drawImage(im,0,0);return {w:c.width,h:c.height,d:g.getImageData(0,0,c.width,c.height).data};};
  const A=await load(x),B=await load(y);
  if(A.w!==B.w||A.h!==B.h) return -1;
  let n=0;
  for(let i=0;i<A.d.length;i+=4){
   if(Math.abs(A.d[i]-B.d[i])+Math.abs(A.d[i+1]-B.d[i+1])+Math.abs(A.d[i+2]-B.d[i+2])>=move) n++;
  }
  return n/(A.d.length/4);
 },[a,b,PIXEL_MOVE]);
}
// The colour of the drawn pixel at a point inside a control's box, relative to its top-left corner.
async function pixelAt(page,loc,x,y){
 const box=await loc.boundingBox();
 const png=await page.screenshot({clip:{x:box.x,y:box.y,width:box.width,height:box.height}});
 return page.evaluate(async ([b64,px,py])=>{
  const im=new Image();im.src='data:image/png;base64,'+b64;await im.decode();
  const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;
  const g=c.getContext('2d');g.drawImage(im,0,0);return Array.from(g.getImageData(px,py,1,1).data.slice(0,3));
 },[png.toString('base64'),Math.floor(x),Math.floor(y)]);
}
async function away(page){await page.mouse.move(0,0);await page.waitForTimeout(200);}
async function settle(page){await page.waitForTimeout(250);}

async function openPage(page,lang){
 page.on('dialog',d=>d.accept());
 await page.setViewportSize(VIEW);
 await page.goto(`/?lang=${lang}`);
 await expect(page.locator('header.top')).toBeVisible();
 if(await page.locator('#restoreDialog[open]').count())await page.locator('#restoreNo').click();
 if(await page.locator('#discardDialog[open]').count())await page.locator('#discardDiscard').click();
 await page.waitForLoadState('networkidle');
}

// Draws one rectangle so Arrange and Layers have an object to act on.
async function drawRect(page){
 await page.locator('#rect').click();
 const c=await page.locator('.canvas').boundingBox();
 await page.mouse.move(c.x+c.width*0.3,c.y+c.height*0.3);
 await page.mouse.down();
 await page.mouse.move(c.x+c.width*0.6,c.y+c.height*0.6,{steps:5});
 await page.mouse.up();
 await expect(page.locator('.object-row.selected').first()).toBeAttached();
}

// Lists the Layers rows, opening the Menu's Layers entry when the portrait tablet keeps Layers out of sight.
async function showLayers(page){
 if(!(await page.locator('.object-row').first().isVisible())&&await page.locator('#phoneMenu').isVisible()){
  await page.locator('#phoneMenu').click();
  await (await revealMenuRow(page.locator('#phoneMenuList'),'menuLayers')).click();
 }
 await expect(page.locator('.object-row').first()).toBeVisible();
}

for(const lang of LANGS) test.describe(`tablet chrome open, hover and selected states (${lang})`,()=>{

 test(`the Menu's open state is the Arrange and zoom open style, and is set through aria-expanded`,async({page})=>{
  await openPage(page,lang);
  const style=loc=>loc.evaluate(el=>{const s=getComputedStyle(el);return {bg:s.backgroundColor,color:s.color,shadow:s.boxShadow};});
  await drawRect(page);
  const menu=page.locator('#phoneMenu');
  const zoom=page.locator('.zoom-menu-wrap #zoomPct');
  await away(page);
  const menuRest=await style(menu);

  await zoom.click();
  await expect(zoom).toHaveAttribute('aria-expanded','true');
  await away(page);
  const zoomOpen=await style(zoom);
  await zoom.click();

  await menu.click();
  await expect(menu).toHaveAttribute('aria-expanded','true');
  await away(page);
  const menuOpen=await style(menu);
  expect(menuOpen,'Menu open style matches the zoom menu open style').toEqual(zoomOpen);
  expect(menuOpen,'Menu open style differs from its rest style').not.toEqual(menuRest);
  await menu.click();
  await away(page);
 });

 test(`open menus change their rows' fill on hover, not only their text colour`,async({page})=>{
  await openPage(page,lang);
  await drawRect(page);
  const problems=[];

  // The zoom menu: an item's hover fills the item.
  await page.locator('.zoom-menu-wrap #zoomPct').click();
  const zoomItem=page.locator('.zoom-menu button').first();
  await away(page);
  const zoomRest=await capture(zoomItem);
  await zoomItem.hover();
  await settle(page);
  const zoomHover=await changedShare(page,zoomRest,await capture(zoomItem));
  if(!(zoomHover>=SHARE)) problems.push(`zoom menu item hover share ${zoomHover}`);
  await page.locator('.zoom-menu-wrap #zoomPct').click();

  // The Menu list: an item's hover fills the item.
  await page.locator('#phoneMenu').click();
  const menuItem=page.locator('#phoneMenuList button.menu-item:not(.menu-search):not(:disabled)').first();
  await expect(menuItem).toBeVisible();
  await away(page);
  const menuRest=await capture(menuItem);
  await menuItem.hover();
  await settle(page);
  const menuHover=await changedShare(page,menuRest,await capture(menuItem));
  if(!(menuHover>=SHARE)) problems.push(`Menu item hover share ${menuHover}`);
  await page.locator('#phoneMenu').click();

  // Arrange: an item's hover fills the item.
  await page.locator('#arrangeBtn').click();
  const arrangeItem=page.locator('.arrange-item:not(:disabled)').first();
  await expect(arrangeItem).toBeVisible();
  await away(page);
  const arrangeRest=await capture(arrangeItem);
  await arrangeItem.hover();
  await settle(page);
  const arrangeHover=await changedShare(page,arrangeRest,await capture(arrangeItem));
  if(!(arrangeHover>=SHARE)) problems.push(`Arrange item hover share ${arrangeHover}`);
  await page.keyboard.press('Escape');
  await away(page);

  expect(problems,'open menus with no visible hover fill').toEqual([]);
 });

 test(`a Layers row's hover covers the whole row, including Hide and Lock, and a selected row has its own hover and press`,async({page})=>{
  await openPage(page,lang);
  await drawRect(page);
  await showLayers(page);
  const problems=[];
  const line=page.locator('.object-line').first();
  const name=line.locator('.object-row');
  const eye=line.locator('.row-eye');
  const lock=line.locator('.row-lock');

  // An unselected row: the hover fill covers the name, the Hide button and the Lock button.
  await away(page);
  const lineRest=await capture(line);
  const eyeRest=await capture(eye);
  const lockRest=await capture(lock);
  await name.hover();
  await settle(page);
  const hoverLine=await changedShare(page,lineRest,await capture(line));
  if(!(hoverLine>=SHARE)) problems.push(`row hover share over the row ${hoverLine}`);
  const hoverEye=await changedShare(page,eyeRest,await capture(eye));
  if(!(hoverEye>=SHARE)) problems.push(`row hover share under Hide ${hoverEye}`);
  const hoverLock=await changedShare(page,lockRest,await capture(lock));
  if(!(hoverLock>=SHARE)) problems.push(`row hover share under Lock ${hoverLock}`);

  // Hovering Hide keeps the row's hover.
  await eye.hover();
  await settle(page);
  const eyeHoverLine=await changedShare(page,lineRest,await capture(line));
  if(!(eyeHoverLine>=SHARE)) problems.push(`row hover share while Hide is hovered ${eyeHoverLine}`);

  // A selected row: hover and press each differ from rest.
  await name.click();
  await expect(name).toHaveClass(/selected/);
  await away(page);
  const selRest=await capture(line);
  await name.hover();
  await settle(page);
  const selHover=await changedShare(page,selRest,await capture(line));
  if(!(selHover>=SHARE)) problems.push(`selected row hover share ${selHover}`);
  await page.mouse.down();
  await settle(page);
  const selPress=await changedShare(page,selRest,await capture(line));
  await page.mouse.up();
  if(!(selPress>=SHARE)) problems.push(`selected row press share ${selPress}`);
  await away(page);

  expect(problems,'Layers row states drawn without a visible change').toEqual([]);
 });

 test(`the design name field shows a hover state`,async({page})=>{
  await openPage(page,lang);
  const field=page.locator('.top .name-field');
  await away(page);
  const rest=await capture(field);
  await field.hover();
  await settle(page);
  const share=await changedShare(page,rest,await capture(field));
  await away(page);
  expect(share,'design name field hover share').toBeGreaterThanOrEqual(SHARE);
 });

 test(`a selected 2D segment and a selected camera preset keep their white pill and border on hover`,async({page})=>{
  await openPage(page,lang);
  const seg2d=page.locator('[role="group"]:has(> button[data-view]) button[data-view="design"]');
  await expect(seg2d).toHaveAttribute('aria-pressed','true');
  const shadowRest=await seg2d.evaluate(el=>getComputedStyle(el).boxShadow);
  await seg2d.hover();
  await settle(page);
  const seg=await seg2d.evaluate(el=>({bg:getComputedStyle(el).backgroundColor,shadow:getComputedStyle(el).boxShadow}));
  expect(seg.bg,'2D segment keeps its white pill on hover').toBe('rgb(255, 255, 255)');
  if(shadowRest!=='none')expect(seg.shadow,'2D segment keeps its pill edge on hover').toContain(shadowRest);
  const bb=await seg2d.boundingBox();
  const px=await pixelAt(page,seg2d,bb.width/2,3);
  expect(Math.min(...px),'2D segment still reads as a white pill on hover').toBeGreaterThanOrEqual(250);
  await away(page);

  await page.locator('[role="group"]:has(> button[data-view]) button[data-view="preview"]').click();
  await page.waitForTimeout(300);
  const preset=page.locator('.segmented button',{hasText:PRESETS[lang]}).first();
  await preset.click();
  await expect(preset).toHaveAttribute('aria-pressed','true');
  const presetShadow=await preset.evaluate(el=>getComputedStyle(el).boxShadow);
  await preset.hover();
  await settle(page);
  const pr=await preset.evaluate(el=>getComputedStyle(el).boxShadow);
  expect(pr,'selected preset keeps its pill edge on hover').toContain(presetShadow);
  const pb=await preset.boundingBox();
  const pp=await pixelAt(page,preset,pb.width/2,3);
  expect(Math.min(...pp),'selected preset still reads as a white pill on hover').toBeGreaterThanOrEqual(250);
  await away(page);
 });
});
