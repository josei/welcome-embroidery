import {test,expect} from '@playwright/test';
import {revealMenuRow} from './menu-reveal.js';

// Properties as one form, with every fold open, for each kind of thing that can be selected and with nothing selected. The
// objects come from the starter design: the leaf is a path, the centre an ellipse, the letters a text, and the stem a satin
// stitch. Each case loads the design with only that object in it, selects it from Layers, and runs the checks in the page.
// Phones and tablets open Properties as a sheet, the desktop keeps it beside the canvas.
const SIZES=[[360,640],[390,844],[844,390],[768,1024],[1440,900]];
const LANGS=[['es','/?lang=es'],['en','/']];
const CASES=[
 ['nothing selected',null],
 ['path','leaf'],
 ['ellipse','center'],
 ['text','letters'],
 ['satin stem','stem'],
];

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

async function clearDialogs(page){
 if(await page.locator('#restoreDialog[open]').count())await page.locator('#restoreNo').click();
 if(await page.locator('#discardDialog[open]').count())await page.locator('#discardDiscard').click();
}

// The desktop and portrait tablets keep Properties open beside the canvas; the other sizes open it as a sheet.
async function openProperties(page,width,height){
 if(width>=1024||(width>=768&&height>width))return;
 const sheet=page.locator('#inspector');
 if(await sheet.evaluate(el=>el.classList.contains('sheet-open')))return;
 if(await page.locator('#barProperties').isVisible())await page.locator('#barProperties').click();
 else{await page.locator('#phoneMenu').click();await (await revealMenuRow(page.locator('#phoneMenuList'),'menuProperties')).click();}
 await expect(sheet).toHaveClass(/sheet-open/);
}

// Loads the starter design with only the named object in it, or with no change when no object is named.
async function loadCase(page,query,objectId){
 await page.addInitScript(()=>{
  window.__written=[];
  window.showSaveFilePicker=async()=>({name:'one-form.welcome',createWritable:async()=>({write:async text=>{window.__written.push(text);},close:async()=>{}})});
 });
 await page.goto(query);
 await clearDialogs(page);
 await page.keyboard.press('Escape');
 if(!objectId)return;
 await page.keyboard.press('Control+s');
 await expect.poll(()=>page.evaluate(()=>window.__written.length)).toBe(1);
 const design=JSON.parse(await page.evaluate(()=>window.__written.at(-1)));
 const kept=design.objects.filter(o=>o.id===objectId);
 expect(kept,`the starter has the ${objectId} object`).toHaveLength(1);
 if(objectId==='stem'){kept[0].stitch='satin';kept[0].satinWidth=3;}
 design.objects=kept;
 await page.locator('#file').setInputFiles({name:'one-form.welcome',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(design))});
 await expect(page.locator('.object-row')).toHaveCount(1);
 await clearDialogs(page);
 await page.keyboard.press('Escape');
 // Selects the object from the Layers list: the Layers sheet on a phone, the Layers column beside the canvas otherwise.
 const sheet=page.locator('#layersSheet');
 if(!(await sheet.isVisible())&&await page.locator('#phoneMenu').isVisible()){
  if(await page.locator('#barLayers').isVisible())await page.locator('#barLayers').click();
  else{await page.locator('#phoneMenu').click();await (await revealMenuRow(page.locator('#phoneMenuList'),'menuLayers')).click();}
 }
 await page.locator(`.object-row[data-id="${objectId}"]`).click();
 if(await sheet.locator('[data-close-control]').first().isVisible())await sheet.locator('[data-close-control]').first().click();
 await page.locator('.sel-box').waitFor();
}

