import {test,expect} from '@playwright/test';
import {open3d} from './open3d.js';

// At 8x on a satin column, neighbouring satin stitches should lie shoulder to shoulder: the fabric showing between them
// is a small share of the crop. The fabric colour is read from a corner of the canvas, where the cloth is bare.
// Needs a browser with WebGL2 and Playwright; it is not part of the node test run.

// A single satin column, 3 mm wide and 60 mm long, centred on the design's origin. Its centre is satin, and the bare cloth lies
// 2 mm either side of it, so an 8x view of the centre shows satin stitches with fabric at the crop's edges.
const SATIN_COLUMN={schema:'welcome/1',name:'Satin column',revision:0,hoop:110,settings:{spacing:.4,angle:32,underlay:false,compensation:0},
 objects:[{id:'column',name:'Column',kind:'path',closed:false,smooth:false,x:0,y:0,w:0,h:0,points:[[0,-30],[0,30]],thread:'#b5614f',stitch:'satin',satinWidth:3}]};

async function openPreview(page,fabric,design){
 const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available in this browser');
 await page.goto('/');page.on('dialog',d=>d.accept());
 if(design){
  await page.locator('#file').setInputFiles({name:'design.welcome',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(design))});
  await expect(page.locator('.object-row')).toHaveCount(design.objects.length);
 }
 // The sample design has stitches, so the count shows the stitch total rather than the empty-design text.
 await expect(page.locator('#count')).toHaveText(/\d[\d,]*/);
 await open3d(page);
 const canvas=page.locator('#preview3d');await expect(canvas).toBeVisible();
 await expect(canvas).toHaveAttribute('data-instances',/^[1-9]\d*$/);
 if(fabric){await page.evaluate(f=>{const s=document.getElementById('fabric');if(s){s.value=f;s.dispatchEvent(new Event('change',{bubbles:true}));}},fabric);await page.waitForTimeout(1500);}
 return canvas;
}

// Share of pixels in the centre crop that are close to the bare-fabric colour, read at the canvas's corner (the cloth there is
// well clear of the column). Also reports whether the crop's centre pixel is thread rather than fabric, so the share is read
// from satin.
async function fabricShare(canvas){
 return canvas.evaluate(c=>{
  const side=Math.round(Math.min(c.width,c.height)/3),x0=Math.round((c.width-side)/2),y0=Math.round((c.height-side)/2);
  const copy=document.createElement('canvas');copy.width=c.width;copy.height=c.height;const cx=copy.getContext('2d');cx.drawImage(c,0,0);
  const d=cx.getImageData(x0,y0,side,side).data,corner=cx.getImageData(2,2,1,1).data;
  const differs=i=>Math.abs(d[i]-corner[0])+Math.abs(d[i+1]-corner[1])+Math.abs(d[i+2]-corner[2])>=24;
  let near=0,n=0;
  for(let i=0;i<d.length;i+=4){n++;if(!differs(i))near++;}
  const mid=((side>>1)*side+(side>>1))*4;
  return {share:near/n,centreIsThread:differs(mid)};
 });
}

for(const viewport of [{width:390,height:640,deviceScaleFactor:3},{width:1440,height:900,deviceScaleFactor:2}]){
 test(`at 8x on a satin column, fabric shows under 5% between satin stitches at ${viewport.width}x${viewport.height}`,async({browser})=>{
  const context=await browser.newContext({viewport:{width:viewport.width,height:viewport.height},deviceScaleFactor:viewport.deviceScaleFactor});
  const page=await context.newPage();
  try{
   const canvas=await openPreview(page,undefined,SATIN_COLUMN);
   const box=await canvas.boundingBox();await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
   // Zoom in until the camera reaches 8x.
   for(let k=0;k<20;k++){
    if(Number(await canvas.getAttribute('data-zoom'))>=8)break;
    await page.mouse.wheel(0,-300);
   }
   await expect.poll(async()=>Number(await canvas.getAttribute('data-zoom'))).toBeGreaterThanOrEqual(8);
   const crop=await fabricShare(canvas);
   expect(crop.centreIsThread,'the centre of the view is satin, not fabric').toBe(true);
   expect(crop.share).toBeLessThan(0.05);
  }finally{
   await context.close();
  }
 });
}

// With the 3D view open and zoomed at the canvas centre, the canvas must draw something and the renderer must not
// report a WebGL or shader error. The page exposes no projection of stitch positions, so this does not aim at a
// stitch end, and depth is not asserted.
async function canvasHasInk(canvas){
 return canvas.evaluate(c=>{
  const copy=document.createElement('canvas');copy.width=c.width;copy.height=c.height;const cx=copy.getContext('2d');cx.drawImage(c,0,0);
  const d=cx.getImageData(0,0,c.width,c.height).data;
  for(let i=0;i<d.length;i+=4){if(d[i+3]>0&&(d[i]+d[i+1]+d[i+2])>0)return true;}
  return false;
 });
}

