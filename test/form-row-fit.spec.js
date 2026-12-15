import {test,expect} from '@playwright/test';
import {revealMenuRow} from './menu-reveal.js';

// A Properties form row is a label beside its control, or the control stacked under the label. The browser decides: a row stacks
// exactly when the control's minimum width (for a select, its longest choice plus its padding) is wider than the room beside the
// label. Nothing sets a width or a wrap on one row, so these checks hold at every size and in both languages, on phones, tablets
// and the desktop panel alike, whatever is selected and whichever folds are open.

const SIZES=[[360,640],[390,844],[844,390],[768,1024],[1024,768],[1280,800]];
const LANGS=['es','en'];
const STATES=['nothing','rectangle','folds'];

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

async function clearDialogs(page){
 if(await page.locator('#restoreDialog[open]').count())await page.locator('#restoreNo').click();
 if(await page.locator('#discardDialog[open]').count())await page.locator('#discardDiscard').click();
}
async function openProperties(page,width,height){
 const sheet=page.locator('#inspector');
 // The desktop panel is in the layout; on a phone or a portrait tablet it opens as a sheet.
 if(width>=1024){if(await sheet.isVisible())return;}
 else if(width>=768&&height>width)return;
 if(await sheet.evaluate(el=>el.classList.contains('sheet-open')))return;
 if(await page.locator('#barProperties').isVisible())await page.locator('#barProperties').click();
 else{await page.locator('#phoneMenu').click();await (await revealMenuRow(page.locator('#phoneMenuList'),'menuProperties')).click();}
 await expect(sheet).toHaveClass(/sheet-open/);
}

// Runs in the page. Every visible form row in the Properties panel, with what the stacking rule needs.
function measure(){
 const visible=el=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(el).visibility!=='hidden';};
 const ctx=document.createElement('canvas').getContext('2d');
 const rows=[...document.querySelectorAll('#inspector .form-row')].filter(visible);
 const textareas=[...document.querySelectorAll('#inspector textarea.form-field')].filter(visible).map(t=>({id:t.id,empty:t.value==='',
  height:t.getBoundingClientRect().height,scroll:t.scrollHeight,client:t.clientHeight}));
 return {textareas,rows:rows.map(r=>{
  const label=r.querySelector('.form-label');
  const control=r.querySelector('.form-control');
  const slot=r.querySelector('.form-action-slot');
  const sec=r.closest('section[data-sec],details[data-sec]');
  const heading=sec?sec.querySelector('h3, h4, summary'):null;
  const rowBox=r.getBoundingClientRect(),labelBox=label.getBoundingClientRect(),controlBox=control.getBoundingClientRect();
  const select=control.querySelector(':scope > select.form-field:not(.sr-only)');
  const row={id:r.id||select?.id||'',label:label.textContent.trim(),
   rowWidth:rowBox.width,labelBasis:parseFloat(getComputedStyle(r).getPropertyValue('--label-share'))/100*rowBox.width-4,
   action:slot?slot.getBoundingClientRect().width+8:0,
   stacked:controlBox.top>=labelBox.bottom-1,controlLeft:controlBox.left,controlRight:controlBox.right,controlWidth:controlBox.width,
   rowRight:rowBox.right,
   // The heading's edge. A row outside any headed fold (Fabric) starts at its own label's edge, which is the same edge.
   headingLeft:heading?heading.getBoundingClientRect().left:labelBox.left,
   minWidth:0,select:null};
  if(select){
   // The select's minimum width: its width with no room constraint, which is its longest choice plus its padding.
   const before=select.style.width;
   select.style.width='max-content';
   row.minWidth=select.getBoundingClientRect().width;
   select.style.width=before;
   const cs=getComputedStyle(select);
   ctx.font=`${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
   const padding=parseFloat(cs.paddingLeft)+parseFloat(cs.paddingRight);
   row.select={id:select.id,width:select.getBoundingClientRect().width,controlWidth:controlBox.width,
    options:[...select.options].map(o=>({text:o.text,fits:ctx.measureText(o.text).width+padding}))};
  }
  // A choice button has no native select to measure: its minimum width is its own max-content width, which is its longest name
  // beside the chevron, so the row stacks exactly when that is wider than the room beside the label.
  const choice=control.querySelector('.form-choice-button');
  if(choice&&!select){
   const before=choice.style.width;
   choice.style.width='max-content';
   row.minWidth=choice.getBoundingClientRect().width;
   choice.style.width=before;
   row.choice=true;
  }
  return row;
 })};
}

for(const [width,height] of SIZES)for(const lang of LANGS)for(const state of STATES){
 test(`form rows stack exactly when they are too wide at ${width}x${height} ${lang} with ${state}`,async({page})=>{
  await page.setViewportSize({width,height});
  await page.goto(`/?lang=${lang}`);
  await clearDialogs(page);
  if(state==='rectangle'){
   page.on('dialog',d=>d.accept());
   await page.locator('#rect').click();
  }
  await openProperties(page,width,height);
  if(state==='folds')await page.locator('#inspector details[data-sec]').evaluateAll(els=>els.forEach(d=>{d.open=true;}));
  const m=await page.evaluate(measure);
  expect(m.rows.length,'Properties shows form rows').toBeGreaterThan(0);

  for(const r of m.rows){
   const name=`"${r.id||r.label}"`;
   // No row has an empty label: a row without a label is a command row.
   expect(r.label,`${name}: has a label`).not.toBe('');
   // A row stacks if and only if its control's minimum width is wider than the room beside the label. The room is the row, less
   // the label's basis, the 8 px gap, and the action column with its gap when the row has one.
   const room=r.rowWidth-r.labelBasis-8-r.action;
   expect(r.stacked,`${name}: stacks iff ${Math.round(r.minWidth)} px > room ${Math.round(room)} px`).toBe(r.minWidth>room);
   if(r.stacked){
    // A stacked input starts on the heading's edge and ends before its action column, at the form's edge.
    expect(Math.abs(r.controlLeft-r.headingLeft),`${name}: stacked input starts on the heading edge`).toBeLessThanOrEqual(1);
    expect(Math.abs(r.controlRight-(r.rowRight-r.action)),`${name}: stacked input ends at the form edge`).toBeLessThanOrEqual(1);
   }
   if(r.select){
    expect(Math.abs(r.select.width-r.select.controlWidth),`${name}: select is within 1 px of its control`).toBeLessThanOrEqual(1);
    for(const o of r.select.options)
     expect(r.select.width+1>=o.fits,`${name}: "${o.text}" fits the select`).toBe(true);
   }
  }
  // A text area holds its typed names without a scroll bar, and an empty one is one form field high.
  for(const t of m.textareas){
   expect(t.scroll,`#${t.id}: typed lines are not hidden behind a scroll`).toBeLessThanOrEqual(t.client+1);
   if(t.empty)expect(t.height,`#${t.id}: empty field is one form row high`).toBeGreaterThanOrEqual(43);
  }
 });
}
