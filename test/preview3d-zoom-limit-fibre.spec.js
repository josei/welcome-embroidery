import {test,expect} from '@playwright/test';
import {viewStep,stemSatinEndSpot} from '../scripts/walk-helpers.mjs';

// At the 3D zoom limit, a satin stitch's thread shows twist and fibre across its width: the luminance varies from one edge of the
// thread to the other. The check takes the thread pixels around a satin end at the zoom limit and measures the spread of their luminance.
// The same end must read as a rounded tip: the thread is narrow just inside the end, not already at full width.
// Needs a browser with WebGL2 and Playwright.

const VIEWPORTS=[{width:390,height:844,deviceScaleFactor:3},{width:768,height:1024,deviceScaleFactor:2}];
const MIN_STD=6;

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
 return spot;
}

// At the zoom limit the view has moved, so a satin end picked before zooming may no longer project onto the thread. This picks, from the
// stem's satin ends, the one whose projected point is itself on thread and has the most thread pixels in a box around it.
async function satinEndOnThread(canvas){
 return canvas.evaluate((c)=>{
  const api=c.threadPreview,cov=api.coverage();
  const {objects,ends}=api.objectEnds();
  const obj=objects.find(o=>o.id==='stem');
  if(!obj||!cov)return null;
  const w=c.width,h=c.height;
  const r=c.getBoundingClientRect(),dev=c.width/r.width;
  const box=Math.round(60*dev);
  let best=null;
  for(const e of ends){
   if(e.object!=='stem'||!e.satin)continue;
   const p=api.projectMm(e.x,e.y);
   if(!p||p.x<r.left||p.x>r.right||p.y<r.top||p.y>r.bottom)continue;
   const px=(p.x-r.left)*dev,py=(p.y-r.top)*dev;
   let n=0;
   for(let gy=Math.max(0,Math.round(py-box));gy<Math.min(h,Math.round(py+box));gy++)
    for(let x=Math.max(0,Math.round(px-box));x<Math.min(w,Math.round(px+box));x++)
     if(cov.mask[gy*w+x])n++;
   if(!best||n>best.n)best={x:e.x,y:e.y,n,stitch:e.stitch,ux:e.ux,uy:e.uy};
  }
  return best&&best.n>0?{x:best.x,y:best.y,pixels:best.n,stitch:best.stitch,ux:best.ux,uy:best.uy}:null;
 });
}

// The spread (standard deviation) of luminance over the thread pixels in a box around the satin end's screen point.
// The thread mask is read top row first; the luminance frame from twistPair() is read bottom row first, so its rows are flipped.
async function luminanceSpread(canvas,e){
 return canvas.evaluate((c,e)=>{
  const cov=c.threadPreview.coverage();
  const pair=c.threadPreview.twistPair();
  const w=pair.w,h=pair.h;
  const r=c.getBoundingClientRect(),dev=c.width/r.width;
  const a=c.threadPreview.projectMm(e.x,e.y);
  const px=(a.x-r.left)*dev,py=(a.y-r.top)*dev;
  const box=Math.round(60*dev);
  let n=0,sum=0,sq=0;
  for(let gy=Math.max(0,Math.round(py-box));gy<Math.min(h,Math.round(py+box));gy++){
   for(let x=Math.max(0,Math.round(px-box));x<Math.min(w,Math.round(px+box));x++){
    if(!cov.mask[gy*w+x])continue;
    const v=pair.on[(h-1-gy)*w+x];n++;sum+=v;sq+=v*v;
   }
  }
  const mean=n?sum/n:0;
  return {pixels:n,std:n?Math.sqrt(Math.max(0,sq/n-mean*mean)):0};
 },e);
}