// On the towel, each loop's bright crown is ringed by fibre tips that catch the light, so the band just outside the crown is
// lighter than the fabric further off. Measured on the centre crop of a rendered frame at 8x and at the zoom limit.
async function fuzzHalo(canvas){
 return canvas.evaluate(c=>{
  const side=Math.round(Math.min(c.width,c.height)/2),x0=Math.round((c.width-side)/2),y0=Math.round((c.height-side)/2);
  const copy=document.createElement('canvas');copy.width=c.width;copy.height=c.height;const cx=copy.getContext('2d');cx.drawImage(c,0,0);
  const d=cx.getImageData(x0,y0,side,side).data,L=new Float32Array(side*side);
  for(let i=0;i<side*side;i++)L[i]=(.2126*d[i*4]+.7152*d[i*4+1]+.0722*d[i*4+2])/255;
  const sorted=[...L].sort((p,q)=>p-q),core=sorted[Math.floor(sorted.length*.9)];
  // Distance (px) from the nearest core pixel, by a two-pass chamfer transform, capped at 4 * r.
  const r=Math.max(2,Math.round(side/60)),cap=4*r,D=new Float32Array(side*side).fill(cap);
  for(let i=0;i<side*side;i++)if(L[i]>=core)D[i]=0;
  for(let y=0;y<side;y++)for(let x=0;x<side;x++){const k=y*side+x;if(D[k]===0)continue;
   if(x>0)D[k]=Math.min(D[k],D[k-1]+1);if(y>0)D[k]=Math.min(D[k],D[k-side]+1);}
  for(let y=side-1;y>=0;y--)for(let x=side-1;x>=0;x--){const k=y*side+x;
   if(x<side-1)D[k]=Math.min(D[k],D[k+1]+1);if(y<side-1)D[k]=Math.min(D[k],D[k+side]+1);}
  let ring=0,nr=0,beyond=0,nb=0;
  for(let k=0;k<side*side;k++){if(D[k]===0)continue;
   if(D[k]<=r){ring+=L[k];nr++;}else if(D[k]>=cap){beyond+=L[k];nb++;}}
  return {ring:nr?ring/nr:0,beyond:nb?beyond/nb:0,nr,nb};
 });
}

for(const viewport of [{width:390,height:640,deviceScaleFactor:3},{width:1440,height:900,deviceScaleFactor:2}]){
 test(`3D view draws and logs no shader error when zoomed at the centre at ${viewport.width}x${viewport.height}`,async({browser})=>{
  const context=await browser.newContext({viewport:{width:viewport.width,height:viewport.height},deviceScaleFactor:viewport.deviceScaleFactor});
  const page=await context.newPage();
  const errors=[];
  page.on('console',m=>{if(m.type()==='error'&&/shader|webgl/i.test(m.text()))errors.push(m.text());});
  page.on('pageerror',e=>{if(/shader|webgl/i.test(e.message))errors.push(e.message);});
  try{
   const canvas=await openPreview(page);
   const box=await canvas.boundingBox();await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
   for(let k=0;k<20;k++){
    if(Number(await canvas.getAttribute('data-zoom'))>=8)break;
    await page.mouse.wheel(0,-300);
   }
   expect(await canvasHasInk(canvas)).toBe(true);
   expect(errors).toEqual([]);
  }finally{
   await context.close();
  }
 });
 for(const target of ['8x','zoom limit']){
 test(`on towel at ${target}, the fibre halo around each loop is lighter than the fabric beyond at ${viewport.width}x${viewport.height}`,async({browser})=>{
  const context=await browser.newContext({viewport:{width:viewport.width,height:viewport.height},deviceScaleFactor:viewport.deviceScaleFactor});
  const page=await context.newPage();
  try{
   const canvas=await openPreview(page,'towel');
   const box=await canvas.boundingBox();await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
   if(target==='8x'){
    for(let k=0;k<20;k++){
     if(Number(await canvas.getAttribute('data-zoom'))>=8)break;
     await page.mouse.wheel(0,-300);
    }
    await expect.poll(async()=>Number(await canvas.getAttribute('data-zoom'))).toBeGreaterThanOrEqual(8);
   }else{
    // Wheel in until the zoom stops rising: that is the zoom limit.
    let prev=-1;
    for(let k=0;k<40;k++){
     await page.mouse.wheel(0,-300);await page.waitForTimeout(60);
     const z=Number(await canvas.getAttribute('data-zoom'));if(z===prev)break;prev=z;
    }
   }
   const h=await fuzzHalo(canvas);
   expect(h.nr).toBeGreaterThan(0);expect(h.nb).toBeGreaterThan(0);
   expect(h.ring).toBeGreaterThan(h.beyond+.02);
  }finally{
   await context.close();
  }
 });
 }
}

