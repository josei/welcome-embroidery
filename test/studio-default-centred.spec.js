import {test,expect} from '@playwright/test';
import {mkdirSync} from 'node:fs';
import {openStudio} from './open-studio.js';

// The default 3D view is aimed at the hoop's centre, so the cloth and the table are centred in the view at every size. The table's
// bounds are checked in test/studio-table.test.js; this checks the camera that looks at them.

test.use({hasTouch:true,launchOptions:process.env.WELCOME_CHROME_PATH?{executablePath:process.env.WELCOME_CHROME_PATH}:{}});
test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

const SIZES=[
 {name:'phone-portrait',width:390,height:844},
 {name:'phone-landscape',width:844,height:390},
 {name:'tablet',width:768,height:1024},
 {name:'desktop',width:1440,height:900},
];

for (const {name,width,height} of SIZES) {
 test(`${width}x${height}: the default 3D view is aimed at the hoop's centre`, async({page})=>{
  await page.setViewportSize({width,height});
  await page.goto('/?lang=en');
  await page.locator('#preview3d').waitFor({state:'attached'});
  await openStudio(page);
  const canvas=page.locator('#preview3d');

  expect(Number(await canvas.getAttribute('data-target-x'))).toBeCloseTo(0,3);
  expect(Number(await canvas.getAttribute('data-target-y'))).toBeCloseTo(0,3);

  // The hoop's centre, on the cloth's plane, is drawn at the middle of the canvas.
  const centre=await canvas.evaluate(c=>{
   const r=c.getBoundingClientRect();
   const q=c.threadPreview.projectMm(0,0);
   return {dx:q.x-(r.left+r.width/2),dy:q.y-(r.top+r.height/2)};
  });
  expect(Math.abs(centre.dx),'the hoop centre is across the middle').toBeLessThanOrEqual(2);
  expect(Math.abs(centre.dy),'the hoop centre is down the middle').toBeLessThanOrEqual(2);

  mkdirSync('test-results/studio-default',{recursive:true});
  await canvas.screenshot({path:`test-results/studio-default/${name}-${width}x${height}.png`});
 });
}
