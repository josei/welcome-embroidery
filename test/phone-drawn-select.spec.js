import {test,expect} from '@playwright/test';

// On a phone a tap-drawn rectangle is selected, and its selection bar's Properties button is one tap away. The lettering
// box on a touch screen tells the person to tap, not to click or press Enter.
test.use({hasTouch:true});
test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

for(const lang of ['en','es']) test(`a rectangle added by tap on a phone is selected, with Properties one tap away (${lang})`,async({page})=>{
 page.on('dialog',d=>d.accept());
 await page.setViewportSize({width:390,height:844});
 await page.goto(lang==='en'?'/':`/?lang=${lang}`);
 await page.locator('#rect').tap();
 await expect(page.locator('#selected')).toContainText(lang==='en'?'Rectangle':'Rectángulo');
 await expect(page.locator('#barProperties')).toBeVisible();
 await expect(page.locator('#inspector')).not.toHaveClass(/sheet-open/);
});

test.describe('touch lettering hint',()=>{
 test('the lettering hint on a touch screen uses tap wording, with no click or Enter', async({page})=>{
  page.on('dialog',d=>d.accept());
  await page.setViewportSize({width:390,height:844});
  await page.goto('/');
  await page.locator('#letter').tap();
  const hint=page.locator('#canvasTextHint');
  await expect(hint).toBeVisible();
  const text=await hint.textContent();
  expect(text).toContain('Tap outside the box to save the text.');
  expect(text).not.toMatch(/clic|click|Enter|Intro/);
 });
});
