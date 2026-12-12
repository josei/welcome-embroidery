import {test,expect} from '@playwright/test';

// At 8x on a satin column, neighbouring satin stitches should lie shoulder to shoulder: the fabric showing between them
// is a small share of the crop. The fabric colour is read from a corner of the crop, where the cloth is bare.
// Needs a browser with WebGL2 and Playwright; it is not part of the node test run.

async function openPreview(page){
 const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available in this browser');
 await page.goto('/');page.on('dialog',d=>d.accept());
 await expect(page.locator('#count')).toContainText('Ready to sew');
 await page.locator('[data-view=preview]').click();
 const canvas=page.locator('#preview3d');await expect(canvas).toBeVisible();
 await expect(canvas).toHaveAttribute('data-instances',/^[1-9]\d*$/);
 return canvas;
}

// Share of pixels in the centre crop that are close to the bare-fabric colour sampled at the crop's corner.
async function fabricShare(canvas){
 return canvas.evaluate(c=>{
  const side=Math.round(Math.min(c.width,c.height)/3),x0=Math.round((c.width-side)/2),y0=Math.round((c.height-side)/2);
  const copy=document.createElement('canvas');copy.width=c.width;copy.height=c.height;const cx=copy.getContext('2d');cx.drawImage(c,0,0);
  const d=cx.getImageData(x0,y0,side,side).data;
  const ref=[d[0],d[1],d[2]];let near=0,n=0;
  for(let i=0;i<d.length;i+=4){n++;if(Math.abs(d[i]-ref[0])+Math.abs(d[i+1]-ref[1])+Math.abs(d[i+2]-ref[2])<24)near++;}
  return near/n;
 });
}

for(const viewport of [{width:390,height:640,deviceScaleFactor:3},{width:1440,height:900,deviceScaleFactor:2}]){
 test(`at 8x on a satin column, fabric shows under 5% between satin stitches at ${viewport.width}x${viewport.height}`,async({browser})=>{
  const context=await browser.newContext({viewport:{width:viewport.width,height:viewport.height},deviceScaleFactor:viewport.deviceScaleFactor});
  const page=await context.newPage();
  try{
   const canvas=await openPreview(page);
   const box=await canvas.boundingBox();await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
   // Zoom in until the camera reaches 8x.
   for(let k=0;k<20;k++){
    if(Number(await canvas.getAttribute('data-zoom'))>=8)break;
    await page.mouse.wheel(0,-300);
   }
   await expect.poll(async()=>Number(await canvas.getAttribute('data-zoom'))).toBeGreaterThanOrEqual(8);
   expect(await fabricShare(canvas)).toBeLessThan(0.05);
  }finally{
   await context.close();
  }
 });
}

// With the 3D view open and zoomed at the canvas centre, the canvas must draw something and the renderer must not
// report a WebGL or shader error. The page exposes no projection of stitch positions, so this does not aim at a
// stitch end, and depth is not asserted.
async function canvasHasInk(canvas){
 return canvas.evaluate(c=>{
  const copy=document.createElement('canvas');copy.width=c.width;copy.height=c.height;const cx=copy.getContext('2d');cx.drawImage(c,0,0);
  const d=cx.getImageData(0,0,c.width,c.height).data;
  for(let i=0;i<d.length;i+=4){if(d[i+3]>0&&(d[i]+d[i+1]+d[i+2])>0)return true;}
  return false;
 });
}

for(const viewport of [{width:390,height:640,deviceScaleFactor:3},{width:1440,height:900,deviceScaleFactor:2}]){
 test(`3D view draws and logs no shader error when zoomed at the centre at ${viewport.width}x${viewport.height}`,async({browser})=>{
  const context=await browser.newContext({viewport:{width:viewport.width,height:viewport.height},deviceScaleFactor:viewport.deviceScaleFactor});
  const page=await context.newPage();
  const errors=[];
  page.on('console',m=>{if(m.type()==='error'&&/shader|webgl/i.test(m.text()))errors.push(m.text());});
  page.on('pageerror',e=>{if(/shader|webgl/i.test(e.message))errors.push(e.message);});
  try{
   const canvas=await openPreview(page);
   const box=await canvas.boundingBox();await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
   for(let k=0;k<20;k++){
    if(Number(await canvas.getAttribute('data-zoom'))>=8)break;
    await page.mouse.wheel(0,-300);
   }
   expect(await canvasHasInk(canvas)).toBe(true);
   expect(errors).toEqual([]);
  }finally{
   await context.close();
  }
 });
}
