import {test,expect} from '@playwright/test';
import {revealMenuRow} from './menu-reveal.js';

// Every chrome control on the editor, at every phone and tablet size, in both languages and in four states (nothing selected, an
// object selected, Stitches view, 3D view). A control is found from the DOM (any visible button or tab outside the Properties and
// Layers panels, dialogs and the document area), so one that is added later is checked too. The checks are:
//   1. each control sits in the top bar, the tool rail or dock, a context or playback bar, or the view switch, and none of them
//      covers the canvas except the rail and bars that float over it on a portrait tablet;
//   2. each chrome label is an 11 px tile word with no letter-spacing, and no stylesheet rule changes that by language;
//   3. controls with the same command name share a glyph and the same glyph-only or glyph-plus-word form at every size;
//   4. each tool rail and view switch has exactly one selected tile, and no other group has more than one;
//   5. on a tablet the Layers list shows every row or shows its scroll cue.

const SIZES=[[360,640],[390,844],[844,390],[768,1024]];
const LANGS=['es','en'];
const CASES=['nothing selected','object selected','stitches','3d'];
// The portrait tablet is the only size with the Layers panel beside the canvas and its rail on the canvas's left edge.
const isTabletPortrait=(width,height)=>width>600&&width<=1024&&height>width;

test.use({hasTouch:true});
test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

async function open(page,width,height,lang){
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.setViewportSize({width,height});
 await page.goto(`/?lang=${lang}`);
 await expect(page.locator('#art')).toBeVisible();
 return errors;
}

// Reaches the state the way a user does. A phone reaches Stitches and 3D from the Menu's View rows where the view switch is hidden.
async function arrange(page,name){
 if(name==='object selected'){ await page.locator('#rect').tap(); await page.waitForTimeout(100); }
 if(name==='stitches'){
  const segment=page.locator('[data-view=stitches]').first();
  if(await segment.isVisible()) await segment.tap(); else { await page.locator('#phoneMenu').tap(); await (await revealMenuRow(page.locator('#phoneMenuList'),'menuView-stitches')).tap(); }
 }
 if(name==='3d'){
  const segment=page.locator('[data-view=preview]').first();
  if(await segment.isVisible()) await segment.tap(); else { await page.locator('#phoneMenu').tap(); await (await revealMenuRow(page.locator('#phoneMenuList'),'menuView-preview')).tap(); }
  await page.waitForTimeout(300);
 }
 // A tap leaves the pointer over the tile it hit, which would show the hover fill. Measure the rest state with the pointer away.
 await page.mouse.move(0,0);
 await page.waitForTimeout(250);
}

// Every visible chrome control, as the DOM shows it.
async function controls(page){
 return page.evaluate(()=>{
  const visible=el=>{const cs=getComputedStyle(el);const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&cs.visibility!=='hidden'&&cs.display!=='none';};
  const canvas=document.querySelector('.canvas').getBoundingClientRect();
  const excluded='#inspector,#layersSheet,dialog,#art,[role=menu],.zoom-menu,#tooltip,#toast,.canvas-views-menu';
  const floating='.tool-rail,.context-bar,[role=toolbar],.canvas-views,.preview-choices,#previewView,.phone-playback,.playback-bar,.landscape-rail';
  return [...document.querySelectorAll('button,[role=tab]')].filter(el=>visible(el)&&!el.closest(excluded)).map(el=>{
   const r=el.getBoundingClientRect();
   const use=el.querySelector('use');
   const word=el.querySelector('.tile-word');
   const cs=word?getComputedStyle(word):null;
   const group=el.closest('.tool-rail,.context-bar,[role=toolbar],.canvas-views,.preview-choices,#previewView,header,.phone-playback,.playback-bar,footer');
   const name=(el.getAttribute('aria-label')||el.textContent||'').replace(/\s*\(.*?\)\s*$/,'').trim();
   const selected=el.matches('.is-selected,[aria-pressed=true],[aria-selected=true],.active,.active-tool');
   const intersects=r.right>canvas.left+1&&r.left<canvas.right-1&&r.bottom>canvas.top+1&&r.top<canvas.bottom-1;
   return {
    id:el.id,label:el.getAttribute('aria-label')||'',name,href:use?use.getAttribute('href'):'',
    glyphOnly:!word,hasTitle:!!el.getAttribute('title'),
    wordFontSize:cs?parseFloat(cs.fontSize):null,wordSpacing:cs?cs.letterSpacing:null,
    inCanvas:!!el.closest('.canvas'),intersectsCanvas:intersects,
    floatingOk:!!el.closest(floating),
    group:group?(group.id||String(group.className).split(' ')[0]||group.tagName):'none',
    groupEl:group?(group.id||'')+'|'+String(group.className):'',
    text:(el.textContent||'').trim().slice(0,20),
    hasView:el.hasAttribute('data-view'),
    selected,
    layersRows:0,
   };
  });
 });
}

