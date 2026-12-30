import {test,expect} from '@playwright/test';
import {open3d} from './open3d.js';

// WELCOME_CHROME_PATH, when set, is a Chromium executable to use instead of the one Playwright downloads.
test.use({launchOptions:process.env.WELCOME_CHROME_PATH?{executablePath:process.env.WELCOME_CHROME_PATH}:{}});

// Translated labels must fit their controls. Every visible control's own text must not overflow its box
// (scrollWidth <= clientWidth), in English and Spanish, at 1280 and 1024 px, with no selection and with a rectangle selected.
// Measured regions: the top bar, the floating canvas toolbar, the canvas tool rail, both sidebars, and the footer (status bar).
// Ignored: .sr-only text, and width-1 .icon-label text (visually hidden labels). Inline elements are skipped: they have no clientWidth to clip.
// Dropdowns (inspector selects and the hoop preset) are measured per option: every option's text must fit inside the field, and
// the field must not cover any text or control beside it in its row (its label, or the hoop's width field).
// EXCEPTIONS: a control may be listed only when its clipping is intended. Each entry gives the selector and a one-line reason.
// Do not add an entry to hide a real overflow; fix the layout or the translation instead.
const EXCEPTIONS=[
 {selector:'span.row-name',reason:'object-list names are user content, ellipsised by design in the narrow sidebar at 1024 px in every language; not a translated label'},
];

const LOCALES=[['en-US','en'],['es-ES','es']];
const WIDTHS=[1280,1024];

// Runs in the page: returns every overflowing control with its locale-independent identity and measurements.
const SIDEBAR_REGIONS='header.top, .floating, .tool-rail, .layout > aside, footer';
function findOverflows(regionSelector){
 const regions=[...document.querySelectorAll(regionSelector)];
 const seen=new Set();
 const out=[];
 for(const region of regions){
  for(const el of region.querySelectorAll('*')){
   if(seen.has(el))continue;
   seen.add(el);
   if(el.closest('.sr-only'))continue;
   if(el.closest('[hidden], dialog:not([open])'))continue;
   const ownText=[...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim());
   if(!ownText)continue;
   const cs=getComputedStyle(el);
   if(cs.display==='none'||cs.display==='inline'||cs.visibility==='hidden'||cs.clipPath==='inset(50%)')continue;
   const r=el.getBoundingClientRect();
   if(r.width===0||r.height===0)continue;
   if(el.classList.contains('icon-label')&&Math.round(r.width)===1)continue;
   if(el.scrollWidth<=el.clientWidth)continue;
   const label=el.id?`#${el.id}`:el.tagName.toLowerCase()+(el.className&&typeof el.className==='string'?'.'+el.className.trim().split(/\s+/).join('.'):'');
   out.push({
    label,
    text:el.textContent.trim().replace(/\s+/g,' ').slice(0,60),
    scrollWidth:el.scrollWidth,
    clientWidth:el.clientWidth,
   });
  }
 }
 return out;
}

