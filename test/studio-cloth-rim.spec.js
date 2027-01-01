import {test,expect} from '@playwright/test';
import {open3d} from './open3d.js';

// The studio cloth's edge, where it leaves the hoop, must read as a soft turn into the table, not a dark line or a staircase. Two
// checks run on the 3D canvas, in en-US, at the two phone sizes:
// - Valley: at each cloth-to-table step, the darkest row at the step must not sit more than VALLEY_MARGIN levels below the darker of
//   the two sides. A rolled hem that faces the table draws exactly that dark row.
// - Smoothing: along the slanted side of the cloth (in view on the wide layout), some rows must have a pixel between the cloth's and
//   the table's levels. A silhouette cut by a shader discard is aliased, and every row is then a hard step.

const SIZES=[{name:'390x844',width:390,height:844},{name:'844x390',width:844,height:390}];
// A cloth-to-table step is a difference of at least this many luminance levels (0 to 255) between the two sides of the edge.
const STEP=30;
// Levels the darkest row at a step may sit below the darker of its two sides.
const VALLEY_MARGIN=10;
// Share of the rows along a slanted edge that must hold an in-between pixel.
const SMOOTH_SHARE=0.5;

for(const size of SIZES)
 test(`${size.name}: the studio cloth's edge has no dark rim and is smoothed`,async({page})=>{
  test.setTimeout(180000);
  const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available in this browser');
  await page.setViewportSize({width:size.width,height:size.height});
  page.on('dialog',d=>d.accept());
  await page.goto('/?lang=en');
  await open3d(page);
  const canvas=page.locator('#preview3d');
  await expect(canvas).toHaveAttribute('data-instances',/^[1-9]\d*$/);
  await expect(canvas).toHaveAttribute('data-active','off',{timeout:120000});
  await page.waitForTimeout(1500);
  const r=await canvas.evaluate((c,{STEP})=>{
   const w=c.width,h=c.height;
   const t=document.createElement('canvas');t.width=w;t.height=h;const x=t.getContext('2d',{willReadFrequently:true});x.drawImage(c,0,0);
   const d=x.getImageData(0,0,w,h).data;
   const L=(px,py)=>{const i=(py*w+px)*4;return .2126*d[i]+.7152*d[i+1]+.0722*d[i+2];};
   const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
   const median=a=>{const s=[...a].sort((p,q)=>p-q),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2;};
   // A band of columns, so one column's weave cross-thread cannot set the reading. Columns clear of the design: the right margin at
   // the phone's width; on the wide layout also a band past the design.
   const bandAt=col=>{const cs=[];for(let c=col-4;c<=col+4;c++) if(c>=0&&c<w) cs.push(c);return cs;};
   const centres=w>h?[w-6,Math.round(w*.64)]:[w-6];
   const steps=[];
   for(const centre of centres){
    const band=bandAt(centre);
    for(let y=8;y<h-8;y++){
     // Each column gives its own row means; the band's median is the reading.
     const above=median(band.map(c=>mean([3,4,5,6].map(k=>L(c,y-k)))));
     const below=median(band.map(c=>mean([3,4,5,6].map(k=>L(c,y+k)))));
     if(Math.abs(above-below)<STEP) continue;
     const valley=median(band.map(c=>Math.min(...[-1,0,1].map(k=>L(c,y+k)))));
     steps.push({col:centre,y,above:Math.round(above),below:Math.round(below),dark:Math.round(Math.min(above,below)-valley)});
     y+=8;
    }
   }
   // The slanted side on the wide layout: the table is on the left, the cloth on the right, in the middle band of rows.
   const slanted=[];
   if(w>h) for(let y=Math.round(h*.2);y<Math.round(h*.8);y++){
    let best=0,bx=-1;
    for(let px=Math.round(w*.05);px<Math.round(w*.3);px++){const m=L(px+1,y)-L(px,y);if(Math.abs(m)>Math.abs(best)){best=m;bx=px;}}
    if(Math.abs(best)<STEP||bx<0) continue;
    const table=mean([bx-6,bx-5,bx-4].map(p=>L(p,y))), cloth=mean([bx+5,bx+6,bx+7].map(p=>L(p,y)));
    const lo=Math.min(table,cloth),hi=Math.max(table,cloth),span=hi-lo;
    const between=[-1,0,1,2].some(k=>{const v=L(bx+k,y);return v>lo+.2*span&&v<hi-.2*span;});
    slanted.push({y,between});
   }
   return {steps,slanted};
  },{STEP});
  const darkSteps=r.steps.filter(s=>s.dark>VALLEY_MARGIN);
  expect(darkSteps,`a cloth-to-table step has a dark row more than ${VALLEY_MARGIN} levels below both sides`).toEqual([]);
  if(r.slanted.length){
   const share=r.slanted.filter(s=>s.between).length/r.slanted.length;
   expect(share,`share of slanted-edge rows with an in-between pixel (need ${SMOOTH_SHARE})`).toBeGreaterThanOrEqual(SMOOTH_SHARE);
  }
 });
