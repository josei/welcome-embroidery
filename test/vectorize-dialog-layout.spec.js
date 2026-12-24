import {test,expect} from '@playwright/test';

// The Vectorize dialog's form at phone, tablet and desktop widths: numbers share the control column's right edge, the width
// shows its unit once, the file name sits on the picker's row, and the dialog is the Export dialog's width below desktop.

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

const SIZES=[{width:390,height:844},{width:768,height:1024},{width:1440,height:900}];

async function openTrace(page,size){
 await page.setViewportSize(size);
 await page.goto('/?lang=es');
 await expect(page.locator('.canvas')).toBeVisible();
 await openDialog(page,'#traceBtn','traceDialog');
 await expect(page.locator('#traceDialog')).toBeVisible();
}

// On phones the Vectorize button sits in the Menu, which is not in the DOM until opened; the dialog itself is the same form.
async function openDialog(page,sel,id){
 const has=await page.evaluate(s=>!!document.querySelector(s),sel);
 if(has) await page.evaluate(s=>document.querySelector(s).click(),sel);
 else await page.evaluate(d=>document.getElementById(d).showModal(),id);
}

for(const size of SIZES){
 test(`Vectorize's numeric values share the control column's right edge at ${size.width}`,async({page})=>{
  await openTrace(page,size);
  const edges=await page.evaluate(()=>{
   const right=el=>el.getBoundingClientRect().right;
   const fields=['#traceColors','#traceWidth'].map(id=>document.querySelector(id));
   const cols=fields.map(f=>f.closest('.form-row').querySelector('.form-control'));
   return {columns:cols.map(right),fields:fields.map(right),align:fields.map(f=>getComputedStyle(f).textAlign)};
  });
  edges.fields.forEach((r,i)=>expect(Math.abs(r-edges.columns[i]),'field ends at its column edge').toBeLessThan(1.5));
  expect(Math.abs(edges.fields[0]-edges.fields[1]),'both numbers share one right edge').toBeLessThan(1.5);
  expect(edges.align).toEqual(['right','right']);
 });
}

test('Width shows its unit once, after the value',async({page})=>{
 await openTrace(page,{width:390,height:844});
 const unit=await page.evaluate(()=>{
  const wrap=document.querySelector('#traceWidth').parentElement;
  return {text:wrap.textContent.trim(),suffixes:document.querySelectorAll('#traceDialog .form-suffix').length};
 });
 expect(unit.text).toBe('mm');
 expect(unit.suffixes).toBe(1);
});

test('the file name sits on the picker row, not under the label',async({page})=>{
 for(const size of SIZES){
  await openTrace(page,size);
  const m=await page.evaluate(()=>{
   const btn=document.querySelector('#traceDialog .form-file-button').getBoundingClientRect();
   const name=document.querySelector('#traceDialog .form-file-name').getBoundingClientRect();
   const label=document.querySelector('#traceDialog label[for="traceFile"]').getBoundingClientRect();
   return {btnTop:btn.top,btnBottom:btn.bottom,nameTop:name.top,nameBottom:name.bottom,nameLeft:name.left,labelRight:label.right};
  });
  expect(m.nameTop,'name starts inside the button row').toBeGreaterThanOrEqual(m.btnTop-1);
  expect(m.nameBottom,'name ends inside the button row').toBeLessThanOrEqual(m.btnBottom+1);
  expect(m.nameLeft,'name is in the control column, right of the label').toBeGreaterThan(m.labelRight);
  await page.keyboard.press('Escape');
 }
});

test('the Vectorize dialog is the Export dialog width at tablet size',async({page})=>{
 await page.setViewportSize({width:768,height:1024});
 await page.goto('/?lang=es');
 await expect(page.locator('.canvas')).toBeVisible();
 await page.locator('#export').click();
 await expect(page.locator('#exportDialog')).toBeVisible();
 const exportWidth=await page.locator('#exportDialog').evaluate(el=>el.getBoundingClientRect().width);
 await page.keyboard.press('Escape');
 await openDialog(page,'#traceBtn','traceDialog');
 await expect(page.locator('#traceDialog')).toBeVisible();
 const traceWidth=await page.locator('#traceDialog').evaluate(el=>el.getBoundingClientRect().width);
 expect(Math.abs(traceWidth-exportWidth)).toBeLessThan(1);
});
