import {test,expect} from '@playwright/test';
import {viewStep,stemSatinEndSpot} from '../scripts/walk-helpers.mjs';

// At the zoom limit, the weave gap nearest a satin's end reads as soft cloth, not a hard dark block. Measured on the
// cloth alone (no thread shadows): the darkest gap-sized box in a window around the stitch end.

const VIEWPORTS=[
 {width:390,height:844,deviceScaleFactor:3,gap:{w:37,h:23}},
 {width:768,height:1024,deviceScaleFactor:2,gap:{w:45,h:28}},
];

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

async function zoomToLimitOnSatin(page,canvas){
 await page.locator('#previewView button').first().click();await page.waitForTimeout(100);
 await page.locator('#previewReset').click();await page.waitForTimeout(100);
 const spot=await stemSatinEndSpot(page);expect(spot,'a Stem satin end on screen').not.toBeNull();
 await page.mouse.move(spot.x,spot.y);
 for(let k=0;k<20;k++){
  const zoom=Number(await canvas.getAttribute('data-zoom')),limit=Number(await canvas.getAttribute('data-zoom-limit'));
  if(Math.abs(zoom-limit)<0.01)break;
  await page.mouse.wheel(0,-1500);await page.waitForTimeout(100);
 }
 await expect.poll(async()=>Math.abs(Number(await canvas.getAttribute('data-zoom'))-Number(await canvas.getAttribute('data-zoom-limit')))).toBeLessThan(0.01);
 return stemSatinEndSpot(page);
}

// In the frame, find the gap-sized box nearest the stitch end that is darkest on average, then report its darkest pixel and
// the step between its mean and the mean of a 6 px ring around it.
async function gapReport(canvas,spot,gap){
 const canvasBox=await canvas.boundingBox();
 return canvas.evaluate((c,{spot,gap,canvasBox})=>{
  const f=c.threadPreview.shadowAlone(false);const {w,h,pixels}=f;const L=new Float32Array(w*h);
  for(let i=0;i<w*h;i++)L[i]=.299*pixels[i*4]+.587*pixels[i*4+1]+.114*pixels[i*4+2];
  const cx=(spot.x-canvasBox.x)*w/canvasBox.width,cy=(spot.y-canvasBox.y)*h/canvasBox.height,RR=Math.round(w/4);
  const S=gap.w,T=gap.h;const boxMean=(x,y)=>{let m=0;for(let yy=y;yy<y+T;yy++)for(let xx=x;xx<x+S;xx++)m+=L[yy*w+xx];return m/(S*T);};
  let best={m:1e9,x:0,y:0};
  for(let y=Math.max(0,Math.round(cy)-RR);y+T<=Math.min(h,Math.round(cy)+RR);y+=2)
   for(let x=Math.max(0,Math.round(cx)-RR);x+S<=Math.min(w,Math.round(cx)+RR);x+=2){const m=boxMean(x,y);if(m<best.m)best={m,x,y};}
  let min=255,ring=0,rn=0;const R=6;
  for(let y=best.y-R;y<best.y+T+R;y++)for(let x=best.x-R;x<best.x+S+R;x++){
   if(x<0||y<0||x>=w||y>=h)continue;const inside=x>=best.x&&x<best.x+S&&y>=best.y&&y<best.y+T;
   if(inside)min=Math.min(min,L[y*w+x]);else{ring+=L[y*w+x];rn++;}
  }
  return {min,step:Math.abs(best.m-ring/rn),box:[best.x,best.y,S,T],frame:[w,h]};
 },{spot,gap,canvasBox});
}

for(const viewport of VIEWPORTS)
 test.describe(`es-ES ${viewport.width}x${viewport.height}`,()=>{
  test.use({locale:'es-ES',viewport:{width:viewport.width,height:viewport.height},deviceScaleFactor:viewport.deviceScaleFactor});
  test.setTimeout(150_000);

  test('cloth shows no hard dark block at a stitch end at the zoom limit',async({page})=>{
   const canvas=await openPreview(page);
   const spot=await zoomToLimitOnSatin(page,canvas);
   expect(spot,'the satin end is still on screen').not.toBeNull();
   const r=await gapReport(canvas,spot,viewport.gap);
   expect(r.min,'darkest cloth pixel in the gap nearest the stitch end').toBeGreaterThanOrEqual(60);
   expect(r.step,'step between the gap and its surrounding cloth').toBeLessThan(40);
  });
 });
