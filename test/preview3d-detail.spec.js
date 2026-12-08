import {test,expect} from '@playwright/test';

// The 3D preview draws at the screen's device pixel ratio, and zooming or the loupe redraws the scene rather than enlarging
// the pixels already on screen, so the thread and fabric gain detail as the camera gets closer.

// Opens the 3D preview of the default design and waits until its threads are drawn.
async function openPreview(page){
 const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available in this browser');
 await page.goto('/');page.on('dialog',d=>d.accept());
 await expect(page.locator('#count')).toContainText('Ready to sew');
 await page.locator('[data-view=preview]').click();
 const canvas=page.locator('#preview3d');await expect(canvas).toBeVisible();
 await expect(canvas).toHaveAttribute('data-instances',/^[1-9]\d*$/);
 return canvas;
}

test.describe('device pixels',()=>{
 test.use({deviceScaleFactor:3});
 test('the 3D buffer is the canvas CSS size times a 3x screen, with no cap below 3',async({page})=>{
  const canvas=await openPreview(page);
  const ratio=await canvas.evaluate(c=>c.width/c.clientWidth);
  expect(Math.abs(ratio-3)).toBeLessThan(0.01);
 });
});

test('zooming in adds detail the 1x view does not have',async({page})=>{
 const canvas=await openPreview(page);
 // The camera is at its start (zoom 1). Zoom to the limit at the design's centre, where the camera looks.
 const box=await canvas.boundingBox();await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
 await page.mouse.wheel(0,-1500);
 // One wheel notch is about 9.5x, so the zoom lands past 8x (the limit is now 100x); the crops below use the zoom it reached.
 await expect.poll(async()=>Number(await canvas.getAttribute('data-zoom'))).toBeGreaterThanOrEqual(8);
 const zoomReached=Number(await canvas.getAttribute('data-zoom'));
 // A central square of the zoom-N frame, against the same square of the zoom-1 frame enlarged N times.
 const side=await canvas.evaluate((c,z)=>Math.min(c.width,c.height)/z,zoomReached);
 const zoomed=await canvas.evaluate((c,side)=>{
  const s=Math.round(side),x0=Math.round((c.width-s)/2),y0=Math.round((c.height-s)/2);
  const copy=document.createElement('canvas');copy.width=c.width;copy.height=c.height;const cx=copy.getContext('2d');cx.drawImage(c,0,0);
  const d=cx.getImageData(x0,y0,s,s).data,L=i=>.3*d[i]+.59*d[i+1]+.11*d[i+2];
  let sum=0,n=0;for(let y=0;y<s-1;y++)for(let x=0;x<s-1;x++){const i=(y*s+x)*4;sum+=Math.abs(L(i+4)-L(i))+Math.abs(L(i+s*4)-L(i));n++;}
  return sum/n;
 },side);
 await page.locator('#previewReset').click();await expect(canvas).toHaveAttribute('data-zoom','1.000');
 const enlarged=await canvas.evaluate((c,{side,z})=>{
  const s=Math.round(side),x0=Math.round((c.width-s)/2),y0=Math.round((c.height-s)/2);
  const out=document.createElement('canvas');out.width=out.height=s*Math.round(z);const ox=out.getContext('2d');ox.imageSmoothingEnabled=false;
  ox.drawImage(c,x0,y0,s,s,0,0,s*Math.round(z),s*Math.round(z));
  const w=s*Math.round(z),d=ox.getImageData(0,0,w,w).data,L=i=>.3*d[i]+.59*d[i+1]+.11*d[i+2];
  let sum=0,n=0;for(let y=0;y<w-1;y++)for(let x=0;x<w-1;x++){const i=(y*w+x)*4;sum+=Math.abs(L(i+4)-L(i))+Math.abs(L(i+w*4)-L(i));n++;}
  return sum/n;
 },{side,z:zoomReached});
 expect(zoomed,'edge detail in the zoom-8 crop').toBeGreaterThan(enlarged);
});

test('the loupe redraws the scene under the pointer, so it has more detail than the pixels it covers enlarged',async({page})=>{
 const canvas=await openPreview(page);
 await page.locator('#showLoupe').click();
 const box=await canvas.boundingBox();await page.mouse.move(box.x+box.width/2,box.y+box.height/2,{steps:3});
 const loupe=page.locator('#preview3dLoupe');await expect(loupe).toBeVisible();
 // The loupe spans 150 CSS px at 8x, so it shows an area 150/8 CSS px across, centred on the pointer.
 const loupeGradient=await loupe.evaluate(c=>{
  const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data,w=c.width,h=c.height,L=i=>.3*d[i]+.59*d[i+1]+.11*d[i+2];
  let sum=0,n=0;for(let y=0;y<h-1;y++)for(let x=0;x<w-1;x++){const i=(y*w+x)*4;sum+=Math.abs(L(i+4)-L(i))+Math.abs(L(i+w*4)-L(i));n++;}
  return sum/n;
 });
 const enlargedGradient=await canvas.evaluate((c,args)=>{
  const k=c.width/c.clientWidth,span=Math.round(150/8*k),ptx=(args.x-c.getBoundingClientRect().left)*k,pty=(args.y-c.getBoundingClientRect().top)*k;
  const out=document.createElement('canvas');out.width=out.height=300;const ox=out.getContext('2d');ox.imageSmoothingEnabled=false;
  ox.drawImage(c,ptx-span/2,pty-span/2,span,span,0,0,300,300);
  const d=ox.getImageData(0,0,300,300).data,L=i=>.3*d[i]+.59*d[i+1]+.11*d[i+2];
  let sum=0,n=0;for(let y=0;y<299;y++)for(let x=0;x<299;x++){const i=(y*300+x)*4;sum+=Math.abs(L(i+4)-L(i))+Math.abs(L(i+1200)-L(i));n++;}
  return sum/n;
 },{x:box.x+box.width/2,y:box.y+box.height/2});
 expect(loupeGradient,'loupe edge detail against the enlarged pixels under it').toBeGreaterThan(enlargedGradient);
});
