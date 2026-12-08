import {test,expect} from '@playwright/test';

// The 3D preview's camera moves by gesture: one finger or a drag orbits, the right button or Shift-drag pans, the wheel and a
// pinch zoom toward the pointer, and two fingers pan with their midpoint. Each gesture is driven here, and the camera's
// target, zoom and orbit angles are read back from the canvas's data attributes.

test.use({hasTouch:true});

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

// The camera as the canvas reports it: orbit angles, zoom, the target in design mm, and the distance to the target.
async function camera(canvas){
 return canvas.evaluate(c=>({
  yaw:Number(c.dataset.yaw),tilt:Number(c.dataset.tilt),zoom:Number(c.dataset.zoom),
  tx:Number(c.dataset.targetX),ty:Number(c.dataset.targetY),distance:Number(c.dataset.distance),
 }));
}

// Sends a touch event with one point per finger, ids 0, 1, ... in the order given.
async function touch(cdp,type,points){
 await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map((p,id)=>({x:p.x,y:p.y,id}))});
}

// Touch input is sent over Chromium's DevTools protocol, so the touch tests skip in other browsers.
async function touchSession(page){
 try{return await page.context().newCDPSession(page);}
 catch{test.skip(true,'touch input is sent over Chromium DevTools');}
}

test.describe('mouse',()=>{
 test('a drag orbits and leaves the target where it was',async({page})=>{
  const canvas=await openPreview(page);const before=await camera(canvas);
  const box=await canvas.boundingBox();const x=box.x+box.width/2,y=box.y+box.height/2;
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+80,y,{steps:8});await page.mouse.up();
  const after=await camera(canvas);
  expect(after.yaw,'dragging right turns the design').not.toBeCloseTo(before.yaw,2);
  expect(after.tx).toBeCloseTo(before.tx,3);expect(after.ty).toBeCloseTo(before.ty,3);expect(after.zoom).toBeCloseTo(before.zoom,3);
 });

 test('a right-button drag pans the target and keeps the orbit angles',async({page})=>{
  const canvas=await openPreview(page);const before=await camera(canvas);
  const box=await canvas.boundingBox();const x=box.x+box.width/2,y=box.y+box.height/2;
  await page.mouse.move(x,y);await page.mouse.down({button:'right'});await page.mouse.move(x+60,y,{steps:8});await page.mouse.up({button:'right'});
  const after=await camera(canvas);
  // The scene follows the pointer: dragging right moves the design right, so the target moves left.
  expect(after.tx,'target moves left, so the design moves right under the pointer').toBeLessThan(before.tx-0.5);
  expect(after.yaw).toBeCloseTo(before.yaw,3);expect(after.tilt).toBeCloseTo(before.tilt,3);expect(after.zoom).toBeCloseTo(before.zoom,3);
 });

 test('a Shift-drag pans the target and keeps the orbit angles',async({page})=>{
  const canvas=await openPreview(page);await page.locator('#previewReset').click();
  const before=await camera(canvas);
  const box=await canvas.boundingBox();const x=box.x+box.width/2,y=box.y+box.height/2;
  await page.keyboard.down('Shift');
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x,y+60,{steps:8});await page.mouse.up();
  await page.keyboard.up('Shift');
  const after=await camera(canvas);
  // Dragging down moves the design down, so the target moves up.
  expect(after.ty,'target moves up, so the design moves down under the pointer').toBeGreaterThan(before.ty+0.5);
  expect(after.yaw).toBeCloseTo(before.yaw,3);expect(after.tilt).toBeCloseTo(before.tilt,3);
 });

 test('the wheel zooms toward the pointer, so the spot under it stays under it',async({page})=>{
  const canvas=await openPreview(page);const before=await camera(canvas);
  const box=await canvas.boundingBox();
  // A point right of centre: the target moves right toward it as the view closes in.
  await page.mouse.move(box.x+box.width*0.8,box.y+box.height/2);await page.mouse.wheel(0,-600);
  const after=await camera(canvas);
  expect(after.zoom).toBeGreaterThan(before.zoom);
  expect(after.distance,'a closer camera is nearer the target').toBeLessThan(before.distance);
  expect(after.tx,'the target moves toward the pointer').toBeGreaterThan(before.tx+0.1);
  expect(after.yaw).toBeCloseTo(before.yaw,3);expect(after.tilt).toBeCloseTo(before.tilt,3);
 });

 test('zoom reaches the point where single stitches fill the view',async({page})=>{
  const canvas=await openPreview(page);
  const box=await canvas.boundingBox();await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
  for(let i=0;i<10;i++){
   if((await canvas.getAttribute('data-zoom'))==='100.000')break;
   await page.mouse.wheel(0,-1500);await page.waitForTimeout(60);
  }
  await expect(canvas).toHaveAttribute('data-zoom','100.000');
 });
});

