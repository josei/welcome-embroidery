import {test,expect} from '@playwright/test';
import {open3d} from './open3d.js';

// A tablet and a phone have no camera presets at the top of the 3D view. The camera's controls are the tile row under the canvas:
// Turntable sits immediately before Reset there, every tile is a touch target, and tapping Turntable starts and stops the spin
// while 3D stays the view. A tablet's switch and the tile row never overlap.

test.use({hasTouch:true});
test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

const box=async(page,sel)=>{const b=await page.locator(sel).first().boundingBox();return {left:b.x,top:b.y,right:b.x+b.width,bottom:b.y+b.height};};
const intersects=(a,b)=>a.left<b.right-0.5&&b.left<a.right-0.5&&a.top<b.bottom-0.5&&b.top<a.bottom-0.5;
const inside=(a,b)=>a.left>=b.left-0.5&&a.right<=b.right+0.5&&a.top>=b.top-0.5&&a.bottom<=b.bottom+0.5;

async function goto(page,width,height,lang){
 await page.setViewportSize({width,height});
 await page.goto(`/?lang=${lang}`);
}

// Loupe is hover-only, so a touch screen has no box for it; only the tiles drawn are checked.
const tileBoxes=page=>page.locator('#previewTiles .chrome-tile').evaluateAll(bs=>bs.map(b=>{
 const r=b.getBoundingClientRect();return {id:b.id,left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};
}).filter(t=>t.width>0));

for(const lang of ['en','es']){
 test(`768x1024 ${lang}: the tile row keeps Turntable before Reset, and no tile overlaps the view switch`,async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await goto(page,768,1024,lang);
  await open3d(page);
  const canvas=await box(page,'.canvas');
  const viewSwitch=await box(page,'[role="group"]:has(> button[data-view])');
  const tiles=await tileBoxes(page);
  const ids=tiles.map(t=>t.id);
  expect(ids.indexOf('previewTurn'),'Turntable is immediately before Reset').toBe(ids.indexOf('previewReset')-1);
  for(const tile of tiles){
   expect(intersects(tile,viewSwitch),`${tile.id} overlaps the view switch`).toBe(false);
   expect(tile.left,`${tile.id} is on screen`).toBeGreaterThanOrEqual(0);
   expect(tile.right,`${tile.id} is on screen`).toBeLessThanOrEqual(768);
   expect(tile.width,`${tile.id} is at least 44 px wide`).toBeGreaterThanOrEqual(44);
   expect(tile.height,`${tile.id} is at least 44 px tall`).toBeGreaterThanOrEqual(44);
  }
  // A point in the middle of each tile belongs to that tile, not to a control drawn over it.
  const hits=await page.evaluate(()=>[...document.querySelectorAll('#previewTiles .chrome-tile')].filter(b=>b.getBoundingClientRect().width>0).map(b=>{
   const r=b.getBoundingClientRect(),el=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
   return {id:b.id,own:el===b||b.contains(el),hit:el?el.textContent.trim():'none'};
  }));
  for(const hit of hits) expect(hit.own,`the centre of ${hit.id} hits ${hit.hit}`).toBe(true);
  // The switch keeps its 44 px targets, its labels and its order, and stays in the strip above the canvas.
  const views=await page.locator('[role="group"]:has(> button[data-view]) button').evaluateAll(bs=>bs.map(b=>{
   const r=b.getBoundingClientRect();return {label:b.textContent.trim(),width:r.width,height:r.height};
  }));
  expect(views.map(v=>v.label),'the switch keeps its labels and order').toEqual(lang==='en'?['2D','Stitches','3D']:['2D','Puntadas','3D']);
  for(const view of views){
   expect(view.width,`${view.label} is at least 44 px wide`).toBeGreaterThanOrEqual(44);
   expect(view.height,`${view.label} is at least 44 px tall`).toBeGreaterThanOrEqual(44);
  }
  expect(viewSwitch.bottom,'the switch sits in the strip above the canvas').toBeLessThanOrEqual(canvas.top+0.5);
  expect(errors).toEqual([]);
 });

 test(`768x1024 ${lang}: a tap on Turntable starts and stops the spin and 3D stays the view`,async({page})=>{
 test.setTimeout(120000);
  await goto(page,768,1024,lang);
  await open3d(page);
  const threeD=page.locator('[role="group"]:has(> button[data-view]) button[data-view="preview"]');
  const turn=page.locator('#previewTurn');
  const canvas=page.locator('#preview3d');
  await expect(turn).toHaveAttribute('aria-pressed','false');
  const r=await turn.boundingBox();
  await page.touchscreen.tap(r.x+r.width/2,r.y+r.height/2);
  await expect(turn,'Turntable is pressed after a tap').toHaveAttribute('aria-pressed','true');
  await expect(canvas).toHaveAttribute('data-turn','on');
  await expect(threeD,'3D is still the view after tapping Turntable').toHaveAttribute('aria-pressed','true');
  await page.touchscreen.tap(r.x+r.width/2,r.y+r.height/2);
  await expect(turn).toHaveAttribute('aria-pressed','false');
  await expect(canvas).toHaveAttribute('data-turn','off');
  await expect(canvas).toBeVisible();
 });

 test(`1440x900 ${lang}: the desktop tile row has Turntable before Reset, and both work`,async({page})=>{
  await goto(page,1440,900,lang);
  await open3d(page);
  const viewSwitch=await box(page,'[role="group"]:has(> button[data-view])');
  const tiles=await tileBoxes(page);
  const ids=tiles.map(t=>t.id);
  expect(ids.indexOf('previewTurn')).toBe(ids.indexOf('previewReset')-1);
  for(const tile of tiles) expect(intersects(tile,viewSwitch),`${tile.id} overlaps the view switch on the desktop`).toBe(false);
  await page.locator('#previewTurn').click();
  await expect(page.locator('#previewTurn')).toHaveAttribute('aria-pressed','true');
  await page.locator('#previewReset').click();
  await expect(page.locator('#previewTurn'),'Reset stops the turntable').toHaveAttribute('aria-pressed','false');
 });

 test(`390x844 ${lang}: the phone has no top camera controls, and the tile row sits under the canvas`,async({page})=>{
  await goto(page,390,844,lang);
  await open3d(page);
  expect(await page.locator('[role="group"]:has(> button[data-view])').isVisible(),'the switch is in the Menu on a phone').toBe(false);
  await expect(page.locator('#previewView')).toHaveCount(0);
  for(const tile of await tileBoxes(page)) expect(tile.right,`${tile.id} is on screen`).toBeLessThanOrEqual(390);
 });

 test(`1024x768 ${lang}: a double-click resets the camera and stops the turntable`,async({page})=>{
 test.setTimeout(120000);
  await goto(page,1024,768,lang);
  await open3d(page);
  const canvas=page.locator('#preview3d');
  const turn=page.locator('#previewTurn');
  await turn.click();
  await expect(canvas).toHaveAttribute('data-turn','on');
  // A press on the fabric dents the cloth; a drag from the bare corner orbits the camera.
  const b=await canvas.boundingBox();
  await page.mouse.move(b.x+6,b.y+6);
  await page.mouse.down();
  await page.mouse.move(b.x+56,b.y+16,{steps:4});
  await page.mouse.up();
  await canvas.dblclick();
  await expect(canvas,'a double-click resets the camera').toHaveAttribute('data-yaw','0.000');
  await expect(turn,'a double-click stops the turntable').toHaveAttribute('aria-pressed','false');
 });
}
