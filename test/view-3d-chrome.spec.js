import {test,expect} from '@playwright/test';
import {makeStateForcer,boxOf,captureAround,comparePixels} from '../scripts/chrome-controls.mjs';

// The 3D view's own chrome: the camera presets over the top of the view, the Pull and Reset tiles along its bottom, and the
// playback bar that Stitches and 3D share. Each is one shared component (the segmented control or the chrome tile), with
// short words, glyphs that are hidden from screen readers unless they are a control's own, and no checkbox. The camera
// frames the design, so its bounds fill most of a phone's view.

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

const SIZES=[[390,844],[844,390],[768,1024],[1440,900]];
const PRESET_COUNT=3;

async function open3d(page,width,height,lang){
 await page.setViewportSize({width,height});
 await page.goto(lang==='en'?'/':`/?lang=${lang}`);
 // The switch is used wherever it is drawn; a phone has it in the Menu.
 const segment=page.locator('.canvas-views button[data-view="preview"]');
 if(await segment.isVisible()) await segment.click();
 else{
  await page.locator('#phoneMenu').click();
  await page.locator('#menuView-preview').click();
 }
 await expect(page.locator('#preview3d')).toHaveAttribute('data-instances',/^[1-9]\d*$/,{timeout:8000});
}

// Every text node the 3D view's chrome draws, read from the DOM.
const chromeWords=page=>page.evaluate(()=>{
 const roots=[...document.querySelectorAll('#previewView, #previewTiles, .canvas-views')].filter(e=>!e.hidden&&e.getBoundingClientRect().width>0);
 const out=[];
 for(const root of roots){
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  for(let n=walker.nextNode();n;n=walker.nextNode()){const t=n.textContent.trim();if(t)out.push(t);}
 }
 return out;
});

for(const lang of ['en','es']) for(const [width,height] of SIZES) {
 const where=`${width}x${height} (${lang})`;

 test(`the 3D view's chrome labels are two words or fewer at ${where}`,async({page})=>{
  const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available in this browser');
  await open3d(page,width,height,lang);
  const words=await chromeWords(page);
  expect(words.length,'the 3D view has chrome words').toBeGreaterThan(0);
  for(const text of words) expect(text.split(/\s+/).length,`"${text}" is longer than two words`).toBeLessThanOrEqual(2);
 });

 test(`every control in the 3D view is a shared segment or a shared tile at ${where}`,async({page})=>{
  const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available in this browser');
  await open3d(page,width,height,lang);
  const presets=await page.locator('#previewView button').evaluateAll(bs=>bs.map(b=>b.parentElement?.classList.contains('segmented')&&b.parentElement.id==='previewView'));
  expect(presets.length,'the camera presets are listed').toBe(PRESET_COUNT);
  expect(presets.every(Boolean),'each preset is a segment of the segmented control').toBe(true);
  const tiles=await page.locator('#previewTiles button').evaluateAll(bs=>bs.map(b=>b.classList.contains('chrome-tile')));
  expect(tiles.length,'the Pull and Reset tiles are listed (Loupe joins them where a pointer hovers)').toBeGreaterThanOrEqual(2);
  expect(tiles.every(Boolean),'each tile is a shared chrome tile').toBe(true);
 });

 test(`the 3D view's chrome has no visible checkbox at ${where}`,async({page})=>{
  const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available in this browser');
  await open3d(page,width,height,lang);
  const visible=await page.locator('.canvas input[type=checkbox], header.top input[type=checkbox], .context-bar input[type=checkbox]')
   .evaluateAll(els=>els.filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;}).length);
  expect(visible,'checkboxes drawn in chrome').toBe(0);
 });

 test(`every glyph in the 3D view's chrome that is not a control is hidden from screen readers at ${where}`,async({page})=>{
  const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available in this browser');
  await open3d(page,width,height,lang);
  const loose=await page.evaluate(()=>[...document.querySelectorAll('#previewView svg, #previewTiles svg')]
   .filter(s=>!s.closest('button'))
   .map(s=>({hidden:s.getAttribute('aria-hidden')==='true',styledAsButton:Boolean(s.parentElement?.closest('.chrome-tile, .segmented button'))})));
  for(const glyph of loose){
   expect(glyph.hidden,'a glyph outside a control has aria-hidden').toBe(true);
   expect(glyph.styledAsButton,'a glyph outside a control is not drawn as a button').toBe(false);
  }
  const roleImages=await page.locator('#previewView [role=img], #previewTiles [role=img]').count();
  expect(roleImages,'no image role in the 3D view\'s chrome').toBe(0);
 });

 test(`each camera preset draws a hover and a pressed state inside its own segment at ${where}`,async({page})=>{
  const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available in this browser');
  await open3d(page,width,height,lang);
  const presets=page.locator('#previewView button');
  const count=await presets.count();
  for(let i=0;i<count;i++) await presets.nth(i).evaluate((el,id)=>el.setAttribute('data-chrome-guard',id),`preset-${i}`);
  const forcer=makeStateForcer(page);
  try{
   for(let i=0;i<count;i++){
    const id=`preset-${i}`;
    const rest=await captureAround(page,await boxOf(page,id));
    for(const state of ['hover','pressed']){
     await forcer.clear();
     await forcer.set(id,state);
     const current=await boxOf(page,id);
     const shot=await captureAround(page,current);
     const {changed,outside}=await comparePixels(page,rest.png,shot.png,rest.clip,current,0);
     await forcer.clear();
     expect(outside,`${id} ${state} draws outside its segment`).toEqual([]);
     expect(changed,`${id} ${state} changes no pixels`).toBeGreaterThan(0);
    }
   }
  }finally{
   await forcer.clear();
  }
 });
}

// The camera frames the design's bounds plus a margin, so on a phone the design fills most of the view's width.
test('the design covers at least 40% of the 3D view\'s width at 390x844',async({page})=>{
 const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available in this browser');
 await open3d(page,390,844,'en');
 const span=Number(await page.locator('#preview3d').getAttribute('data-design-span'));
 expect(span,'share of the view width the design covers').toBeGreaterThanOrEqual(0.4);
});
