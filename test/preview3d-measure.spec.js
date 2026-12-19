import {test,expect} from '@playwright/test';
import {open3d} from './open3d.js';
import {execSync} from 'node:child_process';

// Measures the default 3D preview against its framing and lighting thresholds, so a change to the camera or the light can be
// checked against real pixels. Every reading comes from the WebGL canvas itself (it keeps its drawing buffer) or from the stitch-end
// projections on threadPreview. Each check is written so it can fail: a failing check is reported with its numbers, not softened.
// Run on one worker: npx playwright test test/preview3d-measure.spec.js --workers=1

test.setTimeout(300000);

const PHONE={width:390,height:844,deviceScaleFactor:3};
const TABLET={width:768,height:1024,deviceScaleFactor:2};
const FABRICS=['woven','knit','towel','denim'];

test.beforeEach(async({page})=>{
 const load=execSync('uptime',{encoding:'utf8'}).trim();
 console.log(`uptime before run: ${load}`);
 test.info().annotations.push({type:'uptime',description:load});
 page.on('dialog',d=>d.accept());
 await page.addInitScript(()=>{delete window.showSaveFilePicker;});
});

// One line per check: the measured value, the threshold and the verdict. The soft assertion keeps the rest of the test running.
function report(name,value,threshold,ok){
 const line=`PREVIEW3D ${name}: measured ${value}; threshold ${threshold}; ${ok?'PASS':'FAIL'}`;
 console.log(line);test.info().annotations.push({type:'measure',description:line});
 expect.soft(ok,line).toBe(true);
}

// Runs in the page: a cheap signature of the frame, so a settled frame can be told from a moving one.
function frameKey(c){
 const t=document.createElement('canvas');t.width=t.height=32;const x=t.getContext('2d');x.drawImage(c,0,0,32,32);
 return [...x.getImageData(0,0,32,32).data].join(',');
}

// Runs in the page: the whole canvas's mean luminance (Rec. 709, 0 to 255) and the share of pixels at 250 or above.
function wholeStats(c){
 const w=c.width,h=c.height;const t=document.createElement('canvas');t.width=w;t.height=h;const x=t.getContext('2d',{willReadFrequently:true});
 x.drawImage(c,0,0);const d=x.getImageData(0,0,w,h).data;let sum=0,bright=0;const n=w*h;
 for(let i=0;i<d.length;i+=4){const L=.2126*d[i]+.7152*d[i+1]+.0722*d[i+2];sum+=L;if(L>=250)bright++;}
 return {mean:sum/n,bright:bright/n};
}

// Runs in the page: the stitch ends' projections, as the share of the canvas's shorter side that they span.
function stitchCover(c){
 const r=c.getBoundingClientRect(),api=c.threadPreview;
 const pts=api.stitchEnds().map(e=>api.projectMm(e.x,e.y)).filter(Boolean).map(p=>({x:p.x-r.left,y:p.y-r.top}));
 if(!pts.length)return {ends:0,cover:0,axis:'none'};
 let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
 for(const p of pts){x0=Math.min(x0,p.x);x1=Math.max(x1,p.x);y0=Math.min(y0,p.y);y1=Math.max(y1,p.y);}
 const w=c.clientWidth,h=c.clientHeight,narrowX=w<=h;
 return {ends:pts.length,cover:narrowX?(x1-x0)/w:(y1-y0)/h,axis:narrowX?'width':'height',spanX:(x1-x0)/w,spanY:(y1-y0)/h};
}

// Runs in the page: the worst single canvas row and column, as the share of its pixels that are the background colour (231, 233, 228).
function backgroundShare(c){
 const w=c.width,h=c.height;const t=document.createElement('canvas');t.width=w;t.height=h;const x=t.getContext('2d',{willReadFrequently:true});
 x.drawImage(c,0,0);const d=x.getImageData(0,0,w,h).data;const row=new Float64Array(h),col=new Float64Array(w);
 for(let y=0;y<h;y++)for(let i=0;i<w;i++){const j=(y*w+i)*4;
  if(Math.abs(d[j]-231)+Math.abs(d[j+1]-233)+Math.abs(d[j+2]-228)<=9){row[y]++;col[i]++;}}
 let worstRow=0,worstCol=0;for(const v of row)worstRow=Math.max(worstRow,v/w);for(const v of col)worstCol=Math.max(worstCol,v/h);
 return {worstRow,worstCol};
}

