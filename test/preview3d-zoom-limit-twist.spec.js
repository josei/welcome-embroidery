import {test,expect} from '@playwright/test';
import {viewStep,stemSatinEndSpot} from '../scripts/walk-helpers.mjs';

// At the 3D zoom limit, on a satin's edge, the thread's twist shows as rounded strands with a crisp dark crease where they meet.
// The check measures how steep the twist change is: the plies-on frame less the plies-off frame, on the thread pixels.
// Needs a browser with WebGL2 and Playwright.

const VIEWPORTS=[{width:390,height:844,deviceScaleFactor:3},{width:768,height:1024,deviceScaleFactor:2}];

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

// Zooms to the limit with the pointer on the Stem's satin end the shared rule picks.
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
 return spot;
}

// Reads the twist change (the shipped frame less the same frame with the plies off) on the thread pixels, and measures how steep it is.
// The steepest light-to-dark changes are the crease where two plies meet. The 99th percentile of the change per pixel, scaled to
// a 0.01 mm step along the thread, is the steepness in levels per 0.01 mm.
async function grooveReport(canvas,e){
 return canvas.evaluate((c,e)=>{
  const cov=c.threadPreview.coverage();
  const pair=c.threadPreview.twistPair();
  const w=pair.w,h=pair.h,n=w*h;
  // The pair's frames are read bottom row first, the coverage mask top row first: the change is flipped to the mask's order.
  const diff=new Float32Array(n);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,j=(h-1-y)*w+x;diff[i]=pair.on[j]-pair.off[j];}
  const dev=c.width/c.getBoundingClientRect().width;
  const a=c.threadPreview.projectMm(e.x,e.y),bx=c.threadPreview.projectMm(e.x+.05,e.y),by=c.threadPreview.projectMm(e.x,e.y+.05);
  const pxPerMm=(Math.hypot(bx.x-a.x,bx.y-a.y)/.05*dev+Math.hypot(by.x-a.x,by.y-a.y)/.05*dev)/2;
  const grad=[];
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
   const i=y*w+x;if(!cov.mask[i]||!cov.mask[i-1]||!cov.mask[i+1]||!cov.mask[i-w]||!cov.mask[i+w])continue;
   const gx=(diff[i+1]-diff[i-1])/2,gy=(diff[i+w]-diff[i-w])/2;grad.push(Math.hypot(gx,gy));
  }
  grad.sort((p,q)=>p-q);
  const p99=grad.length?grad[Math.min(grad.length-1,Math.floor(.99*grad.length))]:0;
  return {pixels:grad.length,p99PerPx:p99,pxPerMm,steepnessPer001mm:p99*pxPerMm*.01};
 },e);
}

for(const locale of ['es-ES','en-US'])for(const viewport of VIEWPORTS)
 test.describe(`${locale} ${viewport.width}x${viewport.height}`,()=>{
  test.use({locale,viewport:{width:viewport.width,height:viewport.height},deviceScaleFactor:viewport.deviceScaleFactor});

  test(`at the zoom limit, the twist change has crisp creases where the plies meet`,async({page})=>{
   const canvas=await openPreview(page);
   const spot=await zoomToLimitOnSatin(page,canvas);
   const r=await grooveReport(canvas,spot.design);
   test.info().annotations.push({type:'groove',description:JSON.stringify({where:`${locale} ${viewport.width}x${viewport.height}`,...r})});
   const shot=test.info().outputPath(`zoom-limit-twist-${locale}-${viewport.width}x${viewport.height}.png`);
   await canvas.screenshot({path:shot});
   await test.info().attach('zoom-limit-twist',{path:shot,contentType:'image/png'});
   expect(r.pixels,'thread pixels in the frame').toBeGreaterThan(0);
   expect(r.steepnessPer001mm,'99th percentile of the twist change per 0.01 mm, levels').toBeGreaterThanOrEqual(30);
  });
 });
