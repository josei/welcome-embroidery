import {test,expect} from '@playwright/test';
import {revealMenuRow} from './menu-reveal.js';

// The document-side folds in Properties on phones and tablets, with nothing selected and a reference picture loaded, every fold
// open. The checks are measured in the page: control size and spacing, wrapping and clipping, which inputs are sliders or switches,
// where the chevrons sit, and the unit shown once per headed block. The thread plan case picks a thread and checks that its row
// and every object that sews in it change, including a border thread and a blend colour.
const SIZES=[[360,640],[390,844],[844,390],[768,1024]];
const LANGS=[['es','?lang=es'],['en','']];
const PICTURE='test/fixtures/thin-band.png';
const CONTROL_HEIGHT=44;
const MIN_GAP=6;

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

async function clearDialogs(page){
 if(await page.locator('#restoreDialog[open]').count())await page.locator('#restoreNo').click();
 if(await page.locator('#discardDialog[open]').count())await page.locator('#discardDiscard').click();
}

// Tablets (768 wide, taller than tall) keep Properties open beside the canvas; the other sizes open the sheet.
async function openPropertiesOnPhone(page,width,height){
 if(width>=768&&height>width)return;
 const sheet=page.locator('#inspector');
 if(await sheet.evaluate(el=>el.classList.contains('sheet-open')))return;
 if(await page.locator('#barProperties').isVisible())await page.locator('#barProperties').click();
 else{await page.locator('#phoneMenu').click();await (await revealMenuRow(page.locator('#phoneMenuList'),'menuProperties')).click();}
 await expect(sheet).toHaveClass(/sheet-open/);
}

// Everything the fold checks measure. It returns the findings as text, so a failure names the control, the line or the value.
// The document folds check the whole panel. The object folds check only the folds named by scope: the other sections keep their own
// layout, which the object folds do not change.
// Labels may run to two lines on the 150 px control sheets: the portrait tablet sheet and the landscape phone sheet.
function labelLinesFor(width,height){return width===768||(width===844&&height===390)?2:1}

