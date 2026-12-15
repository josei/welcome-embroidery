import {test,expect} from '@playwright/test';
import {revealMenuRow} from './menu-reveal.js';

// Every on state in the chrome is the same treatment: the pale teal fill and a 1 px teal border drawn inside the tile.
// The Pull tile is a shared chrome tile, so its on state uses the same fill and border as every other tile.
test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

const ON_STATE=el=>el.evaluate(e=>{const s=getComputedStyle(e);return {bg:s.backgroundColor,shadow:s.boxShadow,color:s.color};});

test('the Hand tool on state matches the tool tiles at 390x844 in Spanish',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('/?lang=es');
 await expect(page.locator('header.top')).toBeVisible();
 const hand=page.locator('#handTool');
 await expect(hand).toHaveAttribute('aria-pressed','false');
 const offHand=await ON_STATE(hand);
 await hand.click();
 await expect(hand).toHaveAttribute('aria-pressed','true');
 await page.mouse.move(0,0);
 const onHand=await ON_STATE(hand);
 const tile=page.locator('.phone-dock .chrome-tile.is-selected').first();
 const onTile=await ON_STATE(tile);
 expect(onHand,'Hand tool on state equals a tool tile on state').toEqual(onTile);
 expect(onHand.shadow,'on state has the teal border inside the tile').toMatch(/1px 0px 0px 0px inset|0px 0px 0px 1px inset/);
 expect(offHand.shadow,'off and on differ without hover').not.toEqual(onHand.shadow);
 await page.screenshot({path:'test-results/hand-on-390-es.png'});
});

test('the Select toggle on state uses the shared tool on state at 390x844 in Spanish',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('/?lang=es');
 await expect(page.locator('header.top')).toBeVisible();
 const sel=page.locator('#selectToggle');
 await page.keyboard.press('Control+a');
 await expect(sel).toBeVisible();
 await sel.click();
 await expect(sel).toHaveAttribute('aria-pressed','true');
 await page.mouse.move(0,0);
 const on=await ON_STATE(sel);
 expect(on.shadow).toMatch(/1px 0px 0px 0px inset|0px 0px 0px 1px inset/);
 expect(on.bg).toBe('rgb(225, 241, 236)');
});

const SIZES=[[390,844],[844,390],[768,1024]];
for(const [w,h] of SIZES){
 test(`the Pull tile is a chrome tile with its explanation as the tooltip at ${w}x${h} in Spanish`,async({page})=>{
  await page.setViewportSize({width:w,height:h});
  await page.goto('/?lang=es');
  await expect(page.locator('header.top')).toBeVisible();
  const view=page.locator('[data-view=preview]');
  if(await view.isVisible()) await view.click();
  else {await page.locator('#phoneMenu').click();await (await revealMenuRow(page.locator('#phoneMenuList'),'menuView-preview')).click();}
  await expect(page.locator('#preview3d')).toHaveAttribute('data-instances',/^[1-9]\d*$/,{timeout:8000});
  const pull=page.locator('#showPull');
  await expect(pull).toHaveClass(/chrome-tile/);
  await expect(pull).toHaveAttribute('aria-pressed','false');
  await expect(pull).not.toHaveAttribute('title',/\d+%/);
  await pull.click();
  await expect(pull).toHaveAttribute('title',/\d+%/);
  await expect(pull).toHaveAttribute('aria-pressed','true');
  await page.screenshot({path:`test-results/3d-pull-tile-${w}x${h}-es.png`});
 });
}
