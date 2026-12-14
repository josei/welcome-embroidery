import {revealMenuRow} from './menu-reveal.js';
import {test,expect} from '@playwright/test';

// Unfolds every Menu group, so the rows of a folded group are in the DOM.
async function expandMenuGroups(page){
 for(;;){
  const folded=page.locator('#phoneMenuList .menu-section[aria-expanded="false"]').first();
  if(!(await folded.count())) return;
  await folded.click();
 }
}

// At phone portrait (390x844) the screen is one fixed layout. The page never
// scrolls; the top bar is 52 px; the canvas fills the rest and is the only pannable part; the contextual bar (52 px) shows only with a
// selection; the tool dock is 56 px; the status line is 28 px; the zoom bar is the desktop's horizontal bar at the canvas's bottom left.
// Every visible control is at least 44x44 CSS px, and no two of the screen's regions overlap. The screenshots go to the artifacts
// folder of the turn when ARTIFACTS is set.
const SCREEN=[390,844];
const ARTIFACTS=process.env.ARTIFACTS||'';

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

async function openEditor(page,lang){
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept().catch(()=>{}));
 await page.setViewportSize({width:SCREEN[0],height:SCREEN[1]});
 await page.goto(lang==='en'?'/':`/?lang=${lang}`);
 await expect(page.locator('header.top #name')).toBeVisible();
 return errors;
}

// The screen's regions as boxes, and every visible control inside them with its size. The top bar holds the status line under the
// design name; the context bar and the tool dock sit under the canvas. The playback bar takes the context bar's place in Stitches.
const regions=page=>page.evaluate(()=>{
 const box=e=>{const r=e.getBoundingClientRect();return {x:r.left,y:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height};};
 const shown=e=>{const cs=getComputedStyle(e);return cs.display!=='none'&&cs.visibility!=='hidden'&&e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0;};
 const out={};
 const name={top:'header.top',canvas:'.layout main>.canvas',bar:'.context-bar',playback:'.layout main>.phone-playback',dock:'.layout main>.phone-dock'};
 for(const [k,s] of Object.entries(name)){const e=document.querySelector(s);out[k]=e&&shown(e)?box(e):null;}
 const controls=[];
 for(const k of ['top','bar','playback','dock']){
  const e=document.querySelector(name[k]);
  if(!e||!shown(e))continue;
  for(const c of e.querySelectorAll('button,input,select,textarea,a,[role="button"]')){
   if(c.closest('.sr-only')||!shown(c))continue;
   // The design name is a 24 px text field under the 52 px top bar, with the status line beneath it.
   if(c.id==='name')continue;
   const r=c.getBoundingClientRect();
   controls.push({region:k,id:c.id||c.className||c.tagName,w:r.width,h:r.height});
  }
 }
 out.controls=controls;
 return out;
});

const overlapping=(a,b)=>Math.min(a.r,b.r)-Math.max(a.x,b.x)>0.5&&Math.min(a.b,b.b)-Math.max(a.y,b.y)>0.5;

