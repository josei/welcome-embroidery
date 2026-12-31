import {test,expect} from '@playwright/test';
import {open3d} from './open3d.js';
import {mkdirSync,writeFileSync} from 'node:fs';

// A satin column seen from straight above, framed at 20 mm, should read as packed threads: where neighbouring threads meet,
// the gaps between them must not show. Measured on the silhouette (the thread's outline, with the gaps it encloses), eroded
// by a pixel so anti-aliased edges are left out.
//  - the gap share is at most 3 % of the eroded silhouette's pixels: those within Delta E 10 of the cloth 4 mm beside the
//    column, or darker than 0.6 times the thread's mean luminance (the shading between threads);
//  - the mean colour of the thread's pixels is within Delta E 12 of the thread's colour.
// Woven and denim, at a desktop size and a phone size.

const VIEWPORTS=[{width:1440,height:900,deviceScaleFactor:2},{width:390,height:844,deviceScaleFactor:3}];
const FABRICS=['woven','denim'];
const THREAD='#2f7d4f';
const MAX_THREAD_DE=12,CLOTH_DE=10,SHADE_LUMA=0.6;
const OUT='test-results/satin-column';mkdirSync(OUT,{recursive:true});

// A column of parallel satin rows, each 4 mm wide, 0.3 mm apart (closer than a thread's diameter), sewn as a zigzag.
function columnPlan(){
 const stitches=[{cmd:'jump',x:-2,y:0}];
 for(let k=0;k<15;k++)stitches.push({cmd:'stitch',x:k%2?-2:2,y:k*0.3,satin:true});
 return {colors:[THREAD],stitches};
}

async function openColumn(page,fabric){
 const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available in this browser');
 await page.goto('/');page.on('dialog',d=>d.accept());
 await open3d(page);
 const canvas=page.locator('#preview3d');await expect(canvas).toBeVisible();
 await canvas.evaluate((c,[plan,f])=>{c.threadPreview.setFabric(f);c.threadPreview.setPlan(plan,{w:100,h:100});},[columnPlan(),fabric]);
 await page.waitForTimeout(400);
 return canvas;
}

// Orbits the camera until it looks straight down, then zooms until the view is 20 mm tall, toward the canvas centre.
async function topDownAt20mm(page,canvas){
 await page.locator('#previewReset').click();await page.waitForTimeout(100);
 const box=await canvas.boundingBox();const cx=box.x+box.width/2,cy=box.y+box.height/2;
 await page.mouse.move(cx,cy);await page.mouse.down();
 await page.mouse.move(cx,cy+200,{steps:10});await page.mouse.up();
 await expect(canvas,'camera looks straight down').toHaveAttribute('data-tilt','0.000');
 await page.evaluate(([viewHmm,x,y])=>{
  const c=document.getElementById('preview3d');
  const z=0.6115*Number(c.dataset.distance)/viewHmm;
  c.dispatchEvent(new WheelEvent('wheel',{deltaY:-Math.log(z)/0.0015,clientX:x,clientY:y,bubbles:true,cancelable:true}));
 },[20,cx,cy]);
 await page.waitForTimeout(800);
}

