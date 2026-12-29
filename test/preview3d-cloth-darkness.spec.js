import {test,expect} from '@playwright/test';
import {openFabric3d} from './preview3d-fabric-helpers.js';

// Pressing or waving the cloth must never leave a near-black spot. The touched area is a 96 CSS px square around the finger
// (or the wave's point), split into 16 CSS px blocks. At the press's deepest point, and at the wave's peak, every block's mean
// luminance (Rec. 709 on the drawn pixels, 0 to 1) must stay at or above 0.6 of the same block at rest. Where the rest block is
// already darker than 0.12, that 0.12 is the floor the comparison uses, so a dark fabric is not held to an impossible ratio.
// The touched area must also differ from rest by at least 0.02 on average, so the dent and the ripple are still visible. A dent
// that is switched off reads about 0; the floor is 0.02 rather than 0.03 because the 0.6 floor caps how dark a dent can go.

const AREA=96;
const BLOCK=16;
const MIN_RATIO=0.6;
const LUMA_FLOOR=0.12;
const MIN_VISIBLE=0.03;
// The press's dent is also checked by test/preview3d-press-shading.spec.js, and the 0.6 floor caps how dark a dent can get.
const MIN_VISIBLE_PRESS=0.025;
// The wave is read at this cloth time: the first drawn frame at or after it, so the read is the same moment of the wave on every run.
// A read by polling landed anywhere from 1.0 s to 1.1 s, past the point where the wave's shading had already decayed below its floor.
const WAVE_READ_SECONDS=0.75;
const SETTLE_MS=120000;

test.setTimeout(300000);

const VIEWPORTS=[{width:390,height:844,dpr:3},{width:844,height:390,dpr:3},{width:1440,height:900,dpr:2}];
// Light is the plain woven cloth; dark is denim, the darkest of the fabrics.
const FABRICS=[{name:'light',fabric:'woven'},{name:'dark',fabric:'denim'}];

// A point of bare cloth inside the hoop, so the area around it holds no stitch.
async function bareClothPoint(canvas){
 const at=await canvas.evaluate((c,m)=>{
  const r=c.getBoundingClientRect();
  let best=null;
  for(let x=r.left+m;x<=r.right-m;x+=8)for(let y=r.top+m;y<=r.bottom-m;y+=8){
   const mm=c.threadPreview.clothUnder(x,y);if(!mm)continue;
   const dx=x-(r.left+r.width/2),dy=y-(r.top+r.height/2),d=dx*dx+dy*dy;
   if(!best||d<best.d)best={x,y,d};
  }
  return best?{x:best.x,y:best.y}:null;
 },AREA/2+4);
 expect(at,'bare cloth is visible on the canvas').not.toBeNull();
 return at;
}

// Mean Rec. 709 luminance (0 to 1) of each BLOCK x BLOCK CSS px cell of the AREA square around a point, as the canvas was last drawn.
// With a wave, the read waits in the page for the cloth to reach WAVE_READ_SECONDS of the wave, and reads that same frame: the
// cloth's clock and the canvas always belong to the same draw. Returns the blocks and the cloth time read.
async function readBlocks(canvas,p,wave){
 return canvas.evaluate((c,q)=>new Promise(resolve=>{
  const read=()=>{
   const w=c.width,h=c.height,gl=c.getContext('webgl2');
   const r=c.getBoundingClientRect();
   const sx=w/r.width,sy=h/r.height;
   const cx=Math.round((q.x-r.left)*sx),cy=Math.round(h-1-(q.y-r.top)*sy);
   const half=Math.round(q.area/2*sx);
   const bw=half*2,bh=half*2;
   const px=new Uint8Array(bw*bh*4);
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);
   gl.readPixels(cx-half,cy-half,bw,bh,gl.RGBA,gl.UNSIGNED_BYTE,px);
   const B=Math.max(1,Math.round(q.block*sx)),out=[];
   for(let by=0;by+B<=bh;by+=B)for(let bx=0;bx+B<=bw;bx+=B){
    let s=0;
    for(let y=0;y<B;y++)for(let x=0;x<B;x++){const i=((by+y)*bw+bx+x)*4;s+=(.2126*px[i]+.7152*px[i+1]+.0722*px[i+2])/255;}
    out.push(s/(B*B));
   }
   return out;
  };
  if(!q.wave){resolve({seconds:null,blocks:read()});return;}
  const tick=()=>{
   const t=c.threadPreview.clock()-q.wave.start;
   if(t>=q.wave.seconds)resolve({seconds:t,blocks:read()});else requestAnimationFrame(tick);
  };
  tick();
 }),{x:p.x,y:p.y,area:AREA,block:BLOCK,wave});
}

