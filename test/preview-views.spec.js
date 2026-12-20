import {test,expect} from '@playwright/test';
import {open3d} from './open3d.js';

// The three 3D camera presets look different from each other, the close-up starts zoomed in, and the turntable can be paused.
// Each preset's tooltip names what it shows, and the pause tile reads the same in both languages without hovering.

// Mean difference, on a 0 to 255 luminance scale, between two captures of the canvas on a 64 by 64 grid. Two views of the same
// design differ by far more than this; a repeated frame differs by almost nothing.
const DIFFERENT_BY=12;

const NAMES={en:{front:'Front ¾',close:'Close-up',turn:'Turntable',pause:'Pause'},es:{front:'Frontal ¾',close:'Primer plano',turn:'Giro',pause:'Pausa'}};
const TITLES={
 en:['Three-quarter view of the whole design','Close-up of the middle of the design, zoomed in','The design turning slowly; pause to stop it'],
 es:['Vista ¾ de todo el diseño','Primer plano del centro del diseño, con zoom','El diseño gira despacio; pausa para detenerlo'],
};

test.use({hasTouch:true});
test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

async function goto(page,lang='en',width=1280,height=900){
 await page.setViewportSize({width,height});
 await page.goto(`/?lang=${lang}`);
 await page.locator('#preview3d').waitFor({state:'attached'});
}

// Two animation frames: the view's state change and its redraw have both run once this resolves.
const twoFrames=page=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(null)))));

// A 64 by 64 luminance grid of the canvas as drawn now.
const capture=page=>page.locator('#preview3d').evaluate(c=>{
 const n=64,t=document.createElement('canvas');t.width=n;t.height=n;const x=t.getContext('2d');x.drawImage(c,0,0,n,n);
 const d=x.getImageData(0,0,n,n).data,out=[];for(let i=0;i<d.length;i+=4)out.push(0.299*d[i]+0.587*d[i+1]+0.114*d[i+2]);return out;
});

const meanDiff=(a,b)=>a.reduce((sum,v,i)=>sum+Math.abs(v-b[i]),0)/a.length;

test('1280x900 en: the three presets capture visibly different views, and the turntable is captured turned', async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await goto(page,'en');
 await open3d(page);
 const canvas=page.locator('#preview3d');
 const preset=name=>page.locator('#previewView').getByRole('button',{name,exact:true});

 await preset(NAMES.en.front).click();
 await expect(canvas).toHaveAttribute('data-view','front');await twoFrames(page);
 const front=await capture(page);

 await preset(NAMES.en.close).click();
 await expect(canvas).toHaveAttribute('data-view','close');await twoFrames(page);
 const close=await capture(page);

 // At yaw 0 the turntable is the same view as Front ¾, so its capture is taken once it has turned to a visible angle and paused there.
 await preset(NAMES.en.turn).click();
 await expect(canvas).toHaveAttribute('data-view','turntable');
 await expect.poll(async()=>Number(await canvas.getAttribute('data-yaw')),{timeout:30000}).toBeGreaterThan(0.5);
 await page.locator('#previewTurnPause').click();
 await expect(page.locator('#previewTurnPause')).toHaveAttribute('aria-pressed','true');
 await twoFrames(page);
 const turn=await capture(page);

 const diffs={frontClose:meanDiff(front,close),frontTurn:meanDiff(front,turn),closeTurn:meanDiff(close,turn)};
 console.log('preset capture differences (mean luminance, 0-255):',JSON.stringify(diffs));
 expect(diffs.frontClose,'Front ¾ and Close-up look different').toBeGreaterThan(DIFFERENT_BY);
 expect(diffs.frontTurn,'Front ¾ and the turntable look different').toBeGreaterThan(DIFFERENT_BY);
 expect(diffs.closeTurn,'Close-up and the turntable look different').toBeGreaterThan(DIFFERENT_BY);
 expect(errors).toEqual([]);
});

test('1280x900 en: the close-up starts at zoom 3 and Front ¾ returns to zoom 1', async({page})=>{
 await goto(page,'en');
 await open3d(page);
 const canvas=page.locator('#preview3d');
 const preset=name=>page.locator('#previewView').getByRole('button',{name,exact:true});
 await preset(NAMES.en.close).click();
 await expect(canvas).toHaveAttribute('data-view','close');
 await expect(canvas).toHaveAttribute('data-zoom','3.000');
 await preset(NAMES.en.front).click();
 await expect(canvas).toHaveAttribute('data-view','front');
 await expect(canvas).toHaveAttribute('data-zoom','1.000');
 // Choosing the close-up again also starts it at zoom 3, after a zoom in between.
 await preset(NAMES.en.close).click();
 await expect(canvas).toHaveAttribute('data-zoom','3.000');
});

