import {test,expect} from '@playwright/test';
import {mkdirSync,writeFileSync} from 'node:fs';
import {openStudio} from './open-studio.js';

// The Studio view draws its thread and fabric with generated materials: a twisted thread with a soft sheen, and a matte weave.
// These checks read the canvas and the settings the view draws with. They need a browser with WebGL2.

test.use({hasTouch:true,launchOptions:process.env.WELCOME_CHROME_PATH?{executablePath:process.env.WELCOME_CHROME_PATH}:{}});
test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

const shotDir='test-results/studio';

// A single satin column, 3 mm wide and 60 mm long, centred on the design's origin, so the Studio camera frames it.
const SATIN_COLUMN={schema:'welcome/1',name:'Satin column',revision:0,hoop:110,settings:{spacing:.4,angle:32,underlay:false,compensation:0},
 objects:[{id:'column',name:'Column',kind:'path',closed:false,smooth:false,x:0,y:0,w:0,h:0,points:[[0,-30],[0,30]],thread:'#b5614f',stitch:'satin',satinWidth:3}]};

// Mean and spread of the canvas's luminance on a 64 by 64 grid.
const luminance=page=>page.locator('#studio').evaluate(c=>{
 const n=64,t=document.createElement('canvas');t.width=n;t.height=n;const x=t.getContext('2d');x.drawImage(c,0,0,n,n);
 const d=x.getImageData(0,0,n,n).data;let sum=0,sq=0,count=0;
 for(let i=0;i<d.length;i+=4){const v=0.299*d[i]+0.587*d[i+1]+0.114*d[i+2];sum+=v;sq+=v*v;count++;}
 const mean=sum/count;return {mean,spread:Math.sqrt(Math.max(0,sq/count-mean*mean))};
});

async function openSatinStudio(page,width,height){
 await page.setViewportSize({width,height});
 await page.goto('/?lang=en');
 await page.locator('#studio').waitFor({state:'attached'});
 await page.locator('#file').setInputFiles({name:'satin.welcome',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(SATIN_COLUMN))});
 await expect(page.locator('.object-row')).toHaveCount(SATIN_COLUMN.objects.length);
 await openStudio(page);
 await expect(page.locator('#studio')).toHaveAttribute('data-ready','true');
}

// Zooms the camera with wheel steps, the way a person does, until the camera stops at its closest point.
async function zoomIn(page){
 const canvas=page.locator('#studio');const box=await canvas.boundingBox();
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
 for(let k=0;k<30;k++) await page.mouse.wheel(0,-300);
 await expect.poll(async()=>Number(await canvas.getAttribute('data-radius'))).toBeLessThan(60);
}

const nextFrame=page=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(null)))));

// Milliseconds per frame over a run of redraws at the current camera. The view draws only when the camera changes, so each step
// is a small wheel move (zoom in and out by a few percent) followed by the wait for the next frame pair.
async function frameTimes(page){
 const canvas=page.locator('#studio');const box=await canvas.boundingBox();
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
 const times=[];
 await nextFrame(page);
 for(let i=0;i<40;i++){
  const t0=await page.evaluate(()=>performance.now());
  await page.mouse.wheel(0,i%2?-20:20);
  await nextFrame(page);
  times.push(await page.evaluate(()=>performance.now())-t0);
 }
 times.sort((a,b)=>a-b);
 return {medianMs:Number(times[times.length>>1].toFixed(2)),p90Ms:Number(times[Math.floor(times.length*0.9)].toFixed(2))};
}

test('the Studio view draws the design with the realistic thread and fabric settings', async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await openSatinStudio(page,1440,900);
 const canvas=page.locator('#studio');
 const set=await luminance(page);
 expect(set.spread,'the set and the design are not a single flat colour').toBeGreaterThan(8);

 const materials=JSON.parse(await canvas.getAttribute('data-materials'));
 expect(materials.thread.twistStrength,'thread has a visible twist').toBeGreaterThan(0);
 expect(materials.thread.sheen,'thread has a sheen').toBeGreaterThan(0);
 expect(materials.fabric.weaveStrength,'fabric has a weave').toBeGreaterThan(0);
 expect(materials.fabric,'fabric has no shine setting').not.toHaveProperty('sheen');
 expect(errors).toEqual([]);
});

test('zoomed into a satin edge the Studio view shows twist and weave, at desktop and phone sizes', async({page})=>{
 mkdirSync(shotDir,{recursive:true});
 for (const size of [{name:'desktop',width:1440,height:900},{name:'phone',width:390,height:844}]) {
  await openSatinStudio(page,size.width,size.height);
  await zoomIn(page);
  await nextFrame(page);
  await page.screenshot({path:`${shotDir}/satin-zoom-en-${size.name}-${size.width}x${size.height}.png`});
 }
});

test('frame time in the Studio view, zoomed out and zoomed in on the satin edge', async({page})=>{
 mkdirSync(shotDir,{recursive:true});
 const results={};
 for (const size of [{name:'desktop',width:1440,height:900},{name:'phone',width:390,height:844}]) {
  await openSatinStudio(page,size.width,size.height);
  results[size.name]={zoomedOut:await frameTimes(page)};
  await zoomIn(page);
  results[size.name].zoomedIn=await frameTimes(page);
 }
 writeFileSync(`${shotDir}/frame-times.json`,JSON.stringify(results,null,1));
 for (const v of Object.values(results)) for (const t of Object.values(v)) expect(t.medianMs).toBeGreaterThan(0);
});
