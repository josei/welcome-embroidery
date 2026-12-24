import {test,expect} from '@playwright/test';
import {open3d} from './open3d.js';

// A press on bare cloth must read as a dent by eye, not only in the numbers. The checks read the canvas pixels. While the cloth is
// pressed, at least 8 % of the 100 px box around the finger changes by 12 levels or more, and the darkest pixel sits within 15 px of
// the dent's floor: the finger's tip sinks to the floor, which the camera draws lower than the surface point under the finger. Once
// released, the box is back to within 1 % of its flat look inside 1.5 s.

const SETTLE_MS=120000;
test.setTimeout(150000);
const BOX=100;

async function openPreview(page){
 const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available in this browser');
 await page.goto('/');page.on('dialog',d=>d.accept());
 await open3d(page);
 const canvas=page.locator('#preview3d');await expect(canvas).toBeVisible();
 await expect(canvas).toHaveAttribute('data-instances',/^[1-9]\d*$/);
 return canvas;
}

// The point of bare cloth inside the hoop and farthest from every stitch end. Returns its screen point (CSS px) and its design point
// (mm). The box around a press has to show cloth alone: a stitch's shadow in the box would be the darkest pixel, not the dent.
async function bareClothPoint(canvas){
 const at=await canvas.evaluate((c,m)=>{
  const {ends}=c.threadPreview.objectEnds();
  const r=c.getBoundingClientRect();
  const stride=Math.max(1,Math.ceil(ends.length/2000));
  const pts=[];
  for(let i=0;i<ends.length;i+=stride){const p=c.threadPreview.projectMm(ends[i].x,ends[i].y);if(p)pts.push(p);}
  let best=null;
  for(let x=r.left+m;x<=r.right-m;x+=8)for(let y=r.top+m;y<=r.bottom-m;y+=8){
   const mm=c.threadPreview.clothUnder(x,y);if(!mm)continue;
   let d=Infinity;for(const p of pts)d=Math.min(d,(p.x-x)**2+(p.y-y)**2);
   if(!best||d>best.d)best={x,y,d,mm};
  }
  return best?{x:best.x,y:best.y,clearance:Math.sqrt(best.d),mm:best.mm}:null;
 },BOX/2+4);
 expect(at,'bare cloth is visible on the canvas').not.toBeNull();
 expect(at.clearance,'clearance from the nearest stitch end').toBeGreaterThan(BOX/2);
 return at;
}

// The luminance of the canvas pixels in a box of BOX CSS pixels centred on a screen point, as the canvas was last drawn.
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
  return {lum:Array.from(lum),bw,bh,dpr:sx};
 },{x:p.x,y:p.y,box:BOX});
}

// The share of box pixels that changed luminance by at least 12 levels against a reference read.
function changedShare(before,after){
 let n=0;
 for(let i=0;i<before.lum.length;i++)if(Math.abs(before.lum[i]-after.lum[i])>=12)n++;
 return n/before.lum.length;
}

// The darkest box pixel, as a CSS-pixel offset (right, down) from the box's centre. Rows count from the bottom, as the GL read does.
function darkestOffset(box){
 let best=Infinity,at=0;
 for(let i=0;i<box.lum.length;i++)if(box.lum[i]<best){best=box.lum[i];at=i;}
 const col=at%box.bw,row=Math.floor(at/box.bw);
 return {dx:(col-box.bw/2)/box.dpr,dy:(box.bh/2-row)/box.dpr};
}

for(const viewport of [{width:390,height:844,dpr:3},{width:1440,height:900,dpr:2}]){
test.describe(`at ${viewport.width}x${viewport.height} at ${viewport.dpr}x`,()=>{
test.use({viewport:{width:viewport.width,height:viewport.height},deviceScaleFactor:viewport.dpr});
test('a press on bare cloth changes the look of the cloth under the finger, and it is back flat after release',async({page})=>{
 const canvas=await openPreview(page);
 await expect(canvas).toHaveAttribute('data-dent','0.000');
 const at=await bareClothPoint(canvas);
 const before=await readBox(canvas,at);
 await page.mouse.move(at.x,at.y);
 await page.mouse.down();
 await expect.poll(async()=>Number(await canvas.getAttribute('data-dent')),{timeout:SETTLE_MS}).toBeLessThan(-1);
 await page.waitForTimeout(150);
 const pressed=await readBox(canvas,at);
 expect(changedShare(before,pressed),'share of the box changed by a press').toBeGreaterThanOrEqual(0.08);
 const floor=await canvas.evaluate((c,m)=>{
  const p=c.threadPreview.projectMm(m[0],m[1],Number(c.dataset.dent));
  return p?{x:p.x,y:p.y}:null;
 },at.mm);
 expect(floor,'the dent floor is on screen').not.toBeNull();
 const d=darkestOffset(pressed);
 const miss=Math.hypot(d.dx-(floor.x-at.x),d.dy-(floor.y-at.y));
 expect(miss,'darkest pixel distance from the dent floor, in CSS px').toBeLessThanOrEqual(15);
 await page.mouse.up();
 // The 1.5 s is the cloth's own clock, not the wall clock: a software-rendered frame can take longer than the cloth's whole settle.
 const clock0=await canvas.evaluate(c=>c.threadPreview.clock());
 let share=1,clock=clock0;
 for(let t=0;share>=0.01&&t<400;t++){
  share=changedShare(before,await readBox(canvas,at));
  clock=await canvas.evaluate(c=>c.threadPreview.clock());
  if(share>=0.01)await page.waitForTimeout(50);
 }
 expect(share,'share of the box still changed after release').toBeLessThan(0.01);
 expect(clock-clock0,'cloth time from release until the box is flat').toBeLessThanOrEqual(1.5);
});
});
}
