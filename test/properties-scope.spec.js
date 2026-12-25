import {test,expect} from '@playwright/test';
import {openPanel, closePanel} from '../scripts/walk-helpers.mjs';

// Properties shows one thing: the document with nothing selected, or the selected object's own sections. Every visible section
// declares which of the two it belongs to, and the declared scope matches the selection. Under a selection no visible number is
// the design's total stitch count (unless the object's own count is the same), and no form label wraps at 844 wide. The sample
// design has a fill, a satin, lettering; a rectangle is drawn for the rectangle case.
const SIZES=[[390,844],[844,390],[768,1024],[1440,900]];
const LANGS=[['es','?lang=es'],['en','']];

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

async function dismissDialogs(page){
 if(await page.locator('#restoreDialog[open]').count())await page.locator('#restoreNo').click();
 if(await page.locator('#discardDialog[open]').count())await page.locator('#discardDiscard').click();
}

// A phone (and a landscape tablet-width phone) shows Properties as a sheet; the portrait tablet and the desktop keep it on screen.
const isSheet=(width,height)=>width<1100&&!(width>=768&&height>width);

async function showProperties(page,width,height){
 if(isSheet(width,height))await openPanel(page,'properties');
}

async function selectObject(page,width,height,id){
 await openPanel(page,'layers');
 await page.evaluate(sel=>document.querySelector(sel).click(),`.object-row[data-id="${id}"]`);
 await closePanel(page,'#layersSheet');
 await page.locator('.sel-box').first().waitFor();
 await showProperties(page,width,height);
}

// Esc deselects, as a user does; the document is then what Properties shows.
async function deselect(page){
 await page.keyboard.press('Escape');
}

// Runs in the page. Reports the visible sections with their scope, the visible numbers as integers, and the labels that wrap.
function measure(){
 const visible=el=>{const r=el.getBoundingClientRect(),cs=getComputedStyle(el);return r.width>0&&r.height>0&&cs.visibility!=='hidden'&&cs.display!=='none'&&!el.closest('[hidden]');};
 const inspector=document.querySelector('#inspector');
 const sections=[...inspector.querySelectorAll('[data-sec]')].filter(visible).map(el=>({id:el.id,scope:el.getAttribute('data-scope')}));
 const numbers=[];
 const walker=document.createTreeWalker(inspector,NodeFilter.SHOW_TEXT);
 for(let n=walker.nextNode();n;n=walker.nextNode()){
  if(!visible(n.parentElement))continue;
  for(const m of n.textContent.matchAll(/\d[\d.,  ]*\d|\d/g))numbers.push(m[0].replace(/[.,  ]/g,''));
 }
 for(const input of inspector.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=range])'))
  if(visible(input)&&/^[\d.,\s]+$/.test(input.value)&&/\d/.test(input.value))numbers.push(input.value.replace(/[.,\s]/g,''));
 const lines=el=>{
  const tops=new Set();const range=document.createRange();range.selectNodeContents(el);
  for(const r of range.getClientRects())if(r.height>0)tops.add(Math.round(r.top));
  return tops.size||1;
 };
 const wrapped=[...inspector.querySelectorAll('.form-label')].filter(el=>visible(el)&&lines(el)>1).map(el=>el.textContent.trim());
 const objStats=inspector.querySelector('#objStats');
 const objStatsCount=objStats&&visible(objStats)?objStats.querySelector('dd span')?.textContent.replace(/[.,\u00a0 ]/g,'').match(/\d+/)?.[0]:undefined;
 return {sections,numbers,wrapped,objStatsCount};
}

async function readDocumentTotal(page){
 return page.evaluate(()=>{
  const row=[...document.querySelectorAll('#stats .form-fact')].find(r=>/Puntadas|Stitches/.test(r.querySelector('dt')?.textContent||''));
  const v=row?.querySelector('dd span')?.textContent||'';
  return v.replace(/[.,  ]/g,'');
 });
}

for(const [width,height] of SIZES){
 for(const [lang,query] of LANGS){
  test(`Properties shows one scope at a time (${width}x${height}, ${lang})`,async({page})=>{
   await page.setViewportSize({width,height});
   await page.goto(`/${query}`);
   await expect(page.locator('header.top')).toBeVisible();
   await dismissDialogs(page);
   page.on('dialog',d=>d.accept());

   // Nothing selected: the document.
   await showProperties(page,width,height);
   await expect(page.locator('#secDocument')).toBeVisible();
   const doc=await page.evaluate(measure);
   await expect.poll(()=>readDocumentTotal(page),'the design total is shown').not.toBe('');
   const docTotal=await readDocumentTotal(page);
   expect(doc.sections.filter(s=>!s.scope),'visible [data-sec] without data-scope').toEqual([]);
   expect(doc.sections.filter(s=>s.scope!=='document'),'object sections shown with nothing selected').toEqual([]);

   const cases=[
    ['a fill','flower',null],
    ['a satin','stem',null],
    ['lettering','letters','secText'],
    ['a rectangle','rect',null],
   ];
   for(const [name,id,firstSection] of cases){
    if(id==='rect'){
     await deselect(page);
     // A phone's Properties sheet covers the tool rail, so it closes before the rectangle tool is tapped.
     if(isSheet(width,height))await closePanel(page,'#inspector');
     await page.locator('#rect').click();
     await showProperties(page,width,height);
    } else {
     await deselect(page);
     await selectObject(page,width,height,id);
    }
    await expect(page.locator('#inspector [data-sec]').first()).toBeAttached();
    const m=await page.evaluate(measure);
    expect(m.sections.filter(s=>!s.scope),`${name}: visible [data-sec] without data-scope`).toEqual([]);
    expect(m.sections.filter(s=>s.scope!=='object'),`${name}: document sections shown under a selection`).toEqual([]);
    expect(m.sections.length,`${name}: at least one object section is shown`).toBeGreaterThan(0);
    if(firstSection)expect(m.sections[0].id,`${name}: first section`).toBe(firstSection);
    // The object's own count may equal the design's total (a design of one object); any other match is the document's figure leaking in.
    const objCount=m.objStatsCount;
    if(docTotal&&objCount!==docTotal)expect(m.numbers.filter(n=>n===docTotal),`${name}: a visible number is the design's total`).toEqual([]);
    if(width===844)expect(m.wrapped,`${name}: labels that wrap at 844`).toEqual([]);
   }
  });
 }
}
