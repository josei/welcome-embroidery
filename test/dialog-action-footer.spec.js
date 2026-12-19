import {test,expect} from '@playwright/test';

// The footer buttons of Save As, New (unsaved changes) and Export are one style: the same height, radius and font at every
// size, and the primary button is the same width in each dialog. The primary fills the form's control column on phones and
// is 292 px on desktop, as Export's Download is.

const SIZES=[{width:390,height:844},{width:1440,height:900}];
const LANGS=['es','en'];

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

async function footerOf(page,open,dialogSel){
 await open();
 const dialog=page.locator(`${dialogSel}[open]`);
 await expect(dialog).toHaveCount(1);
 const m=await dialog.evaluate(d=>{
  const buttons=[...d.querySelectorAll('.dialog-actions button, .export-foot button')];
  const primary=d.querySelector('.dialog-actions .dialog-primary, .export-foot .dialog-primary');
  return {
   primaryW:Math.round(primary.getBoundingClientRect().width),
   buttons:buttons.map(b=>{const cs=getComputedStyle(b);return {h:Math.round(b.getBoundingClientRect().height),radius:cs.borderRadius,font:cs.fontSize};}),
  };
 });
 await page.keyboard.press('Escape');
 await expect(page.locator(`${dialogSel}[open]`)).toHaveCount(0);
 return m;
}

async function openNew(page){
 await page.locator('#new').click();
 if(await page.locator('#discardDialog[open]').count()===0){
  // A fresh design has nothing unsaved, so draw one object first, then start a new design.
  await page.locator('#rect').click();
  await page.locator('.canvas').click({position:{x:200,y:200}});
  await page.locator('#new').click();
 }
}

test('Save As, New and Export buttons share one footer style at every size',async({page})=>{
 for(const lang of LANGS) for(const size of SIZES){
  await page.setViewportSize(size);
  await page.goto(`/?lang=${lang}`);
  await expect(page.locator('.canvas')).toBeVisible();
  const export_=await footerOf(page,()=>page.evaluate(()=>document.querySelector('#export').click()),'#exportDialog');
  const saveAs=await footerOf(page,()=>page.keyboard.press('ControlOrMeta+Shift+s'),'#saveAsDialog');
  const newDialog=await footerOf(page,()=>openNew(page),'#discardDialog');
  const all={Export:export_,'Save As':saveAs,New:newDialog};
  const ref=all.Export.buttons[0];
  for(const [name,m] of Object.entries(all)) for(const b of m.buttons){
   expect(b.h,`${name} ${lang} ${size.width} button height`).toBeGreaterThanOrEqual(44);
   expect(b.radius,`${name} ${lang} ${size.width} radius`).toBe(ref.radius);
   expect(b.font,`${name} ${lang} ${size.width} font size`).toBe(ref.font);
  }
  expect(saveAs.primaryW,`Save As ${lang} ${size.width} primary width`).toBe(export_.primaryW);
  expect(newDialog.primaryW,`New ${lang} ${size.width} primary width`).toBe(export_.primaryW);
 }
});
