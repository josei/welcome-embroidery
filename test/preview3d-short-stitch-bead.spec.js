import {test,expect} from '@playwright/test';
import {open3d} from './open3d.js';
import {mkdirSync} from 'node:fs';

// A stitch shorter than the thread's width is drawn as one round bead. At the 3D zoom limit, seen straight down, the outline of
// the bead turns gently all the way round: no point on it turns more than 35 degrees over a 0.1 mm chord. The pointed lens that
// two end discs make at that length turns 70 degrees or more over the same chord, so the check fails on the lens.
// The view is set straight down first: the rest view is tilted, and a tilted disc projects to an ellipse whose outline is not a fair test.
// The outline is read from the thread's coverage mask. Needs a browser with WebGL2 and Playwright.

const VIEWPORTS=[{width:390,height:844,deviceScaleFactor:3},{width:1440,height:900,deviceScaleFactor:2}];
const MAX_CHORD_TURN_DEG=35,CHORD_MM=0.1;
// One 0.3 mm stitch, shorter than the 0.5 mm thread width. A 4 mm run beside it gives the view the same scale as the bend checks.
const BEAD_PLAN={colors:['#2f7d4f'],stitches:[{cmd:'jump',x:-2,y:-2},{cmd:'stitch',x:-1.7,y:-2},{cmd:'jump',x:0,y:0},{cmd:'stitch',x:4,y:0},{cmd:'stitch',x:4,y:4}]};
const CENTRE={x:-1.85,y:-2};
const OUT='test-results/beads';mkdirSync(OUT,{recursive:true});

async function openPreview(page){
 const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available in this browser');
 await page.goto('/');page.on('dialog',d=>d.accept());
 await open3d(page);
 const canvas=page.locator('#preview3d');await expect(canvas).toBeVisible();
 await page.waitForTimeout(1500);
 return canvas;
}

async function zoomToLimitAt(page,canvas,x,y){
 await page.locator('#previewReset').click();await page.waitForTimeout(100);
 // The rest view is tilted (about 54 degrees). A straight-down view is reached by an orbit drag: each pixel of drag down
 // lowers the tilt, and it stops at zero, so a drag well past the needed distance lands exactly on straight down.
 const box=await canvas.boundingBox();
 await page.mouse.move(box.x+box.width*0.08,box.y+box.height*0.08);await page.mouse.down();
 for(let k=0;k<40;k++){await page.mouse.move(box.x+box.width*0.08,box.y+box.height*0.08+k*6);await page.waitForTimeout(16);}
 await page.mouse.up();await page.waitForTimeout(100);
 expect(Number(await canvas.getAttribute('data-tilt')),'the camera looks straight down').toBeLessThan(0.001);
 const p=await canvas.evaluate((c,e)=>c.threadPreview.projectMm(e.x,e.y),{x,y});
 expect(p,'the bead projects on screen').not.toBeNull();
 await page.mouse.move(p.x,p.y);
 for(let k=0;k<40;k++){
  const zoom=Number(await canvas.getAttribute('data-zoom')),limit=Number(await canvas.getAttribute('data-zoom-limit'));
  if(Math.abs(zoom-limit)<0.01)break;
  await page.mouse.wheel(0,-1500);await page.waitForTimeout(100);
 }
 // The zoom eases toward the limit after the last wheel step, so the reading settles over time.
 await expect.poll(async()=>{for(let k=0;k<4;k++){await page.mouse.wheel(0,-1500);await page.waitForTimeout(150);}return Math.abs(Number(await canvas.getAttribute('data-zoom'))-Number(await canvas.getAttribute('data-zoom-limit')));},{timeout:20000}).toBeLessThan(0.01);
}