// At the zoom limit the camera must stay above the highest thread: the last-sewn stitches stand highest, and a camera
// lower than them would show the rest of the design as a featureless fabric gradient. Heights are read from the camera
// and the thread's top the view reports, not from pixels.
for(const viewport of [{width:1440,height:900,deviceScaleFactor:2}]){
 test(`at the zoom limit the camera is above the highest thread at ${viewport.width}x${viewport.height}`,async({browser})=>{
  test.setTimeout(120000);
  const context=await browser.newContext({viewport:{width:viewport.width,height:viewport.height},deviceScaleFactor:viewport.deviceScaleFactor});
  const page=await context.newPage();
  try{
   const canvas=await openPreview(page);
   const box=await canvas.boundingBox();await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
   for(let k=0;k<40;k++){
    if(Math.abs(Number(await canvas.getAttribute('data-zoom'))-Number(await canvas.getAttribute('data-zoom-limit')))<0.01)break;
    await page.mouse.wheel(0,-1500);await page.waitForTimeout(100);
   }
   await expect.poll(async()=>Math.abs(Number(await canvas.getAttribute('data-zoom'))-Number(await canvas.getAttribute('data-zoom-limit')))).toBeLessThan(0.01);
   const top=Number(await canvas.getAttribute('data-thread-top'));
   const eye=Number(await canvas.getAttribute('data-camera-height'));
   // The last-sewn thread is lifted 0.9 mm, so the highest thread is at least that high.
   expect(top).toBeGreaterThanOrEqual(0.9);
   expect(eye).toBeGreaterThan(top);
  }finally{
   await context.close();
  }
 });
}

// Mean fabric luminance on a ring of points at radius mm around a stitch end, read from the projected design points. A
// ring averages over the wall's slope, so the reading doesn't depend on which way the stitch points.
async function fabricRingLum(canvas,e,radius){
 const pts=[];for(let k=0;k<8;k++){const a=k*Math.PI/4;pts.push({x:e.x+Math.cos(a)*radius,y:e.y+Math.sin(a)*radius});}
 return canvas.evaluate((c,ps)=>{
  const r=c.getBoundingClientRect(),copy=document.createElement('canvas');copy.width=c.width;copy.height=c.height;
  const cx=copy.getContext('2d');cx.drawImage(c,0,0);let sum=0,n=0;
  for(const p of ps){
   const q=c.threadPreview.projectMm(p.x,p.y);
   const sx=Math.round((q.x-r.left)*c.width/r.width),sy=Math.round((q.y-r.top)*c.height/r.height);
   const d=cx.getImageData(Math.max(0,sx-2),Math.max(0,sy-2),5,5).data;
   for(let i=0;i<d.length;i+=4){sum+=.2126*d[i]+.7152*d[i+1]+.0722*d[i+2];n++;}
  }
  return sum/n;
 },pts);
}

for(const viewport of [{width:390,height:640,deviceScaleFactor:3},{width:1440,height:900,deviceScaleFactor:2}]){
 test(`fabric on a ring 0.15 mm around a stitch end is at least 5% darker than at 1 mm at ${viewport.width}x${viewport.height}`,async({browser})=>{
  const context=await browser.newContext({viewport:{width:viewport.width,height:viewport.height},deviceScaleFactor:viewport.deviceScaleFactor});
  const page=await context.newPage();
  try{
   // The satin column puts stitch ends across the whole centre of the view, so enough of them project on the canvas at 8x.
   const canvas=await openPreview(page,undefined,SATIN_COLUMN);
   const box=await canvas.boundingBox();await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
   for(let k=0;k<20;k++){
    if(Number(await canvas.getAttribute('data-zoom'))>=8)break;
    await page.mouse.wheel(0,-300);
   }
   // Only stitch ends whose 1 mm ring lies on the canvas are read: an end off the canvas has no pixels to sample.
   const ends=await canvas.evaluate(c=>{
    const r=c.getBoundingClientRect(),inside=q=>q&&q.x>=r.left&&q.x<=r.right&&q.y>=r.top&&q.y<=r.bottom;
    return c.threadPreview.stitchEnds().filter(e=>{
     for(let k=0;k<8;k++){const a=k*Math.PI/4;if(!inside(c.threadPreview.projectMm(e.x+Math.cos(a),e.y+Math.sin(a))))return false;}
     return true;
    });
   });
   expect(ends.length,'stitch ends projected on the canvas at 8x').toBeGreaterThanOrEqual(4);
   const near=[],far=[];
   for(const e of ends.slice(0,8)){
    near.push(await fabricRingLum(canvas,e,.15));
    far.push(await fabricRingLum(canvas,e,1));
   }
   const meanNear=near.reduce((a,b)=>a+b,0)/near.length,meanFar=far.reduce((a,b)=>a+b,0)/far.length;
   expect(meanNear).toBeLessThanOrEqual(meanFar*.95);
  }finally{
   await context.close();
  }
 });
}