// The width of the thread across a satin stitch's end, read from the thread mask at each depth inward from the end. Each depth is
// the run of thread pixels through the stitch's centreline, measured across the stitch, in screen pixels.
// The mask is read top row first (index row*width+column, as coverage() stores it). Later stitches are hidden while the mask is taken,
// so a satin leg laid over the tip does not hide it, and the full plan is shown again before returning. The direction is the end's own
// outward direction from its stitch, not the direction of the nearest end sample.
async function endWidthProfile(canvas,e){
 return canvas.evaluate((c,e)=>{
  const api=c.threadPreview;
  api.setLimit(e.stitch+1);
  let cov=null;
  try{cov=api.coverage();}finally{api.setLimit(null);}
  if(!cov)return null;
  const w=c.width,h=c.height;
  const r=c.getBoundingClientRect(),dev=c.width/r.width;
  const toPx=p=>[(p.x-r.left)*dev,(p.y-r.top)*dev];
  const A=toPx(api.projectMm(e.x,e.y)),B=toPx(api.projectMm(e.x+e.ux,e.y+e.uy));
  const ol=Math.hypot(B[0]-A[0],B[1]-A[1])||1;
  const ou=[(B[0]-A[0])/ol,(B[1]-A[1])/ol],pv=[-ou[1],ou[0]];
  const inside=(x,y)=>{const ix=Math.round(x),iy=Math.round(y);return ix>=0&&iy>=0&&ix<w&&iy<h&&cov.mask[iy*w+ix]===1;};
  const reach=60*dev;
  // The tip is the thread pixel furthest along the stitch's outward direction, near the needle point.
  let tip=null;
  for(let y=Math.max(0,Math.round(A[1]-reach));y<Math.min(h,Math.round(A[1]+reach));y++)
   for(let x=Math.max(0,Math.round(A[0]-reach));x<Math.min(w,Math.round(A[0]+reach));x++){
    if(!inside(x,y))continue;const t=(x-A[0])*ou[0]+(y-A[1])*ou[1];
    if(!tip||t>tip.t)tip={t,x,y};
   }
  if(!tip)return [];
  const profile=[];
  for(let d=0;d<=reach;d+=0.5){
   const cx=tip.x-ou[0]*d,cy=tip.y-ou[1]*d;
   let width=0;
   if(inside(cx,cy)){
    let k=0;while(k<reach&&inside(cx+pv[0]*(k+1),cy+pv[1]*(k+1)))k++;
    let j=0;while(j<reach&&inside(cx-pv[0]*(j+1),cy-pv[1]*(j+1)))j++;
    width=k+j+1;
   }
   profile.push({d,width});
  }
  return profile;
 },e);
}

for(const locale of ['es-ES','en-US'])for(const viewport of VIEWPORTS)
 test.describe(`${locale} ${viewport.width}x${viewport.height}`,()=>{
  test.use({locale,viewport:{width:viewport.width,height:viewport.height},deviceScaleFactor:viewport.deviceScaleFactor});

  test(`at the zoom limit, a satin stitch's luminance varies across its width`,async({page})=>{
   const canvas=await openPreview(page);
   await zoomToLimitOnSatin(page,canvas);
   const end=await satinEndOnThread(canvas);expect(end,'a satin end whose projection lands on thread at the zoom limit').not.toBeNull();
   const r=await luminanceSpread(canvas,end);
   test.info().annotations.push({type:'luminance',description:JSON.stringify({where:`${locale} ${viewport.width}x${viewport.height}`,...r})});
   expect(r.pixels,'thread pixels around the satin end').toBeGreaterThan(0);
   expect(r.std,'luminance standard deviation across the stitch, levels').toBeGreaterThanOrEqual(MIN_STD);
  });

  test(`at the zoom limit, a satin stitch's end is rounded, not a flat cut`,async({page})=>{
   const canvas=await openPreview(page);
   await zoomToLimitOnSatin(page,canvas);
   const end=await satinEndOnThread(canvas);expect(end,'a satin end whose projection lands on thread at the zoom limit').not.toBeNull();
   const profile=await endWidthProfile(canvas,end);
   expect(profile,'the thread profile across the satin end').not.toBeNull();
   const wmax=Math.max(...profile.map(p=>p.width));
   expect(wmax,'thread width across the stitch, px').toBeGreaterThan(0);
   // A rounded tip is narrow just inside the end; a flat cut is already at full width there.
   const tip=profile.find(p=>p.d>=0.1*wmax);
   test.info().annotations.push({type:'end-profile',description:JSON.stringify({where:`${locale} ${viewport.width}x${viewport.height}`,tipRatio:tip.width/wmax,profile:profile.filter((_,i)=>i%4===0)})});
   expect(tip.width,'thread width near the tip, relative to full width').toBeLessThan(0.75*wmax);
  });
 });
