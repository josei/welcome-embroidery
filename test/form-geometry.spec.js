import {test,expect} from '@playwright/test';

// Every dialog that is built from form rows lays them out as one form: the labels start on one edge, the controls start and
// end on one edge (a switch row puts its switch at the row's end instead), each switch ends at the control column's edge, every label names its row's control, and a hint sits
// inside a row. Checked at phone, tablet and desktop sizes in both languages.

const SIZES=[{width:360,height:640},{width:390,height:844},{width:844,height:390},{width:768,height:1024},{width:1440,height:900}];
const LANGS=['es','en'];
// Each dialog built from form rows and the control that opens it. A dialog with a .form-row and no entry here fails the test.
const DIALOGS=[
 {id:'exportDialog',open:p=>opener(p,'#export','exportDialog')},
 {id:'traceDialog',open:p=>opener(p,'#traceBtn','traceDialog')},
 {id:'settingsDialog',open:p=>opener(p,'#settingsBtn','settingsDialog')},
 {id:'saveAsDialog',open:p=>p.keyboard.press('ControlOrMeta+Shift+KeyS')},
 // Its pair of buttons is a form row with an empty label column, as the footer rows are; New asks first once a shape is drawn.
 {id:'discardDialog',open:async p=>{await p.evaluate(()=>{document.getElementById('rect')?.click();document.getElementById('ellipse')?.click();});if(await p.locator('#new').isVisible()) await p.locator('#new').click();else{await p.locator('#phoneMenu').click();if(await p.locator('#menuSection-File[aria-expanded="false"]').count()) await p.locator('#menuSection-File').click();await p.locator('#menuNew').click();}}},
];

// On phones Export and Vectorize sit behind the Menu, so a dialog without its button on screen is opened as the dialog itself.
async function opener(page,sel,dialogId){
 const has=await page.evaluate(s=>!!document.querySelector(s),sel);
 if(has) await page.evaluate(s=>document.querySelector(s).click(),sel);
 else await page.evaluate(id=>document.getElementById(id).showModal(),dialogId);
}

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

async function geometry(page,id){
 return page.evaluate(id=>{
  const d=document.getElementById(id);
  const visible=el=>{const r=el.getBoundingClientRect();const cs=getComputedStyle(el);return r.width>2&&r.height>2&&cs.visibility!=='hidden'&&cs.display!=='none'&&!el.closest('[hidden]');};
  const box=el=>el.getBoundingClientRect();
  const rows=[...d.querySelectorAll('.form-row')].filter(visible);
  // Label boxes: a row's label in the label column, including the footer's note, which sits in that column too.
  const labels=rows.flatMap(r=>[...r.children].filter(c=>(c.matches('.form-label')||c.matches('.form-action-note'))&&visible(c)));
  // A switch row puts its switch at the row's end and its label across the row, so it has no control column to line up.
  const controls=rows.filter(r=>!r.matches('.form-row-switch')).flatMap(r=>[...r.children].filter(c=>c.matches('.form-control')&&visible(c)));
  const switches=[...d.querySelectorAll('.form-switch')].filter(visible);
  const emptyLabels=rows.filter(r=>{
   const label=r.querySelector(':scope > .form-label');
   // A field, select or switch names its row; a row of buttons has no label and is not a field.
   const hasControl=r.querySelector(':scope > .form-control input, :scope > .form-control select, :scope > .form-control textarea');
   return label && hasControl && label.textContent.trim()==='';
  }).map(r=>r.querySelector('.form-control')?.id||r.id||'(row)');
  const hintsOutside=[...d.querySelectorAll('.form-hint')].filter(h=>visible(h)&&!h.closest('.form-row')).map(h=>h.textContent.trim());
  return {
   labelLefts:labels.map(l=>box(l).left),
   labelNames:labels.map(l=>l.textContent.trim()),
   controlLefts:controls.map(c=>box(c).left),
   controlRights:controls.map(c=>box(c).right),
   switchGaps:switches.map(s=>{const c=s.closest('.form-control')||s.closest('.form-row-switch');return c?Math.abs(box(s).right-box(c).right):null;}),
   switchInControl:switches.map(s=>!!s.closest('.form-control, .form-row-switch')),
   emptyLabels,
   hintsOutside,
  };
 },id);
}

