import {test,expect} from '@playwright/test';

// Every dialog the editor opens is one form: a × in its heading, no word button that closes it, the product's own fields and
// switches instead of native file inputs or checkboxes, one control height in each dialog, Spanish initial values in Spanish,
// and no help paragraph that wraps onto a second line.

const SIZES=[{width:360,height:640},{width:390,height:844},{width:844,height:390},{width:768,height:1024},{width:1440,height:900}];
const LANGS=[{lang:'es',query:'/?lang=es',cancel:/^(Cancel|Cancelar|Close|Cerrar)$/},{lang:'en',query:'/?lang=en',cancel:/^(Cancel|Cancelar|Close|Cerrar)$/}];
// Each dialog and the control that opens it. A dialog missing from this table fails the test, so a new dialog is added here.
const DIALOGS=[
 {id:'exportDialog',open:p=>opener(p,'#export','exportDialog')},
 {id:'traceDialog',open:p=>opener(p,'#traceBtn','traceDialog')},
 {id:'saveAsDialog',open:p=>p.keyboard.press('ControlOrMeta+Shift+KeyS')},
 // The issues sheet is opened as the dialog itself: its button is hidden when the design has no issue, so a click on it would not open it. With no
 // issue in the design the sheet lists nothing, but its × and its text colour are still checked.
 {id:'issuesSheet',open:p=>p.evaluate(()=>document.getElementById('issuesSheet').showModal())},
 {id:'discardDialog',open:async p=>{await p.evaluate(()=>{document.getElementById('rect')?.click();document.getElementById('ellipse')?.click();});if(await p.locator('#new').isVisible()) await p.locator('#new').click();else{await p.locator('#phoneMenu').click();if(await p.locator('#menuSection-File[aria-expanded="false"]').count()) await p.locator('#menuSection-File').click();await p.locator('#menuNew').click();}}}, // New asks first once a shape is drawn; where New is not in the top bar it is reached through the Menu, as a user does
];

// Dialogs this spec does not check yet. Their openers need a sign-in, a file or a live session, or they are not part of this redesign.
// Listed so that a new dialog still fails the check above.
const NOT_YET_CHECKED=['agentDialog','fontsDialog','messagesDialog','restoreDialog','commandPalette','settingsDialog','keysDialog'];
// On phones Export and Vectorize sit behind the Menu, so a dialog without its button on screen is opened as the dialog itself.
async function opener(page,sel,dialogId){
 const has=await page.evaluate(s=>!!document.querySelector(s),sel);
 if(has) await page.evaluate(s=>document.querySelector(s).click(),sel);
 else await page.evaluate(id=>document.getElementById(id).showModal(),dialogId);
}

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

