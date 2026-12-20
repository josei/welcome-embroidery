import {test,expect} from '@playwright/test';
import {open3d} from './open3d.js';

// The 3D preview's camera moves by gesture: one finger or a drag orbits, the right button or Shift-drag pans, the wheel and a
// pinch zoom toward the pointer, and two fingers pan with their midpoint. Each gesture is driven here, and the camera's
// target, zoom and orbit angles are read back from the canvas's data attributes.

test.use({hasTouch:true});
test.setTimeout(180000);
const SETTLE_MS=120000;

// Opens the 3D preview of the default design and waits until its threads are drawn.
async function openPreview(page){
 const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available in this browser');
 await page.goto('/');page.on('dialog',d=>d.accept());
 await open3d(page);
 const canvas=page.locator('#preview3d');await expect(canvas).toBeVisible();
 await expect(canvas).toHaveAttribute('data-instances',/^[1-9]\d*$/);
 return canvas;
}

// The camera as the canvas reports it: orbit angles, zoom, the target in design mm, and the distance to the target.
async function camera(canvas){
 return canvas.evaluate(c=>({
  yaw:Number(c.dataset.yaw),tilt:Number(c.dataset.tilt),zoom:Number(c.dataset.zoom),
  tx:Number(c.dataset.targetX),ty:Number(c.dataset.targetY),distance:Number(c.dataset.distance),lens:Number(c.dataset.lens),
 }));
}

// Where a design point (mm, on the fabric plane) is drawn on the page, in client pixels, for the camera the canvas reports. It
// follows the view's geometry independently of the gesture code: orbit by yaw, tilt by the pitch, the lens the view
// reports at the reported distance, and the canvas's box on the page. Gestures are checked against what this says is on screen.
function project(cam,box,x,y){
 const f=cam.lens||1/Math.tan(17*Math.PI/180),aspect=box.width/box.height;
 const dx=x-cam.tx,dy=y-cam.ty;
 const cy=Math.cos(cam.yaw),sy=Math.sin(cam.yaw),ct=Math.cos(cam.tilt),st=Math.sin(cam.tilt);
 const X=cy*dx-sy*dy,Y=sy*dx+cy*dy;
 const w=cam.distance-st*Y;
 const ndcX=(f/aspect)*X/w,ndcY=-f*ct*Y/w;
 return {x:box.x+(ndcX+1)/2*box.width,y:box.y+(1-ndcY)/2*box.height};
}

// A design point a few millimetres off the target, so a gesture that starts on it is not at the view's centre.
function offTarget(cam,dx=7,dy=-5){return {x:cam.tx+dx,y:cam.ty+dy};}

// A design point that was under a spot before a gesture is drawn at the spot the gesture moved it to, within 3 CSS px.
function expectUnderFinger(after,box,P,to,label){
 const S=project(after,box,P.x,P.y);
 expect(Math.hypot(S.x-to.x,S.y-to.y),label).toBeLessThanOrEqual(3);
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
  const box=await canvas.boundingBox();const {x,y}=emptySpot(box);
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
  // The target is the design point drawn at the centre, so that point is the one under the pointer.
  expectUnderFinger(after,box,{x:before.tx,y:before.ty},{x:x+60,y},'the design under the pointer follows it right');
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
  expectUnderFinger(after,box,{x:before.tx,y:before.ty},{x:x,y:y+60},'the design under the pointer follows it down');
  expect(after.yaw).toBeCloseTo(before.yaw,3);expect(after.tilt).toBeCloseTo(before.tilt,3);
 });

 test('the wheel zooms toward the pointer, so the spot under it stays under it',async({page})=>{
  const canvas=await openPreview(page);const before=await camera(canvas);
  const box=await canvas.boundingBox();
  // A design point right of the target is drawn at the spot the wheel is turned over; the view must close in on it.
  const P=offTarget(before,30,0),M=project(before,box,P.x,P.y);
  await page.mouse.move(M.x,M.y);await page.mouse.wheel(0,-600);
  const after=await camera(canvas);
  expect(after.zoom).toBeGreaterThan(before.zoom);
  expect(after.distance,'a closer camera is nearer the target').toBeLessThan(before.distance);
  expectUnderFinger(after,box,P,M,'the design under the wheel pointer stays under it');
  expect(after.yaw).toBeCloseTo(before.yaw,3);expect(after.tilt).toBeCloseTo(before.tilt,3);
 });

 // The limit follows the thread's width (src/zoomLimit.js), so the test reads it from the canvas rather than fixing a number.
 test('zoom reaches the limit where single stitches fill the view',async({page})=>{
  const canvas=await openPreview(page);
  const limit=await canvas.getAttribute('data-zoom-limit');
  const box=await canvas.boundingBox();await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
  for(let i=0;i<10;i++){
   if((await canvas.getAttribute('data-zoom'))===limit)break;
   await page.mouse.wheel(0,-1500);await page.waitForTimeout(60);
  }
  await expect(canvas).toHaveAttribute('data-zoom',limit);
 });
});

