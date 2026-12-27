import {test,expect} from '@playwright/test';
import {openFabric3d} from './preview3d-fabric-helpers.js';

// Two checks on the wave's shading, read per 16 CSS px block over the same 96 px square the darkness check uses.
// Still cloth: two reads taken before any wave differ by at most 2 levels (identical at 1440x900).
// Wave: at the wave's peak, no block is more than 2 levels brighter than the same block at rest. A wave only shades the cloth
// in its own colour, so it must never lift a block above its rest look. Levels are 0 to 255 Rec. 709 luminance.

const AREA=96;
const BLOCK=16;
const WAVE_READ_SECONDS=0.75;
const MAX_LEVELS_STILL=2;
const MAX_LEVELS_BRIGHTER=2;

test.setTimeout(300000);

const VIEWPORTS=[{width:390,height:844,dpr:3},{width:844,height:390,dpr:3},{width:1440,height:900,dpr:2}];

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

// Mean Rec. 709 luminance in levels (0 to 255) of each BLOCK x BLOCK CSS px cell of the AREA square around a point. With a wave,
// the read waits in the page for the cloth to reach `wave.seconds` of its own clock and reads that same frame.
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
    for(let y=0;y<B;y++)for(let x=0;x<B;x++){const i=((by+y)*bw+bx+x)*4;s+=.2126*px[i]+.7152*px[i+1]+.0722*px[i+2];}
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

for(const viewport of VIEWPORTS){
test.describe(`wave shading at ${viewport.width}x${viewport.height} at ${viewport.dpr}x`,()=>{
test.use({viewport:{width:viewport.width,height:viewport.height},deviceScaleFactor:viewport.dpr});

test('two reads of still cloth differ by at most 2 levels per block, identical at 1440x900',async({page})=>{
 const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available in this browser');
 const canvas=await openFabric3d(page,'woven',{width:viewport.width,height:viewport.height});
 const at=await bareClothPoint(canvas);
 const first=(await readBlocks(canvas,at)).blocks;
 const second=(await readBlocks(canvas,at)).blocks;
 let worst=0;
 for(let i=0;i<first.length;i++)worst=Math.max(worst,Math.abs(second[i]-first[i]));
 console.log(`still cloth at ${viewport.width}x${viewport.height}: largest block difference ${worst.toFixed(2)} levels`);
 expect(worst,'largest block difference between two rest reads, in levels').toBeLessThanOrEqual(MAX_LEVELS_STILL);
 if(viewport.width===1440)expect(worst,'rest reads at 1440x900 are identical').toBe(0);
});

test('no block at the wave peak is more than 2 levels brighter than its rest look',async({page})=>{
 const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available in this browser');
 const canvas=await openFabric3d(page,'woven',{width:viewport.width,height:viewport.height});
 const at=await bareClothPoint(canvas);
 const rest=(await readBlocks(canvas,at)).blocks;
 await canvas.evaluate(c=>c.threadPreview.wave());
 const start=await canvas.evaluate(c=>c.threadPreview.clock());
 const peak=await readBlocks(canvas,at,{start,seconds:WAVE_READ_SECONDS});
 let worst=0;
 for(let i=0;i<rest.length;i++)worst=Math.max(worst,peak.blocks[i]-rest[i]);
 console.log(`wave peak at ${viewport.width}x${viewport.height} read at ${peak.seconds.toFixed(3)} s: largest brightening ${worst.toFixed(2)} levels`);
 expect(worst,'largest block brightening over rest at the wave peak, in levels').toBeLessThanOrEqual(MAX_LEVELS_BRIGHTER);
});
});
}
