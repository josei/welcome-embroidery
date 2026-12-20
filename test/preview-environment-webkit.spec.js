import {test,expect} from '@playwright/test';
import {open3d} from './open3d.js';

// WebKit's own pinch: Safari sends gesturestart, gesturechange and gestureend with a scale, and the preview zooms about the
// canvas centre (no pointers are pressed). The spot under the centre must stay put. Needs a WebKit build to run.

test.use({hasTouch:true});

const ENVIRONMENTS=[['Plain',0],['Studio',1]];

for(const [name,choice] of ENVIRONMENTS){
 test(`${name}: a Safari pinch zooms in and keeps the centre point under the pinch`,async({page,browserName})=>{
  test.skip(browserName!=='webkit','this check is for WebKit');
  await page.goto('/');
  await open3d(page);
  const canvas=page.locator('#preview3d');
  await expect(canvas).toHaveAttribute('data-instances',/^[1-9]\d*$/);
  if(choice) await page.locator('#previewEnvironment button').nth(choice).click();
  await expect(canvas).toHaveAttribute('data-environment',choice?'studio':'plain');
  const spot=()=>canvas.evaluate(c=>{
   const q=c.threadPreview.projectMm(Number(c.dataset.targetX),Number(c.dataset.targetY));
   return q?{x:q.x,y:q.y}:null;
  });
  const before=await canvas.evaluate(c=>Number(c.dataset.zoom));
  const centre=await spot();
  expect(centre,'the target is on screen').not.toBeNull();
  // Dispatch the Safari gesture sequence on the canvas: start, two scale steps up, end.
  await canvas.evaluate(c=>{
   const fire=(type,scale)=>{const e=new Event(type,{bubbles:true,cancelable:true});Object.defineProperty(e,'scale',{value:scale});c.dispatchEvent(e);};
   fire('gesturestart',1);fire('gesturechange',1.5);fire('gesturechange',2);fire('gestureend',2);
  });
  await expect.poll(()=>canvas.evaluate(c=>Number(c.dataset.zoom))).toBeGreaterThan(before*1.5);
  const after=await spot();
  expect(Math.hypot(after.x-centre.x,after.y-centre.y),'the point at the pinch centre stays put').toBeLessThanOrEqual(3);
 });
}