function audit({ranges:expectedRanges='refOpacity',scope=null,labelLines=1}={}){
 const inspector=document.querySelector('#inspector');
 const roots=scope?[...document.querySelectorAll(scope)]:[inspector];
 const visible=el=>{
  const r=el.getBoundingClientRect(),cs=getComputedStyle(el);
  return r.width>0&&r.height>0&&cs.visibility!=='hidden'&&cs.display!=='none'&&!el.closest('[hidden]')&&!el.classList.contains('sr-only');
 };
 const describe=el=>el.id?`#${el.id}`:(el.getAttribute('aria-label')||el.textContent.trim().slice(0,30)||el.tagName);
 const findings=[];
 const all=(scope?roots.flatMap(r=>[r,...r.querySelectorAll('*')]):[...inspector.querySelectorAll('*')]).filter(visible);

 // Controls: the text fields, selects, buttons and thread buttons. Switches and the opacity slider are checked on their own below.
 const controls=all.filter(el=>{
  if(el.matches('[data-close-control]'))return false;
  if(el.matches('input'))return !['checkbox','range','hidden'].includes(el.type);
  return el.matches('select, textarea, button');
 });
 for(const c of controls){
  const h=Math.round(c.getBoundingClientRect().height);
  if(h!==44)findings.push(`control ${describe(c)} is ${h}px tall, not 44`);
 }
 const borders=new Set(controls.map(c=>`${getComputedStyle(c).borderTopWidth} ${getComputedStyle(c).borderTopStyle}`));
 if(borders.size!==1)findings.push(`controls draw ${borders.size} borders: ${[...borders].join(' | ')}`);
 const radii=new Set(controls.map(c=>getComputedStyle(c).borderRadius));
 if(radii.size!==1)findings.push(`controls draw ${radii.size} radii: ${[...radii].join(' | ')}`);

 // Commands: a full row or one half of a pair. Each one spans the form's column (its left and right edges are the fields' edges), each
 // half of a pair is the same width, and each sets the form's font size and no more than the form's control height.
 const fields=all.filter(el=>el.matches('.form-field'));
 if(fields.length){
  const fieldRect=fields.map(f=>f.getBoundingClientRect());
  const colRight=Math.max(...fieldRect.map(r=>r.right));
  const fieldFont=getComputedStyle(fields[0]).fontSize,fieldHeight=fieldRect[0].height;
  const commands=controls.filter(c=>c.matches('.form-command, .form-button'));
  for(const c of commands){
   const r=c.getBoundingClientRect(),pair=c.parentElement.matches('.form-button-pair')?c.parentElement:null;
   const span=pair?pair.getBoundingClientRect():r;
   // A full row starts on its section's left edge (the label column is empty for a command) and ends on the field column's edge.
   const host=c.closest('.form-section')||c.closest('details.fold');
   const hostLeft=host.getBoundingClientRect().left;
   if(Math.abs(span.left-hostLeft)>1||Math.abs(span.right-colRight)>1)findings.push(`${describe(c)} spans ${Math.round(span.left)}-${Math.round(span.right)}, not ${Math.round(hostLeft)}-${Math.round(colRight)}`);
   if(pair){
    const [a,b]=[...pair.children].map(el=>el.getBoundingClientRect().width);
    if(Math.abs(a-b)>1)findings.push(`${describe(c)} and its pair are ${Math.round(a)} and ${Math.round(b)} wide, not equal`);
   }
   if(getComputedStyle(c).fontSize!==fieldFont)findings.push(`${describe(c)} sets ${getComputedStyle(c).fontSize}, the form sets ${fieldFont}`);
   if(r.height>fieldHeight+0.5)findings.push(`${describe(c)} is ${Math.round(r.height)}px tall, the form's control is ${Math.round(fieldHeight)}px`);
  }
 }

 // No two controls closer than six pixels. A control that holds another is one control, not a pair.
 for(let i=0;i<controls.length;i++)for(let j=i+1;j<controls.length;j++){
  const a=controls[i],b=controls[j];
  if(a.contains(b)||b.contains(a))continue;
  const ra=a.getBoundingClientRect(),rb=b.getBoundingClientRect();
  const gap=Math.max(rb.left-ra.right,ra.left-rb.right,rb.top-ra.bottom,ra.top-rb.bottom);
  if(gap<6)findings.push(`${describe(a)} and ${describe(b)} are ${Math.round(gap)}px apart`);
 }

 // No command, label, heading, unit note, plan row or design fact wraps: a text node in one of them whose glyphs sit on two or more
 // lines is a wrap. Line tops within 4 px are one line.
 const WRAP_SCOPE='button, label, h3, h4, summary, .form-caption, .form-fact, .plan-caption, .field-range, .clamp-note, .form-label';
 for(const el of all){
  for(const node of el.childNodes){
   if(node.nodeType!==Node.TEXT_NODE||!node.textContent.trim()||!el.closest(WRAP_SCOPE))continue;
   const range=document.createRange();range.selectNodeContents(node);
   const tops=[];
   for(const r of range.getClientRects()){
    if(r.width<1||r.height<1)continue;
    if(!tops.some(t=>Math.abs(t-r.top)<4))tops.push(r.top);
   }
   const allowed=el.matches('label,.form-label,summary')?labelLines:1;
   if(tops.length>allowed)findings.push(`"${node.textContent.trim().slice(0,40)}" wraps to ${tops.length} lines`);
  }
 }

 // Nothing clipped and no sideways scroll, in the panel or the page.
 for(const el of [...controls,...all.filter(el=>['hidden','clip','auto','scroll'].includes(getComputedStyle(el).overflowX))]){
  if(el.scrollWidth>el.clientWidth+1)findings.push(`${describe(el)} is clipped sideways (${el.scrollWidth} > ${el.clientWidth})`);
 }
 for(const root of roots)if(root.scrollWidth>root.clientWidth+1)findings.push(`${root===inspector?'Properties':describe(root)} scrolls sideways (${root.scrollWidth} > ${root.clientWidth})`);
 if(document.documentElement.scrollWidth>window.innerWidth)findings.push(`the page scrolls sideways (${document.documentElement.scrollWidth} > ${window.innerWidth})`);

 // The one range input is the picture's opacity; every checkbox is a switch.
 const ranges=all.filter(el=>el.matches('input[type=range]')).map(el=>el.id||'(no id)');
 if(ranges.join()!==expectedRanges)findings.push(`range inputs are ${ranges.join(', ')||'none'}, not ${expectedRanges}`);
 for(const box of all.filter(el=>el.matches('input[type=checkbox]')))
  if(box.getAttribute('role')!=='switch')findings.push(`checkbox ${describe(box)} is not a switch`);

 // Chevrons sit on the heading's left edge: every fold's chevron lines up with the Document heading's left edge.
 const headingLeft=all.find(el=>el.matches('.section-heading'))?.getBoundingClientRect().left;
 const folds=all.filter(el=>el.matches('details.fold'));
 for(const fold of folds){
  const chevron=fold.querySelector(':scope > summary .fold-chevron');
  if(!chevron||!visible(chevron))continue;
  const left=chevron.getBoundingClientRect().left;
  if(headingLeft!==undefined&&Math.abs(left-headingLeft)>1)findings.push(`chevron of ${describe(fold.querySelector('summary'))} is at ${Math.round(left)}, heading at ${Math.round(headingLeft)}`);
 }

 // The unit is shown once per headed block: a block's own text (not a nested block's) holds one "mm" at most.
 const blocks=all.filter(el=>el.matches('section, .form-group, details.fold')&&el.querySelector(':scope > h3, :scope > h4, :scope > summary'));
 for(const block of blocks){
  const own=[];
  const walker=document.createTreeWalker(block,NodeFilter.SHOW_TEXT);
  for(let node=walker.nextNode();node;node=walker.nextNode()){
   const owner=node.parentElement.closest('section, .form-group, details.fold');
   if(owner!==block||!visible(node.parentElement))continue;
   own.push(node.textContent);
  }
  const count=own.join(' ').match(/\bmm\b/g)?.length??0;
  if(count>1)findings.push(`${describe(block.querySelector(':scope > h3, :scope > h4, :scope > summary'))} shows mm ${count} times`);
 }
 return findings;
}

