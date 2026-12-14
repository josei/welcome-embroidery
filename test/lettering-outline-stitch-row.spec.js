import {test,expect} from '@playwright/test';
import {revealMenuRow} from './menu-reveal.js';

// The Relleno / Contorno row belongs to outline (TrueType) fonts. Picking one in the font picker shows the row at once,
// at every phone and tablet size, without a reload. A stitch (satin) font keeps it hidden.

const SIZES=[[360,640],[390,844],[844,390],[768,1024]];

// Opens Properties the way a user does; a tablet already shows it beside the canvas.
async function openPropertiesOnPhone(page,width,height){
 if(width>=1024||(width>=768&&height>width))return;
 const sheet=page.locator('#inspector');
 if(await sheet.evaluate(el=>el.classList.contains('sheet-open')))return;
 if(await page.locator('#barProperties').isVisible())await page.locator('#barProperties').click();
 else{await page.locator('#phoneMenu').click();await (await revealMenuRow(page.locator('#phoneMenuList'),'menuProperties')).click();}
 await expect(sheet).toHaveClass(/sheet-open/);
}

// Places a lettering object, then chooses its font through the picker's optional category chip and its search.
async function placeLetteringWithFont(page,width,height,{chip,search}){
 await page.setViewportSize({width,height});
 await page.goto('/');
 if(await page.locator('#restoreDialog[open]').count())await page.locator('#restoreNo').click();
 if(await page.locator('#discardDialog[open]').count())await page.locator('#discardDiscard').click();
 await page.locator('#letter').click();
 await openPropertiesOnPhone(page,width,height);
 await page.locator('#letteringText').fill('Hola');
 await page.locator('#letteringText').press('Tab');
 await page.locator('#fontButton').click();
 if(chip){await page.locator('#fontFilterChoice').click();await page.locator(`.font-show-option[data-cat="${chip}"]`).click();}
 await page.locator('#fontSearch').fill(search);
 await page.locator('#fontSearch').press('ArrowDown');
 await page.locator('#fontSearch').press('ArrowUp');
 await page.locator('#fontSearch').press('Enter');
 await expect(page.locator('#fontPanel')).toBeHidden();
}

for(const [width,height] of SIZES){
 test(`outline font shows the stitch-type row without reload at ${width}x${height}`,async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await placeLetteringWithFont(page,width,height,{chip:'tt',search:'pacifico'});
  await expect(page.locator('#font')).toHaveValue('ttf/pacifico');
  await expect(page.locator('#textStitchRow')).toBeVisible();
  await page.locator('#textStitch').selectOption('run',{force:true});
  await expect(page.locator('#textStitch')).toHaveValue('run');
  expect(errors).toEqual([]);
 });
}

test('stitch (satin) font keeps the outline stitch-type row hidden',async({page})=>{
 await placeLetteringWithFont(page,1440,900,{search:'emilio'});
 await expect(page.locator('#font')).toHaveValue(/inkstitch\/emilio/);
 await expect(page.locator('#textStitchRow')).toBeHidden();
});