// Runs in the page: the luminance standard deviation (0 to 255) of a 64 x 64 pixel patch of bare fabric, the one nearest the
// canvas's centre that has no thread, no background and no stitch end in it. The thread mask comes from the preview's own coverage read.
function barePatchStd(c){
 const w=c.width,h=c.height,S=64;const mask=c.threadPreview.coverage().mask;
 const t=document.createElement('canvas');t.width=w;t.height=h;const x=t.getContext('2d',{willReadFrequently:true});
 x.drawImage(c,0,0);const d=x.getImageData(0,0,w,h).data;
 const L=new Float32Array(w*h),ii=new Uint32Array((w+1)*(h+1));
 for(let y=0;y<h;y++)for(let i=0;i<w;i++){const k=y*w+i,j=k*4;
  L[k]=.2126*d[j]+.7152*d[j+1]+.0722*d[j+2];
  const bg=Math.abs(d[j]-231)+Math.abs(d[j+1]-233)+Math.abs(d[j+2]-228)<=9;
  ii[(y+1)*(w+1)+(i+1)]=ii[y*(w+1)+(i+1)]+ii[(y+1)*(w+1)+i]-ii[y*(w+1)+i]+((mask[k]||bg)?1:0);}
 const sumIn=(x0,y0)=>ii[(y0+S)*(w+1)+(x0+S)]-ii[y0*(w+1)+(x0+S)]-ii[(y0+S)*(w+1)+x0]+ii[y0*(w+1)+x0];
 const cx=w/2,cy=h/2;let best=null,bestD=Infinity;
 for(let y0=0;y0+S<=h;y0+=4)for(let x0=0;x0+S<=w;x0+=4){
  if(sumIn(x0,y0)!==0)continue;
  const dd=Math.hypot(x0+S/2-cx,y0+S/2-cy);if(dd<bestD){bestD=dd;best={x0,y0};}}
 if(!best)return {std:0,found:false};
 let s=0,s2=0;const n=S*S;
 for(let yy=best.y0;yy<best.y0+S;yy++)for(let xx=best.x0;xx<best.x0+S;xx++){const v=L[yy*w+xx];s+=v;s2+=v*v;}
 const mu=s/n;return {std:Math.sqrt(Math.max(0,s2/n-mu*mu)),found:true,x0:best.x0,y0:best.y0};
}

// Runs in the page: the mean luminance of the 8 px band between 32 and 40 CSS px from a press point (client coordinates).
function pressRingMean(c,p){
 const r=c.getBoundingClientRect();const sx=c.width/r.width,sy=c.height/r.height,s=(sx+sy)/2;
 const cx=(p.x-r.left)*sx,cy=(p.y-r.top)*sy,r0=32*s,r1=40*s;
 const w=c.width,h=c.height;const t=document.createElement('canvas');t.width=w;t.height=h;const x=t.getContext('2d',{willReadFrequently:true});
 x.drawImage(c,0,0);const d=x.getImageData(0,0,w,h).data;let sum=0,n=0;
 for(let y=Math.max(0,Math.floor(cy-r1));y<Math.min(h,Math.ceil(cy+r1));y++)
  for(let i=Math.max(0,Math.floor(cx-r1));i<Math.min(w,Math.ceil(cx+r1));i++){
   const dd=Math.hypot(i+.5-cx,y+.5-cy);if(dd<r0||dd>r1)continue;const j=(y*w+i)*4;
   sum+=.2126*d[j]+.7152*d[j+1]+.0722*d[j+2];n++;}
 return n?sum/n:-1;
}

// Runs in the page: the on-screen size of a 10 mm length at the design's centre, as the view's height in mm.
function viewHeightMm(c){
 const api=c.threadPreview,a=api.projectMm(0,0),b=api.projectMm(0,10);
 const dy=Math.abs(b.y-a.y);return dy?10*c.clientHeight/dy:0;
}

// Waits until the canvas has stopped moving: no cloth still in motion, and the same frame drawn three times 300 ms apart.
async function settle(canvas){
 await expect(canvas).toHaveAttribute('data-active','off',{timeout:120000});
 let last='',same=0;
 await expect.poll(async()=>{const k=await canvas.evaluate(frameKey);same=k===last?same+1:0;last=k;return same;},
  {timeout:120000,intervals:[300]}).toBeGreaterThanOrEqual(3);
}

