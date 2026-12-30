import {test,expect} from '@playwright/test';

// A landscape tablet (601-1100 px wide, 501 px tall or more) shares the portrait tablet's composition: one 340 px right-hand column
// holds Layers and Properties, and the canvas takes the rest. Short windows and desktops keep the three columns.
// At 1024x768, 1100x800 and 1180x800, in English and Spanish, one rectangle is drawn and then:
// layer names do not overflow, the stats line sits in one or two lines, the Properties button stays clear of the ruler,
// and the design name is whole or ends in an ellipsis.

const columns=page=>page.locator('.layout').evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').map(parseFloat));

// Landscape tablets (up to 1100 px) have two columns: the canvas, then the 340 px Layers and Properties column. Desktop at 1101 px keeps three.
const widths=[[901,2],[1023,2],[1024,2],[1100,2],[1101,3]];
for(const [w,count] of widths){
 test(`${count} grid columns at ${w}px wide`,async({page})=>{
  await page.setViewportSize({width:w,height:800});
  await page.goto('/?lang=en');
  const cols=await columns(page);
  expect(cols.length).toBe(count);
  if(count===2) expect(Math.round(cols[1])).toBe(340);
  else expect(Math.round(cols[0])).toBe(256);
 });
}

const cases=[[1024,768,'en'],[1024,768,'es'],[1100,800,'en'],[1100,800,'es'],[1180,800,'en'],[1180,800,'es']];
for(const [w,h,lang] of cases){
 test(`band layout fits at ${w}x${h} in ${lang}`,async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.addInitScript(()=>{delete window.showSaveFilePicker;});
  await page.setViewportSize({width:w,height:h});
  await page.goto(`/?lang=${lang}`);
  // The wide tablet bar and the desktop show New in the bar; narrower tablet windows keep it in the Menu.
  if(await page.locator('#new').isVisible())await page.locator('#new').click();
  else{
   await page.locator('#phoneMenu').click();
   if(await page.locator('#menuSection-File[aria-expanded="false"]').count())await page.locator('#menuSection-File').click();
   await page.locator('#menuNew').click();
  }
  if(await page.locator('#discardDialog[open]').count())await page.locator('#discardDiscard').click();
  await page.locator('#rect').click();
  await expect(page.locator('#objects .object-row').first()).toBeVisible();

  const m=await page.evaluate(()=>{
    const box=e=>{const r=e.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom,h:r.height};};
    const names=[...document.querySelectorAll('#objects .row-name, #objects .row-kind')].map(e=>({text:e.textContent.trim(),over:e.scrollWidth-e.clientWidth}));
    const head=document.querySelector('.layers-head');
    const stats=[...head.querySelectorAll('span')].map(e=>({text:e.textContent.trim(),fs:parseFloat(getComputedStyle(e).fontSize),h:e.getBoundingClientRect().height}));
    const btn=head.querySelector('.inspector-toggle');
    const ruler=document.querySelector('#rulerTop');
    const canvasBox=box(document.querySelector('.canvas'));
    const name=document.querySelector('header.top #name');
    const shownName=document.querySelector('header.top .name-field');
    // The name is drawn by the field's overlay, which shows an ellipsis; the input itself is transparent.
    const nameEllipsis=getComputedStyle(shownName,'::after').textOverflow==='ellipsis';
    return {names,stats,btn:btn?box(btn):null,btnDisplay:btn?getComputedStyle(btn).display:null,canvasLeft:canvasBox.l,
      rulerBox:ruler?box(ruler):null,nameOver:nameEllipsis?0:name.scrollWidth-name.clientWidth};
  });
  test.info().attach('band-measurements',{body:JSON.stringify({w,h,lang,...m},null,1),contentType:'application/json'});

  for(const n of m.names) expect(n.over,`"${n.text}" does not overflow its box`).toBeLessThanOrEqual(0);
  for(const s of m.stats) expect(s.h,`stats "${s.text}" takes at most two lines`).toBeLessThanOrEqual(s.fs*1.5*2+1);
  if(m.btnDisplay!=='none' && m.btn) {
    expect(m.btn.r,'Properties button stays inside the Layers column').toBeLessThanOrEqual(m.canvasLeft);
    expect(m.rulerBox,'top ruler is on the page').not.toBeNull();
    expect(m.btn.l>=m.rulerBox.r||m.btn.b<=m.rulerBox.t||m.btn.r<=m.rulerBox.l||m.btn.t>=m.rulerBox.b,'Properties button does not overlap the top ruler').toBeTruthy();
  }
  expect(m.nameOver,'design name is whole or ends in an ellipsis').toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
 });
}
