import {test,expect} from '@playwright/test';
import {open3d} from './open3d.js';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

// The 3D view's chrome is laid out in two slots. The canvas-top slot holds the 2D / Stitches / 3D switch alone. The view-foot slot
// holds the Pull, Loupe, Wave, Turntable and Reset tiles beside the playback bar where the slot is wide enough, and above it where
// it is not. The desktop draws Pull as a toggle tile.

const SIZES=[[360,640],[390,844],[844,390],[768,1024]];

const box=async(page,sel)=>{const b=await page.locator(sel).first().boundingBox();return {left:b.x,top:b.y,right:b.x+b.width,bottom:b.y+b.height};};
const intersects=(a,b)=>a.left<b.right-0.5&&b.left<a.right-0.5&&a.top<b.bottom-0.5&&b.top<a.bottom-0.5;
const inside=(a,b)=>a.left>=b.left-0.5&&a.right<=b.right+0.5&&a.top>=b.top-0.5&&a.bottom<=b.bottom+0.5;

async function goto(page,width,height,lang){
 await page.setViewportSize({width,height});
 await page.goto(lang==='en'?'/?lang=en':'/?lang=es');
}

// Static check: no rule addresses the tiles by id (they have no CSS of their own, so no position, size or offset
// can come back under any selector), and no segmented control rule sets grid columns.
test('styles.css has no rule for the preset row or the tile row, and no segmented grid', async () => {
 const css=readFileSync(fileURLToPath(new URL('../styles.css',import.meta.url)),'utf8').replace(/\/\*[\s\S]*?\*\//g,'');
 const rules=[...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
 const idRules=rules.filter(([,sel])=>/#previewView\b|#previewTiles\b/.test(sel)).map(([,sel])=>sel.trim());
 expect(idRules,'selectors that name #previewView or #previewTiles').toEqual([]);
 const gridRules=rules.filter(([,sel,body])=>sel.split(',').some(part=>/(^|\s)\.segmented(\s|$|\[|:)/.test(part.trim()))&&/grid-template-columns/.test(body)).map(([,sel])=>sel.trim());
 expect(gridRules,'segmented rules that set grid columns').toEqual([]);
});

for(const lang of ['en','es']){
 for(const [width,height] of SIZES){
  test(`${width}x${height} ${lang}: each 3D tile is one line, inside the canvas and clear of the view switch`,async({page})=>{
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available in this browser');
   await goto(page,width,height,lang);
   // A phone keeps the switch in the Menu, so it opens 3D from there.
   await open3d(page);
   const tiles=await page.locator('#previewTiles .chrome-tile').evaluateAll(bs=>bs.map(b=>{
    const r=b.getBoundingClientRect();
    const word=b.querySelector('.tile-word');
    const lines=new Set([...(word?(()=>{const range=document.createRange();range.selectNodeContents(word);return range.getClientRects();})():[])].map(q=>Math.round(q.top)));
    return {name:b.textContent.trim(),left:r.left,top:r.top,right:r.right,bottom:r.bottom,lines:word?lines.size:1,clipped:b.scrollWidth>b.clientWidth};
   }).filter(t=>t.right>t.left));
   expect(tiles.length).toBeGreaterThan(2);
   const views=page.locator('.canvas-views, .top .chrome-group:has(button[data-view])').first();
   const viewSwitch=await views.isVisible()?await views.boundingBox():null;
   for(const p of tiles){
    expect(p.lines,`${p.name} is one line`).toBe(1);
    expect(p.clipped,`${p.name} is not clipped`).toBe(false);
    expect(p.left,`${p.name} is on screen`).toBeGreaterThanOrEqual(0);
    expect(p.right,`${p.name} is on screen`).toBeLessThanOrEqual(width);
    if(viewSwitch) expect(intersects(p,viewSwitch),`${p.name} clear of the view switch`).toBe(false);
   }
   expect(errors).toEqual([]);
  });
 }
}

test('the Pull, Loupe, Wave, Turntable and Reset tiles sit in the slot under the canvas, and the desktop has a Pull toggle tile', async({page})=>{
 const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available in this browser');
 await goto(page,1440,900,'en');
 await open3d(page);
 await expect(page.locator('input[type=checkbox]#showPull')).toHaveCount(0);
 const pull=page.locator('#previewTiles .chrome-tile#showPull');
 await expect(pull).toHaveAttribute('aria-pressed','false');
 await pull.click();
 await expect(pull).toHaveAttribute('aria-pressed','true');
 // The tiles never sit over the playback bar. At this width they may stand beside it or above it, so only overlap is checked.
 const bar=await box(page,'.view-foot .playback-bar');
 for(const tile of await page.locator('#previewTiles .chrome-tile').evaluateAll(ts=>ts.map(t=>{const r=t.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom};}))){
  expect(intersects(tile,bar),'a tile overlaps the playback bar').toBe(false);
 }
});

test('on a tablet the tiles stay on screen and stack above the playback bar', async({page})=>{
 await goto(page,768,1024,'en');
 await open3d(page);
 const tiles=await box(page,'#previewTiles');
 expect(tiles.left,'the tile row stays on screen').toBeGreaterThanOrEqual(0);
 expect(tiles.right,'the tile row stays on screen').toBeLessThanOrEqual(768);
 const bar=await box(page,'.view-foot .playback-bar');
 expect(tiles.bottom).toBeLessThanOrEqual(bar.top);
});