for(const [width,height] of SIZES)for(const [lang,query] of LANGS){
 test(`document folds lay out as one form at ${width}x${height} ${lang} with a reference picture`,async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.setViewportSize({width,height});
  await page.goto(`/${query}`);
  await clearDialogs(page);
  await page.keyboard.press('Escape');
  await openPropertiesOnPhone(page,width,height);
  // Every fold open, then a picture loaded so the reference rows show.
  await page.locator('#inspector details.fold').evaluateAll(els=>els.forEach(el=>{el.open=true;}));
  await page.locator('#refFile').setInputFiles(PICTURE);
  await expect(page.locator('#refControls')).toBeVisible();
  await expect(page.locator('#secPlan .plan-form-row').first()).toBeVisible();
  const findings=await page.evaluate(audit,{labelLines:labelLinesFor(width,height)});
  expect(findings,'document folds findings').toEqual([]);
  expect(errors).toEqual([]);
 });
}

// Selects the leaf the way a user does: from the Layers sheet on a phone, or the Layers list beside the canvas on a tablet.
async function selectLeaf(page){
 const sheet=page.locator('#layersSheet');
 if(!(await sheet.isVisible())&&await page.locator('#phoneMenu').isVisible()){
  await page.locator('#phoneMenu').click();
  await (await revealMenuRow(page.locator('#phoneMenuList'),'menuLayers')).click();
 }
 await page.locator('.object-row[data-id="leaf"]').click();
 if(await sheet.locator('[data-close-control]').first().isVisible())await sheet.locator('[data-close-control]').first().click();
 await page.locator('.sel-box').waitFor();
}

// The object folds this check covers: the shape and path tools, the array and the sewing order.
const OBJECT_FOLDS='#secPath, #secArray, #secOrder';