test.describe('touch',()=>{
 test('one finger orbits and leaves the target where it was',async({page})=>{
  const canvas=await openPreview(page);const cdp=await touchSession(page);
  const before=await camera(canvas);const box=await canvas.boundingBox();
  const {x,y}=emptySpot(box);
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
  expectUnderFinger(after,box,{x:before.tx,y:before.ty},{x:cx,y:cy+64},'the design under the midpoint follows it down');
  expect(after.zoom,'a pan with no change in spread does not zoom').toBeCloseTo(before.zoom,3);
  expect(after.yaw).toBeCloseTo(before.yaw,3);expect(after.tilt).toBeCloseTo(before.tilt,3);
 });

 test('a pinch zooms in centred on the pinch point, and keeps the orbit angles',async({page})=>{
  const canvas=await openPreview(page);const cdp=await touchSession(page);
  const before=await camera(canvas);const box=await canvas.boundingBox();
  // The pinch midpoint sits on a design point right of the target, so the view has to close in on that point.
  const P=offTarget(before,20,0),M=project(before,box,P.x,P.y);
  const mx=M.x,my=M.y;
  let a={x:mx-30,y:my},b={x:mx+30,y:my};
  await touch(cdp,'touchStart',[a,b]);
  for(let i=1;i<=10;i++){
   a={x:mx-30-8*i,y:my};b={x:mx+30+8*i,y:my};
   await touch(cdp,'touchMove',[a,b]);
  }
  await touch(cdp,'touchEnd',[]);
  const after=await camera(canvas);
  expect(after.zoom,'spreading the fingers zooms in').toBeGreaterThan(before.zoom*1.5);
  expectUnderFinger(after,box,P,{x:mx,y:my},'the design under the pinch midpoint stays under it');
  expect(after.yaw).toBeCloseTo(before.yaw,3);expect(after.tilt).toBeCloseTo(before.tilt,3);
 });
});

// A point at the canvas's top-left corner, where the fabric does not reach at the default view. A drag there orbits, as a drag on the fabric does.
function emptySpot(box){return {x:box.x+6,y:box.y+6};}

// Turns the design by dragging the mouse left or right: each pixel turns it 0.008 radians, so 196 px is about a quarter turn.
async function orbitBy(page,canvas,px){
 const box=await canvas.boundingBox();const {x,y}=emptySpot(box);
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+px,y,{steps:10});await page.mouse.up();
}

// The four directions a finger or the pointer can move, as offsets in client pixels.
const DIRECTIONS={right:[60,0],left:[-60,0],down:[0,60],up:[0,-60]};

// The camera is checked at yaw 0, after a quarter turn, and after a half turn: each step turns the design further.
const YAW_STEPS=[0,-196,-196];