async function layersState(page){
 return page.evaluate(()=>{
  const sheet=document.getElementById('layersSheet');
  if(!sheet||!sheet.getBoundingClientRect().width) return null;
  const list=document.getElementById('objects');
  const lb=list.getBoundingClientRect();
  const rows=[...list.querySelectorAll('.object-row')].filter(r=>r.offsetParent);
  return {
   rowCount:rows.length,
   visibleRows:rows.filter(r=>{const b=r.getBoundingClientRect();return b.bottom<=lb.bottom+1&&b.top>=lb.top-1;}).length,
   more:sheet.dataset.more,
  };
 });
}

// The stylesheet rules that name a language, and the chrome classes they reach.
async function langRules(page){
 return page.evaluate(()=>{
  const out=[];
  const walk=rules=>{for(const r of rules){
   if(r.cssRules&&!r.selectorText) walk(r.cssRules);
   else if(r.selectorText&&/:lang\(|\[lang/.test(r.selectorText)&&/tile|chrome|bar|tool|zoom|rail|view|playback/.test(r.selectorText)) out.push(r.selectorText);
  }};
  for(const sheet of document.styleSheets){ try{ walk(sheet.cssRules); }catch{} }
  return out;
 });
}

for(const lang of LANGS) for(const [width,height] of SIZES) for(const name of CASES){
 test(`chrome bars at ${width}x${height} ${lang}: ${name}`,async({page})=>{
  const errors=await open(page,width,height,lang);
  await arrange(page,name);
  const tablet=isTabletPortrait(width,height);
  const list=await controls(page);
  expect(list.length,'the screen has chrome controls').toBeGreaterThan(0);

  // 1. Every control is in a bar, rail, dock or view switch; a control over the canvas must be one of those.
  for(const c of list){
   if(c.intersectsCanvas) expect(c.floatingOk,`${c.id||c.label} (${c.group}) is over the canvas but not in a bar or rail`).toBe(true);
   expect(c.group!=='none',`${c.id||c.label} ${c.text} sits in a bar, rail, dock or view switch`).toBe(true);
  }
  expect(await langRules(page),'no language-specific rule changes chrome labels').toEqual([]);

  // 2. Each chrome label is an 11 px tile word, with no letter-spacing.
  for(const c of list){
   if(c.wordFontSize===null) continue;
   expect(c.wordFontSize,`${c.id||c.label} label is 11 px`).toBe(11);
   expect(c.wordSpacing==='normal'||c.wordSpacing==='0px',`${c.id||c.label} label has letter-spacing ${c.wordSpacing}`).toBe(true);
  }

  // 3. Same command name, same glyph, and the same glyph-only or glyph-plus-word form, within this screen.
  const byName=new Map();
  for(const c of list){
   if(!c.name) continue;
   if(byName.has(c.name)){
    const prev=byName.get(c.name);
    expect(c.href,`${c.name} has one glyph`).toBe(prev.href);
    expect(c.glyphOnly,`${c.name} has one form`).toBe(prev.glyphOnly);
   } else byName.set(c.name,c);
  }

  // 4. One selected tile per group: exactly one in the tool rail and in the view switch, and at most one in any other group.
  const counts=new Map();
  for(const c of list) if(c.selected) counts.set(c.groupEl,(counts.get(c.groupEl)||0)+1);
  for(const [g,n] of counts) expect(n,`group ${g.slice(0,60)} has one selected tile`).toBeLessThanOrEqual(1);
  const railTiles=list.filter(c=>c.groupEl.includes('tool-rail'));
  if(railTiles.length) expect(railTiles.filter(c=>c.selected).length,'the tool rail has one selected tile').toBe(1);
  const viewTiles=list.filter(c=>c.hasView);
  if(viewTiles.length) expect(viewTiles.filter(c=>c.selected).length,'the view switch has one selected tile').toBe(1);

  // 5. On a tablet, the Layers list shows every row or its scroll cue.
  if(tablet){
   const layers=await layersState(page);
   if(layers&&layers.rowCount>0&&layers.visibleRows<layers.rowCount){
    expect(layers.more,'the Layers list shows its scroll cue when rows are hidden').toBe('true');
   }
  }

  expect(errors).toEqual([]);
 });
}

// The same command has the same glyph and form at every size, in each language.
for(const lang of LANGS) test(`chrome command glyphs match across sizes: ${lang}`,async({page})=>{
 const seen=new Map();
 for(const [width,height] of SIZES){
  await open(page,width,height,lang);
  await arrange(page,'nothing selected');
  for(const c of await controls(page)){
   if(!c.name) continue;
   const key=c.name;
   if(!seen.has(key)) seen.set(key,{href:c.href,glyphOnly:c.glyphOnly,size:`${width}x${height}`});
   else {
    const prev=seen.get(key);
    expect(c.href,`${key} has one glyph at ${width}x${height} and ${prev.size}`).toBe(prev.href);
    expect(c.glyphOnly,`${key} has one form at ${width}x${height} and ${prev.size}`).toBe(prev.glyphOnly);
   }
  }
 }
});

// Measured fit checks at the two sizes where the Layers row and the playback bar are tight, in Spanish.
const FIT_SIZES=[[768,1024],[844,390]];
for(const [width,height] of FIT_SIZES) test(`layer row text is not clipped at ${width}x${height} es`,async({page})=>{
 const errors=await open(page,width,height,'es');
 await arrange(page,'nothing selected');
 const clipped=await page.evaluate(()=>[...document.querySelectorAll('#objects .object-row')].filter(r=>r.offsetParent).flatMap(r=>
  [...r.querySelectorAll('.row-name,.row-kind,.row-count')].filter(el=>el.offsetParent&&el.scrollWidth>el.clientWidth+1).map(el=>el.className+': '+el.textContent)));
 expect(clipped,'no layer row text is cut off').toEqual([]);
 expect(errors).toEqual([]);
});

// Gives the first Layers row the longest type line the Spanish rows use, at the tablet portrait size and the phone-landscape size.
for(const [width,height] of [[768,1024],[844,390]]) test(`layer row name and type word fit on one line at ${width}x${height} es with a 1.038 count`,async({page})=>{
 const errors=await open(page,width,height,'es');
 await page.locator('#rect').tap();
 await page.waitForTimeout(100);
 if(!(await page.locator('#layersSheet .object-row').first().isVisible())){
  await page.locator('#phoneMenu').tap();
  await (await revealMenuRow(page.locator('#phoneMenuList'),'menuLayers')).click();
 }
 await page.locator('#layersSheet .object-row').first().waitFor({state:'visible'});
 await expect(page.locator('#layersSheet .object-row .row-count').first()).toBeVisible();
 await page.evaluate(()=>{
  const row=document.querySelector('#layersSheet .object-row');
  row.querySelector('.row-name').textContent='relleno';
  row.querySelector('.row-kind').textContent='relleno';
  row.querySelector('.row-count').textContent='1.038 puntadas';
 });
 const clipped=await page.evaluate(()=>[...document.querySelectorAll('#layersSheet .object-row .row-name,#layersSheet .object-row .row-kind')].filter(el=>el.offsetParent&&el.scrollWidth>el.clientWidth+1).map(el=>el.className+': '+el.textContent));
 expect(clipped,'the row name and stitch type word are not cut off').toEqual([]);
 expect(errors).toEqual([]);
});
