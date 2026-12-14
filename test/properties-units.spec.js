import {test,expect} from '@playwright/test';
import {openPanel} from '../scripts/walk-helpers.mjs';

async function openRectangle(page,width,height,lang){
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.setViewportSize({width:1280,height:800});
 await page.goto(lang==='en'?'/':`/?lang=${lang}`);
 await page.locator('#new').click();
 if(await page.locator('#discardDialog[open]').count()) await page.locator('#discardDiscard').click();
 await page.setViewportSize({width,height});
 await page.locator('#rect').click();
 await expect(page.locator('.object-row'),'the rectangle is added').toHaveCount(1);
 return errors;
}

test('Properties labels carry no unit in parentheses (es-ES, desktop and phone)',async({page})=>{
 const errors=await openRectangle(page,1440,900,'es');
 for(const [w,h] of [[1440,900],[390,844]]){
  await page.setViewportSize({width:w,height:h});
  if(w!==1440||h!==900) await openPanel(page,'properties');
  const labels=await page.locator('#inspector .form-label').allTextContents();
  expect(labels.length,'the Properties form has labels').toBeGreaterThan(0);
  for(const text of labels) expect(text,`label "${text}" at ${w}px`).not.toMatch(/\((mm|°|%)\)/);
 }
 expect(errors).toEqual([]);
});

test('Properties section headings follow the heading rule (es-ES, phone)',async({page})=>{
 const errors=await openRectangle(page,390,844,'es');
 await openPanel(page,'properties');
 const headings=await page.locator('#inspector .section-heading:not(.sheet-title)').allTextContents();
 expect(headings.length).toBeGreaterThan(0);
 for(const text of headings.map(s=>s.trim()).filter(Boolean)) expect(text,`heading "${text}"`).toMatch(/^[A-ZÁÉÍÓÚÑ ]+( · MM)?$/);
 await expect(page.locator('#stitchTitle'),'the Puntadas heading').toHaveText(/^PUNTADAS · MM$/);
 expect(errors).toEqual([]);
});

test('Lote caption follows the heading rule as drawn (es-ES, phone)',async({page})=>{
 const errors=await openRectangle(page,390,844,'es');
 await openPanel(page,'properties');
 const fold=page.locator('#secArray');
 if(!(await fold.evaluate(el=>el.open??true))) await fold.locator('summary').first().click();
 const lote=page.locator('#inspector .form-section:has(#batchInfo) .form-caption');
 await expect(lote,'the Lote caption is on screen').toHaveCount(1);
 const text=(await lote.textContent()).trim();
 expect(text.toLocaleUpperCase(),`caption "${text}"`).toMatch(/^[A-ZÁÉÍÓÚÑ ]+( · MM)?$/);
 expect(text,'the caption is written in capitals').toBe(text.toLocaleUpperCase());
 expect(errors).toEqual([]);
});

test('Vectorizar dialog has no section headings to check (es-ES, desktop)',async({page})=>{
 const errors=await openRectangle(page,1440,900,'es');
 await page.locator('#traceBtn').click();
 await expect(page.locator('#traceDialog')).toBeVisible();
 await expect(page.locator('#traceDialog .section-heading'),'the dialog uses field labels, not section headings').toHaveCount(0);
 expect(errors).toEqual([]);
});

test('Desktop Document panel shows no Compilando sentence (es-ES, 1440x900)',async({page})=>{
 const errors=await openRectangle(page,1440,900,'es');
 await expect(page.locator('#count')).not.toHaveText(/Compilando/);
 await expect(page.locator('#stats')).not.toContainText('Compilando');
 expect(errors).toEqual([]);
});

test('Desktop Properties labels fit on one line (es-ES, 1440x900)',async({page})=>{
 const errors=await openRectangle(page,1440,900,'es');
 const heights=await page.locator('#inspector .form-label').evaluateAll(els=>els.filter(e=>e.getBoundingClientRect().height>0).map(e=>({text:e.textContent.trim(),h:e.getBoundingClientRect().height})));
 expect(heights.length).toBeGreaterThan(0);
 for(const {text,h} of heights) expect(h,`label "${text}" is one line`).toBeLessThanOrEqual(18);
 expect(errors).toEqual([]);
});

for (const lang of ['es', 'en']) {
 test(`Stitch type label and control do not clip at tablet size (${lang === 'es' ? 'es-ES' : 'en-US'}, 768x1024)`,async({page})=>{
  const errors=await openRectangle(page,768,1024,lang);
  await openPanel(page,'properties');
  await page.locator('#type').selectOption('run');
  await expect(page.locator('#typeChoice')).toContainText(/\S/);
  const clipped=await page.locator('label[for="typeChoice"], #typeChoice').evaluateAll(els=>els.filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>`${el.tagName}: "${el.textContent.trim()}"`));
  expect(clipped,'the stitch type label and control are not clipped').toEqual([]);
  expect(errors).toEqual([]);
 });
}