async function measure(page,id){
 return page.evaluate(id=>{
  const d=document.getElementById(id);
  const visible=el=>{const r=el.getBoundingClientRect();const cs=getComputedStyle(el);return r.width>2&&r.height>2&&cs.visibility!=='hidden'&&cs.display!=='none'&&!el.closest('[hidden]');};
  const controls=[...d.querySelectorAll('select.form-field, input.form-field, textarea.form-field, .form-file-button, .form-choice-button, .form-button, .form-command')].filter(el=>visible(el));
  const heights=controls.map(el=>[el.tagName+(el.id?'#'+el.id:'')+'.'+(el.className||''),Math.round(el.getBoundingClientRect().height)]);
  const fileInputs=[...d.querySelectorAll('input[type=file]')].filter(visible).length;
  const nativeChecks=[...d.querySelectorAll('input[type=checkbox]')].filter(el=>visible(el)&&!el.classList.contains('form-switch')).length;
  const labels=[...d.querySelectorAll('button')].filter(visible).map(b=>(b.textContent||'').trim());
  const values=[...d.querySelectorAll('input[type=text],input:not([type])')].filter(visible).map(i=>i.value);
  // The Export footer's status line is a sentence beside the button, so it may wrap; it is not a help paragraph.
  const paragraphs=[...d.querySelectorAll('p')].filter(p=>visible(p)&&p.id!=='exportStatus').map(p=>{const cs=getComputedStyle(p);const lh=parseFloat(cs.lineHeight)||parseFloat(cs.fontSize)*1.2;return {text:p.textContent.trim(),lines:Math.round(p.getBoundingClientRect().height/lh)};});
  // Clipped text: a select's selected value wider than its box, or a text run that overflows its own box with an ellipsis.
  const ctx=document.createElement('canvas').getContext('2d');
  const clipped=[];
  for(const sel of d.querySelectorAll('select')){
   if(!visible(sel)) continue;
   const cs=getComputedStyle(sel);
   ctx.font=cs.font;
   const text=sel.options[sel.selectedIndex]?.text||'';
   const room=sel.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight)-28;
   if(ctx.measureText(text).width>room) clipped.push(`${sel.id||'select'}: "${text}"`);
  }
  // A label is one line: a wrapped label leaves its row ragged.
  const wrapped=[...d.querySelectorAll('.form-label')].filter(visible).filter(el=>{const cs=getComputedStyle(el);const lh=parseFloat(cs.lineHeight)||parseFloat(cs.fontSize)*1.2;return el.getBoundingClientRect().height>lh*1.5;}).map(el=>el.textContent.trim());
  for(const w of wrapped) clipped.push(`label wraps: "${w}"`);
  // A file name, hint or code sample is never cut off sideways. A file name may end in an ellipsis after two lines, and its full text is its title.
  for(const el of d.querySelectorAll('.form-file-name,.form-hint,code')){
   if(!visible(el)) continue;
   if(el.scrollWidth>el.clientWidth+1) clipped.push(`${el.className}: "${el.textContent.trim()}"`);
  }
  // A file picker's button and file name stay in the control column's width: the button's text is never cut off.
  for(const b of d.querySelectorAll('.form-file-button')){
   if(!visible(b)) continue;
   if(b.scrollWidth>b.clientWidth+1) clipped.push(`file button: "${b.textContent.trim()}"`);
  }
  // Text contrast: each visible button's label against the first opaque background behind it (WCAG 2.x ratio).
  const parse=c=>c.match(/[\d.]+/g).map(Number);
  const lum=([r,g,b])=>{const f=v=>{v/=255;return v<=0.03928?v/12.92:((v+0.055)/1.055)**2.4;};return 0.2126*f(r)+0.7152*f(g)+0.0722*f(b);};
  const ratio=(x,y)=>{const [a,b]=[lum(x),lum(y)].sort((p,q)=>q-p);return (a+0.05)/(b+0.05);};
  const bgOf=el=>{for(let e=el;e;e=e.parentElement){const c=parse(getComputedStyle(e).backgroundColor);if(c.length<4||c[3]>=1) return c.slice(0,3);}return [255,255,255];};
  const contrast=[...d.querySelectorAll('button')].filter(b=>visible(b)&&!b.disabled&&b.textContent.trim()).map(b=>({text:b.textContent.trim(),ratio:ratio(parse(getComputedStyle(b).color).slice(0,3),bgOf(b))}));
  // A file name wraps in at most two lines: the longest realistic name still fits its row.
  // Lines are counted from the text's own line boxes, and a name wider than its row counts as overflowing.
  // Only the line boxes that are drawn count: a clamped name's later lines exist in the text but sit below the element's box.
  const fileLines=[...d.querySelectorAll('.form-file-name')].filter(visible).map(el=>{const box=el.getBoundingClientRect();const range=document.createRange();range.selectNodeContents(el);const tops=new Set([...range.getClientRects()].filter(r=>r.top>=box.top-1&&r.top<box.bottom-1).map(r=>Math.round(r.top)));const row=el.closest('.form-row').getBoundingClientRect();return {text:el.textContent.trim(),title:el.title,lines:tops.size,overflowsRow:box.right>row.right+1||box.left<row.left-1};});
  return {heights,fileInputs,nativeChecks,labels,values,paragraphs,clipped,contrast,fileLines};
 },id);
}

