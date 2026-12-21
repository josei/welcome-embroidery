import {test,expect} from '@playwright/test';
import {revealMenuRow} from './menu-reveal.js';

// Every select on the phone and tablet panels and the Export dialog shows each of its options in full in Spanish and English:
// the option's text is no wider than the select's text box, which is the select's width less its padding and chevron.

const SIZES=[[360,640],[390,844],[844,390],[768,1024]];
const LANGS=['es','en'];

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

async function clearDialogs(page){
 if(await page.locator('#restoreDialog[open]').count())await page.locator('#restoreNo').click();
 if(await page.locator('#discardDialog[open]').count())await page.locator('#discardDiscard').click();
}
async function openProperties(page,width,height){
 if(width>=768&&height>width)return;
 const sheet=page.locator('#inspector');
 if(await sheet.evaluate(el=>el.classList.contains('sheet-open')))return;
 if(await page.locator('#barProperties').isVisible())await page.locator('#barProperties').click();
 else{await page.locator('#phoneMenu').click();await (await revealMenuRow(page.locator('#phoneMenuList'),'menuProperties')).click();}
 await expect(sheet).toHaveClass(/sheet-open/);
}

// Runs in the page. Sets each option of each visible select in the root and reports the options that overrun the text box.
function overruns(rootSelector){
 const ctx=document.createElement('canvas').getContext('2d');
 const out=[];
 const visible=el=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(el).visibility!=='hidden'&&!el.closest('[hidden]');};
 for(const s of document.querySelectorAll(`${rootSelector} select:not(.sr-only)`)){
  if(!visible(s))continue;
  const cs=getComputedStyle(s);
  ctx.font=`${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const box=s.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight);
  const original=s.value;
  for(const o of s.options){
   if(o.disabled||o.value==='')continue;
   const width=Math.ceil(ctx.measureText(o.text).width);
   if(width>box)out.push({id:s.id,option:o.text,width,box});
  }
  s.value=original;
 }
 return out;
}

async function overrunsIn(page,root){
 return page.evaluate(overruns,root);
}

async function openExport(page){
 if(await page.locator('#inspector').evaluate(el=>el.classList.contains('sheet-open')))await page.locator('#inspector').evaluate(el=>el.classList.remove('sheet-open'));
 await page.locator('#export').click();
 await expect(page.locator('#exportDialog')).toBeVisible();
}

for(const [width,height] of SIZES)for(const lang of LANGS){
 test(`every select option fits its field at ${width}x${height} (${lang})`,async({page})=>{
  await page.setViewportSize({width,height});
  await page.goto(`/?lang=${lang}`);
  await clearDialogs(page);
  await page.locator('#rect').click();
  await openProperties(page,width,height);
  const inspector=await overrunsIn(page,'#inspector');
  await openExport(page);
  const exported=await overrunsIn(page,'#exportDialog');
  await page.keyboard.press('Escape');
  expect([...inspector,...exported],'options wider than their field').toEqual([]);
 });
}

for(const [width,height] of SIZES)
 test(`every select option fits its field in Spanish on phone and tablet at ${width}x${height}`,async({page})=>{
  // Named controls: the Matriz mode is drawn as tiles on a phone and tablet, so its tiles are measured instead of a select's options.
  // The Export format is still a select and is checked by its id.
  await page.setViewportSize({width,height});
  await page.goto('/?lang=es');
  await clearDialogs(page);
  await page.locator('#rect').click();
  await openProperties(page,width,height);
  // The Matriz section is a closed fold on some sizes: it is opened, so #arrMode is measured rather than skipped as hidden.
  await page.locator('#inspector details:has(#arrMode)').evaluate(el=>el.open=true).catch(()=>{});
  await expect(page.locator('#arrMode'),'Matriz mode is visible to measure').toBeVisible();
  await page.locator('#arrModeChoice').click();
  const tiles=await page.locator('.tile[data-value]:visible').evaluateAll(els=>els.map(el=>({text:el.textContent.trim(),fits:el.scrollWidth<=el.clientWidth,oneLine:(()=>{const r=document.createRange();r.selectNodeContents(el.querySelector("span"));return new Set(Array.from(r.getClientRects(),x=>Math.round(x.top))).size===1;})()})));
  await page.keyboard.press('Escape');
  expect(tiles.length,'Matriz mode shows its three tiles').toBe(3);
  expect(tiles.filter(t=>!t.fits||!t.oneLine),'Matriz mode tile names fit their tile on one line').toEqual([]);
  await openExport(page);
  const format=(await overrunsIn(page,'#exportDialog')).filter(o=>o.id==='format');
  await page.keyboard.press('Escape');
  expect(format,'Export format options fit #format').toEqual([]);
 });