test('1280x900 en: the turntable pauses (yaw holds across frames) and resumes', async({page})=>{
 await goto(page,'en');
 await open3d(page);
 const canvas=page.locator('#preview3d');
 const pause=page.locator('#previewTurnPause');
 await page.locator('#previewView').getByRole('button',{name:NAMES.en.turn,exact:true}).click();
 await expect(canvas).toHaveAttribute('data-turn','on');
 await expect(pause).toHaveAttribute('aria-pressed','false');
 await pause.click();
 await expect(pause).toHaveAttribute('aria-pressed','true');
 await expect(canvas).toHaveAttribute('data-turn','paused');
 const held=await canvas.getAttribute('data-yaw');
 await twoFrames(page);await twoFrames(page);
 expect(await canvas.getAttribute('data-yaw'),'yaw holds while paused').toBe(held);
 await pause.click();
 await expect(pause).toHaveAttribute('aria-pressed','false');
 await expect.poll(async()=>Number(await canvas.getAttribute('data-yaw'))).toBeGreaterThan(Number(held)+0.02);
});

test('1280x900 en: choosing the turntable again keeps a pause, but another view resumes it', async({page})=>{
 await goto(page,'en');
 await open3d(page);
 const canvas=page.locator('#preview3d');
 const view=page.locator('#previewView');
 await view.getByRole('button',{name:NAMES.en.turn,exact:true}).click();
 await page.locator('#previewTurnPause').click();
 await expect(page.locator('#previewTurnPause')).toHaveAttribute('aria-pressed','true');
 await view.getByRole('button',{name:NAMES.en.turn,exact:true}).click();
 await expect(page.locator('#previewTurnPause')).toHaveAttribute('aria-pressed','true');
 await view.getByRole('button',{name:NAMES.en.front,exact:true}).click();
 await expect(page.locator('#previewTurnPause')).toBeHidden();
 await view.getByRole('button',{name:NAMES.en.turn,exact:true}).click();
 await expect(page.locator('#previewTurnPause')).toHaveAttribute('aria-pressed','false');
 await expect(canvas).toHaveAttribute('data-turn','on');
});

for(const lang of ['en','es']){
 test(`${lang}: each preset has its own aria-label and tooltip, and the pause tile is named`, async({page})=>{
  await goto(page,lang);
  await open3d(page);
  const names=NAMES[lang];
  const buttons=page.locator('#previewView button');
  const found=await buttons.evaluateAll(bs=>bs.map(b=>({label:b.getAttribute('aria-label'),title:b.getAttribute('title'),text:b.textContent.trim()})));
  expect(found.map(f=>f.text)).toEqual([names.front,names.close,names.turn]);
  for(const [i,f] of found.entries()){
   expect(f.label,`${f.text} has an aria-label`).toBeTruthy();
   expect(f.title,`${f.text} has a title`).toBeTruthy();
   expect(f.title).toBe(TITLES[lang][i]);
  }
  expect(new Set(found.map(f=>f.title)).size,'the three titles differ').toBe(3);
  await page.locator('#previewView').getByRole('button',{name:names.turn,exact:true}).click();
  const pause=page.locator('#previewTurnPause');
  await expect(pause).toBeVisible();
  const fullName=lang==='en'?'Pause the turntable':'Pausar el giro';
  await expect(pause).toHaveText(names.pause);
  await expect(pause).toHaveAttribute('aria-label',fullName);
  await expect(pause).toHaveAttribute('title',fullName);
  await expect(pause.locator('use')).toHaveAttribute('href','#i-turn-pause');
 });
}

// Every preset word and the pause word sit on one line at the four sizes the chrome standard names, in Spanish too.
for(const [width,height] of [[360,640],[390,844],[844,390],[768,1024]]){
 test(`${width}x${height} es: preset and pause labels stay on one line and inside their buttons`,async({page})=>{
  await goto(page,'es',width,height);
  await open3d(page);
  await page.locator('#previewView').getByRole('button',{name:NAMES.es.turn,exact:true}).click();
  const controls=await page.locator('#previewView button, #previewTurnPause').evaluateAll(bs=>bs.map(b=>{
   const range=document.createRange();range.selectNodeContents(b.querySelector('.tile-word')||b);
   const lines=new Set([...range.getClientRects()].map(r=>Math.round(r.top)));
   return {text:b.textContent.trim(),lines:lines.size,clipped:b.scrollWidth>b.clientWidth+0.5};
  }));
  expect(controls.length).toBe(4);
  for(const c of controls){
   expect(c.lines,`${c.text} is on one line`).toBe(1);
   expect(c.clipped,`${c.text} is not cut off`).toBe(false);
  }
 });
}
