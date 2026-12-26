import {test,expect} from '@playwright/test';
import {mkdirSync} from 'node:fs';
import {openStudio} from './open-studio.js';
import {rayAt, LOWEST_CAMERAS} from './studio-room-geometry.js';

// The Studio's room behind the work table: it is a soft picture of a fashion studio, drawn by view direction, and it has no flat
// bands. The checks read the 3D canvas at the default view and after an orbit, where the room shows past the table's edges.
// They need a browser with WebGL2.

test.use({hasTouch:true,launchOptions:process.env.WELCOME_CHROME_PATH?{executablePath:process.env.WELCOME_CHROME_PATH}:{}});
test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

const shotDir='test-results/studio-background';

const SIZES=[{width:390,height:844},{width:844,height:390},{width:768,height:1024},{width:1440,height:900}];
const LANGS=['en','es'];

// The longest run of consecutive rows, as a share of the canvas height, whose luminance barely changes across the row. A soft room
// has no such run; a flat wall or a band of one tone does.
const longestFlatRun=(page,mask)=>page.locator('#preview3d').evaluate((c,mask)=>{
 const w=64,h=64,t=document.createElement('canvas');t.width=w;t.height=h;const x=t.getContext('2d');x.drawImage(c,0,0,w,h);
 const d=x.getImageData(0,0,w,h).data;
 const rowMean=[];
 for(let y=0;y<h;y++){let s=0;for(let i=0;i<w;i++){const k=(y*w+i)*4;s+=0.299*d[k]+0.587*d[k+1]+0.114*d[k+2];}rowMean.push(s/w);}
 // A row is flat when the luminance of its pixels stays within a few levels of the row's mean.
 let best=0,run=0,prev=null;

 for(let y=0;y<h;y++){
  if(mask&&!mask[y]){run=0;prev=null;continue;}
  let spread=0;for(let i=0;i<w;i++){const k=(y*w+i)*4;const v=0.299*d[k]+0.587*d[k+1]+0.114*d[k+2];spread=Math.max(spread,Math.abs(v-rowMean[y]));}
  const flat=spread<4&&(prev===null||Math.abs(rowMean[y]-prev)<3);
  run=flat?run+1:0;prev=rowMean[y];best=Math.max(best,run);
 }
 return best/h;
},mask);

for(const lang of LANGS)for(const size of SIZES){
 test(`the Studio room is a soft picture with no flat band at ${size.width}x${size.height} (${lang})`,async({page})=>{
  await page.setViewportSize(size);
  await page.goto(`/?lang=${lang}`);
  await openStudio(page);
  // Orbit down and sideways, so the room behind the table is in view.
  const box=await page.locator('#preview3d').boundingBox();
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
  await page.mouse.down();
  await page.mouse.move(box.x+box.width/2+60,box.y+box.height/2+40,{steps:12});
  await page.mouse.up();
  await page.waitForTimeout(300);
  mkdirSync(shotDir,{recursive:true});
  await page.locator('#preview3d').screenshot({path:`${shotDir}/${lang}-${size.width}x${size.height}-orbit.png`});
  const run=await longestFlatRun(page);
  expect(run,'no flat band taller than 4% of the canvas').toBeLessThanOrEqual(0.04);
 });
}

// At the lowest orbit (dragged up about 200 px, where the camera stops), the table hides most of the room and only the horizon strip
// and the strip below the cloth show. The windows and the softbox must read there, and the room must have no flat band.
for(const lang of LANGS)for(const size of SIZES){
 test(`the Studio room reads at the lowest orbit at ${size.width}x${size.height} (${lang})`,async({page})=>{
  test.setTimeout(180000);
  await page.setViewportSize(size);
  await page.goto(`/?lang=${lang}`);
  await openStudio(page);
  const box=await page.locator('#preview3d').boundingBox();
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
  await page.mouse.down();
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2-200,{steps:4});
  await page.mouse.up();
  await page.waitForTimeout(300);
  expect(Number(await page.locator('#preview3d').getAttribute('data-tilt'))).toBeGreaterThan(1.29);
  mkdirSync(shotDir,{recursive:true});
  await page.locator('#preview3d').screenshot({path:`${shotDir}/${lang}-${size.width}x${size.height}-lowest.png`});
  // Only the rows that show the room count: the table and the cloth on it are design surfaces, not the room.
  const cam=await page.locator('#preview3d').evaluate(c=>({D:Number(c.dataset.distance),aspect:c.width/c.height,aim:[Number(c.dataset.targetX),Number(c.dataset.targetY)]}));
  // The band test models the camera from the numbers measured at each size. This keeps that model honest against the live canvas.
  const modelled=LOWEST_CAMERAS[`${size.width}x${size.height}`];
  expect(cam.aspect).toBeCloseTo(modelled.aspect,2);
  expect(cam.D).toBeCloseTo(modelled.D,0);
  // The table's edge and the cloth's hem are not the room, and the modelled edge can sit a few rows off the drawn one. So a row counts
  // only when it and the rows within 4 of it (6% of the canvas) all show the room.
  const seen=Array.from({length:64},(_,k)=>!rayAt(0,1-(2*k+1)/64,cam.D,cam.aspect,cam.aim).hidden);
  const roomRows=seen.map((_,k)=>seen.slice(Math.max(0,k-4),k+5).every(Boolean));
  const run=await longestFlatRun(page,roomRows);
  expect(run,'no flat band taller than 4% of the canvas').toBeLessThanOrEqual(0.04);
 });
}