// Everything the form check measures. It returns the findings as text, so a failure names the row, the control or the value.
function audit({desktop,spanish}){
 // Defined in the page: the function is serialised, so it cannot read this file's constants.
 const HEADING=/^[A-ZÁÉÍÓÚÑ ]+( · MM)?$/;
 const UNIT_IN_PARENS=/\(\s*(mm|cm|in|px|pt|°|%|deg|grados|pulgadas)\s*\)/i;
 const inspector=document.querySelector('#inspector');
 const findings=[];
 const visible=el=>{
  const r=el.getBoundingClientRect(),cs=getComputedStyle(el);
  return r.width>0&&r.height>0&&cs.visibility!=='hidden'&&cs.display!=='none'&&!el.closest('[hidden]');
 };
 const describe=el=>el.id?`#${el.id}`:(el.getAttribute('aria-label')||el.textContent.trim().slice(0,30)||el.tagName);
 const rows=[...inspector.querySelectorAll('.form-row')].filter(visible);

 // Every row with a label has a label with words in it, and a control that is drawn.
 for(const row of rows){
  const label=row.querySelector(':scope > .form-label');
  if(label&&visible(label)){
   if(!label.textContent.trim())findings.push(`${describe(row)} has an empty label`);
   if(UNIT_IN_PARENS.test(label.textContent))findings.push(`"${label.textContent.trim()}" has a unit in parentheses`);
   if(desktop){
    const range=document.createRange();range.selectNodeContents(label);
    const tops=[];
    for(const r of range.getClientRects()){if(r.width<1||r.height<1)continue;if(!tops.some(t=>Math.abs(t-r.top)<4))tops.push(r.top);}
    if(tops.length>2)findings.push(`"${label.textContent.trim()}" wraps to ${tops.length} lines on desktop`);
   }
  }

 }

 // Every row is one grid: its control column has the same left and right edges as every other row's in the panel, a label
 // overlaps its control vertically, and its control is the form height.
 const grid=rows.map(row=>({row,label:row.querySelector(':scope > .form-label'),col:row.querySelector(':scope > .form-control')})).filter(b=>b.col&&visible(b.col));
 const first=grid[0]?.col.getBoundingClientRect();
 for(const {row,label,col} of grid){
  const r=col.getBoundingClientRect();
  // A switch row keeps the label on one line and puts its switch at the row's right edge, so its control cell is the switch's own width.
  if(first&&!row.classList.contains('form-row-switch')&&(Math.abs(r.left-first.left)>1||Math.abs(r.right-first.right)>1))findings.push(`${describe(row)} control column is ${Math.round(r.left)}-${Math.round(r.right)}, not ${Math.round(first.left)}-${Math.round(first.right)}`);
  if(label&&visible(label)&&label.textContent.trim()){
   const l=label.getBoundingClientRect();
   // The label is centred on its control, so the two boxes overlap vertically: the label never sits wholly above or below.
   if(l.top>r.bottom+1)findings.push(`"${label.textContent.trim()}" sits below its control`);
   if(l.bottom<r.top-1)findings.push(`"${label.textContent.trim()}" sits above its control`);
  }
  const formH=parseFloat(getComputedStyle(row).minHeight);
  // A field, a choice, a command or a button is the form height. A note under the control grows the row, so the control is
  // measured, not the row. A switch keeps its 26 px track, and a text area is taller by design.
  const control=col.querySelector(':scope > .form-field, :scope > .form-choice .form-choice-button, :scope > .form-command, :scope > .form-button, :scope > .thread-btn, :scope > .form-control-field > .form-field, :scope > .form-control-field > .form-choice .form-choice-button, :scope > .form-control-field > .thread-btn, :scope > .form-control-field > .form-command, :scope > .form-control-field > .form-button');
  if(control&&!row.querySelector('textarea')&&Math.abs(control.getBoundingClientRect().height-formH)>1)findings.push(`${describe(row)} control is ${Math.round(control.getBoundingClientRect().height)} px, not the ${formH} px form height`);
  if(!row.querySelector('textarea')&&Math.abs(row.getBoundingClientRect().height-formH)>1)findings.push(`${describe(row)} row is ${Math.round(row.getBoundingClientRect().height)} px, not the ${formH} px form height`);
 }
 // The form has no notes under its controls: nothing is drawn below a control but a clamp note. A row is one line of its form
 // height, so a sentence or a range can't hang under it.
 for(const row of rows){
  const control=row.querySelector(':scope > .form-control');
  if(!control||!visible(control))continue;
  const bottom=control.getBoundingClientRect().bottom;
  for(const el of row.querySelectorAll('*')){
   if(control.contains(el)||el.closest('.clamp-note')||!visible(el))continue;
   if(el.getBoundingClientRect().top>bottom+1)findings.push(`${describe(row)} draws "${el.textContent.trim().slice(0,40)}" under its control`);
  }
 }
 // Outside a title, the text in Properties is short: a word or phrase of at most five words, no full stop at the end. A clamp
 // note is the one sentence the form draws, and it shows only when a value is clamped.
 const walker=document.createTreeWalker(inspector,NodeFilter.SHOW_TEXT);
 for(let node=walker.nextNode();node;node=walker.nextNode()){
  const text=node.textContent.trim();
  if(!text)continue;
  const parent=node.parentElement;
  if(!parent||parent.closest('select, option, script, style, .clamp-note')||!visible(parent))continue;
  const words=text.split(/\s+/).length;
  if(words>5||/\.$/.test(text))findings.push(`text "${text.slice(0,50)}" is a sentence outside a title`);
 }

 // A command row spans the whole form, from the label column's left edge to the control column's right edge.
 const span=first&&{right:first.right};
 for(const cmd of inspector.querySelectorAll('.form-commands')){
  if(!visible(cmd)||!span)continue;
  const b=cmd.getBoundingClientRect();
  if(b.right<span.right-1)findings.push(`command row ends at ${Math.round(b.right)}, short of the form's ${Math.round(span.right)}`);
 }

 // No control's text is clipped, and no label either.
 const texty=[...inspector.querySelectorAll('button, select, input, textarea, .form-label, .form-command, .form-button, .plan-thread-btn')].filter(visible);
 for(const el of texty){
  if(el.scrollWidth>el.clientWidth+1)findings.push(`${describe(el)} is clipped (${el.scrollWidth} > ${el.clientWidth})`);
 }

 // In Spanish every section heading is capitals, optionally followed by a unit: "DOCUMENTO", "TRAZO · MM".
 const headings=!spanish?[]:[...inspector.querySelectorAll('section > h3, section > h4, details.fold > summary, details > summary')].filter(visible);
 for(const h of headings){
  const text=h.innerText.trim();
  if(!HEADING.test(text))findings.push(`heading "${text}" is not capitals with an optional unit`);
 }

 // Three levels and no more. A section heading is the only uppercase text in the panel: any other capitals are a finding.
 for(const el of inspector.querySelectorAll('*')){
  if(el.closest('.section-heading')||el.children.length||!visible(el))continue;
  const text=el.textContent.trim();
  if(/[A-ZÁÉÍÓÚÑ]{2}/.test(text)&&text===text.toLocaleUpperCase()&&!/^[\d\s·.,%°#×-]+$/.test(text))findings.push(`"${text.slice(0,40)}" is uppercase but not a section heading`);
 }

 // A group title is followed by at least two commands or facts, never by a single row.
 for(const title of inspector.querySelectorAll('.form-group-title')){
  if(!visible(title))continue;
  let count=0;
  for(let next=title.nextElementSibling;next;next=next.nextElementSibling){
   if(next.hidden||!visible(next))continue;
   if(next.matches('.plan-list')){count+=[...next.children].filter(c=>visible(c)&&c.matches('.form-row, .plan-row')).length;continue;}
   if(next.matches('.form-row, .form-commands, .form-command, .form-facts, .form-group, .form-button-pair'))count++;
  }
  if(count<2)findings.push(`group "${title.textContent.trim()}" is followed by ${count} row(s), not two`);
 }

 // Text fields are one line at the form height, unless the text has a line break. No field has a resize grip.
 const formH=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--form-h'));
 for(const area of inspector.querySelectorAll('textarea')){
  if(!visible(area))continue;
  if(getComputedStyle(area).resize!=='none')findings.push(`"${describe(area)}" has a resize grip (${getComputedStyle(area).resize})`);
  if(!area.value.includes('\n')&&Math.abs(area.getBoundingClientRect().height-formH)>1)findings.push(`"${describe(area)}" is ${Math.round(area.getBoundingClientRect().height)} px, not the ${formH} px form height`);
 }

 // A fold is the last block of its section: no row of the same section follows it outside the fold.
 for(const fold of inspector.querySelectorAll('details')){
  if(!visible(fold))continue;
  // A fold inside a section must be the section's last block: no row that sits outside any fold follows it.
  const section=fold.closest('section');
  if(!section)continue;
  for(const row of section.querySelectorAll('.form-row')){
   // A row inside any fold belongs to that fold, so only rows that sit directly in the section count.
   if(row.closest('details')||!visible(row))continue;
   if(fold.compareDocumentPosition(row)&Node.DOCUMENT_POSITION_FOLLOWING)findings.push(`"${row.querySelector(':scope > .form-label')?.textContent.trim()}" follows the fold "${fold.querySelector('summary')?.textContent.trim()}"`);
  }
 }

 // A row that depends on a choice is hidden while the choice is "None": no visible row waits under an empty choice.
 for(const row of inspector.querySelectorAll('[data-depends-on]')){
  if(!visible(row))continue;
  const source=document.getElementById(row.dataset.dependsOn);
  if(!source)continue;
  const value=source.value;
  const option=source.options?.[source.selectedIndex]?.text.trim();
  if(!value||option==='None'||option==='Ninguna')findings.push(`"${row.id||describe(row)}" shows under the empty choice "${row.dataset.dependsOn}"`);
 }

 // A number placeholder is written in the UI language's separator: "1,2" in Spanish, never "1.2".
 if(spanish)for(const el of inspector.querySelectorAll('[placeholder]')){
  if(!visible(el))continue;
  if(/\d\.\d/.test(el.placeholder))findings.push(`placeholder "${el.placeholder}" uses a point, not a comma`);
 }

 // Nothing scrolls sideways, in the panel or the page.
 if(inspector.scrollWidth>inspector.clientWidth+1)findings.push(`Properties scrolls sideways (${inspector.scrollWidth} > ${inspector.clientWidth})`);
 if(document.documentElement.scrollWidth>window.innerWidth+1)findings.push(`the page scrolls sideways (${document.documentElement.scrollWidth} > ${window.innerWidth})`);
 return findings;
}

for(const [width,height] of SIZES)for(const [lang,query] of LANGS)for(const [name,objectId] of CASES){
 test(`Properties is one form with every fold open: ${name} at ${width}x${height} ${lang}`,async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.setViewportSize({width,height});
  await loadCase(page,query,objectId);
  await openProperties(page,width,height);
  await page.locator('#inspector details').evaluateAll(els=>els.forEach(el=>{el.open=true;}));
  await expect(page.locator('#inspector')).toBeVisible();
  const findings=await page.evaluate(audit,{desktop:width===1440,spanish:lang==='es'});
  expect(findings,'Properties form findings').toEqual([]);
  expect(errors).toEqual([]);
 });
}

// A unit belongs in the section heading, a caption or the field's title, never in a label.
for(const [lang,query] of LANGS){
 test(`no Properties label carries a unit in parentheses: ${lang}`,async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.setViewportSize({width:1440,height:900});
  await loadCase(page,query,'leaf');
  await page.locator('#inspector details').evaluateAll(els=>els.forEach(el=>{el.open=true;}));
  const labels=await page.locator('#inspector .form-label').allTextContents();
  expect(labels.length,'the Properties form has labels').toBeGreaterThan(0);
  for(const text of labels) expect(text,`label "${text.trim()}"`).not.toMatch(/\((mm|°|%)\)/);
  expect(errors).toEqual([]);
 });
}

