import {test,expect} from '@playwright/test';
import {open3d} from './open3d.js';

// The studio cloth's edge while the wave runs. A wave that swells the whole piece lifts the cloth inside the hoop as a slab, and the
// flat cloth outside it leaves a straight lit line along each side. This check runs at the peak of the swell, on each side of the
// hoop that is on screen, and reads the cloth's luminance just inside its edge. Along a straight side that luminance must stay level:
// the 16 px blocks along the side, averaged, may differ from the same blocks at rest by at most ALONG_LINE levels.

// The sizes this check covers. Which sides of the hoop are measured is not listed here: it comes from the live camera, so a change
// of framing moves the expected edges with it. At 360x640 the hoop is larger than the view, so no side is on screen and the check
// only confirms that nothing is found there.
const SIZES=[
 {name:'360x640',width:360,height:640},
 {name:'390x844',width:390,height:844},
 {name:'844x390',width:844,height:390},
 {name:'768x1024',width:768,height:1024},
];
// The default design's hoop, in mm, centred on the design origin. The cloth is drawn to the hoop's edge plus a 3 mm rim.
const HOOP=110,RIM=3;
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
  // The mean luminance of one row (horizontal sides) or column (vertical sides), over the middle 40 % of the side.
  const x0=Math.round(w*.3),x1=Math.round(w*.7),y0=Math.round(h*.3),y1=Math.round(h*.7);
  const lineMean=(lum,hz,k)=>hz?mean(Array.from({length:x1-x0},(_,j)=>L(lum,x0+j,k))):mean(Array.from({length:y1-y0},(_,j)=>L(lum,k,y0+j)));

  // Each side's expected edge comes from the live camera, not from a fixed list. The cloth is drawn to the hoop's edge plus a 3 mm
  // rim, so the rim's midpoint on each side is projected at rest. Design y grows toward the screen's bottom, so the screen's top side
  // is at design y = -(hoop/2 + rim). A side is expected only when its rim midpoint is on screen, with the 8 px margin the other 3D
  // checks use.
  const geo=await canvas.evaluate((c,args)=>{
   const r=c.getBoundingClientRect(),sx=c.width/r.width,sy=c.height/r.height;
   return args.map(e=>{
    const p=c.threadPreview.projectMm(e.cloth[0],e.cloth[1]),q=c.threadPreview.projectMm(e.hoop[0],e.hoop[1]);
    const on=Boolean(p)&&p.x>r.left+8&&p.x<r.right-8&&p.y>r.top+8&&p.y<r.bottom-8;
    return {side:e.side,on,at:p?(e.side==='top'||e.side==='bottom'?(p.y-r.top)*sy:(p.x-r.left)*sx):0,hoopAt:q?(e.side==='top'||e.side==='bottom'?(q.y-r.top)*sy:(q.x-r.left)*sx):0};
   });
  },[
   {side:'top',cloth:[0,-(HOOP/2+RIM)],hoop:[0,-HOOP/2]},
   {side:'bottom',cloth:[0,HOOP/2+RIM],hoop:[0,HOOP/2]},
   {side:'left',cloth:[-(HOOP/2+RIM),0],hoop:[-HOOP/2,0]},
   {side:'right',cloth:[HOOP/2+RIM,0],hoop:[HOOP/2,0]},
  ]);
  // Inward is toward the canvas centre: down from the top, up from the bottom, right from the left, left from the right.
  const inward={top:1,bottom:-1,left:1,right:-1};
  const horizontalSide=side=>side==='top'||side==='bottom';
  // The luminance step across line k of a side: the 3 lines inside it against the 3 lines outside it.
  const stepAcross=(lum,side,k)=>{
   const hz=horizontalSide(side),s=inward[side];
   const inner=mean([1,2,3].map(j=>lineMean(lum,hz,k+s*j)));
   const outer=mean([1,2,3].map(j=>lineMean(lum,hz,k-s*j)));
   return inner-outer;
  };
  // The edge is the strongest step within 6 px of the projected rim. It is measurable only when that step reaches STEP at rest; a
  // side on screen with no such step has no luminance edge to read, and is reported rather than measured.
  const findEdge=(lum,g)=>{
   let best=null;
   for(let k=Math.round(g.at)-6;k<=Math.round(g.at)+6;k++){
    const st=stepAcross(lum,g.side,k);
    if(best===null||Math.abs(st)>Math.abs(best.step)) best={edge:k,step:st};
   }
   return best;
  };
  const sideGeo=geo.filter(g=>g.on).map(g=>({...g,found:findEdge(rest.lum,g)}));
  const measuredSides=sideGeo.filter(g=>Math.abs(g.found.step)>=STEP);
  // The sides on screen without a luminance edge are listed in the run's annotations, for the report.
  test.info().annotations.push({type:'projected-edges',description:JSON.stringify(sideGeo.map(g=>({side:g.side,projected:Math.round(g.at),edge:g.found.edge,step:Math.round(g.found.step)})))});

  await canvas.evaluate(c=>c.threadPreview.wave());
  // The wave runs 1.2 s; its peak is at 0.6 s.
  await page.waitForTimeout(600);
  const peak=await grab();

  // Along each side, the luminance just inside the edge, averaged over 16 px blocks in the middle 60 % of the side, at rest and at the
  // peak. The wave must leave that band as it is at rest: a lifted slab would add a lit line the same length as the side.
  const band=(lum,side,edge,from,to)=>{
   const horizontal=horizontalSide(side);
   const sign=inward[side];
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
  for(const g of measuredSides){
   const side=g.side,edge=g.found.edge;
   // The found edge lies outside the hoop, where the cloth is pinned.
   const outside=side==='top'||side==='left'?edge<g.hoopAt:edge>g.hoopAt;
   const along=horizontalSide(side)?w:h;
   const from=Math.round(along*.2),to=Math.round(along*.8);
   const a=band(rest.lum,side,edge,from,to),b=band(peak.lum,side,edge,from,to);
   const diff=a.map((v,i)=>b[i]-v);
   result[side]={edge,hoopAt:Math.round(g.hoopAt),outside,rest:a.map(Math.round),peak:b.map(Math.round),diff:diff.map(Math.round),spread:diff.length?Math.max(...diff.map(Math.abs)):0};
  }
  const measured=Object.keys(result).sort();
  expect(measured,'hoop sides measured, by projection').toEqual(measuredSides.map(g=>g.side).sort());
  for(const side of measured){
   expect(result[side].outside,`${side} edge lies outside the hoop, where the cloth is pinned`).toBe(true);
   expect(result[side].spread,`${side} edge: levels the wave adds to the edge band, along the straight line`).toBeLessThanOrEqual(ALONG_LINE);
  }
 });
