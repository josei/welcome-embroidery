import {test,expect} from '@playwright/test';
import {revealMenuRow} from './menu-reveal.js';

// The phone and portrait tablet top bar keeps one shape through every state a design can reach: the design name fits its field
// in both languages, the controls sit on one row at 44 px, nothing scrolls sideways, and the issue count is a badge on the Menu,
// never a control in the bar. Checked at 360x640, 390x844, 844x390 and 768x1024, in es-ES and en-US, in the states a design
// passes through from a clean start to an empty design after New.

const SIZES=[[360,640],[390,844],[844,390],[768,1024]];

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

// Restores a design from the autosave the editor offers back. Seeds: 'tip' is two identical rectangles (one sewing tip), 'issues'
// is three squares past a 400 mm hoop, and 'clean' is one square inside it.
async function openDesign(page, lang, seed){
 const {initialDocument,applyOperations}=await import('../src/engine.js');
 const doc=initialDocument();doc.objects=[];doc.hoop=400;doc.name='Probe';doc.revision=1;
 const ops=seed==='tip'
  ?[{op:'add_shape',id:'s0',kind:'rect',x:0,y:0,width:20,height:15.1,thread:'#cc3333',stitch:'fill'},{op:'add_shape',id:'s1',kind:'rect',x:0,y:0,width:20,height:15.1,thread:'#cc3333',stitch:'fill'}]
  :seed==='issues'
   ?[300,325,350].map((x,i)=>({op:'add_shape',id:'s'+i,kind:'rect',x,y:0,width:20,height:15.1,thread:'#cc3333',stitch:'fill'}))
   :[{op:'add_shape',id:'s0',kind:'rect',x:0,y:0,width:20,height:15.1,thread:'#cc3333',stitch:'fill'}];
 applyOperations(doc,ops);
 await page.goto(`/?lang=${lang}`);
 await page.evaluate(d=>localStorage.setItem('welcome.autosave:'+sessionStorage.getItem('welcome.tabId'),JSON.stringify({doc:d,clean:false,savedAt:Date.now()})),doc);
 await page.goto(`/?lang=${lang}`);
 await page.locator('#restoreYes').click();
 await expect(page.locator('.object-row')).toHaveCount(ops.length);
}

