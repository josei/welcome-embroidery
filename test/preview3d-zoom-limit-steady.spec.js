import {test,expect} from '@playwright/test';
import {open3d} from './open3d.js';

// The zoom limit is a property of the design and the viewport. Panning the view must not move it, or a zoom made
// just under one reported limit lands short of the next.
// Needs a browser with WebGL2 and Playwright; it is not part of the node test run.

for(const viewport of [{width:390,height:640,deviceScaleFactor:3},{width:1440,height:900,deviceScaleFactor:2}]){
 test(`the zoom limit stays the same while the view pans, ${viewport.width}x${viewport.height}`,async({browser})=>{
  const context=await browser.newContext({viewport:{width:viewport.width,height:viewport.height},deviceScaleFactor:viewport.deviceScaleFactor});
  const page=await context.newPage();
  try{
   const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));
   test.skip(!webgl,'WebGL2 is not available in this browser');
   await page.goto('/');page.on('dialog',d=>d.accept());
   await open3d(page);
   const canvas=page.locator('#preview3d');await expect(canvas).toBeVisible();
   await expect(canvas).toHaveAttribute('data-instances',/^[1-9]\d*$/);
   await page.locator('#previewReset').click();await page.waitForTimeout(100);
   // Zoom in first, so the pan happens at a zoom where the limit could otherwise be read.
   const box=await canvas.boundingBox();
   await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
   for(let k=0;k<4;k++){await page.mouse.wheel(0,-600);await page.waitForTimeout(100);}
   const start=await canvas.getAttribute('data-zoom-limit');
   const targetBefore=await canvas.getAttribute('data-target-x');
   const limits=[start];
   // Pan in four directions with the right button, reading the limit after each drag.
   for(const [dx,dy] of [[120,0],[-240,0],[0,90],[0,-180]]){
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
    await page.mouse.down({button:'right'});
    for(let s=1;s<=8;s++){await page.mouse.move(box.x+box.width/2+dx*s/8,box.y+box.height/2+dy*s/8);await page.waitForTimeout(16);}
    await page.mouse.up({button:'right'});
    await page.waitForTimeout(100);
    limits.push(await canvas.getAttribute('data-zoom-limit'));
   }
   expect(await canvas.getAttribute('data-target-x')).not.toBe(targetBefore);
   for(const l of limits)expect(l).toBe(start);
  }finally{
   await context.close();
  }
 });
}
