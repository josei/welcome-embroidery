import {test,expect} from '@playwright/test';
import {viewStep} from '../scripts/walk-helpers.mjs';
import {open3d} from './open3d.js';
import {BEND_CHORD_RAD, THREAD_MM} from '../src/threadPieces.js';
import {planThreadPieces} from '../src/threadBuffers.js';
import {mkdirSync} from 'node:fs';

// A running bend is drawn as an arc of chords. Each chord used to restart the thread's twist and its fibre pattern, which
// showed as a sawtooth at every chord joint. The twist now carries on along the thread, so at the zoom limit the luminance
// across the thread's centre line barely steps at a chord joint or where a leg meets its arc. This file also checks the piece
// count on the default design, so the arcs stay within the budget.
// Needs a browser with WebGL2 and Playwright; it is not part of the node test run.

const BEND_PLAN={colors:['#2f7d4f'],stitches:[{cmd:'jump',x:0,y:0},{cmd:'stitch',x:4,y:0},{cmd:'stitch',x:4,y:4},{cmd:'stitch',x:8,y:4}]};
// The baseline piece count of the default design before the bends were rounded (commit 29dac08f).
const PIECE_BASELINE = 3357;
const PIECE_BUDGET = Math.floor(PIECE_BASELINE * 1.5);
// A joint's step may be at most this share of the thread's rest luminance.
const STEP_SHARE = 0.10;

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
 // Drag 200 px straight down from the canvas's top-left corner, which is empty space, to clear the tilt: the camera then looks
 // straight down at the design, so the luminance is read in true projection.
 const box=await canvas.boundingBox();
 await page.mouse.move(box.x+4,box.y+4);await page.mouse.down();await page.mouse.move(box.x+4,box.y+204,{steps:4});await page.mouse.up();
 await page.waitForTimeout(100);
 await expect(canvas,'camera looks straight down').toHaveAttribute('data-tilt','0.000');
 const p=await canvas.evaluate((c,e)=>c.threadPreview.projectMm(e.x,e.y),{x,y});
 expect(p,'the point projects on screen').not.toBeNull();
 await page.mouse.move(p.x,p.y);
 for(let k=0;k<20;k++){
  const zoom=Number(await canvas.getAttribute('data-zoom')),limit=Number(await canvas.getAttribute('data-zoom-limit'));
  if(Math.abs(zoom-limit)<0.01)break;
  await page.mouse.wheel(0,-1500);await page.waitForTimeout(100);
 }
 await expect.poll(async()=>Math.abs(Number(await canvas.getAttribute('data-zoom'))-Number(await canvas.getAttribute('data-zoom-limit')))).toBeLessThan(0.01);
}

// Frames a design point at the centre of the view at the zoom limit: zooms there, then pans it to the middle of the canvas with a
// Shift-drag, which keeps the point under the pointer.
async function centreAtZoomLimit(page,canvas,x,y){
 await zoomToLimitAt(page,canvas,x,y);
 const box=await canvas.boundingBox();
 const p=await canvas.evaluate((c,e)=>c.threadPreview.projectMm(e.x,e.y),{x,y});
 const cx=box.x+box.width/2,cy=box.y+box.height/2;
 await page.keyboard.down('Shift');
 await page.mouse.move(p.x,p.y);await page.mouse.down();await page.mouse.move(cx,cy,{steps:8});await page.mouse.up();
 await page.keyboard.up('Shift');
 await page.waitForTimeout(200);
}

// The bend at (4, 0) mm joins a leg along +x, ending at (3, 0), to a leg along +y, starting at (4, 1). Its arc has radius 1 mm
// about (3, 1) and turns through 90 degrees. The chord count comes from the editor's own chord angle, so the probe reads the joints the editor draws.
const BEND={cx:3,cy:1,r:1,a0:-Math.PI/2,phi:Math.PI/2,chords:Math.ceil((Math.PI/2)/BEND_CHORD_RAD)};

