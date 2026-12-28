import {test,expect} from '@playwright/test';
import {viewStep} from '../scripts/walk-helpers.mjs';

// At the 3D zoom limit, the thread's twist runs on across a piece joint. A 2.4 mm satin stitch is cut into two pieces at
// x = 1.2 mm. The check compares the twist change (plies on less plies off) across the joint with the same change on
// either side of it. A control render with the groove offset forced to zero must show the phase break the check looks for.
// Needs a browser with WebGL2 and Playwright.

const VIEWPORTS=[{width:390,height:844,deviceScaleFactor:3},{width:1440,height:900,deviceScaleFactor:1}];
const JOINT_PLAN={colors:['#2f7d4f'],stitches:[{cmd:'jump',x:0,y:0},{cmd:'stitch',x:0,y:0,satin:true},{cmd:'stitch',x:2.4,y:0,satin:true}]};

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

async function zoomToLimitAt(page,canvas,x,y){
 await page.locator('#previewReset').click();await page.waitForTimeout(100);
 const p=await canvas.evaluate((c,e)=>c.threadPreview.projectMm(e.x,e.y),{x,y});
 expect(p,'the joint projects on screen').not.toBeNull();
 await page.mouse.move(p.x,p.y);
 for(let k=0;k<20;k++){
  const zoom=Number(await canvas.getAttribute('data-zoom')),limit=Number(await canvas.getAttribute('data-zoom-limit'));
  if(Math.abs(zoom-limit)<0.01)break;
  await page.mouse.wheel(0,-1500);await page.waitForTimeout(100);
 }
 await expect.poll(async()=>Math.abs(Number(await canvas.getAttribute('data-zoom'))-Number(await canvas.getAttribute('data-zoom-limit')))).toBeLessThan(0.01);
}

// Per-pixel change of the twist along the thread (horizontal gradient of the plies-on less plies-off difference),
// on thread pixels. Returns the 99th percentile in a band of columns at the joint and on each side of it.
async function jointReport(canvas,grooveOffset){
 return canvas.evaluate((c,offset)=>{
  const tp=c.threadPreview;
  const pair=tp.twistPair(offset);
  const cov=tp.coverage();
  const w=pair.w,h=pair.h,n=w*h;
  // The pair is read back bottom row first; the coverage mask is top row first, so the pair's rows are flipped to match it.
  const diff=new Float32Array(n);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,j=(h-1-y)*w+x;diff[i]=pair.on[j]-pair.off[j];}
  const r=c.getBoundingClientRect(),dev=c.width/r.width;
  // The joint is looked for on the thread's top, where it is seen, not on the cloth under it: a satin tube stands a whole width tall.
  const jx=Math.round((tp.projectMm(1.2,0,Number(c.dataset.threadTop)).x-r.left)*dev);
  const band=[],side=[];
  for(let y=1;y<h-1;y++)for(let x=2;x<w-2;x++){
   const i=y*w+x;if(!cov.mask[i]||!cov.mask[i-1]||!cov.mask[i+1])continue;
   const g=Math.abs((diff[i+1]-diff[i-1])/2),dx=Math.abs(x-jx);
   if(dx<=2)band.push(g);else if(dx>=6&&dx<=30)side.push(g);
  }
  const p99=a=>{a.sort((p,q)=>p-q);return a.length?a[Math.min(a.length-1,Math.floor(.99*a.length))]:0;};
  return {jointColumnPixels:band.length,sidePixels:side.length,joint:p99(band),sides:p99(side)};
 },grooveOffset);
}

for(const locale of ['es-ES','en-US'])for(const viewport of VIEWPORTS)
 test.describe(`${locale} ${viewport.width}x${viewport.height}`,()=>{
  test.use({locale,viewport:{width:viewport.width,height:viewport.height},deviceScaleFactor:viewport.deviceScaleFactor});

  test(`the twist phase runs on across a piece joint at the zoom limit`,async({page})=>{
   const canvas=await openPreview(page);
   await canvas.evaluate((c,plan)=>{c.threadPreview.setPlan(plan,{w:100,h:100});},JOINT_PLAN);
   await page.waitForTimeout(300);
   await zoomToLimitAt(page,canvas,1.2,0);
   const shipped=await jointReport(canvas,1);
   const control=await jointReport(canvas,0);
   const changed=await canvas.evaluate((c)=>{const tp=c.threadPreview;const a=tp.twistPair(1),b=tp.twistPair(0);let n=0;for(let i=0;i<a.on.length;i++)if(Math.abs(a.on[i]-b.on[i])>=1)n++;return n;});
   test.info().annotations.push({type:'joint',description:JSON.stringify({shipped,control,changedPixels:changed})});
   // The groove offset moves the twist phase of the piece right of the joint, so the shipped and control frames differ in many pixels.
   expect(changed,'pixels that differ between the shipped and the no-offset frame').toBeGreaterThan(500);
   expect(shipped.jointColumnPixels,'thread pixels at the joint').toBeGreaterThan(0);
   // The thread is as wide at the joint as beside it: 5 joint columns against 50 side columns.
   expect(shipped.jointColumnPixels/5,'thread pixels a column at the joint, against the sides').toBeGreaterThanOrEqual(.9*shipped.sidePixels/50);
   // One 8-bit level is the smallest step a pixel can show, so the joint may exceed the sides by less than that.
   expect(shipped.joint,'twist step at the joint, shipped').toBeLessThanOrEqual(shipped.sides+1);
   expect(control.joint,'the same stitch with no groove offset shows a break at the joint').toBeGreaterThan(shipped.sides*2);
  });
 });
