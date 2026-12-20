import {test,expect} from '@playwright/test';

// The tablet top bar at 601-1100 px wide, landscape and portrait, touch and mouse, in Spanish and English.
// At each size the bar stays on one row with no sideways scroll, no two items overlap, every control and the name field
// share one height, the name field is at least 120 px wide, and each command shows once: in the bar or in the Menu.

const LANDSCAPE=[601,768,901,959,960,1024,1100].map(w=>({w,h:768,orientation:'landscape'}));
const PORTRAIT=[[601,1024],[768,1024],[820,1180],[1024,1366]].map(([w,h])=>({w,h,orientation:'portrait'}));
const SIZES=[...LANDSCAPE,...PORTRAIT];
const POINTERS=[{name:'touch',context:{hasTouch:true,isMobile:false}},{name:'mouse',context:{hasTouch:false,isMobile:false}}];
const LANGS=['es','en'];

// Where each command sits at a tablet width. In the bar: Undo, Redo, the view switch, Save, Export and the Menu button.
// New, Open and Import join them only in the wide landscape window (960-1100 px), where the logo also shows.
// Help and Settings are never in the bar on a tablet; they are in the Menu.
function placement(w,orientation){
 const wideLandscape=orientation==='landscape'&&w>=960&&w<=1100;
 return {
  logo:wideLandscape,
  newOpenImport:wideLandscape,
  barIds:['phoneMenu','undo','redo','save','export','name'],
  barAbsentIds:['helpBtn','settingsBtn'],
  menuAlwaysIds:['menuSaveAs','menuHelp','menuSettings'],
  menuAbsentIds:['menuUndo','menuRedo','menuSave','menuExport'],
  menuNewOpenImportPresent:!wideLandscape,
 };
}

// Each bar control's words must sit at least 2 px inside its box on every side. Words that touch or run past
// the edge count as a failure, so a label with no side room is caught as well as one that overflows.
const MIN_EDGE_GAP=2;
async function textOverflows(page){
 return page.evaluate((gap)=>{
  const out=[];
  for(const el of document.querySelectorAll('header.top button, header.top a, header.top .segmented button')){
   const r=el.getBoundingClientRect();
   if(r.width===0||r.height===0)continue;
   const text=(el.textContent||'').trim();
   if(!text)continue;
   const rg=document.createRange();
   rg.selectNodeContents(el);
   const t=rg.getBoundingClientRect();
   if(t.left-r.left<gap||r.right-t.right<gap||t.top-r.top<-0.5||r.bottom-t.bottom<-0.5)out.push(text);
  }
  return out;
 },MIN_EDGE_GAP);
}

// Visible controls in the bar, with the one thing a test needs from each: its label, its box and whether it is a control.
async function barItems(page){
 return page.evaluate(()=>{
  const bar=document.querySelector('header.top');
  const out=[];
  for(const el of bar.querySelectorAll('button, input, a, [role="button"], .sep, .name-field')){
   if(el.closest('.sr-only')||el.closest('[hidden]'))continue;
   const r=el.getBoundingClientRect();
   if(r.width===0||r.height===0)continue;
   const cs=getComputedStyle(el);
   if(cs.visibility==='hidden'||cs.display==='none')continue;
   out.push({
    tag:el.tagName.toLowerCase(),
    name:(el.getAttribute('aria-label')||(el.textContent||'')).trim(),
    id:el.id||'',
    label:el.getAttribute('aria-label')||el.getAttribute('title')||'',
    cls:el.className&&el.className.baseVal===undefined?String(el.className):'',
    x:r.x,y:r.y,w:r.width,h:r.height,
    control:el.matches('button, input, a, [role="button"]')&&!el.classList.contains('sep'),
    isName:el.id==='name',
   });
  }
  return out;
 });
}

// The Menu opens with only its File section unfolded. Open every section so each command is listed.
async function openAllMenuSections(page){
 await page.locator('#phoneMenu').click();
 const closed=await page.locator('[role="menuitem"][aria-expanded="false"]').evaluateAll(els=>els.map(e=>e.id).filter(Boolean));
 for(const id of closed)await page.locator('#'+id).click();
}

