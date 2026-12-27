import {test,expect} from '@playwright/test';
import {open3d} from './open3d.js';

// The studio cloth's edge while the wave runs. A wave that swells the whole piece lifts the cloth inside the hoop as a slab, and the
// flat cloth outside it leaves a straight lit line along each side. This check runs at the peak of the swell, on each side of the
// hoop that is on screen, and reads the cloth's luminance just inside its edge. Along a straight side that luminance must stay level:
// the 16 px blocks along the side, averaged, may differ from the same blocks at rest by at most ALONG_LINE levels.

// The sides of the hoop on screen at each size, which this check measures. At 360x640 the hoop is larger than the view, so no side is
// on screen and the check only confirms that nothing is found there.
const SIZES=[
 {name:'360x640',width:360,height:640,sides:[]},
 {name:'390x844',width:390,height:844,sides:['bottom','top']},
 {name:'844x390',width:844,height:390,sides:['top']},
 {name:'768x1024',width:768,height:1024,sides:['bottom']},
];
const LANGS=['en','es'];
// The levels the averaged blocks along one side may differ by, after averaging.
const ALONG_LINE=2;
// Rows (or columns) inside the edge that are read, in px.
const INSIDE=[2,3,4];
// Luminance step between cloth and table that marks the hoop's edge at rest.
const STEP=30;

for(const lang of LANGS) for(const size of SIZES)
 test(`${size.name} ${lang}-US: the cloth's edge stays straight at the peak of a wave`,async({page})=>{
  test.setTimeout(240000);
  const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available in this browser');
  await page.setViewportSize({width:size.width,height:size.height});
  page.on('dialog',d=>d.accept());
  await page.goto(`/?lang=${lang}`);
  await open3d(page);
  const canvas=page.locator('#preview3d');
  await expect(canvas).toHaveAttribute('data-instances',/^[1-9]\d*$/);
  await expect(canvas).toHaveAttribute('data-active','off',{timeout:120000});
  await page.waitForTimeout(1500);

  // Reads the canvas's luminance as a grid, once at rest to find the edges, then at the wave's peak.
  const grab=()=>canvas.evaluate(c=>{
   const w=c.width,h=c.height;
   const t=document.createElement('canvas');t.width=w;t.height=h;const x=t.getContext('2d',{willReadFrequently:true});x.drawImage(c,0,0);
   const d=x.getImageData(0,0,w,h).data;
   return {w,h,lum:Array.from({length:w*h},(_,i)=>.2126*d[i*4]+.7152*d[i*4+1]+.0722*d[i*4+2])};
  });
  const rest=await grab();
  const {w,h}=rest;
  const L=(lum,px,py)=>lum[py*w+px];
  const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
  // Each side's edge: scanning inward from that border over the middle of the side, the first row or column where the luminance
  // steps by STEP between cloth and table. Along the top and left the cloth is inside; along the bottom and right, it is too.
  const x0=Math.round(w*.3),x1=Math.round(w*.7),y0=Math.round(h*.3),y1=Math.round(h*.7);
  const rowMean=(lum,y)=>mean(Array.from({length:x1-x0},(_,k)=>L(lum,x0+k,y)));
  const colMean=(lum,x)=>mean(Array.from({length:y1-y0},(_,k)=>L(lum,x,y0+k)));
  // f(k) is the k-th line in from one border; returns the first line past the step, the first cloth line.
  const firstStep=(n,f)=>{
   for(let k=0;k<n-1;k++) if(Math.abs(f(k+1)-f(k))>=STEP) return k+1;
   return null;
  };
  const sidesAt=lum=>{
   const out={};
   const t=firstStep(Math.round(h*.45),k=>rowMean(lum,k)); if(t!==null) out.top=t;
   const b=firstStep(Math.round(h*.45),k=>rowMean(lum,h-1-k)); if(b!==null) out.bottom=h-1-b;
   const l=firstStep(Math.round(w*.45),k=>colMean(lum,k)); if(l!==null) out.left=l;
   const r=firstStep(Math.round(w*.45),k=>colMean(lum,w-1-k)); if(r!==null) out.right=w-1-r;
   return out;
  };
  const sides=sidesAt(rest.lum);
  // Sides found at rest, as the first cloth line from each border.
  await canvas.evaluate(c=>c.threadPreview.wave());
  // The wave runs 1.2 s; its peak is at 0.6 s.
  await page.waitForTimeout(600);
  const peak=await grab();

  // Along each side, the luminance just inside the edge, averaged over 16 px blocks in the middle 60 % of the side, at rest and at the
  // peak. The wave must leave that band as it is at rest: a lifted slab would add a lit line the same length as the side.
  const band=(lum,side,edge,from,to)=>{
   const horizontal=side==='top'||side==='bottom';
   const sign=side==='top'||side==='left'?1:-1;
   const blocks=[];
   for(let s=from;s+16<=to;s+=16){
    const vals=[];
    for(let a=s;a<s+16;a++) for(const k of INSIDE){
     const pos=edge+sign*k;
     vals.push(horizontal?L(lum,a,pos):L(lum,pos,a));
    }
    blocks.push(mean(vals));
   }
   return blocks;
  };
  const result={};
  for(const [side,edge] of Object.entries(sides)){
   const along=side==='top'||side==='bottom'?w:h;
   const from=Math.round(along*.2),to=Math.round(along*.8);
   const a=band(rest.lum,side,edge,from,to),b=band(peak.lum,side,edge,from,to);
   const diff=a.map((v,i)=>b[i]-v);
   result[side]={rest:a.map(Math.round),peak:b.map(Math.round),diff:diff.map(Math.round),spread:diff.length?Math.max(...diff.map(Math.abs)):0};
  }
  const measured=Object.keys(sides).sort();
  expect(measured,'hoop sides found on screen').toEqual([...size.sides].sort());
  for(const side of measured)
   expect(result[side].spread,`${side} edge: levels the wave adds to the edge band, along the straight line`).toBeLessThanOrEqual(ALONG_LINE);
 });