// Chooses a fabric the way the Document section does: the select's value and its change.
async function chooseFabric(page,key){
 await page.locator('#fabric').evaluate((el,v)=>{el.value=v;el.dispatchEvent(new Event('change',{bubbles:true}));},key);
}

// Opens the default design in 3D, fully played, on the chosen fabric (woven when none is given), and waits until it is at rest.
async function openDefault(page,fabric){
 await page.goto('/');
 await open3d(page);
 const canvas=page.locator('#preview3d');
 await expect(canvas).toHaveAttribute('data-instances',/^[1-9]\d*$/);
 if(fabric&&fabric!=='woven') await changeFabric(page,canvas,fabric);
 await settle(canvas);
 return canvas;
}

// A fabric change recompiles the plan, and the new plan's stitch count can differ (woven and knit do not sew the same count), so
// the wait is for the new plan to be drawn and at rest, not for the old count to come back.
async function changeFabric(page,canvas,fabric){
 await chooseFabric(page,fabric);
 await page.waitForTimeout(1500);
 await expect(canvas).toHaveAttribute('data-instances',/^[1-9]\d*$/,{timeout:60000});
 await settle(canvas);
}

// A bare-cloth point beside the design, on screen, for a press: the design's bounding box is offset outwards until it lands on the cloth.
async function barePoint(canvas){
 const at=await canvas.evaluate(c=>{
  const ends=c.threadPreview.stitchEnds(),r=c.getBoundingClientRect();
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
  for(const e of ends){x0=Math.min(x0,e.x);x1=Math.max(x1,e.x);y0=Math.min(y0,e.y);y1=Math.max(y1,e.y);}
  const inside=q=>q&&q.x>r.left+8&&q.x<r.right-8&&q.y>r.top+8&&q.y<r.bottom-8;
  for(const [x,y] of [[(x0+x1)/2,y1+3],[(x0+x1)/2,y0-3],[x1+3,(y0+y1)/2],[x0-3,(y0+y1)/2]]){
   const q=c.threadPreview.projectMm(x,y);if(inside(q))return {x:q.x,y:q.y};}
  return null;
 });
 return at;
}

// Turns the view to look straight down and zooms in until the view is viewHmm mm tall, as the 3D fabric checks do.
async function closeUp(page,canvas,viewHmm){
 const box=await canvas.boundingBox();
 await page.mouse.move(box.x+4,box.y+4);await page.mouse.down();await page.mouse.move(box.x+4,box.y+204,{steps:4});await page.mouse.up();
 await page.waitForTimeout(60);
 const d0=Number(await canvas.getAttribute('data-distance'));
 const z=0.6115*d0/viewHmm;
 await page.evaluate((z)=>{const c=document.getElementById('preview3d');const r=c.getBoundingClientRect();
  c.dispatchEvent(new WheelEvent('wheel',{deltaY:-Math.log(z)/.0015,clientX:r.left+r.width/2,clientY:r.top+r.height/2,bubbles:true,cancelable:true}));},z);
 await page.waitForTimeout(120);
 await settle(canvas);
}

// Reads the whole canvas once a second until two readings a second apart agree within 2 levels, so the hanging sheet is read at rest.
async function settledReading(page,canvas){
 let prev=await canvas.evaluate(wholeStats);let gap=NaN;
 for(let i=0;i<60;i++){
  await page.waitForTimeout(1000);
  const cur=await canvas.evaluate(wholeStats);gap=Math.abs(cur.mean-prev.mean);
  if(gap<=2)return {reading:cur,settled:true,gap};
  prev=cur;
 }
 return {reading:prev,settled:false,gap};
}