// Reads the outline of the thread blob nearest the centre (cx, cy) mm and returns the largest turn over a chord of chordMm, in degrees.
// The outline is found by a radial scan from the blob's centre: for each direction, the first pixel that is not thread is the edge.
// A bead is star-shaped about its centre, so this finds every point of it once, and the walk cannot loop as a contour trace can.
// The edge is then resampled every pixel of arc length, so the chord is the same length all round.
async function beadOutline(canvas,cx,cy,chordMm){
 return canvas.evaluate((c,a)=>{
  const {cx,cy,chordMm}=a;
  const tp=c.threadPreview;const mask=tp.coverage().mask;const w=c.width,h=c.height;
  const r=c.getBoundingClientRect(),dev=c.width/r.width;
  const P=(x,y)=>{const q=tp.projectMm(x,y);return {x:(q.x-r.left)*dev,y:(q.y-r.top)*dev};};
  const T=(x,y)=>x>=0&&y>=0&&x<w&&y<h&&mask[Math.round(y)*w+Math.round(x)]===1;
  const pxPerMm=Math.hypot(P(cx+1,cy).x-P(cx,cy).x,P(cx+1,cy).y-P(cx,cy).y);
  const C=P(cx,cy);
  if(!T(C.x,C.y))return {contour:0,maxTurnDeg:NaN,pxPerMm};
  // Edge points: march out from the centre in 0.1 degree steps, and stop at the first pixel that is not thread.
  const pts=[];const maxR=pxPerMm*2;
  for(let deg=0;deg<360;deg+=0.1){
   const th=deg*Math.PI/180,ux=Math.cos(th),uy=Math.sin(th);
   let rr=0;while(rr<maxR&&T(C.x+ux*(rr+0.25),C.y+uy*(rr+0.25)))rr+=0.25;
   if(rr>=maxR)return {contour:0,maxTurnDeg:NaN,pxPerMm};
   pts.push([C.x+ux*rr,C.y+uy*rr]);
  }
  // Resample the closed edge at one pixel of arc length.
  const seg=[];let len=0;for(let i=0;i<pts.length;i++){const a=pts[i],b=pts[(i+1)%pts.length];const d=Math.hypot(b[0]-a[0],b[1]-a[1]);seg.push(d);len+=d;}
  const M=Math.round(len);const q=[];let k=0,acc=0;
  for(let m=0;m<M;m++){const target=m*len/M;while(acc+seg[k]<target){acc+=seg[k];k=(k+1)%pts.length;}const t=seg[k]?(target-acc)/seg[k]:0;const a=pts[k],b=pts[(k+1)%pts.length];q.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}
  // A chord of chordMm spans this many resampled points (one point per pixel).
  const kc=Math.max(2,Math.round(chordMm*pxPerMm)),n=q.length;
  let maxTurn=0,counted=0;
  for(let i=0;i<n;i++){
   const p=q[i],pa=q[(i-kc+n)%n],pb=q[(i+kc)%n];
   // Points where the edge meets the canvas border are cut by the border, not by the bead, and are not measured.
   if(p[0]<=2||p[1]<=2||p[0]>=w-3||p[1]>=h-3)continue;
   const v1=[p[0]-pa[0],p[1]-pa[1]],v2=[pb[0]-p[0],pb[1]-p[1]];
   const l1=Math.hypot(...v1),l2=Math.hypot(...v2);if(!l1||!l2)continue;counted++;
   const t=Math.acos(Math.max(-1,Math.min(1,(v1[0]*v2[0]+v1[1]*v2[1])/(l1*l2))))*180/Math.PI;
   if(t>maxTurn)maxTurn=t;
  }
  return {contour:counted,maxTurnDeg:maxTurn,pxPerMm};
 },{cx,cy,chordMm});
}

for(const locale of ['es-ES','en-US'])for(const viewport of VIEWPORTS)
 test.describe(`${locale} ${viewport.width}x${viewport.height}`,()=>{
  test.use({locale,viewport:{width:viewport.width,height:viewport.height},deviceScaleFactor:viewport.deviceScaleFactor});
  test('a stitch shorter than the thread width is one round bead at the zoom limit',async({page})=>{
   const canvas=await openPreview(page);
   await canvas.evaluate((c,plan)=>{c.threadPreview.setPlan(plan,{w:100,h:100});},BEAD_PLAN);
   await page.waitForTimeout(300);
   await zoomToLimitAt(page,canvas,CENTRE.x,CENTRE.y);
   // The view eases to its place after the zoom; the outline is read once it has settled.
   await page.waitForTimeout(800);
   const rep=await beadOutline(canvas,CENTRE.x,CENTRE.y,CHORD_MM);
   await canvas.screenshot({path:`${OUT}/bead-${locale}-${viewport.width}x${viewport.height}.png`});
   test.info().annotations.push({type:'bead',description:JSON.stringify({maxTurnDeg:+rep.maxTurnDeg.toFixed(1),contour:rep.contour,pxPerMm:+rep.pxPerMm.toFixed(1)})});
   expect(rep.contour,'the bead outline is traced').toBeGreaterThan(20);
   expect(rep.maxTurnDeg,'turn over a 0.1 mm chord on the bead outline').toBeLessThanOrEqual(MAX_CHORD_TURN_DEG);
  });
 });