// Per block, the pressed or waved luminance as a share of its rest luminance, with the floor applied to the rest value. The worst
// (lowest) of them is what the check reads.
function worstRatio(rest,after){
 let worst=Infinity;
 for(let i=0;i<rest.length;i++){const r=Math.max(rest[i],LUMA_FLOOR);worst=Math.min(worst,after[i]/r);}
 return worst;
}

function meanOf(a){return a.reduce((s,v)=>s+v,0)/a.length;}

// The check reads the touched area on one frame. A block that is near black fails it whatever the rest of the square looks like.
function expectNoBlackSpot(rest,after,what,minVisible=MIN_VISIBLE){
 const worst=worstRatio(rest,after);
 console.log(`${what}: worst block ratio ${worst.toFixed(3)}, mean change ${(meanOf(after)-meanOf(rest)).toFixed(3)}`);
 expect(worst,`${what}: lowest block as a share of its rest luminance (floor ${LUMA_FLOOR})`).toBeGreaterThanOrEqual(MIN_RATIO);
 expect(Math.abs(meanOf(after)-meanOf(rest)),`${what}: change in the touched area's mean luminance`).toBeGreaterThanOrEqual(minVisible);
}

for(const viewport of VIEWPORTS){
for(const {name,fabric} of FABRICS){
test.describe(`${fabric} cloth at ${viewport.width}x${viewport.height} at ${viewport.dpr}x`,()=>{
test.use({viewport:{width:viewport.width,height:viewport.height},deviceScaleFactor:viewport.dpr});

test(`a press on the ${name} cloth leaves no near-black spot, and the dent is still visible`,async({page})=>{
 const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available in this browser');
 const canvas=await openFabric3d(page,fabric,{width:viewport.width,height:viewport.height});
 await expect(canvas).toHaveAttribute('data-dent','0.000');
 const at=await bareClothPoint(canvas);
 const rest=(await readBlocks(canvas,at)).blocks;
 await page.mouse.move(at.x,at.y);
 await page.mouse.down();
 await expect.poll(async()=>Number(await canvas.getAttribute('data-dent')),{timeout:SETTLE_MS}).toBeLessThan(-1);
 await page.waitForTimeout(150);
 const pressed=(await readBlocks(canvas,at)).blocks;
 await page.mouse.up();
 expectNoBlackSpot(rest,pressed,`press on ${name} cloth`,MIN_VISIBLE_PRESS);
});

test(`a wave over the ${name} cloth leaves no near-black spot, and the ripple is still visible`,async({page})=>{
 const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available in this browser');
 const canvas=await openFabric3d(page,fabric,{width:viewport.width,height:viewport.height});
 const at=await bareClothPoint(canvas);
 const rest=(await readBlocks(canvas,at)).blocks;
 await canvas.evaluate(c=>c.threadPreview.wave());
 const start=await canvas.evaluate(c=>c.threadPreview.clock());
 const peak=await readBlocks(canvas,at,{start,seconds:WAVE_READ_SECONDS});
 console.log(`wave over ${name} cloth read at ${peak.seconds.toFixed(3)} s of cloth time`);
 expectNoBlackSpot(rest,peak.blocks,`wave over ${name} cloth`);
});
});
}
}

