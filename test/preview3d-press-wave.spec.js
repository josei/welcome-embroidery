import {test,expect} from '@playwright/test';
import {open3d} from './open3d.js';

// A press that has been released must leave no dark mark behind. A wave that later runs through the old press point must look
// like the same wave run on a cloth that was never pressed: at its peak, the 100 px box around that point may not darken, against
// that unpressed peak, by 25 levels in more than 2 % of its 8 px blocks. A wave's own troughs darken cloth at any point, so the
// comparison is with the same wave on unpressed cloth, not with the flat rest look. The checks read the canvas pixels, as the
// wave's own shading check does.

const BOX=100;
const DARK_LEVELS=25;
const MAX_DARK_SHARE=0.02;
const PEAK_CLOTH_SECONDS=0.6;
const SETTLE_MS=120000;

test.setTimeout(300000);

async function openPreview(page){
 const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available in this browser');
 await page.goto('/');page.on('dialog',d=>d.accept());
 await open3d(page);
 const canvas=page.locator('#preview3d');await expect(canvas).toBeVisible();
 await expect(canvas).toHaveAttribute('data-instances',/^[1-9]\d*$/);
 return canvas;
}

// A point of bare cloth inside the hoop, farthest from every stitch end, so no stitch shadow lies in the box.
async function bareClothPoint(canvas){
 const at=await canvas.evaluate((c,{m,BOXPX})=>{
  const {ends}=c.threadPreview.objectEnds();
  const r=c.getBoundingClientRect();
  const stride=Math.max(1,Math.ceil(ends.length/2000));
  const pts=[];
  for(let i=0;i<ends.length;i+=stride){const p=c.threadPreview.projectMm(ends[i].x,ends[i].y);if(p)pts.push(p);}
  let best=null;
  const half=BOXPX/2;
  // The whole box must be bare cloth: its edges, not only its centre, lie inside the hoop, so no hoop edge or backdrop is read.
  const onCloth=(x,y)=>{for(let k=-half;k<=half;k+=8){if(!c.threadPreview.clothUnder(x+k,y-half)||!c.threadPreview.clothUnder(x+k,y+half)||!c.threadPreview.clothUnder(x-half,y+k)||!c.threadPreview.clothUnder(x+half,y+k))return false;}return true;};
  for(let x=r.left+m;x<=r.right-m;x+=8)for(let y=r.top+m;y<=r.bottom-m;y+=8){
   if(!onCloth(x,y))continue;
   let d=Infinity;for(const p of pts)d=Math.min(d,(p.x-x)**2+(p.y-y)**2);
   if(!best||d>best.d)best={x,y,d};
  }
  return best?{x:best.x,y:best.y,clearance:Math.sqrt(best.d)}:null;
 },{m:BOX/2+4,BOXPX:BOX});
 expect(at,'bare cloth is visible on the canvas').not.toBeNull();
 expect(at.clearance,'clearance from the nearest stitch end').toBeGreaterThan(BOX/2);
 return at;
}

// Luminance of the canvas pixels in a BOX-px square centred on a screen point, averaged into 8 px blocks, as the canvas was last drawn.
async function readBox(canvas,p){
 return canvas.evaluate((c,q)=>{
  const w=c.width,h=c.height,gl=c.getContext('webgl2');
  const r=c.getBoundingClientRect();
  const sx=w/r.width,sy=h/r.height;
  const cx=Math.round((q.x-r.left)*sx),cy=Math.round(h-1-(q.y-r.top)*sy);
  const half=Math.round(q.box/2*sx);
  const bw=half*2,bh=half*2;
  const px=new Uint8Array(bw*bh*4);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.readPixels(cx-half,cy-half,bw,bh,gl.RGBA,gl.UNSIGNED_BYTE,px);
  const lum=new Float32Array(bw*bh);
  for(let i=0;i<bw*bh;i++)lum[i]=.299*px[i*4]+.587*px[i*4+1]+.114*px[i*4+2];
  const B=Math.max(1,Math.round(8*sx)),out=[];
  for(let by=0;by+B<=bh;by+=B)for(let bx=0;bx+B<=bw;bx+=B){let s=0;for(let y=0;y<B;y++)for(let x=0;x<B;x++)s+=lum[(by+y)*bw+bx+x];out.push(s/(B*B));}
  return out;
 },{x:p.x,y:p.y,box:BOX});
}

// Runs a wave on the cloth as it is now and returns the box's blocks at the wave's peak.
async function wavePeak(canvas,at){
 await canvas.evaluate(c=>c.threadPreview.wave());
 const start=await canvas.evaluate(c=>c.threadPreview.clock());
 await expect.poll(async()=>await canvas.evaluate(c=>c.threadPreview.clock())-start,{timeout:SETTLE_MS}).toBeGreaterThanOrEqual(PEAK_CLOTH_SECONDS);
 return readBox(canvas,at);
}

// Share of blocks in `after` at least `levels` darker than the same block in `before`.
function darkerShare(before,after,levels){
 let n=0;
 for(let i=0;i<before.length;i++)if(before[i]-after[i]>=levels)n++;
 return n/before.length;
}

// The control for the metric: nine 8 px blocks, each 30 levels darker, must be caught; an unchanged frame must not be.
test('the block check flags a planted dark spot of nine blocks and passes an unchanged frame',()=>{
 const rest=Array.from({length:144},(_,i)=>100+(i%7));
 const spot=rest.map((v,i)=>i<9?v-30:v);
 expect(darkerShare(rest,spot,DARK_LEVELS)).toBeGreaterThan(MAX_DARK_SHARE);
 expect(darkerShare(rest,rest,DARK_LEVELS)).toBe(0);
});

for(const viewport of [{width:390,height:844},{width:844,height:390}]){
test.describe(`at ${viewport.width}x${viewport.height}`,()=>{
test.use({viewport,deviceScaleFactor:3});
test('after a press is released, a wave at its peak leaves no dark spot at the press point',async({page})=>{
 const canvas=await openPreview(page);
 const at=await bareClothPoint(canvas);
 // The wave on unpressed cloth is the reference: the same wave, at the same point, on the same cloth.
 const plain=await wavePeak(canvas,at);
 await page.reload();
 const pressedCanvas=await openPreview(page);
 const at2=await bareClothPoint(pressedCanvas);
 await page.mouse.move(at2.x,at2.y);
 await page.mouse.down();
 await expect.poll(async()=>Number(await pressedCanvas.getAttribute('data-dent')),{timeout:SETTLE_MS}).toBeLessThan(-1);
 await page.mouse.up();
 // The flat look is read once the dent has sprung back to within a hundredth of a millimetre.
 await expect.poll(async()=>Math.abs(Number(await pressedCanvas.getAttribute('data-dent'))),{timeout:SETTLE_MS}).toBeLessThan(0.01);
 const peak=await wavePeak(pressedCanvas,at2);
 const share=darkerShare(plain,peak,DARK_LEVELS);
 expect(share,`share of the box's blocks at least ${DARK_LEVELS} levels darker at the wave's peak than on unpressed cloth`).toBeLessThanOrEqual(MAX_DARK_SHARE);
});
});
}