for(const lang of ['en','es']){
 test(`the page never scrolls at 390x844 (${lang})`,async({page})=>{
  const errors=await openEditor(page,lang);
  const s=await page.evaluate(()=>({sh:document.documentElement.scrollHeight,ih:innerHeight,sw:document.documentElement.scrollWidth,iw:innerWidth}));
  expect(s.sh,'scrollHeight equals innerHeight').toBe(s.ih);
  expect(s.sw,'scrollWidth equals innerWidth').toBe(s.iw);
  expect(errors).toEqual([]);
 });

 test(`the regions have their designed heights and the controls are at least 44x44 at 390x844 (${lang})`,async({page})=>{
  const errors=await openEditor(page,lang);
  const g=await regions(page);
  expect(Math.round(g.top.h),'top bar height').toBe(52);
  expect(Math.round(g.dock.h),'tool dock height').toBe(56);
  expect(Math.round(g.bar.h),'context bar height').toBe(56);
  expect(Math.round(g.canvas.h),'canvas fills the rest').toBe(Math.round(SCREEN[1]-g.top.h-g.bar.h-g.dock.h));
  await expect(page.locator('footer')).toHaveCount(0);
  const small=g.controls.filter(c=>c.w<44||c.h<44).map(c=>`${c.region}:${c.id} ${Math.round(c.w)}x${Math.round(c.h)}`);
  expect(small,'controls under 44x44').toEqual([]);
  expect(errors).toEqual([]);
 });

 test(`no two regions overlap at 390x844, with a selection too (${lang})`,async({page})=>{
  const errors=await openEditor(page,lang);
  await page.locator('#rect').click();
  // With a selection the context bar shows Duplicate, Delete and Properties.
  await expect(page.locator('.context-bar #barDuplicate')).toBeVisible();
  const g=await regions(page);
  const boxes=[['top',g.top],['canvas',g.canvas],['bar',g.bar],['dock',g.dock]].filter(([,b])=>b);
  const bad=[];
  for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++)if(overlapping(boxes[i][1],boxes[j][1]))bad.push(`${boxes[i][0]} / ${boxes[j][0]}`);
  expect(bad,'overlapping regions').toEqual([]);
  // The regions stack: top bar, canvas, context bar, dock, with no gap or overlap between them.
  expect(Math.round(g.top.b),'canvas starts under the top bar').toBe(Math.round(g.canvas.y));
  expect(Math.round(g.canvas.b),'the context bar starts under the canvas').toBe(Math.round(g.bar.y));
  expect(Math.round(g.bar.b),'the dock starts under the context bar').toBe(Math.round(g.dock.y));
  const small=g.controls.filter(c=>c.w<44||c.h<44).map(c=>`${c.region}:${c.id}`);
  expect(small,'controls under 44x44 with a selection').toEqual([]);
  expect(errors).toEqual([]);
 });

 test(`the zoom stepper and fit tiles share one row in the context bar at 390x844 (${lang})`,async({page})=>{
  await openEditor(page,lang);
  const g=await regions(page);
  const ids=['handTool','zoomFit','zoomAll','zoomOut','zoomPct','zoomIn'];
  const boxes=await Promise.all(ids.map(id=>page.locator(`#${id}`).boundingBox()));
  for(let i=1;i<ids.length;i++) expect(Math.abs(boxes[i].y-boxes[0].y),`${ids[i]} on the same row`).toBeLessThan(1);
  // The fit and view tiles sit left of the stepper; the stepper is at the bar's right edge.
  expect(boxes[2].x,'Todo before the stepper').toBeLessThan(boxes[3].x);
  expect(boxes[3].x,'the stepper minus before the percentage').toBeLessThan(boxes[4].x);
  expect(boxes[4].x,'the percentage before plus').toBeLessThan(boxes[5].x);
  expect(Math.round(g.bar.r-(boxes[5].x+boxes[5].width)),'the stepper sits at the bar\'s right edge').toBeLessThanOrEqual(12);
  for(const b of boxes) expect(b.height,'tile is 44 px tall').toBeGreaterThanOrEqual(44);
 });
}

test('the Menu holds grid, snap, the sheets and Messages at 390x844 (en)',async({page})=>{
 const errors=await openEditor(page,'en');
 await page.locator('#phoneMenu').click();
 await expandMenuGroups(page);
 for(const id of ['menuSave','menuGrid','menuSnap','menuSnapObjects','menuLayers','menuProperties','menuMessages']){
  await expect(page.locator(`#${id}`),`${id} in the Menu`).toBeVisible();
 }
 await (await revealMenuRow(page.locator('#phoneMenuList'),'menuLayers')).click();
 await expect(page.locator('#layersSheet')).toHaveClass(/sheet-open/);
 expect(errors).toEqual([]);
});

test('the portrait screenshots (EN and ES) are written to the artifacts folder',async({browser})=>{
 test.skip(!ARTIFACTS,'set ARTIFACTS to a folder to write the screenshots');
 for(const lang of ['en','es']){
  // A fresh context per language, so no saved design from the other run brings up the restore dialog.
  const context=await browser.newContext();
  const page=await context.newPage();
  await page.addInitScript(()=>{delete window.showSaveFilePicker;});
  await openEditor(page,lang);
  await page.screenshot({path:`${ARTIFACTS}/phone-portrait-${lang}.png`});
  // Selected state: add a rectangle and pick it in the Layers sheet.
  await page.locator('#rect').click();
  await page.locator('#phoneMenu').click();
  await (await revealMenuRow(page.locator('#phoneMenuList'),'menuLayers')).click();
  await page.locator('.object-line').first().click();
  // Opening the Menu closes the sheet; toggling the Menu shut leaves the selection on the canvas.
  await page.locator('#phoneMenu').click();
  await page.locator('#phoneMenu').click();
  // The Menu closes and the canvas shows the selection with its bar.
  await expect(page.locator('#phoneMenuList')).toHaveCount(0);
  await expect(page.locator('.context-bar #barDuplicate')).toBeVisible();
  await page.screenshot({path:`${ARTIFACTS}/phone-portrait-selected-${lang}.png`});
  // Menu open.
  await page.locator('#phoneMenu').click();
  await page.screenshot({path:`${ARTIFACTS}/phone-portrait-menu-${lang}.png`});
  await context.close();
 }
});
