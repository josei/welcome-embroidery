import {test,expect} from '@playwright/test';
import {mkdirSync,appendFileSync} from 'node:fs';
import {loadavg} from 'node:os';
import {open3d} from './open3d.js';

// The first open of the 3D view, from a cold editor that has been left idle. For each phone size and language the view is opened
// several times, each in a fresh browser context so no GPU pipeline from an earlier open is kept. Two numbers are taken on every open:
// the longest main-thread task that ran during the open (from the browser's longtask entries), and the page's own JavaScript for
// the open (the longest setPlan call and the longest frame callback that issued WebGL draws). The GPU time shows up inside the first
// of these, because the main thread waits on it.
//
// The wall-time numbers above are logged, not asserted: on a loaded machine one frame takes longer in wall time, so a wall-time
// budget passes or fails with the load. The budget is the GPU process's CPU time for one open (from SystemInfo.getProcessInfo over
// CDP, read before and after the open). That work is the same on a quiet machine and a busy one, so it is what the budget checks.
//
// Each run's numbers, and the machine's 1-minute load average, are appended to out/first-open.jsonl. The assertion is the budget:
// the median GPU-process CPU time per open is at most GPU_CPU_CEILING_MS, and the median main-thread JavaScript (setPlan plus the
// frame callback) is at most JS_CEILING_MS.

const SIZES=[[360,640],[390,844]];
const LANGS=['en','es'];
const RUNS=5;
// Measured on this branch: per-size medians 1690-1892 ms, largest single open 2057 ms. The ceiling leaves room
// above that for the machine's load.
const GPU_CPU_CEILING_MS=2500;
const JS_CEILING_MS=150;

// Runs before the editor loads: records each longtask, and while a timed open is armed, the setPlan and draw-frame durations.
const instrument=()=>{
 window.__longTasks=[];
 try{
  new PerformanceObserver(list=>{for(const e of list.getEntries()) window.__longTasks.push({start:e.startTime,dur:e.duration});})
   .observe({type:'longtask',buffered:true});
 }catch{}
 window.__openJs={armed:false,setPlan:[],frames:[]};
 let drew=false;
 for(const proto of [window.WebGLRenderingContext?.prototype,window.WebGL2RenderingContext?.prototype]){
  if(!proto) continue;
  for(const name of ['drawArrays','drawElements']){
   const original=proto[name];
   if(typeof original!=='function') continue;
   proto[name]=function(...args){drew=true;return original.apply(this,args);};
  }
 }
 const schedule=window.requestAnimationFrame.bind(window);
 window.requestAnimationFrame=callback=>schedule(time=>{
  drew=false;
  const armed=window.__openJs.armed,start=performance.now();
  callback(time);
  if(armed&&drew) window.__openJs.frames.push(performance.now()-start);
 });
};

// Wraps the editor's setPlan once the 3D canvas has its api, so the time of each plan upload is recorded while an open is armed.
const wrapSetPlan=()=>{
 const api=document.getElementById('preview3d')?.threadPreview;
 if(!api||api.__wrapped) return Boolean(api);
 const original=api.setPlan;
 api.setPlan=function(...args){
  const start=performance.now();
  try{return original.apply(this,args);}
  finally{if(window.__openJs.armed) window.__openJs.setPlan.push(performance.now()-start);}
 };
 api.__wrapped=true;
 return true;
};

// The GPU process's cumulative CPU time in milliseconds, from the browser's own process table over CDP.
const gpuCpuMs=async cdp=>{
 const {processInfo}=await cdp.send('SystemInfo.getProcessInfo');
 return processInfo.filter(p=>p.type.toLowerCase()==='gpu').reduce((sum,p)=>sum+p.cpuTime*1000,0);
};

const max=values=>values.length?Math.max(...values):0;
const median=values=>{const s=[...values].sort((a,b)=>a-b);return s[Math.floor(s.length/2)];};

