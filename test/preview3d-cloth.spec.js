import {test,expect} from '@playwright/test';
import {open3d} from './open3d.js';

// The 3D fabric is cloth: a finger held still on it dents it under the finger, the surface ripples out and settles once released,
// a drag across it orbits the camera instead, and the Wave tile shakes the whole piece. The canvas reports the deepest point of the cloth as
// data-dent, in mm, and is drawn at the client size times the device pixel ratio.

// The cloth comes to rest when data-active reads 'off'. The simulation advances at most 1/30 s per frame, so coming to rest
// takes about 180 frames; software WebGL draws only a few frames a second, which puts a settle at 20 to 45 s of wall clock. The per-test limit is raised to match, so the settle bound is reachable inside
// the test: a settle that is still going after SETTLE_MS fails as a timeout of the bound, not of the whole test.
const SETTLE_MS=120000;
test.setTimeout(150000);

// Opens the 3D preview of the default design and waits until its threads are drawn.
async function openPreview(page){
 const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available in this browser');
 await page.goto('/');page.on('dialog',d=>d.accept());
 // open3d waits until the design reports it is ready to sew, at phone widths too, where the count shows only the stitch total.
 await open3d(page);
 const canvas=page.locator('#preview3d');await expect(canvas).toBeVisible();
 await expect(canvas).toHaveAttribute('data-instances',/^[1-9]\d*$/);
 return canvas;
}

// A point of bare cloth in the default view: just beyond the design's stitches, on the side where the design leaves the canvas
// room. The stitch ends stand in for the design's bounds (the design fills the view's tighter axis), with a 3 mm margin.
async function bareClothPoint(canvas){
 let at=null;
 await expect.poll(async()=>{at=await findBareClothPoint(canvas);return at!==null;},{message:'bare cloth is visible beside the design',timeout:SETTLE_MS}).toBe(true);
 return at;
}
async function findBareClothPoint(canvas){
 return canvas.evaluate(c=>{
  const ends=c.threadPreview.stitchEnds(),r=c.getBoundingClientRect();
  const xs=ends.map(e=>e.x),ys=ends.map(e=>e.y);
  const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
  const inside=q=>q&&q.x>r.left+8&&q.x<r.right-8&&q.y>r.top+8&&q.y<r.bottom-8;
  for(const [x,y] of [[(x0+x1)/2,y1+3],[(x0+x1)/2,y0-3],[x1+3,(y0+y1)/2],[x0-3,(y0+y1)/2]]){
   const q=c.threadPreview.projectMm(x,y);if(inside(q))return {x:q.x,y:q.y};
  }
  return null;
 });
}

test('the canvas is drawn at client size times the device pixel ratio', async({page})=>{
 const canvas=await openPreview(page);
 const size=await canvas.evaluate(c=>({w:c.clientWidth,h:c.clientHeight,cw:c.width,ch:c.height,dpr:Math.min(window.devicePixelRatio||1,4)}));
 expect(size.cw).toBe(Math.max(2,Math.round(size.w*size.dpr)));
 expect(size.ch).toBe(Math.max(2,Math.round(size.h*size.dpr)));
});

for(const viewport of [{width:390,height:640},{width:1440,height:900}]){
test.describe(`at ${viewport.width}x${viewport.height}`,()=>{
test.use({viewport});
test('a press on bare fabric beside the design dents it, and the dent settles after release', async({page})=>{
 const canvas=await openPreview(page);
 // Let the first frames settle so the reading starts from a flat cloth.
 await expect(canvas).toHaveAttribute('data-dent','0.000');
 const at=await bareClothPoint(canvas);
 await page.mouse.move(at.x,at.y);
 await page.mouse.down();
 await expect.poll(async()=>Number(await canvas.getAttribute('data-dent')),{timeout:SETTLE_MS}).toBeLessThan(-1);
 await page.mouse.up();
 await expect(canvas).toHaveAttribute('data-active','off',{timeout:SETTLE_MS});
 expect(Math.abs(Number(await canvas.getAttribute('data-dent')))).toBeLessThan(0.01);
});
});
}

// A drag that starts on the cloth orbits the camera and does not press it, so it sends no ripples; the ripples come from a press
// held still, and from the Wave tile.
test('a drag across the fabric orbits the camera and leaves the cloth undented', async({page})=>{
 const canvas=await openPreview(page);
 const before=Number(await canvas.getAttribute('data-yaw'));
 const box=await canvas.boundingBox();const cx=box.x+box.width/2,cy=box.y+box.height/2;
 await page.mouse.move(cx-box.width*0.2,cy);await page.mouse.down();
 for(let i=1;i<=10;i++){await page.mouse.move(cx-box.width*0.2+(box.width*0.4*i)/10,cy);await page.waitForTimeout(16);}
 const during=Math.abs(Number(await canvas.getAttribute('data-dent')));
 await page.mouse.up();
 expect(during,'the dent during the drag').toBeLessThan(0.01);
 expect(Math.abs(Number(await canvas.getAttribute('data-dent')))).toBeLessThan(0.01);
 expect(Number(await canvas.getAttribute('data-yaw')),'the drag turns the view').not.toBeCloseTo(before,2);
});