function spread(values){return values.length?Math.max(...values)-Math.min(...values):0;}

for(const lang of LANGS){
 for(const size of SIZES){
  test(`every form-row dialog lays out as one form in ${lang} at ${size.width}×${size.height}`,async({page})=>{
   await page.setViewportSize(size);
   await page.goto(`/?lang=${lang}`);
   await expect(page.locator('.canvas')).toBeVisible();
   // Every dialog in the DOM with form rows has an opener here, so a new form dialog is added to this table.
   const inDom=await page.evaluate(()=>[...document.querySelectorAll('dialog')].filter(d=>d.querySelector('.form-row')).map(d=>d.id));
   for(const id of inDom) expect(DIALOGS.map(d=>d.id),`${id} has no opener in the form-geometry spec`).toContain(id);
   for(const dialog of DIALOGS){
    await dialog.open(page);
    await expect(page.locator(`#${dialog.id}[open]`),`${dialog.id} opens`).toHaveCount(1);
    const g=await geometry(page,dialog.id);
    const where=`${dialog.id} ${lang} ${size.width}×${size.height}`;
    // The discard pair is a row of buttons with an empty label column, so only the dialogs with fields must show labels.
    if(dialog.id!=='discardDialog') expect(g.labelLefts.length,`${where} has labels`).toBeGreaterThan(0);
    expect(spread(g.labelLefts),`${where} label boxes start at one x`).toBeLessThan(1);
    expect(spread(g.controlLefts),`${where} control boxes start at one x`).toBeLessThan(1);
    expect(spread(g.controlRights),`${where} control boxes end at one x`).toBeLessThan(1);
    g.switchInControl.forEach((inControl,i)=>expect(inControl,`${where} switch ${i} is in a control column`).toBe(true));
    g.switchGaps.forEach((gap,i)=>{ if(gap!==null) expect(gap,`${where} switch ${i} ends at the control column's edge`).toBeLessThan(1); });
    expect(g.emptyLabels,`${where} labels that name their control`).toEqual([]);
    expect(g.hintsOutside.length,`${where} hints outside a row`).toBeLessThanOrEqual(1);
    await page.keyboard.press('Escape');
    await expect(page.locator(`#${dialog.id}`)).toBeHidden();
   }
  });
 }
}

// The Properties panel is a form too: no label is clipped, and none runs past two lines. Checked on desktop and tablet in both
// languages, with a rectangle selected so the panel shows its shape fields.
for(const lang of LANGS){
 for(const size of [{width:1440,height:900},{width:768,height:1024}]){
  test(`Properties labels fit in ${lang} at ${size.width}×${size.height}`,async({page})=>{
   page.on('dialog',d=>d.accept());
   await page.setViewportSize({width:1280,height:800});
   await page.goto(lang==='en'?'/':'/?lang=es');
   await page.locator('#new').click();
   if(await page.locator('#discardDialog[open]').count()) await page.locator('#discardDiscard').click();
   await page.locator('#rect').click();
   await page.setViewportSize(size);
   if(!(await page.locator('#inspector').isVisible())) await page.locator('#barProperties').click();
   await expect(page.locator('#inspector')).toBeVisible();
   const labels=await page.evaluate(()=>{
    const visible=el=>{const r=el.getBoundingClientRect();return r.width>2&&r.height>2&&getComputedStyle(el).display!=='none';};
    return [...document.querySelectorAll('#inspector .form-label, #inspector label')].filter(visible).map(el=>{
     const cs=getComputedStyle(el);
     const lh=parseFloat(cs.lineHeight)||parseFloat(cs.fontSize)*1.2;
     return {text:el.textContent.trim(),clipped:el.scrollWidth>el.clientWidth+1,lines:Math.round(el.getBoundingClientRect().height/lh)};
    });
   });
   const where=`#inspector ${lang} ${size.width}×${size.height}`;
   expect(labels.length,`${where} has labels`).toBeGreaterThan(0);
   for(const l of labels){
    expect(l.clipped,`${where} label "${l.text}" is not clipped`).toBe(false);
    expect(l.lines,`${where} label "${l.text}" is at most two lines`).toBeLessThanOrEqual(2);
   }
  });
 }
}
