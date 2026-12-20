import {test,expect} from '@playwright/test';
import {open3d} from './open3d.js';
import {mkdirSync} from 'node:fs';

// Later stitches lie over the earlier ones they overlap. A fixture of four threads, sewn in this order: a red edge-run
// underlay, a white fill over it, a blue circle in the fill, and a black satin border last. On the default 3D view the
// white must not show red through it, and the blue circle and the black border must stay on top of what they cover.

const COLOURS={white:'#ffffff',red:'#d00000',blue:'#1040ff',black:'#000000'};
const SHOTS='test-results';

// One thread run: a jump to its first point, then a stitch to each point. `extra` marks the stitches (satin, underlay).
function sew(stitches,points,thread,extra={}){
 stitches.push({cmd:'jump',x:points[0][0],y:points[0][1],thread});
 for(const [x,y] of points)stitches.push({cmd:'stitch',x,y,thread,...extra});
}

function fixturePlan(){
 const stitches=[];
 // Red edge-run underlay: a contour 0.5 mm inside the white fill's edge, marked as underlay at generation.
 sew(stitches,[[-9.5,-9.5],[9.5,-9.5],[9.5,9.5],[-9.5,9.5],[-9.5,-9.5]],COLOURS.red,{underlay:true});
 // White fill: 20 x 20 mm rows at 0.4 mm, going back and forth.
 for(let y=-10;y<=10+1e-9;y+=0.4)sew(stitches,[[-10,y],[10,y]],COLOURS.white);
 // Blue circle, 6 mm across, in rows at 0.4 mm, over the white.
 for(let y=-3;y<=3+1e-9;y+=0.4){const h=Math.sqrt(Math.max(0,9-y*y));sew(stitches,[[-h,y],[h,y]],COLOURS.blue);}
 // Black satin border, sewn last: a zigzag across the band from 9 to 10 mm on each edge.
 const edges=[
  (t,out)=>[t,out?-10:-9],
  (t,out)=>[out?10:9,t],
  (t,out)=>[t,out?10:9],
  (t,out)=>[out?-10:-9,t],
 ];
 for(const edge of edges){
  const pts=[];
  for(let t=-10;t<=10+1e-9;t+=0.4){pts.push(edge(t,false),edge(t,true));}
  sew(stitches,pts,COLOURS.black,{satin:true});
 }
 return {stitches};
}

test.use({viewport:{width:800,height:600},deviceScaleFactor:2,locale:'en-US'});

test('stacked threads: the white fill hides the red underlay, and blue and black stay on top',async({page})=>{
 const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available in this browser');
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 page.on('dialog',d=>d.accept());
 await page.goto('/');
 await open3d(page);
 const plan=fixturePlan();
 const shares=await page.locator('#preview3d').evaluate(async(c,{plan,COLOURS})=>{
  const api=c.threadPreview;
  api.setPlan(plan,{w:100,h:100});
  // Two frames, so the view the readout reads is drawn from the new plan.
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const rgbOf={white:[255,255,255],red:[208,0,0],blue:[16,64,255],black:[0,0,0]};
  const full=api.flatPixels(null);
  const refs={};
  for(const k of Object.keys(rgbOf))refs[k]=api.flatPixels(COLOURS[k]);
  const n=full.w*full.h;
  // A thread pixel is any pixel that is not the readout's background (magenta).
  const isBg=(buf,i)=>buf[i]===255&&buf[i+1]===0&&buf[i+2]===255;
  const is=(buf,i,rgb)=>!isBg(buf,i)&&buf[i]===rgb[0]&&buf[i+1]===rgb[1]&&buf[i+2]===rgb[2];
  const visible=(k)=>{let v=0;for(let p=0;p<n;p++)if(is(full.pixels,p*4,rgbOf[k]))v++;return v;};
  const drawn=(f)=>{let v=0;for(let p=0;p<n;p++)if(!isBg(f.pixels,p*4))v++;return v;};
  // Red showing through the white fill: red pixels where the white fill alone would cover, over the white fill's pixels.
  let redThrough=0;
  for(let p=0;p<n;p++)if(!isBg(refs.white.pixels,p*4)&&is(full.pixels,p*4,rgbOf.red))redThrough++;
  const whiteArea=drawn(refs.white);
  return {
   redThrough:redThrough/whiteArea,
   blue:visible('blue')/drawn(refs.blue),
   black:visible('black')/drawn(refs.black),
   pixels:{w:full.w,h:full.h},
  };
 },{plan,COLOURS});
 test.info().annotations.push({type:'shares',description:JSON.stringify(shares)});
 mkdirSync(SHOTS,{recursive:true});
 await page.locator('#preview3d').screenshot({path:`${SHOTS}/3d-stacking-fixture.png`});
 expect(shares.redThrough,'red showing through the white fill, share of its interior').toBeLessThan(0.02);
 expect(shares.blue,'blue circle visible share of its projected interior').toBeGreaterThanOrEqual(0.85);
 expect(shares.black,'black satin border visible share of its projected ring').toBeGreaterThanOrEqual(0.85);
 expect(errors).toEqual([]);
});