// Luminance samples at the thread's centre line, reading the frame in the editor's own pixels. Each point gives the mean over a
// short run across the thread at that point, counting only pixels the thread covers. Returns null where the thread is not drawn.
async function sampleLuminance(canvas,points){
 return canvas.evaluate((c,pts)=>{
  const tp=c.threadPreview;const f=tp.framePixels();const cov=tp.coverage();
  const w=f.w,h=f.h;const r=c.getBoundingClientRect(),dev=c.width/r.width;
  // The frame's rows are bottom first; the coverage mask's rows are top first.
  const lum=(x,y)=>{const i=(h-1-y)*w+x;return .299*f.pixels[i*4]+.587*f.pixels[i*4+1]+.114*f.pixels[i*4+2];};
  const inside=(x,y)=>x>=0&&y>=0&&x<w&&y<h&&cov.mask[y*w+x]===1;
  return pts.map(({x,y,nx,ny,span})=>{
   const vals=[];
   for(let s=-span;s<=span+1e-9;s+=span/4){
    const q=tp.projectMm(x+nx*s,y+ny*s);
    const px=Math.round((q.x-r.left)*dev),py=Math.round((q.y-r.top)*dev);
    if(inside(px,py))vals.push(lum(px,py));
   }
   if(vals.length<3)return null;
   return vals.reduce((a,b)=>a+b,0)/vals.length;
  });
 },points);
}

// Gap between the two sides of a joint: each side's samples (index 0..8, the joint at index 4) are fitted with a parabola and
// extrapolated to the joint. Samples are indexed by their step, so the fit works in whole steps. Returns null if a side has too
// few samples on screen.
function jointStep(vals){
 const fit=(ks)=>{const pts=ks.filter(k=>vals[k+4]!==null).map(k=>[k,vals[k+4]]);if(pts.length<3)return null;
  // Least squares for a + b t + c t^2, solved by Cramer's rule on the 3x3 normal equations.
  const S=(f)=>pts.reduce((acc,[t,v])=>acc+f(t,v),0);
  const M=[[S(()=>1),S((t)=>t),S((t)=>t*t)],[S((t)=>t),S((t)=>t*t),S((t)=>t*t*t)],[S((t)=>t*t),S((t)=>t*t*t),S((t)=>t*t*t*t)]];
  const R=[S((t,v)=>v),S((t,v)=>t*v),S((t,v)=>t*t*v)];
  const det=(m)=>m[0][0]*(m[1][1]*m[2][2]-m[1][2]*m[2][1])-m[0][1]*(m[1][0]*m[2][2]-m[1][2]*m[2][0])+m[0][2]*(m[1][0]*m[2][1]-m[1][1]*m[2][0]);
  const D=det(M);if(Math.abs(D)<1e-9)return null;
  const col=(i)=>M.map((row,r)=>row.map((x,c)=>c===i?R[r]:x));
  return det(col(0))/D;};
 const L=fit([-4,-3,-2,-1]),Rt=fit([1,2,3,4]);
 if(L===null||Rt===null)return null;
 return Math.abs(Rt-L);
}

