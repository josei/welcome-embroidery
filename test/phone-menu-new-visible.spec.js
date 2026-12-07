import {test,expect} from '@playwright/test';

// On a phone with nothing selected, the Menu opens with File unfolded, so New is inside the list's visible area with no scrolling.
const SIZES=[[844,390],[390,844],[360,640]];
const LANGS=['es','en'];

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

for(const [width,height] of SIZES) for(const lang of LANGS){
 test(`Menu opens with New visible without scrolling at ${width}x${height} (${lang})`,async({page})=>{
  await page.setViewportSize({width,height});
  await page.goto(`/?lang=${lang}`);
  await page.locator('#phoneMenu').click();
  const list=page.locator('#phoneMenuList');
  await expect(list).toBeVisible();
  const item=page.locator('#menuNew');
  await expect(item).toBeVisible();
  const [box,area]=await Promise.all([item.boundingBox(),list.boundingBox()]);
  expect(box).not.toBeNull();
  expect(area).not.toBeNull();
  expect(box.y).toBeGreaterThanOrEqual(area.y);
  expect(box.y+box.height).toBeLessThanOrEqual(area.y+area.height);
  expect(await list.evaluate(el=>el.scrollTop)).toBe(0);
 });
}

// With an object selected the Menu also opens File, so New stays visible while editing.
for(const [width,height] of SIZES) for(const lang of LANGS){
 test(`Menu with an object selected still shows New without scrolling at ${width}x${height} (${lang})`,async({page})=>{
  await page.setViewportSize({width,height});
  await page.goto(`/?lang=${lang}`);
  await page.locator('#rect').click();
  await page.locator('#phoneMenu').click();
  const list=page.locator('#phoneMenuList');
  await expect(list).toBeVisible();
  const item=page.locator('#menuNew');
  await expect(item).toBeVisible();
  const [box,area]=await Promise.all([item.boundingBox(),list.boundingBox()]);
  expect(box).not.toBeNull();
  expect(area).not.toBeNull();
  expect(box.y).toBeGreaterThanOrEqual(area.y);
  expect(box.y+box.height).toBeLessThanOrEqual(area.y+area.height);
  expect(await list.evaluate(el=>el.scrollTop)).toBe(0);
 });
}
