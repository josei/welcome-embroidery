import {test,expect} from '@playwright/test';
import {open3d} from './open3d.js';

// The 3D view has one set of camera controls: the Turntable tile starts, pauses and resumes the spin, and Reset returns the camera
// to its start pose and stops the spin. Each tile sits in the tile row, and the canvas top has no camera presets.

const TILE_NAMES={en:{turn:'Turntable',reset:'Reset the camera'},es:{turn:'Giro',reset:'Restablecer la cámara'}};
const TURN_TITLES={en:'Turn the design slowly; press again to pause it',es:'Gira el diseño despacio; pulsa de nuevo para pausarlo'};

test.use({hasTouch:true});
test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

async function goto(page,lang='en',width=1280,height=900){
 await page.setViewportSize({width,height});
 await page.goto(`/?lang=${lang}`);
 await page.locator('#preview3d').waitFor({state:'attached'});
}

test('1280x900 en: the turntable starts stopped, then pauses, holds its angle and resumes', async({page})=>{
 test.setTimeout(120000);
 await goto(page,'en');
 await open3d(page);
 const canvas=page.locator('#preview3d');
 const turn=page.locator('#previewTurn');
 await expect(turn).toHaveAttribute('aria-pressed','false');
 await expect(canvas).toHaveAttribute('data-turn','off');
 await turn.click();
 await expect(turn).toHaveAttribute('aria-pressed','true');
 await expect(canvas).toHaveAttribute('data-turn','on');
 await expect.poll(async()=>Number(await canvas.getAttribute('data-yaw')),{timeout:30000}).toBeGreaterThan(0.05);
 await turn.click();
 await expect(turn).toHaveAttribute('aria-pressed','false');
 await expect(canvas).toHaveAttribute('data-turn','off');
 const held=await canvas.getAttribute('data-yaw');
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(null)))));
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(null)))));
 expect(await canvas.getAttribute('data-yaw'),'yaw holds while paused').toBe(held);
 await turn.click();
 await expect(turn).toHaveAttribute('aria-pressed','true');
 await expect.poll(async()=>Number(await canvas.getAttribute('data-yaw'))).toBeGreaterThan(Number(held)+0.02);
});

test('1280x900 en: Reset returns the camera to its start pose and stops the turntable', async({page})=>{
 test.setTimeout(120000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await goto(page,'en');
 await open3d(page);
 const canvas=page.locator('#preview3d');
 const turn=page.locator('#previewTurn');
 await turn.click();
 await expect.poll(async()=>Number(await canvas.getAttribute('data-yaw')),{timeout:30000}).toBeGreaterThan(0.05);
 // Zoom in while the cloth turns, then reset: the camera is back at zoom 1 and the spin is stopped.
 const box=await canvas.boundingBox();
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
 await page.mouse.wheel(0,-200);
 await expect.poll(async()=>Number(await canvas.getAttribute('data-zoom'))).toBeGreaterThan(1);
 await page.locator('#previewReset').click();
 await expect(canvas).toHaveAttribute('data-zoom','1.000');
 await expect(canvas).toHaveAttribute('data-yaw','0.000');
 await expect(canvas).toHaveAttribute('data-turn','off');
 await expect(turn).toHaveAttribute('aria-pressed','false');
 const still=await canvas.getAttribute('data-yaw');
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(null)))));
 expect(await canvas.getAttribute('data-yaw'),'the spin stays stopped after a reset').toBe(still);
 expect(errors).toEqual([]);
});

test('1280x900 en: a double-click resets the camera and stops the turntable', async({page})=>{
 test.setTimeout(120000);
 await goto(page,'en');
 await open3d(page);
 const canvas=page.locator('#preview3d');
 const turn=page.locator('#previewTurn');
 await turn.click();
 await expect.poll(async()=>Number(await canvas.getAttribute('data-yaw')),{timeout:30000}).toBeGreaterThan(0.05);
 await canvas.dblclick();
 await expect(canvas).toHaveAttribute('data-yaw','0.000');
 await expect(canvas).toHaveAttribute('data-turn','off');
 await expect(turn).toHaveAttribute('aria-pressed','false');
});

// The 3D tile row holds Pull, Loupe, Wave, Turntable and Reset, in that order, with Turntable immediately before Reset. The canvas
// top holds no camera presets, and no element in the 3D view reads Front ¾ or Frontal ¾.
for(const lang of ['en','es']){
 for(const [width,height] of [[360,640],[390,844],[844,390],[768,1024],[1280,900]]){
  test(`${width}x${height} ${lang}: the tile row ends Turntable then Reset, and no top view control or Front ¾ remains`, async({page})=>{
   await goto(page,lang,width,height);
   await open3d(page);
   const names=TILE_NAMES[lang];
   await expect(page.locator('#previewView')).toHaveCount(0);
   const text=await page.locator('body').innerText();
   expect(text).not.toMatch(/Front ¾|Frontal ¾/);
   const tiles=await page.locator('#previewTiles .chrome-tile').evaluateAll(bs=>bs.map(b=>b.id));
   expect(tiles.filter(id=>id!=='showLoupe'),'the tile row, without the touch-hidden Loupe').toEqual(['showPull','previewWave','previewTurn','previewReset']);
   const siblingAfterTurn=await page.locator('#previewTurn').evaluate(b=>b.nextElementSibling?.id);
   expect(siblingAfterTurn,'Turntable sits immediately before Reset').toBe('previewReset');
   await expect(page.locator('#previewTurn')).toHaveAttribute('aria-label',names.turn);
   await expect(page.locator('#previewTurn')).toHaveAttribute('title',TURN_TITLES[lang]);
   await expect(page.locator('#previewReset')).toHaveAttribute('aria-label',names.reset);
  });
 }
}
