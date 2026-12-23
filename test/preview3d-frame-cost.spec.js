import {test,expect} from '@playwright/test';
import {mkdirSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {open3d} from './open3d.js';

// Measures how long each 3D frame takes on the CPU, on two paths: the turntable spinning, and a pinch in and out. Nothing here
// fails on the numbers; they are written to out/frame-cost.json so a later change can be checked against a budget.
//
// The frame function is a closure inside the editor's bundle, so it cannot be timed by name. Instead every requestAnimationFrame
// callback is timed, and a callback counts as a 3D frame only when it issues WebGL draw calls, which only the 3D view does.
// The time is the JavaScript time of the callback; GPU work that finishes later is not in it.

test.use({hasTouch:true,viewport:{width:1600,height:1000}});
test.setTimeout(300000);

const TURN_FRAMES=120;
const TURN_MIN_FRAMES=30;
const PINCH_CYCLES=3;
const PINCH_STEPS=10;

// Runs before the editor loads: it records the time of each 3D frame into window.__frameCost.samples (milliseconds).
const instrument=()=>{
 const samples=[];
 window.__frameCost={samples};
 let drewGl=false;
 for(const proto of [window.WebGLRenderingContext?.prototype,window.WebGL2RenderingContext?.prototype]){
  if(!proto) continue;
  for(const name of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced','drawRangeElements']){
   const original=proto[name];
   if(typeof original!=='function') continue;
   proto[name]=function(...args){drewGl=true;return original.apply(this,args);};
  }
 }
 const schedule=window.requestAnimationFrame.bind(window);
 window.requestAnimationFrame=callback=>schedule(time=>{
  drewGl=false;
  const start=performance.now();
  callback(time);
  const elapsed=performance.now()-start;
  if(drewGl) samples.push(elapsed);
 });
};

// Summary of a list of frame times: the mean and the 95th percentile (nearest rank), in milliseconds.
function summarise(values){
 const sorted=[...values].sort((a,b)=>a-b);
 const mean=sorted.reduce((sum,v)=>sum+v,0)/sorted.length;
 const p95=sorted[Math.min(sorted.length-1,Math.ceil(0.95*sorted.length)-1)];
 return {frames:sorted.length,meanMs:Number(mean.toFixed(3)),p95Ms:Number(p95.toFixed(3))};
}

// The frame times recorded since the last reset, then cleared, so each path is summarised on its own.
async function takeSamples(page){
 return page.evaluate(()=>{const s=window.__frameCost.samples.splice(0);return s;});
}

async function touch(cdp,type,points){
 await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map((p,id)=>({x:p.x,y:p.y,id}))});
}

test('the 3D frame cost on the turntable and on a pinch is measured and written to out/frame-cost.json',async({page})=>{
 let cdp;
 try{cdp=await page.context().newCDPSession(page);}
 catch{test.skip(true,'touch input is sent over Chromium DevTools');}
 const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));
 test.skip(!webgl,'WebGL2 is not available in this browser');

 await page.addInitScript(instrument);
 await page.goto('/');page.on('dialog',d=>d.accept());
 await open3d(page);
 const canvas=page.locator('#preview3d');await expect(canvas).toBeVisible();
 await expect(canvas).toHaveAttribute('data-instances',/^[1-9]\d*$/);

 // Turntable: the spin runs on its own frame loop. Wait for TURN_FRAMES, or until the time limit, whichever comes first;
 // a loaded machine can be slower than the target, so the numbers cover whatever frames arrived in that time.
 await page.locator('#previewView').getByRole('button',{name:/^(Turntable|Giro)$/}).click();
 await expect(canvas).toHaveAttribute('data-view','turntable');
 await takeSamples(page);
 const deadline=Date.now()+150000;
 while(Date.now()<deadline){
  if(await page.evaluate(()=>window.__frameCost.samples.length)>=TURN_FRAMES) break;
  await page.waitForTimeout(500);
 }
 const turntable=summarise((await takeSamples(page)).slice(0,TURN_FRAMES));

 // Pinch: the fingers spread apart and come back together, a few times, centred on the canvas.
 await page.locator('#previewReset').click();
 await expect(canvas).toHaveAttribute('data-view','front');
 const box=await canvas.boundingBox();const cx=box.x+box.width/2,cy=box.y+box.height/2;
 await takeSamples(page);
 for(let cycle=0;cycle<PINCH_CYCLES;cycle++){
  const a={x:cx-30,y:cy},b={x:cx+30,y:cy};
  await touch(cdp,'touchStart',[a,b]);
  for(let i=1;i<=PINCH_STEPS;i++) await touch(cdp,'touchMove',[{x:a.x-8*i,y:cy},{x:b.x+8*i,y:cy}]);
  for(let i=PINCH_STEPS-1;i>=0;i--) await touch(cdp,'touchMove',[{x:a.x-8*i,y:cy},{x:b.x+8*i,y:cy}]);
  await touch(cdp,'touchEnd',[]);
 }
 await page.waitForTimeout(200);
 const pinch=summarise(await takeSamples(page));

 const result={
  browser:test.info().project.name,
  viewport:{width:1600,height:1000},
  turntableFrames:TURN_FRAMES,
  pinchCycles:PINCH_CYCLES,
  paths:{turntable:turntable,pinch:pinch},
 };
 const outDir=path.resolve('out');mkdirSync(outDir,{recursive:true});
 writeFileSync(path.join(outDir,'frame-cost.json'),JSON.stringify(result,null,2)+'\n');
 console.log('3D frame cost (draw callback, ms):',JSON.stringify(result.paths));

 expect(turntable.frames,'the turntable produced 3D frames').toBeGreaterThanOrEqual(TURN_MIN_FRAMES);
 expect(pinch.frames,'the pinch produced 3D frames').toBeGreaterThan(0);
});
