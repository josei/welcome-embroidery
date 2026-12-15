import {test,expect} from '@playwright/test';

// The desktop top bar at 1101, 1280 and 1440 px, in Spanish and English, for a blank design, a design with an object, a saved
// design and a design with changes since its save. The bar never overflows, every control (the logo included) is 36 px tall on
// one centre line, the save status sits in the design name field, Export keeps its place across save states, the name keeps a
// usable width, and a blank design's reason is never drawn: it is the Export tooltip and the toast a click shows.
const WIDTHS=[1101,1280,1440];
const LANGS=['es','en'];
const REASON={es:'Añade un objeto para exportar',en:'Add an object to export'};

async function openDesign(page,width,lang){
 await page.addInitScript(()=>{delete window.showSaveFilePicker;});
 page.on('dialog',d=>d.accept());
 await page.setViewportSize({width,height:800});
 await page.goto(`/?lang=${lang}`);
 await page.locator('#new').click();
 if(await page.locator('#discardDialog[open]').count()) await page.locator('#discardDiscard').click();
}

// The bar's visible controls, measured in one pass: each box, its centre line and the bar's overflow.
const measure=page=>page.evaluate(()=>{
 const bar=document.querySelector('header.top');
 const r=e=>{const b=e.getBoundingClientRect();return {left:b.left,right:b.right,top:b.top,bottom:b.bottom,height:b.height,width:b.width};};
 const controls=[...bar.querySelectorAll('a.logo, button')].filter(e=>e.offsetParent!==null&&!e.closest('.file-menu-list'))
  .map(e=>({id:e.id||e.className.split(' ')[0]||e.tagName,box:r(e)}));
 const status=document.querySelector('header.top .save-status');
 return {
  overflow:bar.scrollWidth-bar.clientWidth,
  controls,
  statusInField:status?!!status.closest('.chrome-field'):false,
  statusId:status?status.id:null,
  name:r(document.querySelector('header.top #name')).width,
  exportX:Math.round(document.querySelector('header.top #export').getBoundingClientRect().left*10)/10,
  reasonDrawn:(()=>{const e=document.querySelector('#exportReason');if(!e)return false;const s=getComputedStyle(e),b=e.getBoundingClientRect();return s.display!=='none'&&s.visibility!=='hidden'&&b.width>1&&b.height>1;})(),
 };
});

for(const width of WIDTHS) for(const lang of LANGS){
 test(`desktop top bar fits and keeps its controls on one line at ${width}px in ${lang}, blank and with a design`,async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await openDesign(page,width,lang);
  const blank=await measure(page);
  await page.locator('#rect').click();
  await expect(page.locator('.object-row.selected').first()).toBeAttached();
  const object=await measure(page);
  await page.locator('#save').click();
  await expect(page.locator('#savedStatus')).toBeVisible();
  const saved=await measure(page);
  await page.locator('#rect').click();
  await expect(page.locator('#unsavedMark')).toBeVisible();
  const changed=await measure(page);

  for(const [state,m] of Object.entries({blank,object,saved,changed})){
   expect(m.overflow,`${state}: the bar does not overflow`).toBeLessThanOrEqual(0);
   for(const c of m.controls){
    expect(Math.round(c.box.height),`${state}: ${c.id} is 36 px tall`).toBe(36);
    const mid=(c.box.top+c.box.bottom)/2, bar=(m.controls[0].box.top+m.controls[0].box.bottom)/2;
    expect(Math.abs(mid-bar),`${state}: ${c.id} sits on the logo's centre line`).toBeLessThanOrEqual(1);
   }
   expect(m.statusInField,`${state}: the save status is inside the name field`).toBe(true);
   if(width===1280) expect(m.name,`${state}: the name keeps at least 80 px`).toBeGreaterThanOrEqual(80);
   expect(m.reasonDrawn,`${state}: the reason is not drawn`).toBe(false);
  }
  // Export keeps its x across the save states, so the status never pushes it.
  expect(object.exportX,'Export x with an object').toBe(saved.exportX);
  expect(saved.exportX,'Export x once saved').toBe(changed.exportX);
  expect(errors).toEqual([]);
 });
}

test('a blank design explains Export as its tooltip and as a toast on click, never as drawn text, at 1280px',async({page})=>{
 for(const lang of LANGS){
  await openDesign(page,1280,lang);
  const reason=REASON[lang];
  await expect(page.locator('#export')).toHaveAttribute('data-tooltip',reason);
  await expect(page.locator('#export')).toHaveAttribute('aria-disabled','true');
  await expect(page.locator('#exportReason')).toHaveText(reason);
  expect(await page.locator('#exportReason').evaluate(e=>e.getBoundingClientRect().width),'reason has no drawn box').toBeLessThanOrEqual(1);
  await page.locator('#export').click({force:true});
  await expect(page.locator('#toast .toast-item')).toHaveText(reason);
 }
});