test.describe('touch',()=>{
 test('one finger orbits and leaves the target where it was',async({page})=>{
  const canvas=await openPreview(page);const cdp=await touchSession(page);
  const before=await camera(canvas);const box=await canvas.boundingBox();
  const x=box.x+box.width/2,y=box.y+box.height/2;
  await touch(cdp,'touchStart',[{x,y}]);
  for(let i=1;i<=8;i++)await touch(cdp,'touchMove',[{x:x+10*i,y}]);
  await touch(cdp,'touchEnd',[]);
  const after=await camera(canvas);
  expect(after.yaw,'one finger turns the design').not.toBeCloseTo(before.yaw,2);
  expect(after.tx).toBeCloseTo(before.tx,3);expect(after.zoom).toBeCloseTo(before.zoom,3);
 });

 test('two fingers pan with their midpoint and keep the orbit angles',async({page})=>{
  const canvas=await openPreview(page);const cdp=await touchSession(page);
  const before=await camera(canvas);const box=await canvas.boundingBox();
  const cx=box.x+box.width/2,cy=box.y+box.height/2;
  const a={x:cx-40,y:cy},b={x:cx+40,y:cy};
  await touch(cdp,'touchStart',[a,b]);
  for(let i=1;i<=8;i++)await touch(cdp,'touchMove',[{x:a.x,y:a.y+8*i},{x:b.x,y:b.y+8*i}]);
  await touch(cdp,'touchEnd',[]);
  const after=await camera(canvas);
  // Both fingers moved down, so the design moves down and the target moves up.
  expect(after.ty,'target moves up with the midpoint').toBeGreaterThan(before.ty+0.5);
  expect(after.tx).toBeCloseTo(before.tx,2);
  expect(after.zoom,'a pan with no change in spread does not zoom').toBeCloseTo(before.zoom,3);
  expect(after.yaw).toBeCloseTo(before.yaw,3);expect(after.tilt).toBeCloseTo(before.tilt,3);
 });

 test('a pinch zooms in centred on the pinch point, and keeps the orbit angles',async({page})=>{
  const canvas=await openPreview(page);const cdp=await touchSession(page);
  const before=await camera(canvas);const box=await canvas.boundingBox();
  // The pinch sits right of centre, so the target moves right as the view closes in on that spot.
  const mx=box.x+box.width*0.7,my=box.y+box.height/2;
  let a={x:mx-30,y:my},b={x:mx+30,y:my};
  await touch(cdp,'touchStart',[a,b]);
  for(let i=1;i<=10;i++){
   a={x:mx-30-8*i,y:my};b={x:mx+30+8*i,y:my};
   await touch(cdp,'touchMove',[a,b]);
  }
  await touch(cdp,'touchEnd',[]);
  const after=await camera(canvas);
  expect(after.zoom,'spreading the fingers zooms in').toBeGreaterThan(before.zoom*1.5);
  expect(after.tx,'the target moves toward the pinch point').toBeGreaterThan(before.tx+0.1);
  expect(after.yaw).toBeCloseTo(before.yaw,3);expect(after.tilt).toBeCloseTo(before.tilt,3);
 });
});