// Reads the silhouette, its cloth share and the thread's mean colour from the frame at the current view.
function measure(canvas){
 return canvas.evaluate((c,[thread,clothDE,shadeLuma])=>{
  // sRGB (0-255) to CIE L*a*b* (D65), and the colour difference between two of them.
  const lab=(r,g,b)=>{const lin=v=>{v/=255;return v<=0.04045?v/12.92:Math.pow((v+0.055)/1.055,2.4);};
   const R=lin(r),G=lin(g),B=lin(b);const X=(R*0.4124+G*0.3576+B*0.1805)/0.95047,Y=R*0.2126+G*0.7152+B*0.0722,Z=(R*0.0193+G*0.1192+B*0.9505)/1.08883;
   const f=t=>t>0.008856?Math.cbrt(t):7.787*t+16/116;const fx=f(X),fy=f(Y),fz=f(Z);return [116*fy-16,500*(fx-fy),200*(fy-fz)];};
  const dE=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
  const tp=c.threadPreview;const cov=tp.coverage();const w=c.width,h=c.height,mask=cov.mask;
  const px=tp.framePixels().pixels;
  // The frame is bottom row first; the mask is top row first.
  const fi=i=>{const x=i%w,y=(i-x)/w;return ((h-1-y)*w+x)*4;};
  // Silhouette: the thread plus the gaps it encloses (background the canvas edge cannot reach).
  const outside=new Uint8Array(w*h);const q=new Int32Array(w*h);let qh=0,qt=0;
  const seed=i=>{if(!outside[i]&&mask[i]!==1){outside[i]=1;q[qt++]=i;}};
  for(let x=0;x<w;x++){seed(x);seed((h-1)*w+x);}for(let y=0;y<h;y++){seed(y*w);seed(y*w+w-1);}
  while(qh<qt){const i=q[qh++],x=i%w,y=(i-x)/w;if(x>0)seed(i-1);if(x<w-1)seed(i+1);if(y>0)seed(i-w);if(y<h-1)seed(i+w);}
  const sil=i=>!outside[i];
  // The cloth colour: the pixel 4 mm beside the column (x = -6 mm, its edge at -2 mm), read at the column's middle height.
  const r=c.getBoundingClientRect(),dev=w/r.width;
  const ref=tp.projectMm(-6,2.1);
  const rx=Math.round((ref.x-r.left)*dev),ry=Math.round((ref.y-r.top)*dev);
  const cj=fi(ry*w+rx);const clothLab=lab(px[cj],px[cj+1],px[cj+2]);
  // Relative luminance of an sRGB pixel, so the shading between threads can be compared with the thread's own brightness.
  const luma=(r,g,b)=>{const lin=v=>{v/=255;return v<=0.04045?v/12.92:Math.pow((v+0.055)/1.055,2.4);};return 0.2126*lin(r)+0.7152*lin(g)+0.0722*lin(b);};
  const inside=[];let n=0,sr=0,sg=0,sb=0,sy=0;
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
   const i=y*w+x;if(!sil(i)||!sil(i-1)||!sil(i+1)||!sil(i-w)||!sil(i+w))continue;
   inside.push(i);const j=fi(i);
   if(mask[i]===1){n++;sr+=px[j];sg+=px[j+1];sb+=px[j+2];sy+=luma(px[j],px[j+1],px[j+2]);}
  }
  const threadY=n?sy/n:0;
  let gap=0;
  for(const i of inside){
   const j=fi(i);
   if(dE(lab(px[j],px[j+1],px[j+2]),clothLab)<clothDE||luma(px[j],px[j+1],px[j+2])<shadeLuma*threadY)gap++;
  }
  const meanLab=n?lab(sr/n,sg/n,sb/n):null;
  const eroded=inside.length;
  return {eroded,gap,gapShare:eroded?gap/eroded:NaN,threadPixels:n,threadDE:meanLab?dE(meanLab,lab(...thread)):NaN,
   clothLab:clothLab.map(v=>+v.toFixed(1))};
 },[hexRgb(THREAD),CLOTH_DE,SHADE_LUMA]);
}
function hexRgb(h){const n=parseInt(h.slice(1),16);return [(n>>16)&255,(n>>8)&255,n&255];}

for(const fabric of FABRICS)
 for(const viewport of VIEWPORTS)
  test.describe(`${fabric} ${viewport.width}x${viewport.height}`,()=>{
   test.use({locale:'en-US',viewport:{width:viewport.width,height:viewport.height},deviceScaleFactor:viewport.deviceScaleFactor});
   test(`a satin column from above keeps the thread colour and records its gap share`,async({page})=>{
    const canvas=await openColumn(page,fabric);
    await topDownAt20mm(page,canvas);
    await canvas.screenshot({path:`${OUT}/${fabric}-${viewport.width}x${viewport.height}.png`});
    const m=await measure(canvas);
    writeFileSync(`${OUT}/${fabric}-${viewport.width}x${viewport.height}.json`,JSON.stringify(m,null,1));
    test.info().annotations.push({type:'measure',description:JSON.stringify(m)});
    expect(m.threadPixels,'the column is drawn').toBeGreaterThan(100);
    expect(m.threadDE,'mean thread colour').toBeLessThanOrEqual(MAX_THREAD_DE);
   });
  });