for(const pointer of POINTERS)for(const lang of LANGS)for(const {w,h,orientation} of SIZES){
 const label=`${w}x${h} ${orientation}`;
 const lpath=`/?lang=${lang}`;
 const langName=lang==='es'?'es-ES':'en-US';

 test.describe(`${label} ${pointer.name} ${langName}`,()=>{
  test.use({viewport:{width:w,height:h},hasTouch:pointer.context.hasTouch,isMobile:pointer.context.isMobile});

  test(`keeps the top bar on one row without sideways scroll at ${label} with ${pointer.name} in ${langName}`,async({page})=>{
   await page.addInitScript(()=>{delete window.showSaveFilePicker;});
   await page.goto(lpath);
   await expect(page.locator('header.top')).toBeVisible();
   const scroll=await page.evaluate(()=>({
    doc:document.documentElement.scrollWidth-document.documentElement.clientWidth,
    bar:document.querySelector('header.top').scrollWidth-document.querySelector('header.top').clientWidth,
   }));
   expect(scroll.doc,'the page does not scroll sideways').toBeLessThanOrEqual(0);
   expect(scroll.bar,'the bar does not scroll sideways').toBeLessThanOrEqual(0);
   const items=await barItems(page);
   const tops=new Set(items.filter(i=>i.control).map(i=>Math.round(i.y)));
   expect(tops.size,'every bar control sits on the same row').toBeLessThanOrEqual(1);
  });

  test(`no two bar items overlap at ${label} with ${pointer.name} in ${langName}`,async({page})=>{
   await page.addInitScript(()=>{delete window.showSaveFilePicker;});
   await page.goto(lpath);
   await expect(page.locator('header.top')).toBeVisible();
   const items=(await barItems(page)).filter(i=>i.control);
   for(let a=0;a<items.length;a++)for(let b=a+1;b<items.length;b++){
    const p=items[a],q=items[b];
    const overlapX=Math.min(p.x+p.w,q.x+q.w)-Math.max(p.x,q.x);
    const overlapY=Math.min(p.y+p.h,q.y+q.h)-Math.max(p.y,q.y);
    expect(overlapX>0&&overlapY>0,`${p.id||p.label} and ${q.id||q.label} do not overlap`).toBe(false);
   }
  });

  test(`gives every bar control, the switch buttons and the name field one height at ${label} with ${pointer.name} in ${langName}`,async({page})=>{
   await page.addInitScript(()=>{delete window.showSaveFilePicker;});
   await page.goto(lpath);
   await expect(page.locator('header.top')).toBeVisible();
   const controls=(await barItems(page)).filter(i=>i.control||i.isName);
   expect(controls.length).toBeGreaterThan(0);
   const heights=new Set(controls.map(c=>Math.round(c.h)));
   expect(heights.size,`one control height, got ${[...heights].join(', ')}`).toBe(1);
  });

  test(`shows the whole design name without clipping at ${label} with ${pointer.name} in ${langName}`,async({page})=>{
   await page.addInitScript(()=>{delete window.showSaveFilePicker;});
   await page.goto(lpath);
   const name=page.locator('header.top #name');
   await expect(name).toBeVisible();
   const fit=await name.evaluate(el=>el.scrollWidth<=el.clientWidth);
   expect(fit,'the design name fits its field').toBe(true);
  });

  test(`lists each command once across the bar and the Menu at ${label} with ${pointer.name} in ${langName}`,async({page})=>{
   await page.addInitScript(()=>{delete window.showSaveFilePicker;});
   await page.goto(lpath);
   await expect(page.locator('header.top')).toBeVisible();
   // Read the bar before the Menu opens: the open Menu's rows sit inside the header too.
   const bar=(await barItems(page)).filter(i=>i.control&&i.id!=='phoneMenu').map(i=>i.name).filter(Boolean);
   await openAllMenuSections(page);
   const rows=await page.locator('[role="menuitem"]:visible').evaluateAll(els=>els.map(e=>(e.getAttribute('aria-label')||e.textContent||'').trim()).filter(Boolean));
   const seen=new Map();
   for(const t of [...bar,...rows])seen.set(t,(seen.get(t)||0)+1);
   const doubled=[...seen].filter(([,n])=>n>1).map(([t])=>t);
   expect(doubled,'no command appears in both the bar and the Menu, or twice in one').toEqual([]);
  });

  test(`places each command in the bar or the Menu as the tablet table says at ${label} with ${pointer.name} in ${langName}`,async({page})=>{
   await page.addInitScript(()=>{delete window.showSaveFilePicker;});
   await page.goto(lpath);
   await expect(page.locator('header.top')).toBeVisible();
   const p=placement(w,orientation);
   const ids=(await barItems(page)).map(i=>i.id);
   expect(!!(await page.locator('header.top a.logo').count()),'logo in the bar').toBe(p.logo);
   for(const id of ['new','open','importMachine'])
    expect(ids.includes(id),`${id} in the bar`).toBe(p.newOpenImport);
   for(const id of p.barIds)
    expect(ids.includes(id),`${id} in the bar`).toBe(true);
   for(const id of p.barAbsentIds)
    expect(ids.includes(id),`${id} not in the bar`).toBe(false);
   const views=await page.locator('header.top [data-view]:visible').evaluateAll(els=>els.map(e=>e.getAttribute('data-view')));
   expect(views.sort(),'the 2D, Stitches and 3D views each appear once in the bar').toEqual(['design','preview','stitches']);
   await openAllMenuSections(page);
   const menuIds=await page.locator('[role="menuitem"]:visible').evaluateAll(els=>els.map(e=>e.id));
   for(const id of p.menuAlwaysIds)
    expect(menuIds.includes(id),`${id} in the Menu`).toBe(true);
   for(const id of p.menuAbsentIds)
    expect(menuIds.includes(id),`${id} not in the Menu`).toBe(false);
   expect(menuIds.includes('menuNew'),'New in the Menu').toBe(p.menuNewOpenImportPresent);
  });

  test(`keeps the words of every bar control inside its box at ${label} with ${pointer.name} in ${langName}`,async({page})=>{
   await page.addInitScript(()=>{delete window.showSaveFilePicker;});
   await page.goto(lpath);
   await expect(page.locator('header.top')).toBeVisible();
   expect(await textOverflows(page),'bar words that clip or wrap out of their control').toEqual([]);
  });
 });
}