// With an object selected, Properties shows the object's folds: the shape and path tools, the array and the sewing order sit among
// the others. Every fold is opened and the same checks run as for the document folds.
for(const [width,height] of SIZES)for(const [lang,query] of LANGS){
 test(`object folds lay out as one form at ${width}x${height} ${lang}`,async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.setViewportSize({width,height});
  await page.goto(`/${query}`);
  await clearDialogs(page);
  await page.keyboard.press('Escape');
  await selectLeaf(page);
  await openPropertiesOnPhone(page,width,height);
  await page.locator('#inspector details.fold').evaluateAll(els=>els.forEach(el=>{el.open=true;}));
  await expect(page.locator('#secPath #offsetBtn')).toBeVisible();
  await expect(page.locator('#secArray #arrBtn')).toBeVisible();
  await expect(page.locator('#secOrder #ordSort')).toBeVisible();
  const findings=await page.evaluate(audit,{ranges:'',scope:OBJECT_FOLDS,labelLines:labelLinesFor(width,height)});
  expect(findings,'object folds findings').toEqual([]);
  expect(errors).toEqual([]);
 });
}

// Saves the open design through the Save command and reads back what was written.
async function savedDesign(page){
 const before=await page.evaluate(()=>window.__written.length);
 await page.keyboard.press('Control+s');
 await expect.poll(()=>page.evaluate(()=>window.__written.length)).toBe(before+1);
 return JSON.parse(await page.evaluate(()=>window.__written.at(-1)));
}

for(const [width,height] of SIZES){
 test(`picking a thread in the plan changes its row and the border and blend colours that use it at ${width}x${height}`,async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.addInitScript(()=>{
   window.__written=[];
   window.showSaveFilePicker=async()=>({name:'plan.welcome',createWritable:async()=>({write:async text=>{window.__written.push(text);},close:async()=>{}})});
  });
  await page.setViewportSize({width,height});
  await page.goto('/?lang=es');
  await clearDialogs(page);
  await page.keyboard.press('Escape');
  const starter=await savedDesign(page);

  // The starter's leaf takes the centre's thread as its border, so one thread is a fill, a border and a blend colour at once.
  const X='#d3ad61';
  const design=structuredClone(starter);
  const leaf=design.objects.find(o=>o.id==='leaf');
  leaf.border=true;leaf.borderThread=X;
  await page.locator('#file').setInputFiles({name:'plan-pick.welcome',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(design))});
  await expect(page.locator('.object-row')).toHaveCount(design.objects.length);
  await clearDialogs(page);
  await page.keyboard.press('Escape');
  // Opening a file can select an object a moment after its rows appear; Escape clears that, and the Document section with the thread
  // plan shows again only once nothing is selected.
  await expect.poll(async()=>{await page.keyboard.press('Escape');return page.locator('#secPlan').count();}).toBe(1);

  await openPropertiesOnPhone(page,width,height);
  await page.locator('#secPlan summary').click();
  const rows=page.locator('#planList .plan-form-row');
  // The plan compiles after the file opens, so its rows arrive a moment later.
  await expect(rows.first()).toBeVisible();
  const rgb=hex=>`rgb(${[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)).join(', ')})`;
  const index=await rows.evaluateAll((els,want)=>els.findIndex(el=>getComputedStyle(el.querySelector('.plan-thread-btn .sw')).backgroundColor===want),rgb(X));
  expect(index,'the plan has a row for the shared thread').toBeGreaterThanOrEqual(0);

  const row=rows.nth(index),button=row.locator('.plan-thread-btn'),swatch=button.locator('.sw');
  const nameBefore=await button.getAttribute('aria-label');
  await button.click();
  await expect(page.locator('#threadPop')).toBeVisible();
  // The fourth colour of the palette is the pick. Its hex is read from the swatch, so the test follows the palette's order.
  const choice=page.locator('#threadPop .thread-grid button').nth(3);
  const [r,g,b]=(await choice.evaluate(el=>getComputedStyle(el).backgroundColor)).match(/\d+/g).map(Number);
  const REPLACEMENT='#'+[r,g,b].map(n=>n.toString(16).padStart(2,'0')).join('');
  expect(REPLACEMENT).not.toBe(X);
  await choice.click();
  await expect(page.locator('#threadPop')).toBeHidden();

  // The row's swatch and its name both change to the picked thread: no row keeps the old colour, and the picked colour's row carries
  // a new name. The plan redraws after the pick, so the rows are found again by colour rather than by position.
  const swatchColours=()=>rows.evaluateAll(els=>els.map(el=>getComputedStyle(el.querySelector('.plan-thread-btn .sw')).backgroundColor));
  await expect.poll(async()=>(await swatchColours()).includes(rgb(X))).toBe(false);
  await expect.poll(async()=>(await swatchColours()).includes(rgb(REPLACEMENT))).toBe(true);
  const namesNow=await rows.evaluateAll((els,want)=>els.filter(el=>getComputedStyle(el.querySelector('.plan-thread-btn .sw')).backgroundColor===want)
   .map(el=>el.querySelector('.plan-thread-btn').getAttribute('aria-label')),rgb(REPLACEMENT));
  // The starter already sews leaf in the picked thread, so its own row shows the picked colour too; the old name is gone.
  expect(namesNow.length,'a row shows the picked thread').toBeGreaterThan(0);
  expect(namesNow).not.toContain(nameBefore);
  // The toast names the replaced thread and the objects it changed: the centre, the leaf's border and the flower's blend.
  await expect(page.locator('#toast')).toContainText('en 3 objetos');

  // The design itself: the centre's thread, the leaf's border and the flower's blend colour all moved to the picked thread.
  const after=await savedDesign(page);
  const byId=(d,id)=>d.objects.find(o=>o.id===id);
  expect(byId(after,'center').thread).toBe(REPLACEMENT);
  expect(byId(after,'leaf').borderThread).toBe(REPLACEMENT);
  expect(byId(after,'flower').blendPalette).toContain(REPLACEMENT);
  expect(byId(after,'flower').blendPalette).not.toContain(X);
  expect(errors).toEqual([]);
 });
}

