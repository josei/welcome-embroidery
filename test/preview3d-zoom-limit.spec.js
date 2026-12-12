import {test,expect} from '@playwright/test';

// At the zoom limit, the plain 0.5 mm thread is a ribbon filling a view three diameters tall. Satin ribbons are wider and
// fall outside that rule, so the thread's share of the view is recorded for review, not gated.
// Needs a browser with WebGL2 and Playwright; it is not part of the node test run.

const FABRICS=['woven','knit','towel'];

async function openPreview(page,fabric){
 const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available in this browser');
 await page.goto('/');page.on('dialog',d=>d.accept());
 await expect(page.locator('#count')).toContainText('Ready to sew');
 await page.locator('[data-view=preview]').click();
 const canvas=page.locator('#preview3d');await expect(canvas).toBeVisible();
 await expect(canvas).toHaveAttribute('data-instances',/^[1-9]\d*$/);
 await page.evaluate(f=>{const s=document.getElementById('fabric');if(s){s.value=f;s.dispatchEvent(new Event('change',{bubbles:true}));}},fabric);
 await page.waitForTimeout(1500);
 return canvas;
}

// Share of pixels in the view that differ from the bare-fabric colour sampled at a corner.
async function threadShare(canvas){
 return canvas.evaluate(c=>{
  const copy=document.createElement('canvas');copy.width=c.width;copy.height=c.height;const cx=copy.getContext('2d');cx.drawImage(c,0,0);
  const d=cx.getImageData(0,0,c.width,c.height).data;
  const ref=[d[0],d[1],d[2]];let far=0,n=0;
  for(let i=0;i<d.length;i+=4){n++;if(Math.abs(d[i]-ref[0])+Math.abs(d[i+1]-ref[1])+Math.abs(d[i+2]-ref[2])>=24)far++;}
  return far/n;
 });
}

for(const fabric of FABRICS)for(const viewport of [{width:390,height:640,deviceScaleFactor:3},{width:1440,height:900,deviceScaleFactor:2}]){
 test(`wheel zoom stops at the reported limit with the pointer on the stitched shape, ${fabric} ${viewport.width}x${viewport.height}`,async({browser},testInfo)=>{
  const context=await browser.newContext({viewport:{width:viewport.width,height:viewport.height},deviceScaleFactor:viewport.deviceScaleFactor});
  const page=await context.newPage();
  try{
   const canvas=await openPreview(page,fabric);
   const box=await canvas.boundingBox();
   const shape={x:box.x+box.width*0.6,y:box.y+box.height*0.38};
   await page.locator('#previewReset').click();await page.waitForTimeout(100);
   await page.mouse.move(shape.x,shape.y);
   for(let k=0;k<20;k++){
    if(Number(await canvas.getAttribute('data-zoom'))>=Number(await canvas.getAttribute('data-zoom-limit'))-0.01)break;
    await page.mouse.wheel(0,-1500);await page.waitForTimeout(100);
   }
   await expect.poll(async()=>Math.abs(Number(await canvas.getAttribute('data-zoom'))-Number(await canvas.getAttribute('data-zoom-limit')))).toBeLessThan(0.01);
   // Recorded for review only: the satin target is decided in a later issue, so the share is not asserted.
   const share=await threadShare(canvas);
   testInfo.annotations.push({type:'thread-share',description:share.toFixed(3)});
  }finally{
   await context.close();
  }
 });
}