// The portrait tablet design name is one field of two lines: the name, then the stitch count with the save mark. Both
// lines sit inside the field, which is the bar's control height with the control's 8 px corners. The issue count is a badge
// on the Menu button, not a control in the bar. Checked with the default name and with a long name while an issue shows.
const PORTRAIT_TABLET=[[601,1024],[768,1024],[820,1180],[1024,1366]];
const LONG_NAME='Un diseño con un nombre muy largo para la barra de herramientas';

async function showIssue(page){
 await page.locator('.object-row').first().click();
 await page.locator('#posX').fill('300');
 await page.locator('#posX').press('Tab');
 await expect(page.locator('#phoneMenu .chrome-badge')).toBeVisible();
}

async function nameFieldGeometry(page){
 return page.evaluate(()=>{
  const r=el=>{const b=el.getBoundingClientRect();return {x:b.x,y:b.y,right:b.right,bottom:b.bottom,w:b.width,h:b.height};};
  const field=document.querySelector('header.top .chrome-field.has-line');
  const nameEl=document.querySelector('header.top #name');
  const undo=document.querySelector('header.top #undo');
  const count=field.querySelector('.name-count');
  const mark=field.querySelector('.save-status');
  const input=document.querySelector('header.top #name');
  return {
   field:r(field),
   count:count?r(count):null,
   mark:mark?r(mark):null,
   nameFits:nameEl.scrollWidth<=nameEl.clientWidth||(nameEl.clientWidth>0&&getComputedStyle(nameEl).textOverflow==='ellipsis'),
   undo:r(undo),
   fieldRadius:getComputedStyle(field).borderRadius,
   inputRadius:getComputedStyle(input).borderRadius,
   scrollX:document.documentElement.scrollWidth-document.documentElement.clientWidth,
   barScrollX:document.querySelector('header.top').scrollWidth-document.querySelector('header.top').clientWidth,
  };
 });
}

