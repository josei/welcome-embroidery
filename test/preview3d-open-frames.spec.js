import {test,expect} from '@playwright/test';
import {open3d} from './open3d.js';

// Every frame the 3D preview draws clears its canvas once, so the clears on that canvas count its frames.
test.setTimeout(150000);

test.beforeEach(async({page})=>{
 await page.addInitScript(()=>{
  window.__frames=0;
  const clear=WebGL2RenderingContext.prototype.clear;
  WebGL2RenderingContext.prototype.clear=function(...a){if(this.canvas&&this.canvas.id==='preview3d')window.__frames++;return clear.apply(this,a);};
 });
});

for(const viewport of [{width:360,height:640},{width:390,height:844}]){
test.describe(`at ${viewport.width}x${viewport.height}`,()=>{
test.use({viewport});

test('opening 3D at rest draws one frame', async({page})=>{
 const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available in this browser');
 await page.goto('/');page.on('dialog',d=>d.accept());
 await open3d(page);
 const canvas=page.locator('#preview3d');await expect(canvas).toBeVisible();
 await expect(canvas).toHaveAttribute('data-active','off');
 await page.waitForTimeout(1500);
 expect(await page.evaluate(()=>window.__frames)).toBe(1);
});

test('a press on the cloth draws further frames', async({page})=>{
 const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available in this browser');
 await page.goto('/');page.on('dialog',d=>d.accept());
 await open3d(page);
 const canvas=page.locator('#preview3d');await expect(canvas).toBeVisible();
 await expect(canvas).toHaveAttribute('data-active','off');
 const before=await page.evaluate(()=>window.__frames);
 const r=await canvas.boundingBox();
 await page.mouse.move(r.x+r.width/2,r.y+r.height/2);
 await page.mouse.down();
 await expect.poll(()=>page.evaluate(()=>window.__frames),{timeout:60000}).toBeGreaterThan(before+1);
 await page.mouse.up();
});
});
}
