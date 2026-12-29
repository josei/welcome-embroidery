import {test,expect} from '@playwright/test';
import {viewStep} from '../scripts/walk-helpers.mjs';
import {open3d} from './open3d.js';
import {BEND_CHORD_RAD} from '../src/threadPieces.js';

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

test.describe('es-ES 1440x900',()=>{
 test.setTimeout(900000);
 test.use({locale:'es-ES',viewport:{width:1440,height:900},deviceScaleFactor:2});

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

 test('the default design stays within the piece budget',async({page})=>{
  const canvas=await openPreview(page);
  const pieces=Number(await canvas.getAttribute('data-instances'));
  test.info().annotations.push({type:'pieces',description:JSON.stringify({pieces,baseline:PIECE_BASELINE,budget:PIECE_BUDGET})});
  console.log('PIECES',pieces);
  expect(pieces,'pieces on the default design').toBeLessThanOrEqual(PIECE_BUDGET);
 });
});
