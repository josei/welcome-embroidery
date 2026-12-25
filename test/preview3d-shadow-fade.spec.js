import {test,expect} from '@playwright/test';
import {viewStep,stemSatinEndSpot} from '../scripts/walk-helpers.mjs';

// The thread shadows fade out along each stitch's ends, so a satin's end and the joints between its pieces draw no hard-edged
// rectangle or doubled dark band. Measured on the cloth alone at the zoom limit on a satin's edge.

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

// The default view aims at the hoop's centre, so the design's centre is moved to the middle of the canvas, where the satin end
// is picked and zoomed from. The views these checks measure are then the same as before the default view moved.
async function centreDesign(page,canvas){
 for(let i=0;i<2;i++){
  const d=await canvas.evaluate(c=>{
   const r=c.getBoundingClientRect(),[cx,cy]=c.threadPreview.designCentre();
   const q=c.threadPreview.projectMm(cx,cy);
   if(!q)return null;
   return {from:{x:q.x,y:q.y},to:{x:r.left+r.width/2,y:r.top+r.height/2}};
  });
  if(!d||Math.hypot(d.from.x-d.to.x,d.from.y-d.to.y)<2)return;
  await page.keyboard.down('Shift');
  await page.mouse.move(d.from.x,d.from.y);await page.mouse.down();
  await page.mouse.move(d.to.x,d.to.y,{steps:8});await page.mouse.up();
  await page.keyboard.up('Shift');
  await page.waitForTimeout(100);
 }
}

async function zoomToLimitOnSatin(page,canvas){
 await page.locator('#previewReset').click();await page.waitForTimeout(100);
 await centreDesign(page,canvas);
 const spot=await stemSatinEndSpot(page);expect(spot,'a Stem satin end on screen').not.toBeNull();
 await page.mouse.move(spot.x,spot.y);
 for(let k=0;k<20;k++){
  const zoom=Number(await canvas.getAttribute('data-zoom')),limit=Number(await canvas.getAttribute('data-zoom-limit'));
  if(Math.abs(zoom-limit)<0.01)break;
  await page.mouse.wheel(0,-1500);await page.waitForTimeout(100);
 }
 await expect.poll(async()=>Math.abs(Number(await canvas.getAttribute('data-zoom'))-Number(await canvas.getAttribute('data-zoom-limit')))).toBeLessThan(0.01);
 // The satin end's position after zooming, where the cursor has held it.
 return stemSatinEndSpot(page);
}

// Counts pixels whose grey level jumps 24 or more from a neighbour, in each direction, around the stitch end and over the whole frame.
// The stitch-end window is a square a quarter of the canvas width on each side, centred on the end.
async function shadowReport(canvas,spot){
 const box=await canvas.boundingBox();
 const size=await canvas.evaluate(c=>({w:c.width,h:c.height}));
 const centre=spot?{x:(spot.x-box.x)*size.w/box.width,y:(spot.y-box.y)*size.h/box.height}:null;
 return canvas.evaluate((c,centre)=>{
  const read=shadows=>{const f=c.threadPreview.shadowAlone(shadows);const {w,h,pixels}=f;const L=new Float32Array(w*h);
   for(let i=0;i<w*h;i++)L[i]=.299*pixels[i*4]+.587*pixels[i*4+1]+.114*pixels[i*4+2];return {w,h,L};};
  const edges=({w,h,L})=>{let v=0,hz=0;for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;
    if(y+1<h&&Math.abs(L[i]-L[i+w])>=24)v++;if(x+1<w&&Math.abs(L[i]-L[i+1])>=24)hz++;}return {v:v/(w*h),h:hz/(w*h)};};
  const lit=read(false),shadow=read(true);
  let darker=0;for(let i=0;i<lit.L.length;i++)if(lit.L[i]-shadow.L[i]>=3)darker++;
  const ev=edges(shadow),el=edges(lit);
  const R=Math.round(c.width/4);
  const region=f=>{const x0=Math.max(0,Math.round(centre.x)-R),x1=Math.min(f.w,Math.round(centre.x)+R),y0=Math.max(0,Math.round(centre.y)-R),y1=Math.min(f.h,Math.round(centre.y)+R);
   let v=0,hz=0;for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const i=y*f.w+x;if(y+1<y1&&Math.abs(f.L[i]-f.L[i+f.w])>=24)v++;if(x+1<x1&&Math.abs(f.L[i]-f.L[i+1])>=24)hz++;}
   const n=(x1-x0)*(y1-y0);return {v:v/n,h:hz/n};};
  const rs=centre?region(shadow):null,rl=centre?region(lit):null;
  return {shadowV:ev.v,shadowH:ev.h,litV:el.v,litH:el.h,shadowShare:darker/lit.L.length,
   endShadowV:rs?rs.v:null,endShadowH:rs?rs.h:null,endLitV:rl?rl.v:null,endLitH:rl?rl.h:null};
 },centre);
}

for(const locale of ['es-ES','en-US'])for(const viewport of VIEWPORTS)
 test.describe(`${locale} ${viewport.width}x${viewport.height}`,()=>{
  test.use({locale,viewport:{width:viewport.width,height:viewport.height},deviceScaleFactor:viewport.deviceScaleFactor});

  test(`thread shadow fades out at a stitch end instead of drawing a hard edge`,async({page})=>{
   const canvas=await openPreview(page);
   const spot=await zoomToLimitOnSatin(page,canvas);
   const r=await shadowReport(canvas,spot);
   test.info().annotations.push({type:'shadow',description:JSON.stringify(r)});
   expect(r.shadowShare,'the shadow still darkens part of the cloth').toBeGreaterThan(0);
   expect(r.endShadowV-r.endLitV,'extra vertical hard edges from the shadow at the stitch end, per pixel').toBeLessThanOrEqual(0.0002);
   expect(r.endShadowH-r.endLitH,'extra horizontal hard edges from the shadow at the stitch end, per pixel').toBeLessThanOrEqual(0.0002);
   expect(r.shadowV-r.litV,'extra vertical hard edges from the shadow, whole frame, per pixel').toBeLessThanOrEqual(0.0002);
   expect(r.shadowH-r.litH,'extra horizontal hard edges from the shadow, whole frame, per pixel').toBeLessThanOrEqual(0.0002);
  });
 });
