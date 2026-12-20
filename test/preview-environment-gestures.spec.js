import {test,expect} from '@playwright/test';
import {open3d} from './open3d.js';

// Touch and mouse gestures in the 3D preview, in both environments. Chromium must be able to launch to run them.
// Each gesture is checked against where the preview draws the touched design point: the preview's own projection
// (threadPreview.projectMm) gives the spot on the page, and the point must stay under the finger within 3 CSS px.

test.use({hasTouch:true});

const ENVIRONMENTS=[['Plain',0],['Studio',1]];

async function openPreview(page,choice){
 await page.goto('/');page.on('dialog',d=>d.accept());
 await open3d(page);
 const canvas=page.locator('#preview3d');
 await expect(canvas).toHaveAttribute('data-instances',/^[1-9]\d*$/);
 if(choice) await page.locator('#previewEnvironment button').nth(choice).click();
 await expect(canvas).toHaveAttribute('data-environment',choice?'studio':'plain');
 return canvas;
}

// The client-space spot under a design point (mm), from the preview's own projection for the last frame.
function spotOf(canvas,x,y){
 return canvas.evaluate((c,p)=>{const q=c.threadPreview.projectMm(p.x,p.y);return q?{x:q.x,y:q.y}:null;},{x,y});
}

async function camera(canvas){
 return canvas.evaluate(c=>({yaw:Number(c.dataset.yaw),zoom:Number(c.dataset.zoom),tx:Number(c.dataset.targetX),ty:Number(c.dataset.targetY)}));
}

async function touch(cdp,type,points){
 await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map((p,id)=>({x:p.x,y:p.y,id}))});
}

async function touchSession(page){
 try{return await page.context().newCDPSession(page);}
 catch{test.skip(true,'touch input is sent over Chromium DevTools');}
}

for(const [name,choice] of ENVIRONMENTS){
 test.describe(`${name} environment`,()=>{
  test('a pinch zooms about the pinch point and keeps it under the fingers',async({page})=>{
   const canvas=await openPreview(page,choice);const cdp=await touchSession(page);
   const before=await camera(canvas);
   // An off-centre design point under the pinch midpoint, so the zoom has to move the target to keep it there.
   const P={x:before.tx+20,y:before.ty};
   const M=await spotOf(canvas,P.x,P.y);
   expect(M,'the design point is on screen').not.toBeNull();
   await touch(cdp,'touchStart',[{x:M.x-30,y:M.y},{x:M.x+30,y:M.y}]);
   for(let i=1;i<=10;i++) await touch(cdp,'touchMove',[{x:M.x-30-8*i,y:M.y},{x:M.x+30+8*i,y:M.y}]);
   await touch(cdp,'touchEnd',[]);
   const after=await camera(canvas);
   expect(after.zoom,'spreading the fingers zooms in').toBeGreaterThan(before.zoom*1.5);
   const S=await spotOf(canvas,P.x,P.y);
   expect(Math.hypot(S.x-M.x,S.y-M.y),'the pinch point stays under the fingers').toBeLessThanOrEqual(3);
  });

  test('a two-finger pan keeps the touched point under the fingers',async({page})=>{
   const canvas=await openPreview(page,choice);const cdp=await touchSession(page);
   const before=await camera(canvas);
   const P={x:before.tx+5,y:before.ty-5};
   const M=await spotOf(canvas,P.x,P.y);
   await touch(cdp,'touchStart',[{x:M.x-30,y:M.y},{x:M.x+30,y:M.y}]);
   for(let i=1;i<=10;i++) await touch(cdp,'touchMove',[{x:M.x-30+6*i,y:M.y+4*i},{x:M.x+30+6*i,y:M.y+4*i}]);
   await touch(cdp,'touchEnd',[]);
   const S=await spotOf(canvas,P.x,P.y);
   expect(Math.hypot(S.x-(M.x+60),S.y-(M.y+40)),'the touched point moved with the fingers').toBeLessThanOrEqual(3);
  });

  test('a drag orbits and Reset returns the view',async({page})=>{
   const canvas=await openPreview(page,choice);
   const before=await camera(canvas);
   const box=await canvas.boundingBox();
   await page.mouse.move(box.x+6,box.y+6);await page.mouse.down();await page.mouse.move(box.x+86,box.y+6,{steps:8});await page.mouse.up();
   expect((await camera(canvas)).yaw).not.toBeCloseTo(before.yaw,2);
   await page.getByRole('button',{name:/^(Reset the camera|Restablecer la cámara)$/}).click();
   await expect.poll(async()=>Math.abs((await camera(canvas)).yaw-before.yaw)).toBeLessThan(0.01);
  });
 });
}

// The Studio module is loaded only in Studio, and the canvas's camera is the same object in both: switching keeps yaw and zoom.
test('the camera state is the same after switching environments and back',async({page})=>{
 const canvas=await openPreview(page,0);
 const before=await camera(canvas);
 await page.locator('#previewEnvironment button').nth(1).click();
 await expect(canvas).toHaveAttribute('data-environment','studio');
 const inStudio=await camera(canvas);
 expect(inStudio.yaw).toBeCloseTo(before.yaw,3);expect(inStudio.zoom).toBeCloseTo(before.zoom,3);
 await page.locator('#previewEnvironment button').nth(0).click();
 await expect(canvas).toHaveAttribute('data-environment','plain');
 const back=await camera(canvas);
 expect(back.yaw).toBeCloseTo(before.yaw,3);expect(back.zoom).toBeCloseTo(before.zoom,3);
});
// Safari's own gesture events are checked in test/preview-environment-webkit.spec.js, which runs in the WebKit project.