// Runs in the page: tries every option of every visible inspector dropdown and reports any option whose text does not fit,
// or whose field box overlaps the text or a control next to it.
function findDropdownCovers(selectSelector='.layout > aside select, .footer.hoop-edit select'){
 const out=[];
 const selects=[...document.querySelectorAll(selectSelector)]
  .filter(s=>!s.classList.contains('sr-only')&&!s.closest('[hidden], dialog:not([open])'));
 const ctx=document.createElement('canvas').getContext('2d');
 const rectsOf=node=>{
  if(node.nodeType===3){
   if(!node.textContent.trim())return [];
   const range=document.createRange();range.selectNodeContents(node);
   return [...range.getClientRects()];
  }
  if(node.nodeType!==1)return [];
  if(getComputedStyle(node).display==='none')return [];
  return [node.getBoundingClientRect()];
 };
 const overlaps=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>0.5&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>0.5;
 for(const s of selects){
  const row=s.closest('label')||s.parentElement;
  const label=s.id?`#${s.id}`:'select';
  const original=s.value;
  for(const opt of s.options){
   s.value=opt.value;
   const sr=s.getBoundingClientRect();
   if(sr.width===0||sr.height===0)continue;
   const cs=getComputedStyle(s);
   ctx.font=`${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
   const textWidth=ctx.measureText(opt.text).width;
   // The arrow takes about 18 px at the field's right edge; the rest is the text box.
   const available=sr.width-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight)-(cs.appearance==='none'?0:18);
   if(textWidth>available){
    out.push({label,text:opt.text,problem:`option text ${Math.round(textWidth)} px does not fit in ${Math.round(available)} px`});
   }
   for(const node of row.childNodes){
    if(node===s||s.contains(node))continue;
    if(node.nodeType===1&&node.classList.contains('sr-only'))continue;
    for(const r of rectsOf(node)){
     if(overlaps(r,sr)){
      out.push({label,text:opt.text,problem:`field covers "${(node.textContent||node.tagName).trim().slice(0,40)}"`});
      break;
     }
    }
   }
  }
  s.value=original;
 }
 return out;
}

for(const [locale,lang] of LOCALES){
 for(const width of WIDTHS){
  for(const selected of [false,true]){
   test(`labels fit their controls in ${locale} at ${width}px ${selected?'with a rectangle selected':'with nothing selected'}`,async({page})=>{
    const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
    await page.setViewportSize({width,height:800});
    await page.goto(`/?lang=${lang}`);
    await expect(page.locator('header.top')).toBeVisible();
    if(selected){
     await page.locator('#rect').click();
     await expect(page.locator('.sel-box')).toBeVisible();
    }
    const overflows=await page.evaluate(findOverflows,SIDEBAR_REGIONS);
    const exceptionLabels=new Set(EXCEPTIONS.map(x=>x.selector));
    const failures=overflows.filter(o=>!exceptionLabels.has(o.label));
    const lines=failures.map(o=>
     `${o.label} "${o.text}" in ${locale} at ${width}px: scrollWidth ${o.scrollWidth} > clientWidth ${o.clientWidth}`);
    const covers=await page.evaluate(findDropdownCovers);
    for(const c of covers)lines.push(`dropdown ${c.label} option "${c.text}" in ${locale} at ${width}px: ${c.problem}`);
    expect(lines,`overflowing controls in ${locale} at ${width}px`).toEqual([]);
    expect(errors).toEqual([]);
   });
  }
 }
}

// Desktop states, in Spanish, at 1280x800 and 1024x768. These are the states the sidebar check above does not reach: the 3D view,
// Stitches, the Export dialog, and the Properties fields. Each state runs the same three checks as the sidebar check, plus the
// covered-text check below.
const DESKTOP_SIZES=[[1280,800],[1024,768]];
const DESKTOP_VIEW_REGIONS='header.top, .floating, .tool-rail, .layout > aside, footer, .view-foot, #previewTiles, #pullLegend, #playbackSummary';
const DESKTOP_SELECTS='.layout > aside select, .footer.hoop-edit select, #exportDialog select';

// Runs in the page: every interactive control and every text node inside the regions gets sample points (its text's rectangles,
// or its box's centre and four inset corners). With pointer-events forced on for every element, elementFromPoint must return the
// element itself or one of its descendants. Anything else at that point is reported as covering it.
function findCovered(regionSelector){
 const out=[];
 const CONTROL='button,select,input,textarea,a[href],label,[role=button],[role=switch],[role=tab],[role=checkbox],[role=img]';
 const describe=el=>el.id?`#${el.id}`:el.tagName.toLowerCase()+(typeof el.className==='string'&&el.className.trim()?'.'+el.className.trim().split(/\s+/).join('.'):'');
 const force=document.createElement('style');
 force.textContent='*,*::before,*::after{pointer-events:auto !important}';
 document.head.append(force);
 try{
  const seen=new Set();
  for(const region of document.querySelectorAll(regionSelector)){
   for(const el of [region,...region.querySelectorAll('*')]){
    if(seen.has(el))continue;
    seen.add(el);
    if(el.closest('.sr-only,[hidden],dialog:not([open])'))continue;
    const cs=getComputedStyle(el);
    if(cs.display==='none'||cs.visibility==='hidden'||cs.clipPath==='inset(50%)')continue;
    const r=el.getBoundingClientRect();
    if(r.width<2||r.height<2)continue;
    const isControl=el.matches(CONTROL);
    const hasText=[...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim());
    if(!isControl&&!hasText)continue;
    const pts=[];
    for(const n of el.childNodes){
     if(n.nodeType!==3||!n.textContent.trim())continue;
     const rg=document.createRange();rg.selectNodeContents(n);
     for(const q of rg.getClientRects()) if(q.width>0&&q.height>0) pts.push([(q.left+q.right)/2,(q.top+q.bottom)/2]);
    }
    if(isControl){
     const x1=r.left+r.width*.25,x2=r.left+r.width*.75,y1=r.top+r.height*.25,y2=r.top+r.height*.75;
     pts.push([(r.left+r.right)/2,(r.top+r.bottom)/2],[x1,y1],[x2,y1],[x1,y2],[x2,y2]);
    }
    for(const [x,y] of pts){
     if(x<0||y<0||x>=innerWidth||y>=innerHeight)continue;
     // A point scrolled out of an ancestor that clips its overflow is out of view there, not covered by what sits over it.
     let clipped=false;
     for(let anc=el.parentElement;anc&&!clipped;anc=anc.parentElement){const acs=getComputedStyle(anc);if(acs.overflowY!=='visible'||acs.overflowX!=='visible'){const b=anc.getBoundingClientRect();if(x<b.left||x>b.right||y<b.top||y>b.bottom)clipped=true;}}
     if(clipped)continue;
     const hit=document.elementFromPoint(x,y);
     if(!hit||el===hit||el.contains(hit)||hit.contains(el))continue;
     if((el.id==='seek'&&hit.closest('.timeline-marker'))||(el.closest('.timeline-marker')&&hit.closest('#seek'))||hit.closest('.save-status')||hit.closest('#tooltip'))continue;
     out.push({label:describe(el),text:el.textContent.trim().replace(/\s+/g,' ').slice(0,60),problem:`covered by ${describe(hit)} at ${Math.round(x)},${Math.round(y)}`});
     break;
    }
   }
  }
 }finally{
  force.remove();
 }
 return out;
}

// Runs in the page: a placeholder must fit inside its field, the same as a select's option text.
function findPlaceholderFits(){
 const out=[];
 const ctx=document.createElement('canvas').getContext('2d');
 for(const input of document.querySelectorAll('.layout > aside input[placeholder], .footer.hoop-edit input[placeholder], #exportDialog input[placeholder]')){
  if(input.closest('.sr-only,[hidden],dialog:not([open])'))continue;
  const r=input.getBoundingClientRect();
  if(r.width===0||r.height===0)continue;
  const cs=getComputedStyle(input);
  ctx.font=`${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const textWidth=ctx.measureText(input.placeholder).width;
  const available=r.width-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight)-parseFloat(cs.borderLeftWidth)-parseFloat(cs.borderRightWidth);
  if(textWidth>available)out.push({label:input.id?`#${input.id}`:'input',text:input.placeholder,problem:`placeholder ${Math.round(textWidth)} px does not fit in ${Math.round(available)} px`});
 }
 return out;
}

// Collects every problem in the current state: overflowing text, select options and placeholders that do not fit, and covered controls.
async function stateProblems(page,state,{regions=DESKTOP_VIEW_REGIONS,selects=DESKTOP_SELECTS}={}){
 const exceptionLabels=new Set(EXCEPTIONS.map(x=>x.selector));
 const lines=[];
 for(const o of await page.evaluate(findOverflows,regions))
  if(!exceptionLabels.has(o.label)) lines.push(`${state}: ${o.label} "${o.text}" scrollWidth ${o.scrollWidth} > clientWidth ${o.clientWidth}`);
 for(const c of await page.evaluate(findDropdownCovers,selects)) lines.push(`${state}: dropdown ${c.label} option "${c.text}": ${c.problem}`);
 for(const p of await page.evaluate(findPlaceholderFits)) lines.push(`${state}: placeholder ${p.label} "${p.text}": ${p.problem}`);
 for(const c of await page.evaluate(findCovered,regions)) lines.push(`${state}: ${c.label} "${c.text}" is ${c.problem}`);
 return lines;
}

async function openDesktop(page,width,height,lang='es'){
 page.on('dialog',d=>d.accept());
 await page.setViewportSize({width,height});
 await page.goto(`/?lang=${lang}`);
 await expect(page.locator('header.top')).toBeVisible();
}

for(const [width,height] of DESKTOP_SIZES){
 test(`es-ES 3D view at ${width}x${height}: labels fit and nothing is covered with the turntable on and off, Tracción on, and after playback`,async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await openDesktop(page,width,height);
  await open3d(page);
  const lines=[];
  await page.locator('#previewTurn').click();
  lines.push(...await stateProblems(page,'3D with the turntable spinning'));
  await page.locator('#previewTurn').click();
  lines.push(...await stateProblems(page,'3D with the turntable stopped'));
  await page.locator('#showPull').click();
  await expect(page.locator('#showPull')).toHaveAttribute('aria-pressed','true');
  lines.push(...await stateProblems(page,'3D with Tracción on'));
  await page.locator('#play').click();
  await page.waitForTimeout(800);
  await page.locator('#play').click();
  lines.push(...await stateProblems(page,'3D after playback'));
  expect(lines,`covered or overflowing text in the 3D view at ${width}x${height}`).toEqual([]);
  expect(errors).toEqual([]);
 });

 test(`es-ES Stitches at ${width}x${height}: labels fit and nothing is covered when paused, while playing, and for the summary`,async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await openDesktop(page,width,height);
  await page.locator('[data-view=stitches]:visible').first().click();
  await expect(page.locator('#play')).toBeVisible();
  const lines=[...await stateProblems(page,'Stitches paused')];
  await page.locator('#play').click();
  await page.waitForTimeout(800);
  lines.push(...await stateProblems(page,'Stitches playing'));
  await page.locator('#play').click();
  lines.push(...await stateProblems(page,'Stitches summary'));
  expect(lines,`covered or overflowing text in Stitches at ${width}x${height}`).toEqual([]);
  expect(errors).toEqual([]);
 });

 test(`es-ES Export dialog at ${width}x${height}: labels fit and nothing is covered for each format and with every option ticked`,async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await openDesktop(page,width,height);
  await page.locator('#export').click();
  await expect(page.locator('#exportDialog')).toBeVisible();
  const lines=[];
  const formats=await page.locator('#format option').evaluateAll(os=>os.map(o=>o.value).filter(v=>v!=='__more_formats__'));
  for(const format of formats){
   await page.locator('#format').selectOption(format);
   lines.push(...await stateProblems(page,`export format ${format}`,{regions:'#exportDialog',selects:'#exportDialog select'}));
   const boxes=page.locator('#exportDialog input[type=checkbox]');
   for(let i=0;i<await boxes.count();i++){
    if(await boxes.nth(i).isVisible()) await boxes.nth(i).check({force:true});
   }
   lines.push(...await stateProblems(page,`export format ${format} with every option ticked`,{regions:'#exportDialog',selects:'#exportDialog select'}));
  }
  expect(lines,`covered or overflowing text in the Export dialog at ${width}x${height}`).toEqual([]);
  expect(errors).toEqual([]);
 });

 for(const selected of [false,true]){
  test(`es-ES Properties choice fields and placeholders at ${width}x${height} ${selected?'with a rectangle selected':'with nothing selected'} fit and are not covered`,async({page})=>{
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await openDesktop(page,width,height);
   if(selected){
    await page.locator('#rect').click();
    await expect(page.locator('.sel-box')).toBeVisible();
   }
   const lines=await stateProblems(page,selected?'Properties with a rectangle':'Properties with nothing selected',{regions:'header.top, .floating, .tool-rail, .layout > aside, footer'});
   expect(lines,`covered or overflowing text in Properties at ${width}x${height}`).toEqual([]);
   expect(errors).toEqual([]);
  });
 }
}
