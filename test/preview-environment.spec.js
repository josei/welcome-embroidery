import {test,expect} from '@playwright/test';
import {open3d} from './open3d.js';
import {openStudio} from './open-studio.js';

// Browser checks for the 3D preview's environment choice: the control's layout at each screen size, no sideways overflow,
// the lazy load of the Studio module, and the camera kept across a switch. Chromium must be able to launch to run them.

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
  test(`the environment choice is in the 3D view at ${size.name} in ${lang}`,async({page})=>{
   await page.setViewportSize({width:size.width,height:size.height});
   await page.goto(path);
   await page.locator('#preview3d').waitFor({state:'attached'});
   await open3d(page);
   const group=page.locator('#previewEnvironment');
   await expect(group).toBeVisible();
   const buttons=group.locator('button');
   await expect(buttons).toHaveCount(2);
   await expect(buttons.nth(0)).toHaveAttribute('aria-pressed','true');
   await expect(buttons.nth(1)).toHaveAttribute('aria-pressed','false');
  });

  test(`the 3D view with Studio chosen does not scroll sideways at ${size.name} in ${lang}`,async({page})=>{
   await page.setViewportSize({width:size.width,height:size.height});
   await page.goto(path);
   await page.locator('#preview3d').waitFor({state:'attached'});
   await openStudio(page);
   const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
   expect(overflow).toBeLessThanOrEqual(0);
  });
 }
}

test('Plain does not request the studio module; Studio does',async({page})=>{
 const requested=[];
 page.on('request',r=>{if(r.url().includes('/studio')) requested.push(r.url());});
 await page.setViewportSize({width:1280,height:800});
 await page.goto('/');
 await page.locator('#preview3d').waitFor({state:'attached'});
 await open3d(page);
 await expect(page.locator('#preview3d')).toHaveAttribute('data-environment','plain');
 expect(requested,'no studio module request in Plain').toEqual([]);
 await page.locator('#previewEnvironment button').nth(1).click();
 await expect(page.locator('#preview3d')).toHaveAttribute('data-environment','studio');
 await expect.poll(()=>requested.length).toBeGreaterThan(0);
});

test('Studio keeps the camera state from Plain and back',async({page})=>{
 await page.setViewportSize({width:1280,height:800});
 await page.goto('/');
 await page.locator('#preview3d').waitFor({state:'attached'});
 await open3d(page);
 const canvas=page.locator('#preview3d');
 const before={yaw:await canvas.getAttribute('data-yaw'),zoom:await canvas.getAttribute('data-zoom')};
 await page.locator('#previewEnvironment button').nth(1).click();
 await expect(canvas).toHaveAttribute('data-environment','studio');
 expect({yaw:await canvas.getAttribute('data-yaw'),zoom:await canvas.getAttribute('data-zoom')}).toEqual(before);
 await page.locator('#previewEnvironment button').nth(0).click();
 await expect(canvas).toHaveAttribute('data-environment','plain');
 expect({yaw:await canvas.getAttribute('data-yaw'),zoom:await canvas.getAttribute('data-zoom')}).toEqual(before);
});

// The studio table, paper backdrop and lights are drawn only with Studio chosen. The preview reports this as data-stage, read
// here instead of reading canvas pixels. Written, unrun.
test('Studio draws its table and lights, and Plain draws none',async({page})=>{
 await page.setViewportSize({width:1280,height:800});
 await page.goto('/');
 await open3d(page);
 const canvas=page.locator('#preview3d');
 await expect(canvas).toHaveAttribute('data-stage','none');
 await page.locator('#previewEnvironment button').nth(1).click();
 await expect(canvas).toHaveAttribute('data-stage','drawn');
 await page.locator('#previewEnvironment button').nth(0).click();
 await expect(canvas).toHaveAttribute('data-stage','none');
});