// One text size in a form: every label and every control's own text in Properties takes the label size (--fs-body), with every fold
// open, with nothing selected and with an object selected. Section headings and unit captions keep their own smaller token.
const LABEL_SIZE_SCOPE='#inspector .form-label, #inspector dd, #inspector button, #inspector select, #inspector textarea, #inspector input:not([type=checkbox]):not([type=range]), #inspector .thread-btn .nm';
const CAPTION_SCOPE='h3, h4, summary, .section-heading, .field-range, .clamp-note, .plan-caption, .form-caption, .field-note, .fabric-hint, .sel-hint';
async function measureFormTextSizes(page){
 return page.evaluate(([labelScope,captionScope])=>{
  const inspector=document.querySelector('#inspector');
  const visible=el=>{const r=el.getBoundingClientRect(),cs=getComputedStyle(el);return r.width>0&&r.height>0&&cs.visibility!=='hidden'&&cs.display!=='none'&&!el.closest('[hidden]');};
  const body=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--fs-body'));
  const sizes=[];
  for(const el of inspector.querySelectorAll(labelScope)){
   if(el.closest(captionScope)||!visible(el))continue;
   const hasText=el.matches('input,select,textarea,button')?true:[...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim());
   if(!hasText)continue;
   sizes.push({what:el.id?`#${el.id}`:(el.getAttribute('aria-label')||el.textContent.trim().slice(0,30)||el.tagName),size:parseFloat(getComputedStyle(el).fontSize)});
  }
  return {body,sizes};
 },[LABEL_SIZE_SCOPE,CAPTION_SCOPE]);
}

for(const [width,height] of SIZES)for(const [lang,query] of LANGS)for(const state of ['nothing selected','object selected']){
 test(`Properties text is one size at ${width}x${height} ${lang}, ${state}`,async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.setViewportSize({width,height});
  await page.goto(`/${query}`);
  await clearDialogs(page);
  await page.keyboard.press('Escape');
  if(state==='object selected')await selectLeaf(page);
  await openPropertiesOnPhone(page,width,height);
  await page.locator('#inspector details.fold').evaluateAll(els=>els.forEach(el=>{el.open=true;}));
  if(state==='nothing selected'){
   await page.locator('#refFile').setInputFiles(PICTURE);
   await expect(page.locator('#refControls')).toBeVisible();
  }else{
   await expect(page.locator('#secPath #offsetBtn')).toBeVisible();
  }
  const {body,sizes}=await measureFormTextSizes(page);
  expect(sizes.length,'form text elements measured').toBeGreaterThan(10);
  const off=sizes.filter(s=>s.size!==body);
  expect(off,`text not at the label size ${body}px`).toEqual([]);
  expect(errors).toEqual([]);
 });
}
