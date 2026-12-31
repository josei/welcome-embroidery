import {test,expect} from '@playwright/test';
import {viewStep} from '../scripts/walk-helpers.mjs';

// At the closest zoom the wheel reaches, the satin real ends of a two-stitch satin run are read back on screen. Both real ends (the run's start at
// x = 0 and its end at x = 0.3 mm) must lie inside the canvas, and the left end's read-back must match the preview's own projection.
// Needs a browser with WebGL2 and Playwright.

const VIEWPORTS=[{width:390,height:844,deviceScaleFactor:3},{width:768,height:1024,deviceScaleFactor:2}];
const SATIN_PLAN={colors:['#2f7d4f'],stitches:[{cmd:'jump',x:0,y:0},{cmd:'stitch',x:0,y:0,satin:true},{cmd:'stitch',x:0.3,y:0,satin:true}]};
const LEFT={x:0,y:0},RIGHT={x:0.3,y:0};

async function openPreview(page){
 const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available in this browser');
 await page.goto('/');page.on('dialog',d=>d.accept());
 await expect(page.locator('#count')).toHaveText(/\d[\d,]*/);
 await viewStep(page,'preview');
 const canvas=page.locator('#preview3d');await expect(canvas).toBeVisible();
 await expect(canvas).toHaveAttribute('data-instances',/^[1-9]\d*$/);
 await page.waitForTimeout(1500);
 return canvas;
}

async function zoomToLimit(page,canvas){
 await page.locator('#previewReset').click();await page.waitForTimeout(100);
 // The pointer rests at the canvas centre, where the run sits after a reset, so the zoom keeps both real ends in view.
 const box=await canvas.boundingBox();
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
 // Zooms in until the zoom reaches the reported limit, or stops changing: at a phone width the wheel can stop short of a
 // limit this small, and the zoom it reaches is the closest the view gets. The zoom it reached is returned.
 let last=NaN;
 for(let k=0;k<60;k++){
  await page.mouse.wheel(0,-1500);await page.waitForTimeout(100);
  const zoom=Number(await canvas.getAttribute('data-zoom')),limit=Number(await canvas.getAttribute('data-zoom-limit'));
  if(Math.abs(zoom-limit)<0.01||zoom===last)break;
  last=zoom;
 }
 return {zoom:Number(await canvas.getAttribute('data-zoom')),limit:Number(await canvas.getAttribute('data-zoom-limit'))};
}

for(const viewport of VIEWPORTS)
 test.describe(`${viewport.width}x${viewport.height}`,()=>{
  test.use({locale:'en-US',viewport:{width:viewport.width,height:viewport.height},deviceScaleFactor:viewport.deviceScaleFactor});

  test(`the satin real ends read back inside the canvas at the closest zoom the wheel reaches`,async({page})=>{
   const canvas=await openPreview(page);
   await canvas.evaluate((c,plan)=>{c.threadPreview.setPlan(plan,{w:100,h:100});},SATIN_PLAN);
   await page.waitForTimeout(300);

   const zoomed=await zoomToLimit(page,canvas);
   expect(zoomed.zoom,'the view zooms in on the run').toBeGreaterThan(0.4);

   const screen=await canvas.evaluate((c,e)=>{
    const r=c.getBoundingClientRect(),p=c.threadPreview.projectMm(e.x,e.y);
    return {ends:c.threadPreview.satinEndScreen(),width:r.width,height:r.height,left:{x:p.x-r.left,y:p.y-r.top}};
   },LEFT);
   expect(screen.ends.length,'both real ends read back').toBe(2);

   const inside=p=>p.x>=0&&p.x<=screen.width&&p.y>=0&&p.y<=screen.height;
   for(const p of screen.ends)expect(inside(p),`end at ${p.x},${p.y} inside ${screen.width}x${screen.height}`).toBe(true);

   // The read-back of the left real end is the one nearest the preview's own projection of it, and must agree within 1 px.
   const near=screen.ends.reduce((a,b)=>(Math.hypot(b.x-screen.left.x,b.y-screen.left.y)<Math.hypot(a.x-screen.left.x,a.y-screen.left.y)?b:a));
   expect(Math.abs(near.x-screen.left.x)).toBeLessThanOrEqual(1);
   expect(Math.abs(near.y-screen.left.y)).toBeLessThanOrEqual(1);

   // The other real end, at the run's far end, is read back too and lies inside the canvas (checked above).
   const rightOnScreen=await canvas.evaluate((c,e)=>{const r=c.getBoundingClientRect(),p=c.threadPreview.projectMm(e.x,e.y);return {x:p.x-r.left,y:p.y-r.top};},RIGHT);
   expect(inside(rightOnScreen),'the right real end projects inside the canvas').toBe(true);
  });
 });
