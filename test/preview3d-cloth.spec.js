import {test,expect} from '@playwright/test';

// The 3D fabric is cloth: a press on it dents it under the finger, the surface ripples out and settles once released, and the
// Wave tile shakes the whole piece. The canvas reports the deepest point of the cloth as data-dent, in mm, so the dent is read here.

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

// The canvas's centre, in client pixels, where the fabric is drawn in the default view.
async function fabricCentre(canvas){
 const box=await canvas.boundingBox();return {x:box.x+box.width/2,y:box.y+box.height/2};
}

test('a press on the fabric dents it, and the dent settles after release', async({page})=>{
 const canvas=await openPreview(page);
 // Let the first frames settle so the reading starts from a flat cloth.
 await expect(canvas).toHaveAttribute('data-dent','0.000');
 const at=await fabricCentre(canvas);
 await page.mouse.move(at.x,at.y);
 await page.mouse.down();
 await expect.poll(async()=>Number(await canvas.getAttribute('data-dent')),{timeout:3000}).toBeLessThan(-1);
 await page.mouse.up();
 await expect.poll(async()=>Math.abs(Number(await canvas.getAttribute('data-dent'))),{timeout:8000}).toBeLessThan(0.01);
});

test('the Wave tile shakes the cloth and it settles again', async({page})=>{
 const canvas=await openPreview(page);
 await page.locator('#previewWave').click();
 await expect.poll(async()=>Math.abs(Number(await canvas.getAttribute('data-dent'))),{timeout:3000}).toBeGreaterThan(0.05);
 await expect.poll(async()=>Math.abs(Number(await canvas.getAttribute('data-dent'))),{timeout:8000}).toBeLessThan(0.01);
});