// The probe runs at the desktop size and at the two tablet and phone sizes the walks use, in es-ES. Each run saves a screenshot of
// the bend at its middle joint, so the rise through the bend can be looked at by eye.
const SHOT_DIR=process.env.BEND_SHOT_DIR||'out/bend-continuity';
for(const viewport of [{width:1440,height:900},{width:390,height:844},{width:768,height:1024}])
test.describe(`es-ES ${viewport.width}x${viewport.height}`,()=>{
 test.setTimeout(900000);
 test.use({locale:'es-ES',viewport:{width:viewport.width,height:viewport.height},deviceScaleFactor:2,hasTouch:viewport.width<1000});

 test('the twist carries on through a bend at the zoom limit',async({page})=>{
  const canvas=await openPreview(page);
  await canvas.evaluate((c,plan)=>{c.threadPreview.setPlan(plan,{w:100,h:100});},BEND_PLAN);
  await page.waitForTimeout(300);
  await page.waitForTimeout(300);

  // Points along the thread's centre line: each joint and the midpoint of each chord, from the leg into the arc and back out.
  const {cx,cy,r,a0,phi,chords}=BEND;
  const at=(a)=>({x:cx+r*Math.cos(a),y:cy+r*Math.sin(a)});
  const joints=[{x:3,y:0,nx:0,ny:1,dx:1,dy:0,kind:'leg-arc'}];
  for(let m=1;m<chords;m++){const a=a0+phi*m/chords;const p=at(a);joints.push({...p,nx:Math.cos(a),ny:Math.sin(a),dx:-Math.sin(a),dy:Math.cos(a),kind:'chord'});}
  joints.push({x:4,y:1,nx:1,ny:0,dx:0,dy:1,kind:'leg-arc'});

  // A screenshot of the bend's middle chord at the zoom limit, for the report.
  await zoomToLimitAt(page,canvas,3.707,0.293);await page.waitForTimeout(800);
  mkdirSync(SHOT_DIR,{recursive:true});
  await canvas.screenshot({path:`${SHOT_DIR}/bend-${viewport.width}x${viewport.height}.png`});

  // Rest luminance: the straight leg along +x, read at the zoom limit from a view centred on it, 1.5 mm from the corner.
  await zoomToLimitAt(page,canvas,1.5,0);await page.waitForTimeout(800);
  const restPts=[];for(let x=1.2;x<=1.8;x+=0.1)restPts.push({x,y:0,nx:0,ny:1,span:0.2});
  const rest=(await sampleLuminance(canvas,restPts)).filter(v=>v!==null);
  expect(rest.length,'the straight leg is on screen and covered by the thread').toBeGreaterThan(5);
  rest.sort((p,q)=>p-q);const restLum=rest[Math.floor(rest.length/2)];

  // Step across each joint. The luminance is sampled at eight points along the thread's tangent, four either side of the joint
  // and two pixels apart. Each side is fitted with a parabola and extrapolated to the joint, so the thread's own twist, which
  // runs on smoothly, does not count as a step. A step is the gap between the two extrapolations.
  const SPAN=0.2;
  const stepOf=async(j)=>{
   await zoomToLimitAt(page,canvas,j.x,j.y);await page.waitForTimeout(800);
   const px=await canvas.evaluate((c,e)=>{const q0=c.threadPreview.projectMm(e.x,e.y),q1=c.threadPreview.projectMm(e.x+1,e.y);return Math.hypot(q1.x-q0.x,q1.y-q0.y)*c.width/c.getBoundingClientRect().width;},{x:j.x,y:j.y});
   const h=2/px;
   const pts=[];for(let k=-4;k<=4;k++)pts.push({x:j.x+j.dx*h*k,y:j.y+j.dy*h*k,nx:j.nx,ny:j.ny,span:SPAN});
   const step=jointStep(await sampleLuminance(canvas,pts));
   return {kind:j.kind,at:[+j.x.toFixed(3),+j.y.toFixed(3)],step:step===null?null:step/restLum,hMm:h};
  };
  const steps=[];
  for(const j of joints)steps.push(await stepOf(j));
  // Controls: the middle of four chords, where the thread is smooth, so the same measure shows what a step looks like with no joint.
  const controls=[];
  for(const m of [2,8,12,15]){const a=a0+phi*(m+0.5)/chords,p=at(a);controls.push(await stepOf({...p,nx:Math.cos(a),ny:Math.sin(a),dx:-Math.sin(a),dy:Math.cos(a),kind:'control'}));}
  const measured=steps.filter(s=>s.step!==null);console.log('STEPS',JSON.stringify({restLum,steps:steps.map(s=>[s.kind,s.at[0],s.at[1],s.step===null?null:+s.step.toFixed(3),+s.hMm.toFixed(4)]),controls:controls.map(s=>s.step===null?null:+s.step.toFixed(3))}));
  test.info().annotations.push({type:'joint-steps',description:JSON.stringify({restLum:+restLum.toFixed(1),joints:measured.length,worst:measured.reduce((m,s)=>s.step>m.step?s:m,{step:0}),steps:steps.map(s=>[s.kind,s.at,s.step===null?null:+s.step.toFixed(4)])})});
  expect(measured.length,'every joint is on screen and covered by the thread').toBe(joints.length);
  for(const s of measured)expect(s.step,`luminance step at ${s.kind} ${s.at}`).toBeLessThanOrEqual(STEP_SHARE);
 });

 test('a second thread crossing a bend keeps the bend\'s luminance continuous at the crossing',async({page})=>{
  // A straight thread in the second colour is sewn first, down x = 3.707 mm. The bend is sewn after it and crosses over it at
  // 45 degrees on the arc, so the bend's own pieces stack on the straight thread and carry a rise there (see stackRises).
  // The probe reads the bend's thread at that point with the same joint method.
  const CROSS_PLAN={colors:['#b03a2e','#2f7d4f'],stitches:[{cmd:'jump',x:3.707,y:-1},{cmd:'stitch',x:3.707,y:3},{cmd:'color',x:3.707,y:3,thread:'#2f7d4f'},{cmd:'jump',x:0,y:0},{cmd:'stitch',x:4,y:0},{cmd:'stitch',x:4,y:4},{cmd:'stitch',x:8,y:4}]};
  const canvas=await openPreview(page);
  await canvas.evaluate((c,plan)=>{c.threadPreview.setPlan(plan,{w:100,h:100});},CROSS_PLAN);
  await page.waitForTimeout(600);

  // The crossing point on the arc at 45 degrees, with the arc's tangent and normal there.
  const a=-Math.PI/4,j={x:3+Math.cos(a),y:1+Math.sin(a),nx:Math.cos(a),ny:Math.sin(a),dx:-Math.sin(a),dy:Math.cos(a)};
  // The bend must rise over the straight thread at the crossing. The rise is read from the planned pieces the preview draws: the
  // piece nearest the crossing is the bend's, and its rise is the mean of its two halves' rise (see stackRises).
  const planned=planThreadPieces(CROSS_PLAN);
  const riseNear=(x,y)=>{let best=null;for(let p=0;p<planned.pieceWidths.length;p++){const o=8*p;const ax=planned.segs[o],ay=planned.segs[o+1],bx=planned.segs[o+2],by=planned.segs[o+3];
    const ex=bx-ax,ey=by-ay,l2=ex*ex+ey*ey||1e-12;const t=Math.max(0,Math.min(1,((x-ax)*ex+(y-ay)*ey)/l2));const d=Math.hypot(ax+ex*t-x,ay+ey*t-y);
    if(best===null||d<best.d)best={d,rise:(planned.pieceRests[2*p]+planned.pieceRests[2*p+1])/2,piece:p};}return best;};
  const bendAtCrossing=riseNear(j.x,j.y),threadAway=riseNear(3.707,2);
  test.info().annotations.push({type:'crossing-rise',description:JSON.stringify({bendRise:bendAtCrossing.rise,threadRise:threadAway.rise})});
  expect(bendAtCrossing.d,'the bend is planned at the crossing').toBeLessThan(0.01);
  expect(threadAway.d,'the straight thread is planned 2 mm down the line').toBeLessThan(0.01);
  expect(bendAtCrossing.rise,'the bend rises over the straight thread at the crossing').toBeGreaterThan(0.05);
  expect(threadAway.rise,'the straight thread carries no rise where no bend crosses it').toBeLessThan(0.01);
  await zoomToLimitAt(page,canvas,1.5,0);await page.waitForTimeout(800);
  const restPts=[];for(let x=1.2;x<=1.8;x+=0.1)restPts.push({x,y:0,nx:0,ny:1,span:0.2});
  const rest=(await sampleLuminance(canvas,restPts)).filter(v=>v!==null);
  expect(rest.length,'the straight leg is on screen and covered by the thread').toBeGreaterThan(5);
  rest.sort((p,q)=>p-q);const restLum=rest[Math.floor(rest.length/2)];

  await zoomToLimitAt(page,canvas,j.x,j.y);await page.waitForTimeout(800);
  mkdirSync(SHOT_DIR,{recursive:true});
  await canvas.screenshot({path:`${SHOT_DIR}/crossing-${viewport.width}x${viewport.height}.png`});
  // The same point seen at a tilt, for the report: a drag up from empty space at the canvas's top-left corner tilts the camera
  // about the design, and the crossing stays on screen at the zoom limit.
  const box=await canvas.boundingBox();
  await page.mouse.move(box.x+4,box.y+204);await page.mouse.down();await page.mouse.move(box.x+4,box.y+124,{steps:4});await page.mouse.up();
  await page.waitForTimeout(800);
  await canvas.screenshot({path:`${SHOT_DIR}/crossing-tilted-${viewport.width}x${viewport.height}.png`});
  await zoomToLimitAt(page,canvas,j.x,j.y);await page.waitForTimeout(800);
  const px=await canvas.evaluate((c,e)=>{const q0=c.threadPreview.projectMm(e.x,e.y),q1=c.threadPreview.projectMm(e.x+1,e.y);return Math.hypot(q1.x-q0.x,q1.y-q0.y)*c.width/c.getBoundingClientRect().width;},{x:j.x,y:j.y});
  const h=2/px;
  const pts=[];for(let k=-4;k<=4;k++)pts.push({x:j.x+j.dx*h*k,y:j.y+j.dy*h*k,nx:j.nx,ny:j.ny,span:0.2});
  const step=jointStep(await sampleLuminance(canvas,pts));
  console.log('CROSSING',JSON.stringify({restLum,step:step===null?null:step/restLum}));
  test.info().annotations.push({type:'crossing-step',description:JSON.stringify({restLum:+restLum.toFixed(1),step:step===null?null:+(step/restLum).toFixed(4)})});
  expect(step,'the crossing is on screen and covered by the bend').not.toBeNull();
  expect(step/restLum,'luminance step at the crossing').toBeLessThanOrEqual(STEP_SHARE);
 });

  // Disabled: it checks the bend's outer edge through the crossing, and its largest neighbour step must stay within the limit.
  // It reads the same value for a build with and without the crossing ramp, so it cannot yet tell the two apart and cannot gate a change.
 test.fixme('the crossing\'s luminance changes by less than the limit between neighbouring 0.05 mm samples',async({page})=>{
  // The bend's outer edge is sampled along its arc through the crossing, every 0.05 mm of centre-line length, so a ramp too
  // short to show in the crossing's average still shows as a step between neighbours. Only pixels in the bend's own colour
  // count, so the straight thread under it does not register as a change. The metric is the largest change between any two
  // neighbouring samples, as a share of the straight thread's rest luminance.
  const STEP_RAD=0.05,REACH_RAD=0.6,EDGE_MM=THREAD_MM/2*0.6;
  const CROSS_PLAN={colors:['#b03a2e','#2f7d4f'],stitches:[{cmd:'jump',x:3.707,y:-1},{cmd:'stitch',x:3.707,y:3},{cmd:'color',x:3.707,y:3,thread:'#2f7d4f'},{cmd:'jump',x:0,y:0},{cmd:'stitch',x:4,y:0},{cmd:'stitch',x:4,y:4},{cmd:'stitch',x:8,y:4}]};
  const canvas=await openPreview(page);
  await canvas.evaluate((c,plan)=>{c.threadPreview.setPlan(plan,{w:100,h:100});},CROSS_PLAN);
  await page.waitForTimeout(600);
  const a=-Math.PI/4;

  await zoomToLimitAt(page,canvas,1.5,0);await page.waitForTimeout(800);
  const restPts=[];for(let x=1.2;x<=1.8;x+=0.1)restPts.push({x,y:0,nx:0,ny:1,span:0.2});
  const rest=(await sampleLuminance(canvas,restPts)).filter(v=>v!==null);
  expect(rest.length,'the straight leg is on screen and covered by the thread').toBeGreaterThan(5);
  rest.sort((p,q)=>p-q);const restLum=rest[Math.floor(rest.length/2)];

  // The arc's centre and radius are the bend's (see BEND); the outer edge is EDGE_MM beyond the centre line.
  await centreAtZoomLimit(page,canvas,3+Math.cos(a),1+Math.sin(a));await page.waitForTimeout(800);
  const samples=[];
  for(let s=-REACH_RAD;s<=REACH_RAD+1e-9;s+=STEP_RAD){
   const t=a+s,R=BEND.r+EDGE_MM;
   samples.push({x:BEND.cx+R*Math.cos(t),y:BEND.cy+R*Math.sin(t),nx:Math.cos(t),ny:Math.sin(t),s,span:THREAD_MM/2*0.8});
  }
  const vals=await canvas.evaluate((c,pts)=>{
   const tp=c.threadPreview;const f=tp.framePixels();const cov=tp.coverage();
   const w=f.w,h=f.h;const r=c.getBoundingClientRect(),dev=c.width/r.width;
   // Only the bend's own colour counts: its green is stronger than its red, and the straight thread under it is red.
   const bend=(x,y)=>{const i=((h-1-y)*w+x)*4;return f.pixels[i+1]>f.pixels[i]+20?.299*f.pixels[i]+.587*f.pixels[i+1]+.114*f.pixels[i+2]:null;};
   const inside=(x,y)=>x>=0&&y>=0&&x<w&&y<h&&cov.mask[y*w+x]===1;
   return pts.map(({x,y,nx,ny,span})=>{
    const got=[];
    for(let k=-4;k<=4;k++){const sp=span*k/4;const q=tp.projectMm(x+nx*sp,y+ny*sp);const px=Math.round((q.x-r.left)*dev),py=Math.round((q.y-r.top)*dev);
     if(inside(px,py)){const L=bend(px,py);if(L!==null)got.push(L);}}
    if(got.length<3)return null;
    return got.reduce((p,q)=>p+q,0)/got.length;
   });
  },samples);
  let worst=0,worstAt=null,covered=0;
  for(let k=0;k<vals.length;k++)if(vals[k]!==null)covered++;
  for(let k=1;k<vals.length;k++){
   if(vals[k]===null||vals[k-1]===null)continue;
   const d=Math.abs(vals[k]-vals[k-1])/restLum;
   if(d>worst){worst=d;worstAt=[+samples[k-1].s.toFixed(2),+samples[k].s.toFixed(2)];}
  }
  console.log('EDGE',JSON.stringify({restLum,covered,of:vals.length,worst,worstAt}));
  test.info().annotations.push({type:'crossing-edge-step',description:JSON.stringify({restLum:+restLum.toFixed(1),covered,of:vals.length,worst:+worst.toFixed(4),worstAt})});
  expect(covered,'the bend edge is on screen across the crossing').toBeGreaterThanOrEqual(Math.floor(vals.length*0.9));
  expect(worst,'largest luminance change between neighbouring 0.05 mm samples').toBeLessThanOrEqual(STEP_SHARE);
 });

 test('the default design stays within the piece budget',async({page})=>{
  const canvas=await openPreview(page);
  const pieces=Number(await canvas.getAttribute('data-instances'));
  test.info().annotations.push({type:'pieces',description:JSON.stringify({pieces,baseline:PIECE_BASELINE,budget:PIECE_BUDGET})});
  console.log('PIECES',pieces);
  expect(pieces,'pieces on the default design').toBeLessThanOrEqual(PIECE_BUDGET);
 });
});