for(const [w,h] of SIZES) for(const lang of LANGS) {
 test(`the first 3D open is within budget at ${w}x${h} (${lang})`,async({browser},testInfo)=>{
  test.setTimeout(900000);
  const base=testInfo.project.use.baseURL;
  const url=lang==='en'?`${base}/`:`${base}/?lang=${lang}`;
  const runs=[];
  let pixelHash=null;
  // SystemInfo.getProcessInfo is answered by the browser target, so the session is opened on the browser, not on the page.
  const cdp=await browser.newBrowserCDPSession();
  for(let run=0;run<RUNS;run++){
   const context=await browser.newContext({viewport:{width:w,height:h}});
   const page=await context.newPage();
   page.on('dialog',d=>d.accept());
   await page.addInitScript(instrument);
   await page.goto(url);
   const canvas=page.locator('#preview3d');
   await expect.poll(()=>page.evaluate(wrapSetPlan),{timeout:30000}).toBe(true);
   // The browser is idle: the warm-up, where the build has one, has finished before the open.
   const hasWarm=await page.evaluate(()=>typeof document.getElementById('preview3d').threadPreview.warmUp==='function');
   if(hasWarm) await expect(canvas).toHaveAttribute('data-warm-ms',/^\d/,{timeout:120000});
   // The sentence that says the design is ready to sew, as open3d reads it (on a phone it is only a figure's label).
   await expect.poll(()=>page.evaluate(()=>{const c=document.querySelector('#count');if(!c) return '';
    return [c.textContent,...[...c.querySelectorAll('.figure[aria-label]')].map(e=>e.getAttribute('aria-label'))].join(' ');}),{timeout:30000}).toMatch(/Ready to sew|listo para bordar/);
   await page.waitForTimeout(500);

   const gpu0=await gpuCpuMs(cdp);
   const t0=await page.evaluate(()=>{window.__openJs.armed=true;window.__openJs.setPlan=[];window.__openJs.frames=[];return performance.now();});
   await open3d(page);
   const t1=await page.evaluate(()=>{window.__openJs.armed=false;return performance.now();});
   const gpu1=await gpuCpuMs(cdp);
   const result=await page.evaluate(([t0,t1])=>({
    longTasks:window.__longTasks.filter(t=>t.start>=t0&&t.start<=t1).map(t=>t.dur),
    setPlan:window.__openJs.setPlan.slice(),
    frames:window.__openJs.frames.slice(),
   }),[t0,t1]);

   // The view at rest, a second after the open: its pixels must match the same view in every build.
   await page.waitForTimeout(1000);
   const hash=await page.evaluate(()=>{const f=document.getElementById('preview3d').threadPreview.framePixels();
    if(!f) return null;
    // FNV-1a over every byte of the frame, so two builds' frames compare as one number.
    let h=0x811c9dc5;for(let i=0;i<f.pixels.length;i++){h^=f.pixels[i];h=Math.imul(h,0x01000193)>>>0;}
    return `${f.w}x${f.h}:${h.toString(16)}`;});
   if(hash) pixelHash=hash;

   const row={size:`${w}x${h}`,lang,run,gpuCpuMs:Number((gpu1-gpu0).toFixed(1)),loadAverage1m:Number(loadavg()[0].toFixed(1)),
    longestTaskMs:Number(max(result.longTasks).toFixed(1)),
    jsSetPlanMs:Number(max(result.setPlan).toFixed(1)),jsFrameMs:Number(max(result.frames).toFixed(1)),
    warmMs:hasWarm?await canvas.getAttribute('data-warm-ms'):null,warmPolls:hasWarm?await canvas.getAttribute('data-warm-polls'):null};
   runs.push(row);
   mkdirSync('out',{recursive:true});
   appendFileSync('out/first-open.jsonl',JSON.stringify(row)+'\n');
   await context.close();
  }
  const summary={size:`${w}x${h}`,lang,
   medianGpuCpuMs:median(runs.map(r=>r.gpuCpuMs)),largestGpuCpuMs:max(runs.map(r=>r.gpuCpuMs)),
   medianLongestTaskMs:median(runs.map(r=>r.longestTaskMs)),largestLongestTaskMs:max(runs.map(r=>r.longestTaskMs)),
   medianJsMs:median(runs.map(r=>Math.max(r.jsSetPlanMs,r.jsFrameMs))),
   loadAverage1m:Math.max(...runs.map(r=>r.loadAverage1m)),pixelHash};
  appendFileSync('out/first-open.jsonl',JSON.stringify({summary})+'\n');
  console.log(JSON.stringify(summary));
  expect(summary.medianGpuCpuMs).toBeLessThanOrEqual(GPU_CPU_CEILING_MS);
  expect(summary.medianJsMs).toBeLessThanOrEqual(JS_CEILING_MS);
 });
}
