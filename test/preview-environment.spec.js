import {test,expect} from '@playwright/test';
import {open3d} from './open3d.js';
import {openStudio} from './open-studio.js';

// Browser checks for the 3D preview: no environment choice is offered, the studio is drawn behind the design in every 3D view,
// and the 3D view does not scroll sideways at each size. Chromium must be able to launch to run them.

test.use({hasTouch:true,launchOptions:process.env.WELCOME_CHROME_PATH?{executablePath:process.env.WELCOME_CHROME_PATH}:{}});
test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

const SIZES=[
 {name:'phone-portrait',width:360,height:640},
 {name:'phone-large',width:390,height:844},
 {name:'phone-landscape',width:844,height:390},
 {name:'tablet',width:768,height:1024},
 {name:'desktop',width:1280,height:800},
];
const LANGS=[['en','/'],['es','/?lang=es']];

for(const size of SIZES){
 for(const [lang,path] of LANGS){
  test(`the 3D view offers no environment choice at ${size.name} in ${lang}`,async({page})=>{
   await page.setViewportSize({width:size.width,height:size.height});
   await page.goto(path);
   await page.locator('#preview3d').waitFor({state:'attached'});
   await open3d(page);
   await expect(page.locator('#previewEnvironment')).toHaveCount(0);
  });

  test(`the 3D view does not scroll sideways at ${size.name} in ${lang}`,async({page})=>{
   await page.setViewportSize({width:size.width,height:size.height});
   await page.goto(path);
   await page.locator('#preview3d').waitFor({state:'attached'});
   await openStudio(page);
   const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
   expect(overflow).toBeLessThanOrEqual(0);
  });
 }
}

test('the studio is drawn behind the design in the 3D view, with no choice to make',async({page})=>{
 await page.setViewportSize({width:1280,height:800});
 await page.goto('/');
 await page.locator('#preview3d').waitFor({state:'attached'});
 await openStudio(page);
 await expect(page.locator('#preview3d')).toHaveAttribute('data-stage','drawn');
});
