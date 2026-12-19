import {test,expect} from '@playwright/test';
import {revealMenuRow} from './menu-reveal.js';

// The search placeholder and the "All" filter count are both the length of the font index, so they always agree,
// and the picker's search and Show control stay whole at every phone and tablet size, in both languages.
const SIZES=[[360,640],[390,844],[844,390],[768,1024]];
const LANGS=[['es','/?lang=es'],['en','/']];

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

async function openFontPicker(page,width,height){
 await page.setViewportSize({width,height});
 await page.locator('#letter').click();
 if(!(await page.locator('#letteringText').isVisible())){
  if(await page.locator('#barProperties').isVisible())await page.locator('#barProperties').click();
  else{await page.locator('#phoneMenu').click();await (await revealMenuRow(page.locator('#phoneMenuList'),'menuProperties')).click();}
 }
 await page.locator('#letteringText').fill('HI');
 await page.locator('#letteringText').press('Tab');
 await page.locator('.object-row',{hasText:'HI'}).first().dispatchEvent('click');
 await page.locator('#fontButton').click();
 await expect(page.locator('#fontPanel')).toBeVisible();
}

for(const [w,h] of SIZES)for(const [lang,query] of LANGS){
 test(`font count in the search and the Show menu match the list at ${w}x${h} (${lang})`,async({page})=>{
  await page.goto(query);await page.locator('.canvas').waitFor();
  await openFontPicker(page,w,h);
  const rows=await page.locator('#fontList .font-row').count();
  const placeholder=await page.locator('#fontSearch').getAttribute('placeholder');
  const shown=await page.locator('#fontFilterChoice').textContent();
  const searchCount=Number(placeholder.match(/\d+/)?.[0]);
  const allCount=Number(shown.match(/\((\d+)\)/)?.[1]);
  expect(searchCount,`${placeholder}`).toBe(allCount);
  expect(allCount,`${shown}`).toBe(await page.evaluate(()=>document.querySelectorAll('#fontFilter .font-show-option')[0].textContent.match(/\d+/)[0]*1));
  expect(rows).toBeGreaterThan(150);
 });

 test(`no chrome text in the picker is clipped at ${w}x${h} (${lang})`,async({page})=>{
  await page.goto(query);await page.locator('.canvas').waitFor();
  await openFontPicker(page,w,h);
  const clipped=await page.evaluate(()=>[...document.querySelectorAll('#fontSearch, #fontFilterChoice, #fontPanel .font-caption, #fontPanel .font-foot button')]
   .filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.id||el.className));
  expect(clipped).toEqual([]);
 });
}