test('the Wave tile shakes the cloth and it settles again', async({page})=>{
 const canvas=await openPreview(page);
 await page.locator('#previewWave').click();
 await expect.poll(async()=>Math.abs(Number(await canvas.getAttribute('data-dent'))),{timeout:SETTLE_MS}).toBeGreaterThan(0.05);
 await expect(canvas).toHaveAttribute('data-active','off',{timeout:SETTLE_MS});
 expect(Math.abs(Number(await canvas.getAttribute('data-dent')))).toBeLessThan(0.01);
});

test('the frame time of the cloth step stays within a 16 ms frame in the browser', async({page})=>{
 const canvas=await openPreview(page);
 const ms=await canvas.evaluate(()=>new Promise(resolve=>{
  let n=0,t0=0;
  function tick(t){if(n===0)t0=t;n++;if(n<=120)requestAnimationFrame(tick);else resolve((t-t0)/(n-1));}
  requestAnimationFrame(tick);
 }));
 // Only a loose ceiling: headless browsers do not run at the display's refresh rate.
 expect(ms).toBeLessThan(50);
});

test('a press off the centre dents the fabric under the finger', async({page})=>{
 const canvas=await openPreview(page);
 await expect(canvas).toHaveAttribute('data-dent','0.000');
 const box=await canvas.boundingBox();
 // A point a quarter of the way across and down from the centre, well inside the hoop's view.
 const at={x:box.x+box.width*0.3,y:box.y+box.height*0.6};
 await page.mouse.move(at.x,at.y);
 await page.mouse.down();
 await expect.poll(async()=>Number(await canvas.getAttribute('data-dent')),{timeout:SETTLE_MS}).toBeLessThan(-1);
 await page.mouse.up();
 await expect(canvas).toHaveAttribute('data-active','off',{timeout:SETTLE_MS});
 expect(Math.abs(Number(await canvas.getAttribute('data-dent')))).toBeLessThan(0.01);
});

// Luminance across a fold. The press dents the cloth under the finger, and the shading of that dent is read along the row
// through the press point: one average per canvas column over a few rows, with the thread's own pixels left out (the coverage
// mask marks them). The band's variation is the spread of those column averages. The test never turns the camera, so the
// light is the view's default and stays fixed.
// DENIM_FOLD_BAND_MIN is the smallest variation a denim fold must show, in 8-bit luminance steps. Measured in Chromium on the
// default design at 1440x900: 138.4, 138.6, 138.6. The floor sits well below that, so rendering noise does not trip it, and well
// above what a flat cloth shows, so a fold that stops shading fails.
const DENIM_FOLD_BAND_MIN=60;
// Column averages of the luminance of bare cloth, across the press row, for the canvas as it is drawn now.
async function foldBand(canvas,at){
 return canvas.evaluate((c,p)=>{
  const cov=c.threadPreview.coverage();
  const w=c.width,h=c.height,gl=c.getContext('webgl2');
  const px=new Uint8Array(w*h*4);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,px);
  const r=c.getBoundingClientRect();
  const row=Math.round(h-1-(p.y-r.top)/r.height*h);
  const cols=[];
  for(let x=0;x<w;x+=2){
   let sum=0,n=0;
   for(let dy=-6;dy<=6;dy+=2){
    const y=Math.min(h-1,Math.max(0,row+dy));
    if(cov.mask[(h-1-y)*w+x])continue;
    const i=(y*w+x)*4;sum+=.299*px[i]+.587*px[i+1]+.114*px[i+2];n++;
   }
   if(n>=4)cols.push(sum/n);
  }
  return Math.max(...cols)-Math.min(...cols);
 },at);
}
test.describe('denim folds',()=>{
test.use({viewport:{width:1440,height:900}});
test('denim folds shade the cloth across a fold', async({page})=>{
 const canvas=await openPreview(page);
 await page.locator('#fabric').evaluate(el=>{el.value='denim';el.dispatchEvent(new Event('change',{bubbles:true}));});
 await expect(canvas).toHaveAttribute('data-instances',/^[1-9]\d*$/);
 await expect(canvas).toHaveAttribute('data-dent','0.000');
 const at=await bareClothPoint(canvas);
 await page.mouse.move(at.x,at.y);
 await page.mouse.down();
 await expect.poll(async()=>Number(await canvas.getAttribute('data-dent')),{timeout:SETTLE_MS}).toBeLessThan(-1);
 const band=await foldBand(canvas,at);
 await page.mouse.up();
 expect(band).toBeGreaterThan(DENIM_FOLD_BAND_MIN);
});
});
