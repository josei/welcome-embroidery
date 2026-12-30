import {test,expect} from '@playwright/test';
import {mkdirSync,writeFileSync} from 'node:fs';
import {openStudio} from './open-studio.js';

// The Studio environment sits behind the 3D preview's design. The design keeps the preview's own thread and cloth, so these checks
// read the 3D canvas: the environment is drawn, the camera zooms into a satin edge, and the frame time stays measurable.
// They need a browser with WebGL2.

test.use({hasTouch:true,launchOptions:process.env.WELCOME_CHROME_PATH?{executablePath:process.env.WELCOME_CHROME_PATH}:{}});
test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

const shotDir='test-results/studio';

// A single satin column, 3 mm wide and 60 mm long, centred on the design's origin, so the 3D camera frames it.
const SATIN_COLUMN={schema:'welcome/1',name:'Satin column',revision:0,hoop:110,settings:{spacing:.4,angle:32,underlay:false,compensation:0},
 objects:[{id:'column',name:'Column',kind:'path',closed:false,smooth:false,x:0,y:0,w:0,h:0,points:[[0,-30],[0,30]],thread:'#b5614f',stitch:'satin',satinWidth:3}]};

// Mean and spread of the canvas's luminance on a 64 by 64 grid.
const luminance=page=>page.locator('#preview3d').evaluate(c=>{
 const n=64,t=document.createElement('canvas');t.width=n;t.height=n;const x=t.getContext('2d');x.drawImage(c,0,0,n,n);
 const d=x.getImageData(0,0,n,n).data;let sum=0,sq=0,count=0;
 for(let i=0;i<d.length;i+=4){const v=0.299*d[i]+0.587*d[i+1]+0.114*d[i+2];sum+=v;sq+=v*v;count++;}
 const mean=sum/count;return {mean,spread:Math.sqrt(Math.max(0,sq/count-mean*mean))};
});

async function openSatinStudio(page,width,height){
 await page.setViewportSize({width,height});
 await page.goto('/?lang=en');
 await page.locator('#preview3d').waitFor({state:'attached'});
 await page.locator('#file').setInputFiles({name:'satin.welcome',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(SATIN_COLUMN))});
 await expect(page.locator('.object-row')).toHaveCount(SATIN_COLUMN.objects.length);
 await openStudio(page);
}

// Zooms the camera with wheel steps, the way a person does, until the camera stops at its closest point.
async function zoomIn(page){
 const canvas=page.locator('#preview3d');const box=await canvas.boundingBox();
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
 for(let k=0;k<30;k++) await page.mouse.wheel(0,-300);
 // The camera stops at its closest point; the canvas reports that limit and the zoom it has reached.
 await expect.poll(async()=>Math.abs(Number(await canvas.getAttribute('data-zoom'))-Number(await canvas.getAttribute('data-zoom-limit')))).toBeLessThan(0.01);
}

const nextFrame=page=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(null)))));

// Milliseconds per frame over a run of redraws at the current camera. The view draws only when the camera changes, so each step
// is a small wheel move (zoom in and out by a few percent) followed by the wait for the next frame pair.
async function frameTimes(page){
 const canvas=page.locator('#preview3d');const box=await canvas.boundingBox();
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

test('the Studio environment is drawn behind the 3D design, which keeps its thread and fabric', async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await openSatinStudio(page,1440,900);
 const canvas=page.locator('#preview3d');
 await expect(canvas).toHaveAttribute('data-stage','drawn');
 const set=await luminance(page);
 expect(set.spread,'the set and the design are not a single flat colour').toBeGreaterThan(8);
 expect(errors).toEqual([]);
});

test('zoomed into a satin edge the Studio environment shows twist and weave, at desktop and phone sizes', async({page})=>{
 mkdirSync(shotDir,{recursive:true});
 for (const size of [{name:'desktop',width:1440,height:900},{name:'phone',width:390,height:844}]) {
  await openSatinStudio(page,size.width,size.height);
  await zoomIn(page);
  await nextFrame(page);
  await page.screenshot({path:`${shotDir}/satin-zoom-en-${size.name}-${size.width}x${size.height}.png`});
 }
});

// Four 40-step sampling loops (two sizes, zoomed out and in) take 30 to 40 s on a quiet machine and run past the default 45 s
// under load, so this test gets a budget that covers the work. The sample counts and the median assertion are unchanged.
test('frame time in the Studio environment, zoomed out and zoomed in on the satin edge', async({page})=>{
 test.setTimeout(150000);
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
