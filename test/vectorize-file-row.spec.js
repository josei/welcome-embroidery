import {test,expect} from '@playwright/test';

// The Vectorize dialog's picture picker at phone and tablet widths: one form row of a button and the file name, drawn with the
// form's own file component, in the label's text size. The browser's native file control is never visible.

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

const SIZES=[{width:390,height:844},{width:768,height:1024}];

async function openTrace(page,size,lang){
 await page.setViewportSize(size);
 await page.goto(`/?lang=${lang}`);
 await expect(page.locator('.canvas')).toBeVisible();
 const has=await page.evaluate(()=>!!document.querySelector('#traceBtn'));
 if(has) await page.evaluate(()=>document.querySelector('#traceBtn').click());
 else await page.evaluate(()=>document.getElementById('traceDialog').showModal());
 await expect(page.locator('#traceDialog')).toBeVisible();
}

for(const lang of ['es','en']) for(const size of SIZES){
 test(`the picture picker is one row of button and name at ${size.width}x${size.height} (${lang})`,async({page})=>{
  await openTrace(page,size,lang);
  const m=await page.evaluate(()=>{
   const box=el=>el.getBoundingClientRect();
   const row=document.querySelector('#traceDialog .form-row:has(.form-file)');
   const button=document.querySelector('#traceDialog .form-file-button');
   const name=document.querySelector('#traceDialog .form-file-name');
   const nameFits=name.scrollWidth<=name.clientWidth;
   const input=document.getElementById('traceFile');
   const inputBox=box(input);
   const cs=getComputedStyle(input);
   return {
    rowFound:!!row,
    buttonText:button.textContent.trim(),
    buttonFont:getComputedStyle(button).fontSize,
    labelFont:getComputedStyle(row.querySelector('.form-label')).fontSize,
    button:box(button),
    name:box(name),
    nameFits,
    nameText:name.textContent,
    rowTop:box(row).top,
    rowBottom:box(row).bottom,
    rowRight:box(row).right,
    nativeVisible:cs.display!=='none'&&cs.visibility!=='hidden'&&inputBox.width>1&&inputBox.height>1&&cs.clip!=='rect(0px, 0px, 0px, 0px)',
    fileControls:document.querySelectorAll('#traceDialog input[type=file]:not(.sr-only)').length,
   };
  });
  expect(m.rowFound,'the picker sits in a form row').toBe(true);
  expect(m.buttonText,'button names the action').toBe(lang==='es'?'Elegir archivo':'Choose file');
  expect(m.buttonFont,'button text uses the label size').toBe(m.labelFont);
  expect(m.nativeVisible,'native file input is not visible').toBe(false);
  expect(m.fileControls).toBe(0);
  // Button and name share one row: the name starts inside the button's vertical band and right of it.
  expect(m.name.top,'name starts inside the button row').toBeGreaterThanOrEqual(m.button.top-1);
  expect(m.name.bottom,'name ends inside the button row').toBeLessThanOrEqual(m.button.bottom+1);
  expect(m.name.left,'name sits beside the button').toBeGreaterThan(m.button.right);
  expect(m.name.right,'row stays inside the dialog column').toBeLessThanOrEqual(m.rowRight+1);
  expect(m.nameFits,`the name "${m.nameText}" is shown in full, not ellipsed`).toBe(true);
  await page.keyboard.press('Escape');
 });
}