test.describe('the point under the finger stays under it',()=>{
 test('a right-button pan keeps the design under the pointer in four directions and three yaws',async({page})=>{
  const canvas=await openPreview(page);
  for(const turn of YAW_STEPS){
   if(turn)await orbitBy(page,canvas,turn);
   for(const [name,[dx,dy]] of Object.entries(DIRECTIONS)){
    const before=await camera(canvas),box=await canvas.boundingBox();
    const P=offTarget(before),S0=project(before,box,P.x,P.y);
    await page.mouse.move(S0.x,S0.y);await page.mouse.down({button:'right'});
    await page.mouse.move(S0.x+dx,S0.y+dy,{steps:10});await page.mouse.up({button:'right'});
    const after=await camera(canvas),S1=project(after,box,P.x,P.y);
    expect(Math.hypot(S1.x-(S0.x+dx),S1.y-(S0.y+dy)),`pan ${name} at yaw ${after.yaw.toFixed(2)}`).toBeLessThanOrEqual(3);
   }
  }
 });

 test('a two-finger pan keeps the design under the midpoint in four directions and three yaws',async({page})=>{
  const canvas=await openPreview(page);const cdp=await touchSession(page);
  for(const turn of YAW_STEPS){
   if(turn)await orbitBy(page,canvas,turn);
   for(const [name,[dx,dy]] of Object.entries(DIRECTIONS)){
    const before=await camera(canvas),box=await canvas.boundingBox();
    const P=offTarget(before),M=project(before,box,P.x,P.y);
    const a={x:M.x-40,y:M.y},b={x:M.x+40,y:M.y};
    await touch(cdp,'touchStart',[a,b]);
    for(let i=1;i<=8;i++)await touch(cdp,'touchMove',[{x:a.x+dx*i/8,y:a.y+dy*i/8},{x:b.x+dx*i/8,y:b.y+dy*i/8}]);
    await touch(cdp,'touchEnd',[]);
    const after=await camera(canvas),S1=project(after,box,P.x,P.y);
    expect(Math.hypot(S1.x-(M.x+dx),S1.y-(M.y+dy)),`two-finger pan ${name} at yaw ${after.yaw.toFixed(2)}`).toBeLessThanOrEqual(3);
    expect(after.zoom,'a pan with no change in spread does not zoom').toBeCloseTo(before.zoom,3);
   }
  }
 });

 test('a pinch in and out keeps the design under the pinch point at three yaws',async({page})=>{
  const canvas=await openPreview(page);const cdp=await touchSession(page);
  for(const turn of YAW_STEPS){
   if(turn)await orbitBy(page,canvas,turn);
   // An off-centre pinch point, so the zoom has to move the target to keep the design under it.
   const before=await camera(canvas),box=await canvas.boundingBox();
   const P=offTarget(before,-9,6),M=project(before,box,P.x,P.y);
   await touch(cdp,'touchStart',[{x:M.x-30,y:M.y},{x:M.x+30,y:M.y}]);
   for(let i=1;i<=10;i++)await touch(cdp,'touchMove',[{x:M.x-30-8*i,y:M.y},{x:M.x+30+8*i,y:M.y}]);
   await touch(cdp,'touchEnd',[]);
   const zoomed=await camera(canvas),inS=project(zoomed,box,P.x,P.y);
   expect(Math.hypot(inS.x-M.x,inS.y-M.y),`pinch in at yaw ${zoomed.yaw.toFixed(2)}`).toBeLessThanOrEqual(3);
   expect(zoomed.zoom,'spreading the fingers zooms in').toBeGreaterThan(before.zoom*1.5);
   await touch(cdp,'touchStart',[{x:M.x-110,y:M.y},{x:M.x+110,y:M.y}]);
   for(let i=1;i<=10;i++)await touch(cdp,'touchMove',[{x:M.x-110+8*i,y:M.y},{x:M.x+110-8*i,y:M.y}]);
   await touch(cdp,'touchEnd',[]);
   const out=await camera(canvas),outS=project(out,box,P.x,P.y);
   expect(Math.hypot(outS.x-M.x,outS.y-M.y),`pinch out at yaw ${out.yaw.toFixed(2)}`).toBeLessThanOrEqual(3);
   expect(out.zoom,'pinching the fingers together zooms out').toBeLessThan(zoomed.zoom);
  }
 });
});

// Each pinch step from 11x to the zoom limit keeps the touched point under the fingers within 3 px.
test('a pinch from 11x to the zoom limit keeps the touched point under the fingers',async({page})=>{
  test.setTimeout(120000);
  const canvas=await openPreview(page);const cdp=await touchSession(page);
  const box=await canvas.boundingBox();
  let cam=await camera(canvas);
  const P=offTarget(cam,20,0);
  let worst=0,steps=0;
  while(steps<40){
   cam=await camera(canvas);
   const limit=Number(await canvas.getAttribute('data-zoom-limit'));
   if(cam.zoom>=11&&Math.abs(cam.zoom-limit)<0.01)break;
   const M=project(cam,box,P.x,P.y),fromZoom=cam.zoom;
   await touch(cdp,'touchStart',[{x:M.x-30,y:M.y},{x:M.x+30,y:M.y}]);
   for(let i=1;i<=6;i++)await touch(cdp,'touchMove',[{x:M.x-30-8*i,y:M.y},{x:M.x+30+8*i,y:M.y}]);
   await touch(cdp,'touchEnd',[]);
   const after=await camera(canvas),inS=project(after,box,P.x,P.y);
   if(fromZoom>=11)worst=Math.max(worst,Math.hypot(inS.x-M.x,inS.y-M.y));
   steps++;
  }
  expect(cam.zoom,'the pinch reaches 11x').toBeGreaterThanOrEqual(11);
  expect(worst,'worst drift of the touched point from 11x to the limit (px)').toBeLessThanOrEqual(3);
 });