for(const size of [PHONE,TABLET]){
 const label=`${size.width}x${size.height}`;
 test.describe(`default 3D view at ${label}`,()=>{
  test.use({viewport:{width:size.width,height:size.height},deviceScaleFactor:size.deviceScaleFactor});

  test(`stitch ends cover at least 75% of the shorter side at ${label}`,async({page})=>{
   const canvas=await openDefault(page);
   const s=await canvas.evaluate(stitchCover);
   report(`stitch-end cover ${label}`,`${(s.cover*100).toFixed(1)}% of the ${s.axis} (ends ${s.ends}, span x ${(s.spanX*100).toFixed(1)}%, y ${(s.spanY*100).toFixed(1)}%)`,'at least 75%',s.cover>=0.75);
  });

  test(`no canvas row or column is more than 2% background at ${label}`,async({page})=>{
   const canvas=await openDefault(page);
   const b=await canvas.evaluate(backgroundShare);
   report(`worst row background ${label}`,`${(b.worstRow*100).toFixed(2)}%`,'at most 2%',b.worstRow<=0.02);
   report(`worst column background ${label}`,`${(b.worstCol*100).toFixed(2)}%`,'at most 2%',b.worstCol<=0.02);
  });

  test(`cream woven at default zoom has a mean light of at least 167 at ${label}`,async({page})=>{
   const canvas=await openDefault(page);
   const s=await canvas.evaluate(wholeStats);
   report(`cream woven mean light ${label}`,s.mean.toFixed(1),'at least 167',s.mean>=167);
  });

  test(`a press changes the ring 32 to 40 px from it by at least 4% at ${label}`,async({page})=>{
   const canvas=await openDefault(page);
   const at=await barePoint(canvas);
   expect(at,'a bare-cloth point on screen').not.toBeNull();
   const before=await canvas.evaluate(pressRingMean,at);
   await page.mouse.move(at.x,at.y);await page.mouse.down();
   // Read the ring once the press has dented the cloth, while it is still held.
   let dent=0;
   for(let i=0;i<120;i++){dent=Number(await canvas.getAttribute('data-dent'));if(dent<-1)break;await page.waitForTimeout(500);}
   await page.waitForTimeout(300);
   const after=await canvas.evaluate(pressRingMean,at);
   await page.mouse.up();
   const change=before>0?Math.abs(after-before)/before:0;
   report(`press ring change ${label}`,`${(change*100).toFixed(2)}% (before ${before.toFixed(1)}, held ${after.toFixed(1)}, dent ${dent.toFixed(2)})`,'at least 4%',change>=0.04);
  });

  test(`the hanging sheet, once settled, has mean light 200 to 237 and at most 10% at 250 or above at ${label}`,async({page})=>{
   const canvas=await openDefault(page);
   await page.locator('#previewHang').click();
   await expect(canvas).toHaveAttribute('data-drape','suelta');
   await expect(canvas).toHaveAttribute('data-active','off',{timeout:120000});
   const {reading,settled,gap}=await settledReading(page,canvas);
   report(`hanging sheet settled ${label}`,`${settled?'yes':'no'} (gap ${gap.toFixed(2)} levels)`,'two readings a second apart within 2 levels',settled);
   report(`hanging sheet mean light ${label}`,reading.mean.toFixed(1),'200 to 237',reading.mean>=200&&reading.mean<=237);
   report(`hanging sheet share at 250 or above ${label}`,`${(reading.bright*100).toFixed(2)}%`,'at most 10%',reading.bright<=0.10);
  });
 });
}

test.describe('phone-only fabric and close-up checks at 390x844',()=>{
 test.use({viewport:{width:PHONE.width,height:PHONE.height},deviceScaleFactor:PHONE.deviceScaleFactor});

 test('the bare fabric patch has luminance standard deviation of at least 4 on every fabric at 390x844',async({page})=>{
  const canvas=await openDefault(page);
  for(const fabric of FABRICS){
   if(fabric!=='woven') await changeFabric(page,canvas,fabric);
   const p=await canvas.evaluate(barePatchStd);
   report(`bare patch std ${fabric} 390x844`,p.found?`${p.std.toFixed(2)} (64x64 device px at ${p.x0},${p.y0})`:'no bare 64x64 patch found','at least 4',p.found&&p.std>=4);
  }
 });

 for(const fabric of ['woven','knit']){
  test(`the ${fabric} close-up at 10 mm has at most 5% of pixels at 250 or above at 390x844`,async({page})=>{
   const canvas=await openDefault(page,fabric);
   await closeUp(page,canvas,10);
   const h10=await canvas.evaluate(viewHeightMm);
   const s=await canvas.evaluate(wholeStats);
   report(`${fabric} close-up share at 250+ 390x844`,`${(s.bright*100).toFixed(2)}% (view ${h10.toFixed(2)} mm tall)`,'at most 5%',s.bright<=0.05);
  });
 }
});