// A 3 x 3 grid of press points over bare cloth: three rows across the hoop (the top row is the back third, the bottom row the front
// third) and three columns. Each point is the bare-cloth point nearest its grid target that sits at least GRID_CLEAR px from every
// stitch end, so the press's box holds cloth alone, as in the press-shading spec.
const GRID_CLEAR=40;
const GRID_TARGETS=[[.3,.2],[.5,.2],[.7,.2],[.3,.5],[.5,.5],[.7,.5],[.3,.8],[.5,.8],[.7,.8]];
async function gridPoints(canvas){
 const pts=await canvas.evaluate((c,q)=>{
  const {ends}=c.threadPreview.objectEnds();
  const r=c.getBoundingClientRect();
  const stride=Math.max(1,Math.ceil(ends.length/2000));
  const near=[];
  for(let i=0;i<ends.length;i+=stride){const p=c.threadPreview.projectMm(ends[i].x,ends[i].y);if(p)near.push(p);}
  const cands=[];
  for(let x=r.left+q.m;x<=r.right-q.m;x+=8)for(let y=r.top+q.m;y<=r.bottom-q.m;y+=8){
   if(!c.threadPreview.clothUnder(x,y))continue;
   let d=Infinity;for(const p of near)d=Math.min(d,(p.x-x)**2+(p.y-y)**2);
   if(Math.sqrt(d)>=q.clear)cands.push({x,y});
  }
  return q.targets.map(([fx,fy])=>{
   const tx=r.left+fx*r.width,ty=r.top+fy*r.height;
   let best=null;for(const k of cands){const d=(k.x-tx)**2+(k.y-ty)**2;if(!best||d<best.d)best={x:k.x,y:k.y,d};}
   return best?{x:best.x,y:best.y}:null;
  });
 },{m:AREA/2+4,clear:GRID_CLEAR,targets:GRID_TARGETS});
 pts.forEach((p,i)=>expect(p,`grid point ${i+1} is bare cloth`).not.toBeNull());
 return pts;
}

// Presses at each grid point in turn, checking the touched area after each: the same floor and visibility as the single press.
async function pressEachGridPoint(page,canvas,fabricName){
 const pts=await gridPoints(canvas);
 for(let i=0;i<pts.length;i++){
  const at=pts[i];
  const rest=(await readBlocks(canvas,at)).blocks;
  await page.mouse.move(at.x,at.y);
  await page.mouse.down();
  await expect.poll(async()=>Number(await canvas.getAttribute('data-dent')),{timeout:SETTLE_MS}).toBeLessThan(-1);
  await page.waitForTimeout(150);
  const pressed=(await readBlocks(canvas,at)).blocks;
  await page.mouse.up();
  expectNoBlackSpot(rest,pressed,`press ${i+1} of 9 on ${fabricName} cloth`,MIN_VISIBLE_PRESS);
  await expect.poll(async()=>Number(await canvas.getAttribute('data-dent')),{timeout:SETTLE_MS}).toBeGreaterThan(-0.05);
 }
}

const GRID_FABRICS=[{name:'woven',fabric:'woven'},{name:'knit',fabric:'knit'},{name:'towel',fabric:'towel'},{name:'denim',fabric:'denim'}];
for(const viewport of [{width:390,height:844,dpr:3},{width:1440,height:900,dpr:2}]){
for(const {name,fabric} of GRID_FABRICS){
test.describe(`press grid on ${fabric} cloth at ${viewport.width}x${viewport.height} at ${viewport.dpr}x`,()=>{
test.use({viewport:{width:viewport.width,height:viewport.height},deviceScaleFactor:viewport.dpr});
test(`presses across a 3 x 3 grid leave no near-black spot on the ${name} cloth`,async({page})=>{
 test.setTimeout(900000);
 const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available in this browser');
 const canvas=await openFabric3d(page,fabric,{width:viewport.width,height:viewport.height});
 await expect(canvas).toHaveAttribute('data-dent','0.000');
 await pressEachGridPoint(page,canvas,name);
});
});
}
}

// The metric's own control: a nine-block near-black spot must fail the ratio and a frame that is unchanged must pass.
test('the ratio check fails a near-black spot and passes an unchanged area',()=>{
 const rest=Array.from({length:36},(_,i)=>0.5+(i%5)*0.01);
 const spot=rest.map((v,i)=>i<9?0.05:v);
 expect(worstRatio(rest,spot)).toBeLessThan(MIN_RATIO);
 expect(worstRatio(rest,rest)).toBeGreaterThanOrEqual(MIN_RATIO);
});

test('a press\'s darkest visible share is held to the limit its caller passes',()=>{
 const rest=Array.from({length:36},(_,i)=>0.5+(i%5)*0.01);
 // Every block drops by the same amount, so the mean change equals the drop and the ratio stays above MIN_RATIO.
 // The drop sits between the press limit (0.025) and the default (0.03), so only the caller's limit decides.
 const dimmed=rest.map(v=>v-0.027);
 expect(()=>expectNoBlackSpot(rest,dimmed,'synthetic press',MIN_VISIBLE_PRESS)).not.toThrow();
 expect(()=>expectNoBlackSpot(rest,dimmed,'synthetic press at the default limit',MIN_VISIBLE)).toThrow();
});
