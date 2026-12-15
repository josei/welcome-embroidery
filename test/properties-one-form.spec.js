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
 // The control column holds a control, or a read-only value such as a count (a fact row keeps its value in a dd).
 const columnOf=row=>{const col=row.querySelector(':scope > .form-control, :scope > dd');return col&&visible(col)&&(col.querySelector('input, select, textarea, button, [role=switch]')||col.textContent.trim())?col:null;};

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
  const hasLabel=label&&visible(label)&&label.textContent.trim();
  if(hasLabel&&!columnOf(row))findings.push(`"${label.textContent.trim()}" has no control`);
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
