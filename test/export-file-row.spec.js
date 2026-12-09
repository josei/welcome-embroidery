import {test,expect} from '@playwright/test';

// The Export dialog's file-name row at phone and tablet widths: the label sits in the label column, level with the field's top
// edge, and the file name under the field is set in the form's body family at its caption size.

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

const SIZES=[{width:390,height:844},{width:844,height:390},{width:768,height:1024}];

for(const lang of ['es','en']) for(const size of SIZES){
 test(`the file-name label starts on the heading's edge and sits level with the field at ${size.width}x${size.height} (${lang})`,async({page})=>{
  await page.setViewportSize({width:size.width,height:size.height});
  await page.goto(`/?lang=${lang}`);
  await expect(page.locator('.canvas')).toBeVisible();
  await page.locator('#export').click();
  await expect(page.locator('#exportDialog')).toBeVisible();
  const m=await page.evaluate(()=>{
   const left=el=>el.getBoundingClientRect().left;
   const top=el=>el.getBoundingClientRect().top;
   const label=document.querySelector('#exportDialog label[for="exportFileStem"]');
   return {
    heading:left(document.querySelector('#exportDialog .dialog-head h2')),
    label:left(label),
    labelTop:top(label),
    fieldTop:top(document.querySelector('#exportFileStem')),
   };
  });
  expect(Math.abs(m.label-m.heading),'label left edge on the heading edge').toBeLessThan(1);
  expect(Math.abs(m.labelTop-m.fieldTop),'label top level with the field top').toBeLessThan(2);
  await page.keyboard.press('Escape');
 });

 test(`the file-name caption uses the body family, not monospace, at ${size.width}x${size.height} (${lang})`,async({page})=>{
  await page.setViewportSize({width:size.width,height:size.height});
  await page.goto(`/?lang=${lang}`);
  await expect(page.locator('.canvas')).toBeVisible();
  await page.locator('#export').click();
  await expect(page.locator('#exportDialog')).toBeVisible();
  const m=await page.evaluate(()=>{
   const body=getComputedStyle(document.querySelector('.form-label')).fontFamily;
   const name=getComputedStyle(document.querySelector('#exportFileName')).fontFamily;
   return {body,name};
  });
  expect(m.name).toBe(m.body);
  expect(m.name).not.toMatch(/mono/i);
  await page.keyboard.press('Escape');
 });
}
