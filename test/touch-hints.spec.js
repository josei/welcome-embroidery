import {test,expect} from '@playwright/test';

// Tapping a tool leaves only that tool marked as active, so a tapped Shape tile does not look selected next to Select.

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

test.describe('touch input', ()=>{
 test.use({hasTouch:true});
 test('a tapped Rectangle keeps no grey fill and only Select is pressed',async({page})=>{
  await page.setViewportSize({width:768,height:1024});
  await page.goto('/?lang=en');
  const rect=page.locator('#rect');
  await rect.tap();
  await expect(page.locator('#select')).toHaveAttribute('aria-pressed','true');
  await expect(rect).toHaveAttribute('aria-pressed','false');
  const background=await rect.evaluate(el=>getComputedStyle(el).backgroundColor);
  expect(background).toBe('rgba(0, 0, 0, 0)');
 });
});

// With nothing selected the Properties panel shows the Document form and no sentence about the selection.
for (const [width,height] of [[768,1024],[1440,900]]) {
 for (const lang of ['es','en']) {
  test(`${width}px ${lang}: nothing selected shows no sentence and opens on the Document form`,async({page})=>{
   await page.setViewportSize({width,height});
   await page.goto(`/?lang=${lang}`);
   const panel=page.locator('#inspector');
   const text=await panel.textContent();
   expect(text).not.toMatch(/Nada seleccionado|Nothing selected/);
   const first=await panel.evaluate(el=>{const s=[...el.querySelectorAll('section')].find(x=>!x.closest('[hidden]')&&x.getClientRects().length);return s?.querySelector('.form-caption')?.textContent??null;});
   expect(first).toBe(lang==='es'?'Documento':'Document');
  });
 }
}

test.describe('after Enter in the lettering field', ()=>{
 test('the Text tile keeps no tooltip and no grey mark; only Select is active', async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/?lang=en');
  await page.locator('#letter').click();
  const box=page.locator('#canvasText');
  await expect(box).toBeVisible();
  await box.fill('Hi');
  await box.press('Enter');
  await expect(box).toHaveCount(0);
  const letter=page.locator('#letter');
  await expect(letter).toHaveAttribute('aria-pressed','false');
  await expect(page.locator('#tooltip')).not.toHaveClass(/show/);
  const style=await letter.evaluate(el=>{const s=getComputedStyle(el);return {bg:s.backgroundColor,border:s.borderTopColor,ring:s.outlineStyle,shadow:s.boxShadow};});
  expect(style.bg).toBe('rgba(0, 0, 0, 0)');
  expect(style.ring).toBe('none');
  expect(style.shadow).toBe('none');
 });
});
