import {test,expect} from '@playwright/test';
import {revealMenuRow} from './menu-reveal.js';

// On a portrait phone the drawing dock is hidden in Stitches view, as it already is in 3D, and the playback bar keeps its slot.
// Landscape phones and tablets are not covered here: their Stitches layout is checked by their own specs.

const PHONES=[[360,640],[390,844]];

test.use({hasTouch:true});
test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

for(const [width,height] of PHONES){
 test(`portrait phone ${width}x${height} hides the drawing dock in Stitches view`,async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.setViewportSize({width,height});
  await page.goto('/?lang=es');
  await expect(page.locator('#art')).toBeVisible();
  await expect(page.locator('.phone-dock')).toBeVisible();

  await page.locator('#phoneMenu').tap();
  await (await revealMenuRow(page.locator('#phoneMenuList'),'menuView-stitches')).tap();
  await expect(page.locator('.phone-playback')).toBeVisible();
  await expect(page.locator('#play')).toBeVisible();

  // The dock is out of the layout, so no drawing tool can be pressed from it.
  await expect(page.locator('.phone-dock')).toBeHidden();
  expect(await page.locator('.phone-dock').evaluate(el=>getComputedStyle(el).display)).toBe('none');

  // Back in 2D the dock returns.
  await page.locator('#phoneMenu').tap();
  await (await revealMenuRow(page.locator('#phoneMenuList'),'menuView-design')).tap();
  await expect(page.locator('.phone-dock')).toBeVisible();
  expect(errors).toEqual([]);
 });
}
