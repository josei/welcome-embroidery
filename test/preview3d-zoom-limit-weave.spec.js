import {test,expect} from '@playwright/test';
import {viewStep,stemSatinEndSpot} from '../scripts/walk-helpers.mjs';

// At the 3D zoom limit, on a satin's edge, the thread shows its twist and the cloth around it shows a lit weave. The thread is
// never made see-through, and the limit itself does not move. Needs a browser with WebGL2 and Playwright.

const VIEWPORTS=[{width:390,height:844,deviceScaleFactor:3},{width:768,height:1024,deviceScaleFactor:2}];

async function openPreview(page){
 const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available in this browser');
 await page.goto('/');page.on('dialog',d=>d.accept());
 // The sample design has stitches, so the count shows the stitch total rather than the empty-design text.
 await expect(page.locator('#count')).toHaveText(/\d[\d,]*/);
 await viewStep(page,'preview');
 const canvas=page.locator('#preview3d');await expect(canvas).toBeVisible();
 await expect(canvas).toHaveAttribute('data-instances',/^[1-9]\d*$/);
 await page.waitForTimeout(1500);
 return canvas;
}

// Zooms to the limit with the pointer on the Stem's satin end the shared rule picks: the same spot the walk's zoom-limit step uses.
async function zoomToLimitOnSatin(page,canvas,label){
 // The turntable's angle moves the limit every frame, so the view is held at its first preset, Front, before the end is chosen.
 await page.locator('#previewView button').first().click();await page.waitForTimeout(100);
 await page.locator('#previewReset').click();await page.waitForTimeout(100);
 const spot=await stemSatinEndSpot(page);expect(spot,'a Stem satin end on screen').not.toBeNull();
 test.info().annotations.push({type:'aim',description:`${label} object=${spot.object} bounds=${JSON.stringify(spot.bounds)} stitch=${spot.stitch} design=${JSON.stringify(spot.design)} screen=${spot.x.toFixed(1)},${spot.y.toFixed(1)}`});
 await page.mouse.move(spot.x,spot.y);
 for(let k=0;k<20;k++){
  const zoom=Number(await canvas.getAttribute('data-zoom')),limit=Number(await canvas.getAttribute('data-zoom-limit'));
  if(Math.abs(zoom-limit)<0.01)break;
  await page.mouse.wheel(0,-1500);await page.waitForTimeout(100);
 }
 await expect.poll(async()=>Math.abs(Number(await canvas.getAttribute('data-zoom'))-Number(await canvas.getAttribute('data-zoom-limit')))).toBeLessThan(0.01);
}

// Reads the thread and fabric shares and the paired weave measure from the test read-out, and reports what the weave looks like.
async function weaveReport(canvas){
 return canvas.evaluate(c=>{
  const cov=c.threadPreview.coverage();
  const copy=document.createElement('canvas');copy.width=c.width;copy.height=c.height;const cx=copy.getContext('2d');cx.drawImage(c,0,0);
  const d=cx.getImageData(0,0,c.width,c.height).data,w=c.width,h=c.height,n=w*h;
  const L=new Float32Array(n);for(let i=0;i<n;i++)L[i]=.299*d[i*4]+.587*d[i*4+1]+.114*d[i*4+2];
  let fabricN=0,fabricSum=0,threadN=0,threadSum=0;const tv=[];
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;
   if(cov.mask[i]){tv.push(L[i]);threadSum+=L[i];threadN++;continue;}
   fabricN++;fabricSum+=L[i];}
  tv.sort((a,b)=>a-b);
  const p=q=>tv.length?tv[Math.min(tv.length-1,Math.floor(q*tv.length))]:0;
  return {
   fabricShare:fabricN/n,
   fabricBrightness:fabricN?fabricSum/fabricN:0,
   weaveShare:cov.weave,
   threadSpread:threadN&&threadSum/threadN>0?(p(.95)-p(.05))/(threadSum/threadN):0,
   zoom:Number(c.dataset.zoom),zoomLimit:Number(c.dataset.zoomLimit),
  };
 });
}

for(const locale of ['es-ES','en-US'])for(const viewport of VIEWPORTS)
 test.describe(`${locale} ${viewport.width}x${viewport.height}`,()=>{
  test.use({locale,viewport:{width:viewport.width,height:viewport.height},deviceScaleFactor:viewport.deviceScaleFactor});

  test(`at the zoom limit on a satin edge, the cloth is in view and shows a weave, and the thread twists`,async({page})=>{
   const canvas=await openPreview(page);
   await zoomToLimitOnSatin(page,canvas,`${locale} ${viewport.width}x${viewport.height}`);
   const r=await weaveReport(canvas);
   test.info().annotations.push({type:'weave',description:JSON.stringify(r)});
   expect(r.fabricShare,'fabric share of the view').toBeGreaterThanOrEqual(0.10);
   expect(r.weaveShare,'share of fabric pixels showing the weave').toBeGreaterThanOrEqual(0.95);
   expect(r.fabricBrightness,'mean fabric brightness').toBeGreaterThanOrEqual(110);
   expect(r.threadSpread,'thread brightness spread').toBeGreaterThanOrEqual(0.15);
  });
 });