test.describe('pointer cancel and Safari gestures',()=>{
 test('a pointer the browser cancels mid-pinch leaves no finger stuck on the canvas',async({page})=>{
  const canvas=await openPreview(page);
  await canvas.evaluate(c=>{
   const ev=(type,id,x,y)=>c.dispatchEvent(new PointerEvent(type,{pointerId:id,pointerType:'touch',isPrimary:id===101,clientX:x,clientY:y,button:0,buttons:1,bubbles:true}));
   const r=c.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
   ev('pointerdown',101,cx-40,cy);ev('pointerdown',102,cx+40,cy);ev('pointermove',102,cx+60,cy);
   ev('pointercancel',102,cx+60,cy);ev('pointercancel',101,cx-40,cy);
  });
  const before=await camera(canvas);
  await orbitBy(page,canvas,-60);
  const after=await camera(canvas);
  expect(after.yaw,'the mouse still orbits after the cancelled pinch').not.toBeCloseTo(before.yaw,2);
  expect(after.tx).toBeCloseTo(before.tx,3);expect(after.zoom).toBeCloseTo(before.zoom,3);
 });

 test('a Safari pinch zooms the 3D camera and the page keeps its scale',async({page})=>{
  const canvas=await openPreview(page);const before=await camera(canvas);
  const prevented=await canvas.evaluate(c=>{
   const fire=(type,scale)=>{const e=new Event(type,{bubbles:true,cancelable:true});e.scale=scale;c.dispatchEvent(e);return e.defaultPrevented;};
   return [fire('gesturestart',1),fire('gesturechange',1.3),fire('gesturechange',1.8),fire('gesturechange',2.2),fire('gestureend',2.2)];
  });
  // The gesture changes the zoom now, but the canvas reports it only when the next frame draws. Wait for that frame
  // rather than reading the attribute at once, which fails when frames are slow.
  await expect.poll(async()=>(await camera(canvas)).zoom,'the frame applies the pinch').toBeGreaterThan(before.zoom*2);
  const after=await camera(canvas);
  expect(prevented.every(Boolean),'the page does not take the pinch for its own zoom').toBe(true);
  expect(after.zoom,'the pinch zooms the 3D camera').toBeGreaterThan(before.zoom*2);
  expect(await page.evaluate(()=>window.visualViewport.scale),'the page stays at scale 1').toBe(1);
 });
});

// A drag that starts on the cloth orbits the camera around a fixed target: the view turns, the pivot (the design centre, in
// fabric millimetres) does not move, and the cloth is not pressed by a drag, so it is not dented.
test.describe('a drag that starts on the cloth orbits',()=>{
 test.use({viewport:{width:1280,height:800}});
 test('a left-drag from the centre changes yaw and pitch and leaves the cloth undented',async({page})=>{
  const canvas=await openPreview(page);const before=await camera(canvas);
  const box=await canvas.boundingBox();const x=box.x+box.width/2,y=box.y+box.height/2;
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+60,y-40,{steps:8});await page.mouse.up();
  const after=await camera(canvas);
  expect(after.yaw,'dragging right turns the design').not.toBeCloseTo(before.yaw,2);
  expect(after.tilt,'dragging up looks more from above').not.toBeCloseTo(before.tilt,2);
  expect(after.tx,'orbit keeps the pivot in place').toBeCloseTo(before.tx,3);
  expect(after.ty,'orbit keeps the pivot in place').toBeCloseTo(before.ty,3);
  expect(await canvas.getAttribute('data-dent'),'the drag does not press the cloth').toBe('0.000');
 });

 test('a tap on the cloth dents it and leaves the camera where it was',async({page})=>{
  const canvas=await openPreview(page);const before=await camera(canvas);
  const box=await canvas.boundingBox();const x=box.x+box.width/2,y=box.y+box.height/2;
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.up();
  await expect.poll(async()=>Number(await canvas.getAttribute('data-dent')),{timeout:SETTLE_MS}).toBeLessThan(-0.2);
  await expect(canvas).toHaveAttribute('data-active','off',{timeout:SETTLE_MS});
  const after=await camera(canvas);
  expect(after.yaw).toBeCloseTo(before.yaw,3);expect(after.tilt).toBeCloseTo(before.tilt,3);
  expect(after.tx).toBeCloseTo(before.tx,3);expect(after.ty).toBeCloseTo(before.ty,3);expect(after.zoom).toBeCloseTo(before.zoom,3);
 });
});

test.describe('a one-finger drag from the cloth centre at phone size',()=>{
 test.use({viewport:{width:390,height:844}});
 test('a one-finger drag from the centre orbits around a fixed pivot and leaves the cloth undented',async({page})=>{
  const canvas=await openPreview(page);const cdp=await touchSession(page);
  const before=await camera(canvas);const box=await canvas.boundingBox();
  const x=box.x+box.width/2,y=box.y+box.height/2;
  await touch(cdp,'touchStart',[{x,y}]);
  for(let i=1;i<=8;i++)await touch(cdp,'touchMove',[{x:x+10*i,y}]);
  await touch(cdp,'touchEnd',[]);
  const after=await camera(canvas);
  expect(after.yaw,'one finger turns the design').not.toBeCloseTo(before.yaw,2);
  expect(after.tx,'orbit keeps the pivot in place').toBeCloseTo(before.tx,3);
  expect(after.ty,'orbit keeps the pivot in place').toBeCloseTo(before.ty,3);
  expect(await canvas.getAttribute('data-dent'),'the drag does not press the cloth').toBe('0.000');
 });
});