// A touch tap leaves no hover behind. Hover is gated to pointer devices, so a control that was tapped and then shown again
// is drawn the way it was at rest.
test.describe('touch taps leave no sticky hover',()=>{
 test.use({hasTouch:true});
 test('a tapped form control is drawn at rest once the sheet is shown again',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.setViewportSize({width:390,height:844});
  await loadCase(page,'/?lang=es','leaf');
  await openProperties(page,390,844);
  await page.locator('#inspector details').evaluateAll(els=>els.forEach(el=>{el.open=true;}));
  // Controls that open a popup or toggle a pressed state change on purpose, so only plain controls are tapped.
  const targets=page.locator('#inspector button.form-command:not([aria-haspopup]):not([aria-pressed]), #inspector .form-choice-button:not([aria-haspopup]):not([aria-pressed]), #inspector .thread-btn:not([aria-pressed])');
  const count=Math.min(await targets.count(),4);
  expect(count,'the Properties form has plain controls to tap').toBeGreaterThan(0);
  const background=loc=>loc.evaluate(el=>getComputedStyle(el).backgroundColor);
  const findings=[];
  let compared=0;
  for(let i=0;i<count;i++){
   await openProperties(page,390,844);
   const target=targets.nth(i);
   if(!(await target.isVisible()))continue;
   const name=(await target.textContent()).trim()||(await target.getAttribute('aria-label'))||`control ${i}`;
   const rest=await background(target);
   await target.tap();
   await page.keyboard.press('Escape');
   await clearDialogs(page);
   const close=page.locator('#inspector [data-close-control]');
   if(await close.isVisible())await close.tap();
   await expect(page.locator('#inspector')).not.toHaveClass(/sheet-open/);
   await openProperties(page,390,844);
   const after=await background(target);
   compared++;
   if(after!==rest)findings.push(`"${name}" is drawn ${after} after a tap, not its rest ${rest}`);
  }
  expect(compared,'tapped controls that were checked after their tap').toBeGreaterThan(0);
  expect(findings,'sticky hover after touch taps').toEqual([]);
  expect(errors).toEqual([]);
 });
});

// The colour rows under a blend thread are the dependent rows the form audit checks: they are hidden while the thread is
// "None" and shown once a thread is chosen, so the audit has something to look at.
test('the colour rows show under a chosen blend thread and are hidden under None',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.setViewportSize({width:1440,height:900});
 await loadCase(page,'/','leaf');
 await page.locator('#inspector details').evaluateAll(els=>els.forEach(el=>{el.open=true;}));
 const rows=page.locator('#blendPaletteRow[data-depends-on="blendThread"]');
 await expect(rows).toHaveCount(1);
 await expect(rows).toBeHidden();
 const thread=page.locator('#blendThread');
 const value=await thread.locator('option').nth(1).getAttribute('value');
 await thread.selectOption(value);
 await expect(rows).toBeVisible();
 expect(errors).toEqual([]);
});
