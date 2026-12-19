import {test,expect} from '@playwright/test';
import {mkdirSync} from 'node:fs';
import {openStudio} from './open-studio.js';

// The Studio view draws a table, a backdrop and the design on the table. These checks read the canvas, not the chrome: the view
// is visible, its pixels are not a single flat colour, the camera orbits and zooms, and nothing leaves the page's own server.

test.use({hasTouch:true,launchOptions:process.env.WELCOME_CHROME_PATH?{executablePath:process.env.WELCOME_CHROME_PATH}:{}});
test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

const SIZES=[
 {name:'phone-portrait',width:360,height:640},
 {name:'phone-large',width:390,height:844},
 {name:'phone-landscape',width:844,height:390},
 {name:'tablet',width:768,height:1024},
 {name:'desktop',width:1440,height:900},
];

const shotDir='test-results/studio';

// Mean and spread of the canvas's luminance on a 64 by 64 grid. A flat colour has no spread; a table, a backdrop and a design do.
const luminance=page=>page.locator('#studio').evaluate(c=>{
 const n=64,t=document.createElement('canvas');t.width=n;t.height=n;const x=t.getContext('2d');x.drawImage(c,0,0,n,n);
 const d=x.getImageData(0,0,n,n).data;let sum=0,sq=0,count=0;
 for(let i=0;i<d.length;i+=4){const v=0.299*d[i]+0.587*d[i+1]+0.114*d[i+2];sum+=v;sq+=v*v;count++;}
 const mean=sum/count;return {mean,spread:Math.sqrt(Math.max(0,sq/count-mean*mean))};
});

test('1280x900 en: the Studio view is one more choice and shows a lit set with the design on it', async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setViewportSize({width:1280,height:900});
 await page.goto('/?lang=en');
 await page.locator('#studio').waitFor({state:'attached'});
 await openStudio(page);

 const canvas=page.locator('#studio');
 await expect(canvas).toBeVisible();
 await expect(page.locator('#preview3d')).toBeHidden();
 await expect(canvas).toHaveAttribute('data-ready','true');
 await expect(page.locator('[data-view=studio]').first()).toHaveAttribute('aria-pressed','true');

 const set=await luminance(page);
 expect(set.spread,'the set is not a single flat colour').toBeGreaterThan(8);
 expect(set.mean,'the set is lit, not black').toBeGreaterThan(40);
 expect(Number(await canvas.getAttribute('data-triangles'))).toBeGreaterThan(100);
 expect(errors).toEqual([]);
});

test('the Studio view orbits on drag and zooms on wheel, and double-click resets', async({page})=>{
 await page.setViewportSize({width:1280,height:900});
 await page.goto('/?lang=en');
 await page.locator('#studio').waitFor({state:'attached'});
 await openStudio(page);
 const canvas=page.locator('#studio');
 const box=await canvas.boundingBox();
 const start={yaw:Number(await canvas.getAttribute('data-yaw')),radius:Number(await canvas.getAttribute('data-radius'))};

 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
 await page.mouse.down();
 await page.mouse.move(box.x+box.width/2+80,box.y+box.height/2-30,{steps:6});
 await page.mouse.up();
 await expect.poll(async()=>Number(await canvas.getAttribute('data-yaw'))).not.toBeCloseTo(start.yaw,2);

 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
 await page.mouse.wheel(0,-300);
 await expect.poll(async()=>Number(await canvas.getAttribute('data-radius'))).toBeLessThan(start.radius);
 const zoomed=Number(await canvas.getAttribute('data-radius'));

 await canvas.dblclick({position:{x:box.width/2,y:box.height/2}});
 await expect.poll(async()=>Number(await canvas.getAttribute('data-radius'))).toBeCloseTo(start.radius,0);
 expect(zoomed).toBeLessThan(start.radius);
});

test('the Studio view makes no request outside the page, and loads offline', async({page})=>{
 const external=[];
 await page.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.hostname!=='127.0.0.1'&&url.hostname!=='localhost'){external.push(url.href);return route.abort();}
  return route.continue();
 });
 await page.setViewportSize({width:1280,height:900});
 await page.goto('/?lang=en');
 await page.locator('#studio').waitFor({state:'attached'});
 await openStudio(page);
 await expect(page.locator('#studio')).toHaveAttribute('data-ready','true');
 expect(external,'requests that left the page').toEqual([]);
});

for (const lang of ['en','es']) {
 test(`${lang}: screenshots of the Studio view at each size`, async({page})=>{
  mkdirSync(shotDir,{recursive:true});
  for (const size of SIZES) {
   await page.setViewportSize({width:size.width,height:size.height});
   await page.goto(`/?lang=${lang}`);
   await page.locator('#studio').waitFor({state:'attached'});
   await openStudio(page);
   await expect(page.locator('#studio')).toHaveAttribute('data-ready','true');
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(null)))));
   const set=await luminance(page);
   expect(set.spread,`${lang} ${size.name}: canvas is drawn`).toBeGreaterThan(8);
   await page.screenshot({path:`${shotDir}/${lang}-${size.name}-${size.width}x${size.height}.png`});
  }
 });
}
