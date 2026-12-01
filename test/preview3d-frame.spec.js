import {test,expect} from '@playwright/test';
import {mkdirSync} from 'node:fs';

// The 3D camera frames the design, not the fabric: its projected bounds fill most of the view's tighter axis (the height
// in landscape, the width in portrait) at every phone and tablet size, so the stitching is what the eye reads.

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

const SIZES=[[360,640],[390,844],[844,390],[768,1024]];
const SHOTS='test-results';

for(const [width,height] of SIZES) test(`the 3D design fills at least 60% of the shorter side at ${width}x${height} (es)`,async({page})=>{
 const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available in this browser');
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setViewportSize({width,height});
 await page.goto('/?lang=es');
 const segment=page.locator('.canvas-views button[data-view="preview"]');
 if(await segment.isVisible()) await segment.click();
 else{
  await page.locator('#phoneMenu').click();
  await page.locator('#menuView-preview').click();
 }
 const cv=page.locator('#preview3d');
 await expect(cv).toHaveAttribute('data-instances',/^[1-9]\d*$/,{timeout:8000});
 const fill=Number(await cv.getAttribute('data-design-fill'));
 expect(fill,'share of the shorter side the design covers').toBeGreaterThanOrEqual(0.6);
 mkdirSync(SHOTS,{recursive:true});
 await page.screenshot({path:`${SHOTS}/3d-frame-${width}x${height}-es.png`});
 expect(errors).toEqual([]);
});