// Every visible control in the top bar, in order: its id, box and text.
async function barControls(page){
 return page.evaluate(()=>{
  const bar=document.querySelector('header.top');
  const vis=e=>{const cs=getComputedStyle(e);if(cs.display==='none'||cs.visibility==='hidden')return false;const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
  return [...bar.querySelectorAll('.chrome-control,.chrome-field')].filter(vis).map(e=>{
   const r=e.getBoundingClientRect();
   return {id:e.id||e.className,x:r.x,y:r.y,cy:r.y+r.height/2,w:r.width,h:r.height};
  });
 });
}

// The bar's fixed checks, run in every state.
async function checkBar(page,where){
 const ctrl=await barControls(page);
 expect(ctrl.length,`${where}: the bar has controls`).toBeGreaterThan(0);
 const cys=ctrl.map(c=>c.cy);
 expect(Math.max(...cys)-Math.min(...cys),`${where}: controls sit on one row`).toBeLessThanOrEqual(1);
 for(const c of ctrl) expect(Math.abs(c.h-44),`${where}: ${c.id} is 44 px tall`).toBeLessThanOrEqual(1);
 const barBox=await page.locator('header.top').boundingBox();
 expect(barBox.height,`${where}: the header is one bar tall`).toBeLessThanOrEqual(Math.max(...ctrl.map(c=>c.h))+ 2 * 8 + 1);
 for(const c of ctrl) expect(c.y>=barBox.y-0.5&&c.y+c.h<=barBox.y+barBox.height+0.5,`${where}: ${c.id} sits inside the header`).toBe(true);
 const fit=await page.locator('header.top #name').evaluate(el=>el.scrollWidth<=el.clientWidth);
 expect(fit,`${where}: the design name fits its field`).toBe(true);
 const sideways=await page.evaluate(()=>({bar:document.querySelector('header.top').scrollWidth<=document.querySelector('header.top').clientWidth,page:document.documentElement.scrollWidth<=window.innerWidth}));
 expect(sideways.bar,`${where}: the bar does not scroll sideways`).toBe(true);
 expect(sideways.page,`${where}: the page does not scroll sideways`).toBe(true);
 const line=await page.evaluate(()=>{
  const count=document.querySelector('#count');const name=document.querySelector('header.top .name-count');
  const mark=document.querySelector('header.top .save-status');
  if(!count||!name) return null;
  const cr=count.getBoundingClientRect();const nr=name.getBoundingClientRect();
  return {clipped:name.scrollWidth>name.clientWidth+1,markGap:mark?mark.getBoundingClientRect().x-(cr.x+cr.width):null,hasMark:!!mark};
 });
 if(line){
  expect(line.clipped,`${where}: the status count is not clipped`).toBe(false);
  if(line.hasMark) expect(line.markGap,`${where}: the save mark starts within 8 px of the count`).toBeLessThanOrEqual(8);
 }
 return ctrl.map(c=>({id:c.id,x:c.x,w:c.w}));
}

// The badge on the Menu: the total with a warning mark for any issue, and none with nothing to report.
async function checkBadge(page,where,expectText,warning){
 const badge=page.locator('#phoneMenu .chrome-badge');
 await expect(page.locator('#issuesBtn'),`${where}: no issues button in the bar`).toHaveCount(0);
 if(expectText===null){await expect(badge,`${where}: no badge`).toHaveCount(0);return;}
 await expect(badge,`${where}: the badge shows the total`).toHaveText(expectText);
 if(warning) await expect(badge).toHaveClass(/warning/);
 else await expect(badge).not.toHaveClass(/warning/);
 const b=await badge.boundingBox();const t=await page.locator('#phoneMenu').boundingBox();
 expect(b.x>=t.x&&b.y>=t.y&&b.x+b.width<=t.x+t.width+0.5&&b.y+b.height<=t.y+t.height+0.5,`${where}: the badge sits inside the Menu button`).toBe(true);
}

// The Avisos row is the Menu's first item, shows the glyph for the state, and opens the issues sheet.
async function checkRow(page,where,glyph){
 await page.locator('#phoneMenu').click();
 const first=page.locator('#phoneMenuList [role="menuitem"]').first();
 await expect(first,`${where}: Avisos is the first Menu row`).toHaveAttribute('id','menuIssues');
 await expect(page.locator('#menuIssues svg use'),`${where}: the row's glyph`).toHaveAttribute('href',glyph);
 await page.locator('#menuIssues').click();
 await expect(page.locator('#issuesSheet[open]'),`${where}: the row opens the issues sheet`).toHaveCount(1);
 await page.locator('#issuesSheet .dialog-head button').click();
 await expect(page.locator('#issuesSheet[open]')).toHaveCount(0);
}

async function goView(page,view){
 const sw=page.locator(`button[data-view="${view}"]:visible`).first();
 if(await sw.count()) await sw.click();
 else{await page.locator('#phoneMenu').click();await (await revealMenuRow(page.locator('#phoneMenuList'),`menuView-${view}`)).click();}
}

for(const lang of ['es','en']) for(const [w,h] of SIZES){
 const langName=lang==='es'?'es-ES':'en-US';
 test.describe(`${w}x${h} ${langName}`,()=>{
  test.use({viewport:{width:w,height:h},hasTouch:w<768});

  test('keeps one bar shape through every state of a design, from clean to an empty design after New',async({page})=>{
   page.on('dialog',d=>d.accept());
   const shapes=[];
   const where=s=>`${w}x${h} ${langName} ${s}`;

   // 1. Clean default design.
   await openDesign(page,lang,'clean');
   shapes.push(await checkBar(page,where('clean default')));
   await checkBadge(page,where('clean default'),null,false);

   // 2. One sewing tip.
   await page.evaluate(()=>localStorage.clear());
   await openDesign(page,lang,'tip');
   shapes.push(await checkBar(page,where('one tip')));
   await checkBadge(page,where('one tip'),'1',false);
   await checkRow(page,where('one tip'),'#i-tip');

   // 3. Three issues: the objects sit past the hoop.
   await page.evaluate(()=>localStorage.clear());
   await openDesign(page,lang,'issues');
   shapes.push(await checkBar(page,where('three issues')));
   await checkBadge(page,where('three issues'),'!3',true);
   await checkRow(page,where('three issues'),'#i-issues');

   // 4. Unsaved after an edit. The name is 20 characters in es-ES and fits the field at 360 px; a longer name is covered below.
   await page.locator('header.top #name').fill(lang==='es'?'Bolsa de tela flores':'Garden flowers tote');
   await page.locator('header.top #name').press('Tab');
   shapes.push(await checkBar(page,where('unsaved')));
   await checkBadge(page,where('unsaved'),'!3',true);

   // 5. While the design compiles.
   await page.locator('#rect:visible').first().click();
   shapes.push(await checkBar(page,where('compiling')));

   // 6. Stitches, 3D and back to 2D.
   await goView(page,'stitches');
   shapes.push(await checkBar(page,where('stitches')));
   await checkBadge(page,where('stitches'),'!3',true);
   await goView(page,'preview');
   shapes.push(await checkBar(page,where('3D')));
   await goView(page,'design');
   shapes.push(await checkBar(page,where('back to 2D')));

   // 7. An empty design after New.
   await page.locator('#phoneMenu').click();
   await (await revealMenuRow(page.locator('#phoneMenuList'),'menuNew')).click();
   if(await page.locator('#discardDialog[open]').count())await page.locator('#discardDiscard').click();
   await expect(page.locator('.object-row')).toHaveCount(0);
   shapes.push(await checkBar(page,where('empty after New')));
   await checkBadge(page,where('empty after New'),null,false);

   // The bar keeps the same shape in every state: each control has the same x and width (±0.5 px).
   const first=shapes[0];
   for(const shape of shapes){
    expect(shape.map(c=>c.id),`${where}: the same controls in every state`).toEqual(first.map(c=>c.id));
    shape.forEach((c,i)=>{
     expect(Math.abs(c.x-first[i].x),`${where}: ${c.id} keeps its x`).toBeLessThanOrEqual(0.5);
     expect(Math.abs(c.w-first[i].w),`${where}: ${c.id} keeps its width`).toBeLessThanOrEqual(0.5);
    });
   }
  });
 });
}

// A name longer than the room at 360 and 390 px is the one case where an ellipsis is accepted: the text is the user's own, so no
// fixed-width bar can show it whole. The field ends the name in its own ellipsis, keeps the full text in its tooltip and in the
// shown text, and a tap opens it for editing with the full text and without moving any control.
const LONG={es:'Un diseño con un nombre largo',en:'A design with a long name'};
for(const lang of ['es','en']) for(const [w,h] of [[360,640],[390,844]]){
 const langName=lang==='es'?'es-ES':'en-US';
 test.describe(`${w}x${h} ${langName} over-the-room name`,()=>{
  test.use({viewport:{width:w,height:h},hasTouch:true});

  test('ends a name past the room in the field ellipsis, keeps the full name in the tooltip, and shows it whole after a tap',async({page})=>{
   page.on('dialog',d=>d.accept());
   const where=`${w}x${h} ${langName} long name`;
   await openDesign(page,lang,'clean');
   const name=page.locator('header.top #name');
   await name.fill(LONG[lang]);
   await name.press('Tab');
   const field=page.locator('header.top .name-field');
   await expect(name,`${where}: the name input ends in an ellipsis`).toHaveCSS('text-overflow','ellipsis');
   await expect(field,`${where}: the tooltip holds the full name`).toHaveAttribute('title',LONG[lang]);
   await expect(field,`${where}: the shown text is the full name`).toHaveAttribute('data-shown',LONG[lang]);
   const before=await barControls(page);
   await name.tap();
   await expect(name,`${where}: the tap focuses the name`).toBeFocused();
   await expect(name,`${where}: the focused input holds the full name`).toHaveValue(LONG[lang]);
   const after=await barControls(page);
   expect(after.map(c=>c.id),`${where}: the same controls after the tap`).toEqual(before.map(c=>c.id));
   after.forEach((c,i)=>{
    expect(Math.abs(c.x-before[i].x),`${where}: ${c.id} keeps its x`).toBeLessThanOrEqual(0.5);
    expect(Math.abs(c.w-before[i].w),`${where}: ${c.id} keeps its width`).toBeLessThanOrEqual(0.5);
   });
  });
 });
}