for(const {lang,query,cancel} of LANGS){
 for(const size of SIZES){
  test(`every dialog is one form in ${lang} at ${size.width}×${size.height}`,async({page})=>{
   await page.setViewportSize(size);
   await page.goto(query);
   await expect(page.locator('.canvas')).toBeVisible();
   // The editor's own dialogs, from the DOM: a dialog with no entry above would otherwise go unchecked.
   const inDom=await page.evaluate(()=>[...document.querySelectorAll('dialog')].map(d=>d.id).filter(Boolean));
   for(const id of inDom) expect([...DIALOGS.map(d=>d.id),...NOT_YET_CHECKED],`${id} has no opener in the dialog-form spec`).toContain(id);
   for(const dialog of DIALOGS){
    await dialog.open(page);
    await expect(page.locator(`#${dialog.id}[open]`),`${dialog.id} opens`).toHaveCount(1);
    // A file picker is measured with a short name, a spaced name of about 90 characters and an unbroken name of 150 characters.
    const where=`${dialog.id} ${lang} ${size.width}`;
    const names=['dibujo.png','mi dibujo de prueba con un nombre bastante largo para ver como se parte en dos lineas.png','mi_dibujo_de_prueba_sin_ningun_espacio_para_partirla_con_nombre_de_ciento_cincuenta_caracteres_en_la_columna_xyz_para_probar_el_corte_a_a_a_a_a_a_.png'];
    const ms=[];
    if(await page.locator(`#${dialog.id} input[type=file]`).count()){
     for(const name of names){
      await page.locator(`#${dialog.id} input[type=file]`).first().setInputFiles({name,mimeType:'image/png',buffer:Buffer.from([0x89,0x50,0x4e,0x47])});
      ms.push(await measure(page,dialog.id));
     }
    } else ms.push(await measure(page,dialog.id));
    const m=ms[0];
    m.fileLines=ms.flatMap(x=>x.fileLines);
    m.clipped=ms.flatMap(x=>x.clipped);
    // The × is the heading's close control, and nothing in the dialog is a word button that closes it.
    await expect(page.locator(`#${dialog.id} .dialog-head [data-close-control]`),`${where} has a × close`).toHaveCount(1);
    expect(m.labels.filter(l=>cancel.test(l)),`${where} word close button`).toEqual([]);
    expect(m.fileInputs,`${where} visible file input`).toBe(0);
    expect(m.nativeChecks,`${where} native checkbox`).toBe(0);
    // One control height in each dialog: the product's field height at this size.
    const formH=await page.evaluate(()=>parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--form-h')));
    for(const [name,h] of m.heights) expect(h,`${where} ${name} height`).toBe(formH);
    // A Spanish dialog never shows an English default.
    if(lang==='es') for(const v of m.values) expect(['Untitled design','Untitled'],`${where} English initial value`).not.toContain(v);
    // The discard note may wrap onto a second line on a phone; it must still be fully visible inside the dialog, and the two buttons stay one row.
    if(dialog.id==='discardDialog'){
     const row=await page.evaluate(()=>{const d=document.getElementById('discardDialog').getBoundingClientRect();const note=[...document.querySelectorAll('#discardDialog p')].find(p=>p.offsetParent)?.getBoundingClientRect();const btns=[...document.querySelectorAll('#discardActions button')].filter(b=>b.offsetParent).map(b=>b.getBoundingClientRect());return {note:note&&{left:note.left,right:note.right,top:note.top,bottom:note.bottom},dialog:{left:d.left,right:d.right,top:d.top,bottom:d.bottom},tops:btns.map(b=>Math.round(b.top)),heights:btns.map(b=>Math.round(b.height)),lefts:btns.map(b=>b.left)};});
     expect(row.note,`${where} note is in the DOM`).not.toBeNull();
     expect(row.note.left>=row.dialog.left&&row.note.right<=row.dialog.right&&row.note.bottom<=row.dialog.bottom,`${where} note is fully inside the dialog`).toBe(true);
     expect(new Set(row.tops).size,`${where} buttons share one row`).toBe(1);
     expect(new Set(row.heights).size,`${where} buttons are one height`).toBe(1);
    } else for(const p of m.paragraphs) expect(p.lines,`${where} paragraph "${p.text}" is one line`).toBeLessThanOrEqual(1);
    expect(m.clipped,`${where} clipped text`).toEqual([]);
    for(const f of m.fileLines){
     expect(f.overflowsRow,`${where} file name "${f.text}" stays in its row`).toBe(false);
     expect(f.lines,`${where} file name "${f.text}" wraps to at most two lines`).toBeLessThanOrEqual(2);
     expect(f.title,`${where} file name "${f.text}" has its full name as title`).toBe(f.text);
    }
    for(const k of m.contrast) expect(k.ratio,`${where} "${k.text}" text contrast`).toBeGreaterThanOrEqual(4.5);
    await page.keyboard.press('Escape');
    await expect(page.locator(`#${dialog.id}`)).toBeHidden();
   }
  });
 }
}
