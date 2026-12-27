import {test,expect} from 'playwright-webkit';

// This spec runs on its own Playwright install (see playwright.webkit.config.js). A second @playwright/test in one run
// is refused, so test/open3d.js (which imports the main install) can't be loaded here. These are its steps, unchanged.
const readyText=page=>page.evaluate(()=>{
 const c=document.querySelector('#count');
 if(!c) return '';
 const labels=[...c.querySelectorAll('.figure[aria-label]')].map(e=>e.getAttribute('aria-label'));
 return [c.textContent,...labels].join(' ');
});
async function open3d(page){
 await expect.poll(()=>readyText(page),{timeout:15000}).toMatch(/Ready to sew|listo para bordar/);
 const views=page.locator('[data-view=preview]');
 let clicked=false;
 for(let i=0;i<await views.count();i++){
  if(await views.nth(i).isVisible()){await views.nth(i).click();clicked=true;break;}
 }
 if(!clicked){
  await page.locator('#phoneMenu').click();
  const view=page.locator('#menuSection-View');
  if(await view.getAttribute('aria-expanded')==='false') await view.click();
  await page.locator('#menuView-preview').click();
 }
 await expect(page.locator('#preview3d')).toHaveAttribute('data-instances',/^[1-9]\d*$/,{timeout:8000});
}

// WebKit's own pinch: Safari sends gesturestart, gesturechange and gestureend with a scale, and the preview zooms about the
// canvas centre (no pointers are pressed). The spot under the centre must stay put. Needs a WebKit build to run.

test.use({hasTouch:true});

test('a Safari pinch zooms in and keeps the centre point under the pinch',async({page,browserName})=>{
 test.skip(browserName!=='webkit','this check is for WebKit');
 await page.goto('/');
 await open3d(page);
 const canvas=page.locator('#preview3d');
 await expect(canvas).toHaveAttribute('data-instances',/^[1-9]\d*$/);
 await expect(canvas).toHaveAttribute('data-stage','drawn');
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