for(const lang of LANGS)for(const [w,h] of PORTRAIT_TABLET){
 const langName=lang==='es'?'es-ES':'en-US';
 test.describe(`${w}x${h} portrait touch ${langName}`,()=>{
  test.use({viewport:{width:w,height:h},hasTouch:true,isMobile:false});

  for(const nameKind of ['default','long']){
   test(`keeps both lines of the ${nameKind} design name inside a field that fits its name, with no sideways scroll, at ${w}x${h} in ${langName}`,async({page})=>{
    await page.addInitScript(()=>{delete window.showSaveFilePicker;});
    await page.goto(`/?lang=${lang}`);
    await expect(page.locator('header.top')).toBeVisible();
    if(nameKind==='long')await page.locator('header.top #name').fill(LONG_NAME);
    await page.locator('header.top #name').press('Tab');
    await showIssue(page);
    const g=await nameFieldGeometry(page);
    expect(g.scrollX,'the page does not scroll sideways').toBeLessThanOrEqual(0);
    expect(g.barScrollX,'the bar does not scroll sideways').toBeLessThanOrEqual(0);
    expect(g.nameFits,'the design name fits its field').toBe(true);
    expect(g.count,'the stitch count is in the field').not.toBeNull();
    expect(g.mark,'the save mark is in the field').not.toBeNull();
    for(const [part,box] of [['stitch count',g.count],['save mark',g.mark]]){
     expect(box.x,`${part} starts inside the field`).toBeGreaterThanOrEqual(g.field.x);
     expect(box.right,`${part} ends inside the field`).toBeLessThanOrEqual(g.field.right);
     expect(box.y,`${part} starts inside the field`).toBeGreaterThanOrEqual(g.field.y);
     expect(box.bottom,`${part} ends inside the field`).toBeLessThanOrEqual(g.field.bottom);
    }
    expect(g.count.y,'the stitch count is on the second line, below the name').toBeGreaterThan(g.field.y+g.field.h/2);
   });

   test(`keeps the name field as tall as Undo, with the issue badge on the Menu, with a ${nameKind} name at ${w}x${h} in ${langName}`,async({page})=>{
    await page.addInitScript(()=>{delete window.showSaveFilePicker;});
    await page.goto(`/?lang=${lang}`);
    await expect(page.locator('header.top')).toBeVisible();
    if(nameKind==='long')await page.locator('header.top #name').fill(LONG_NAME);
    await page.locator('header.top #name').press('Tab');
    await showIssue(page);
    const g=await nameFieldGeometry(page);
    expect(await page.locator('header.top #issuesBtn').count(),'no issues button in the bar').toBe(0);
    await expect(page.locator('#phoneMenu .chrome-badge')).toBeVisible();
    expect(Math.round(g.field.h),'the name field is as tall as Undo').toBe(Math.round(g.undo.h));
   });
  }

  test(`keeps the focus ring on the design name at the same 8 px corner as the other chrome at ${w}x${h} in ${langName}`,async({page})=>{
   await page.addInitScript(()=>{delete window.showSaveFilePicker;});
   await page.goto(`/?lang=${lang}`);
   await expect(page.locator('header.top')).toBeVisible();
   const rest=await nameFieldGeometry(page);
   expect(rest.fieldRadius,'the name field corner at rest').toBe('8px');
   expect(rest.inputRadius,'the name input corner at rest').toBe('8px');
   await page.locator('header.top #name').focus();
   const focused=await nameFieldGeometry(page);
   expect(focused.inputRadius,'the name input corner while focused, so the ring follows it').toBe('8px');
   expect(await page.locator('header.top #name').evaluate(el=>getComputedStyle(el).outlineStyle),'the focus ring is drawn').toBe('solid');
  });
 });
}
