import {expect} from '@playwright/test';

// Shared by the fabric-pixel specs: opens the default design on a chosen fabric, with its threads hidden, in the 3D preview at a
// phone or tablet size. The camera is either left at the preview's default or set to look straight down at a given view height.

// Runs in the page: a cheap signature of the frame, so a settled frame can be told from a moving one.
export function frameKey(c){
 const t=document.createElement('canvas');t.width=t.height=32;const x=t.getContext('2d');x.drawImage(c,0,0,32,32);
 return [...x.getImageData(0,0,32,32).data].join(',');
}

// Opens the design on the fabric with no stitches sewn, and shows the 3D preview at the given size. Returns the canvas once the
// cloth has stopped moving.
export async function openFabric3d(page,fabric,size){
 page.on('dialog',d=>d.accept());
 await page.setViewportSize({width:1600,height:1000});
 await page.goto('/');
 await expect(page.locator('#count')).toContainText('Ready to sew');
 await page.locator('button[data-view="design"]').click();
 await page.locator('#secDoc').evaluate(d=>{d.open=true;});
 await page.locator('#fabric').selectOption(fabric);
 // The fabric change recompiles the plan, and a finished compile puts the playback back at the start, so the seek waits for it.
 await page.waitForTimeout(1500);
 await page.locator('button[data-view="stitches"]').click();
 await page.locator('#seek').evaluate(el=>{el.value='0';el.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.locator('button[data-view="preview"]').click();
 await page.setViewportSize(size);
 await page.addStyleTag({content:'#previewTiles{visibility:hidden!important}'});
 const canvas=page.locator('#preview3d');await expect(canvas).toBeVisible();
 await settle(canvas);
 return canvas;
}

// Waits until the same frame is drawn three times in a row, 150 ms apart.
export async function settle(canvas){
 let last='',same=0;
 await expect.poll(async()=>{const key=await canvas.evaluate(frameKey);same=key===last?same+1:0;last=key;return same;},{timeout:15000,intervals:[150]}).toBeGreaterThanOrEqual(3);
}

// Drags the cloth's empty corner straight down to clear the tilt, then wheels in until the view is viewHmm mm tall, looking down.
export async function lookDownAt(page,canvas,viewHmm){
 const box=await canvas.boundingBox();
 await page.mouse.move(box.x+4,box.y+4);await page.mouse.down();await page.mouse.move(box.x+4,box.y+204,{steps:4});await page.mouse.up();
 await page.waitForTimeout(60);
 const d0=Number(await canvas.getAttribute('data-distance'));
 const z=0.6115*d0/viewHmm;
 await page.evaluate((z)=>{const c=document.getElementById('preview3d');const r=c.getBoundingClientRect();
  c.dispatchEvent(new WheelEvent('wheel',{deltaY:-Math.log(z)/.0015,clientX:r.left+r.width/2,clientY:r.top+r.height/2,bubbles:true,cancelable:true}));},z);
 await page.waitForTimeout(120);
 await settle(canvas);
}

// Runs in the page: the canvas's central square as luminance (Rec. 709, 0 to 1), box-filtered to N x N.
export function centreLuma(c,N){
 const side=Math.min(c.width,c.height),sx=(c.width-side)/2,sy=(c.height-side)/2;
 const t=document.createElement('canvas');t.width=t.height=N;const x=t.getContext('2d');x.imageSmoothingQuality='high';
 x.drawImage(c,sx,sy,side,side,0,0,N,N);const d=x.getImageData(0,0,N,N).data;
 const L=new Float32Array(N*N);for(let i=0;i<N*N;i++)L[i]=(.2126*d[i*4]+.7152*d[i*4+1]+.0722*d[i*4+2])/255;
 return {L:[...L],N};
}
