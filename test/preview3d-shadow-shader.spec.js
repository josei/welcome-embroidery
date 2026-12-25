import {test,expect} from '@playwright/test';
import {viewStep} from '../scripts/walk-helpers.mjs';

// The thread shadows have a shader of their own. Its pixels must match the thread shader's shadow branch within one level per
// channel, at the start zoom, at the pinch test's zoom and at the zoom limit, both for the shadows alone and for the whole frame.

const VIEWPORT={width:390,height:844,deviceScaleFactor:3};
const PINCH_ZOOM=3.667;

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

// The zoom eases toward each wheel step, so read it once it has stopped moving.
async function settledZoom(canvas){
 let last=NaN,same=0;
 for(let k=0;k<100&&same<3;k++){
  const z=Number(await canvas.getAttribute('data-zoom'));
  same=z===last?same+1:0;last=z;
  await canvas.page().waitForTimeout(150);
 }
 return last;
}

// Wheels in on the canvas until the zoom lands on the target (or the limit, whichever is lower), so the view is the same each run.
// A wheel step multiplies the zoom by exp(-deltaY * 0.0015), so the last step is sized to land exactly on the target.
// Chromium reports a wheel delta in device pixels, so at a device scale factor of 3 a delta of d moves the view as d / 3 does.
const WHEEL_RATE=.0015,WHEEL_STEP=150,WHEEL_PER_CSS_PX=VIEWPORT.deviceScaleFactor;
async function zoomTo(page,canvas,target){
 await page.locator('#previewReset').click();
 const box=await canvas.boundingBox();
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
 let zoom=await settledZoom(canvas);
 for(let k=0;k<150&&zoom<target-0.01;k++){
  const next=zoom*Math.exp(WHEEL_STEP*WHEEL_RATE);
  const dy=next<=target?-WHEEL_STEP:-Math.log(target/zoom)/WHEEL_RATE;
  await page.mouse.wheel(0,dy*WHEEL_PER_CSS_PX);
  zoom=await settledZoom(canvas);
 }
 return zoom;
}

async function compare(canvas){
 return canvas.evaluate(c=>{
  // Largest per-channel difference between two RGBA buffers, and how many channels differ at all.
  const diffOf=(a,b)=>{let max=0,count=0;for(let i=0;i<a.length;i++){const d=Math.abs(a[i]-b[i]);if(d>max)max=d;if(d>0)count++;}return {max,count};};
  const tp=c.threadPreview;
  const shadows=diffOf(tp.shadowAlone(true,false).pixels,tp.shadowAlone(true,true).pixels);
  const frame=diffOf(tp.framePixels(false).pixels,tp.framePixels(true).pixels);
  // A sanity check that the shadows are there to compare: the shadow pixels differ from the bare cloth.
  const bare=tp.shadowAlone(false).pixels,lit=tp.shadowAlone(true,true).pixels;
  let shaded=0;for(let i=0;i<bare.length;i++)if(bare[i]!==lit[i])shaded++;
  return {shadows,frame,shaded};
 });
}

test.describe('preview3d shadow shader',()=>{
 test.setTimeout(300000);
 test.use({locale:'en-US',viewport:{width:VIEWPORT.width,height:VIEWPORT.height},deviceScaleFactor:VIEWPORT.deviceScaleFactor});

 test('the shadow shader draws the thread shader\'s shadows and frame within one level per channel',async({page})=>{
  const canvas=await openPreview(page);
  const limit=Number(await canvas.getAttribute('data-zoom-limit'));
  const report={};
  for(const [label,target] of [['zoom1',1],['pinch',PINCH_ZOOM],['limit',limit]]){
   const zoom=await zoomTo(page,canvas,target);
   expect(Math.abs(zoom-target),`${label}: the view lands on ${target}`).toBeLessThanOrEqual(0.01);
   const d=await compare(canvas);
   report[label]={zoom:Number(zoom.toFixed(3)),...d};
   expect(d.shaded,`${label}: the shadows are drawn`).toBeGreaterThan(0);
   expect(d.shadows.max,`${label}: shadow pixels differ by more than one level`).toBeLessThanOrEqual(1);
   expect(d.frame.max,`${label}: frame pixels differ by more than one level`).toBeLessThanOrEqual(1);
  }
  test.info().annotations.push({type:'shadow-shader',description:JSON.stringify(report)});
 });
});
