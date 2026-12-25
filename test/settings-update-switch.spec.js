import {test,expect} from '@playwright/test';
import {revealMenuRow} from './menu-reveal.js';

// The update switch in Settings is drawn like the other switches: no On/Off word beside it. Its state reads from the
// knob position and the track colour, and it flips when pressed.

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

async function openSettings(page,lang){
 await page.goto(`/?lang=${lang}`);
 await expect(page.locator('.canvas')).toBeVisible();
 const headerButton=page.locator('#settingsBtn');
 if(await headerButton.isVisible()) await headerButton.click();
 else{
  await page.locator('#phoneMenu').click();
  await (await revealMenuRow(page.locator('#phoneMenuList'),'menuSettings')).click();
 }
 await expect(page.locator('#settingsDialog[open]')).toHaveCount(1);
}

const SIZES=[[360,640],[390,844],[768,1024],[1440,900]];

for(const lang of ['en','es']){
 for(const [width,height] of SIZES){
  test(`the update switch shows no state word at ${width}x${height} (${lang})`,async({page})=>{
   await page.setViewportSize({width,height});
   await openSettings(page,lang);
   const sw=page.locator('#settingsDialog #checkUpdates');
   await expect(sw).toBeVisible();
   await expect(sw.locator('.switch-state'),'no On/Off word inside the switch').toHaveCount(0);
   const row=page.locator('#settingsDialog #checkUpdatesRow');
   await expect(row.locator('.switch-state'),'no On/Off word in the row').toHaveCount(0);
   const tip=page.locator('#settingsDialog #tipsList .form-switch').first();
   const [box,tipBox]=[await sw.boundingBox(),await tip.boundingBox()];
   expect({width:box.width,height:box.height},'update switch is drawn at the same size as a sewing-tip switch').toEqual({width:tipBox.width,height:tipBox.height});
  });
 }

 test(`the update switch flips between on and off when pressed (${lang})`,async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await openSettings(page,lang);
  const sw=page.locator('#settingsDialog #checkUpdates');
  const before=await sw.isChecked();
  await sw.click();
  await expect(sw).toBeChecked({checked:!before});
 });
}
