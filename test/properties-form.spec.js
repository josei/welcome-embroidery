import {test,expect} from '@playwright/test';
import {pinnedMachineFixture} from './fixture-archive.js';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {revealMenuRow} from './menu-reveal.js';

// Properties on phones and tablets is one form: every section uses the same row, control height, border and radius,
// the labels and controls share their columns, and object Properties never shows the document sections.

const SIZES=[[360,640],[390,844],[844,390],[768,1024],[1440,900]];
const LANGS=[['es','?lang=es'],['en','']];
const STATES=['nothing','rectangle','ellipse','fill-path','satin-path','ripple-fill','line','lettering','photo','imported','several'];
const DOC_HEADINGS=/Imagen de referencia|Reference image|Documento|Document|Tela|Fabric|Plan de hilos|Thread plan|Ajustes avanzados|Ajustes de puntada|Advanced stitch/i;
const ENGLISH_WORD=/\b(Width|Height|Rotate|Rotation|Fabric|Hoop|Thread|Stitch|Satin|Border|Underlay|Pivot|Spacing|Document|Preset|Custom|Angle|Stagger|Pull|Trim|Inset|Radius|Corner|Opacity|Reference|Summary)\b/;
// Array and lettering sections are not converted to the form column in this slice; their own slices check them.
const OUT_OF_SLICE=/^(secArray|secText)$/;
const TILE_OR_ACTION='.tile, .form-action, [data-close-control], .sec-fold > summary';

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

async function clearDialogs(page){
 if(await page.locator('#restoreDialog[open]').count())await page.locator('#restoreNo').click();
 if(await page.locator('#discardDialog[open]').count())await page.locator('#discardDiscard').click();
}

async function dragOnCanvas(page,from,to){
 const box=await page.locator('#art').boundingBox();
 await page.mouse.move(box.x+box.width*from[0],box.y+box.height*from[1]);
 await page.mouse.down();
 await page.mouse.move(box.x+box.width*to[0],box.y+box.height*to[1],{steps:8});
 await page.mouse.up();
}

async function drawOnCanvas(page,fractions){
 const box=await page.locator('#art').boundingBox();
 for(const [fx,fy] of fractions)await page.mouse.click(box.x+box.width*fx,box.y+box.height*fy);
}

// Builds the state under test on a freshly loaded editor.
async function setUp(page,state){
 page.on('dialog',d=>d.accept());
 if(state==='nothing')return;
 if(state==='rectangle'){await page.locator('#rect').click();return;}
 if(state==='ellipse'){if(await page.locator('#ellipse').isVisible())await page.locator('#ellipse').click();else{await page.keyboard.press('o');await dragOnCanvas(page,[0.3,0.4],[0.7,0.6]);}return;}
 if(state==='line'){await page.locator('#line').click();await drawOnCanvas(page,[[0.3,0.5],[0.7,0.5]]);await page.keyboard.press('Control+a');return;}
 if(state==='fill-path'){await page.locator('#path').click();await drawOnCanvas(page,[[0.3,0.6],[0.5,0.4],[0.7,0.6]]);await page.keyboard.press('Enter');return;}
 if(state==='satin-path'){await page.locator('#path').click();await drawOnCanvas(page,[[0.3,0.6],[0.5,0.4],[0.7,0.6]]);await page.keyboard.press('Enter');await page.locator('#type').evaluate(el=>{el.value='satin';el.dispatchEvent(new Event('change',{bubbles:true}));});return;}
 if(state==='ripple-fill'){await page.locator('#path').click();await drawOnCanvas(page,[[0.3,0.6],[0.5,0.4],[0.7,0.6]]);await page.keyboard.press('Enter');await page.locator('#fillMethod').evaluate(el=>{el.value='ripple';el.dispatchEvent(new Event('change',{bubbles:true}));});return;}
 if(state==='lettering'){await page.locator('#letter').click();await drawOnCanvas(page,[[0.5,0.5]]);return;}
 if(state==='photo'){
  // The phone Menu holds the photo input; on the desktop the rail's photo control does.
  const photoInput=(await page.locator('#menuPhotoFile').count())?page.locator('#menuPhotoFile'):page.locator('#photoFile');
  await photoInput.setInputFiles({name:'thin-band.png',mimeType:'image/png',buffer:readFileSync(path.resolve(process.cwd(),'test/fixtures/thin-band.png'))});
  // The import is read asynchronously and selects the new object; wait until the selection hint hides before the Properties check measures the panel.
  await expect(page.locator('#selHint')).toBeHidden();
  return;
 }
 if(state==='imported'){
  await page.locator('#machineFile').setInputFiles({name:'sample.jef',mimeType:'application/octet-stream',buffer:Buffer.from(pinnedMachineFixture('jef').bytes)});
  // The import is read asynchronously; wait for the object row before the Properties check measures the panel.
  await expect(page.locator('.object-row')).toHaveCount(1);
  return;
 }
 if(state==='several'){await page.locator('#rect').click();if(await page.locator('#ellipse').isVisible())await page.locator('#ellipse').click();else await page.keyboard.press('o');await page.keyboard.press('Control+a');return;}
}

// Opens Properties on a phone the way a user does; a tablet already shows it beside the canvas.
async function openPropertiesOnPhone(page,width,height){
 // Tablets (768 wide, taller than tall) and the desktop keep Properties open beside the canvas; landscape phones still open the sheet.
 if((width>=768&&height>width)||(width>=901&&height>=501))return;
 const sheet=page.locator('#inspector');
 if(await sheet.evaluate(el=>el.classList.contains('sheet-open')))return;
 // With an object selected the Menu has no Properties row; the selection bar's Properties control is the phone's route then.
 if(await page.locator('#barProperties').isVisible())await page.locator('#barProperties').click();
 else{await page.locator('#phoneMenu').click();await (await revealMenuRow(page.locator('#phoneMenuList'),'menuProperties')).click();}
 await expect(sheet).toHaveClass(/sheet-open/);
}

// Everything the form rules check, measured in the page. Each entry is one visible section of Properties.
function measure(TILE_OR_ACTION){
 // A visually hidden control (the sr-only select behind a choice) is not visible, so it is left out.
 const visible=el=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&!el.classList.contains('sr-only')&&getComputedStyle(el).visibility!=='hidden';};
 const inspector=document.querySelector('#inspector');
 const sections=[...inspector.querySelectorAll('section[data-sec], details[data-sec]')].filter(visible);
 const docSection=document.querySelector('#hoopPreset')?.closest('section,details');
 const all=[...sections];
 if(docSection&&visible(docSection)&&!all.includes(docSection))all.push(docSection);
 return all.map(sec=>{
  const heading=sec.querySelector('h3, h4, summary');
  const headingLeft=heading?heading.getBoundingClientRect().left:null;
  const controls=[...sec.querySelectorAll('input:not([type=checkbox]):not([type=range]):not([type=hidden]), select, button')]
    .filter(c=>visible(c)&&!c.matches(TILE_OR_ACTION));
  const heights=[...new Set(controls.map(c=>Math.round(c.getBoundingClientRect().height)))];
  const radii=[...new Set(controls.map(c=>getComputedStyle(c).borderRadius))];
  // A form row with its label above its control has stacked: the select starts at the heading's edge. Inline controls share one edge.
  // A command row has no label: its commands take the whole row, from the heading's edge, so they count as stacked too.
  const stacked=c=>{if(c.closest('.form-commands'))return true;const row=c.closest('.form-row'),label=row?.querySelector('.form-label');return Boolean(label)&&c.getBoundingClientRect().top>=label.getBoundingClientRect().bottom-1;};
  // Only the first control of an action group is compared for column alignment: the rest of the group sits beside it.
  const groupFollower=c=>c.classList.contains('form-action')&&c.previousElementSibling?.classList.contains('form-action');
  const aligned=controls.filter(c=>!groupFollower(c));
  const lefts=[...new Set(aligned.filter(c=>!stacked(c)).map(c=>Math.round(c.getBoundingClientRect().left)))];
  const stackedLefts=[...new Set(aligned.filter(stacked).map(c=>Math.round(c.getBoundingClientRect().left)))];
  // A labelled action's word keeps 8 px clear of the button's right edge.
  const wordInset=[...sec.querySelectorAll('.form-action-labelled')].filter(visible).map(b=>{
   const word=b.querySelector('span');
   return Math.round(b.getBoundingClientRect().right-word.getBoundingClientRect().right);
  });
  // An action group ends inside its row.
  const groupOverrun=[...sec.querySelectorAll('.form-action-group')].filter(visible).map(g=>
   Math.round(g.getBoundingClientRect().right-g.closest('.form-row').getBoundingClientRect().right));
  const strokes=[...sec.querySelectorAll('.form-action svg')].filter(visible).map(svg=>getComputedStyle(svg).stroke);
  const labels=[...sec.querySelectorAll('label')].filter(visible).map(l=>{
   const copy=l.cloneNode(true);copy.querySelectorAll('input,select,button,textarea,.field-range,.clamp-note').forEach(n=>n.remove());
   return {text:copy.textContent.trim(),left:l.getBoundingClientRect().left};
  });
  const overflow=controls.filter(c=>c.scrollWidth>c.clientWidth+1).map(c=>c.id||c.tagName);
  const fieldFonts=[...sec.querySelectorAll('input:not([type=checkbox]):not([type=range]), select')].filter(visible)
    .map(c=>parseFloat(getComputedStyle(c).fontSize));
  const appearance=[...sec.querySelectorAll('select')].filter(visible).map(s=>getComputedStyle(s).appearance);
  const text=sec.innerText;
  const units=['mm','°','%'].map(u=>[u,text.split(u).length-1]).filter(([,n])=>n>1).map(([u])=>u);
  return {
   id:sec.id||sec.className||sec.tagName,
   headingText:heading?heading.textContent.trim():'',
   // The Stitch section is checked for the switches, the ranges and the loose text too.
   borders:[...new Set(controls.map(c=>getComputedStyle(c).borderTopWidth))],
   ranges:[...sec.querySelectorAll('input[type=range]')].filter(visible).length,
   stray:(()=>{
    const walker=document.createTreeWalker(sec,NodeFilter.SHOW_TEXT);
    const found=[];
    for(let node=walker.nextNode();node;node=walker.nextNode()){
     const text=node.textContent.trim();
     if(!text||!visible(node.parentElement))continue;
     if(node.parentElement.closest('label,h4,h3,summary,button,select,option,.form-control'))continue;
     found.push(text.slice(0,40));
    }
    return found;
   })(),
   headingLeft,heights,radii,lefts,stackedLefts,labels,overflow,fieldFonts,appearance,units,wordInset,groupOverrun,strokes,text,
  };
 });
}

for(const [width,height] of SIZES)for(const [lang,query] of LANGS)for(const state of STATES){
 test(`properties form on ${width}x${height} ${lang} with ${state}`,async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setViewportSize({width,height});
  await page.goto(`/${query}`);
  await clearDialogs(page);
  await setUp(page,state);
  await openPropertiesOnPhone(page,width,height);
  const sections=await page.evaluate(measure,TILE_OR_ACTION);
  expect(sections.length,'Properties has visible sections').toBeGreaterThan(0);

  // The desktop panel has 40 px controls; phones and tablets keep the 44 px touch height.
  const controlHeight=width>=901&&height>=501?40:44;
  for(const s of sections.filter(x=>!OUT_OF_SLICE.test(x.id))){
   const where=`${s.id} (${s.headingText})`;
   // 1. One control height, border and radius across the section.
   expect(s.heights.length,`${where}: control heights ${s.heights}`).toBeLessThanOrEqual(1);
   expect(s.radii.length,`${where}: radii ${s.radii}`).toBeLessThanOrEqual(1);
   // 2. Labels start at the heading's edge; controls share one column.
   if(s.headingLeft!==null)for(const l of s.labels)expect(Math.abs(l.left-s.headingLeft),`${where}: label "${l.text}" left`).toBeLessThanOrEqual(1);
   // Inline controls share one column edge; a stacked select (its label above it) starts at the heading's edge instead.
   expect(s.lefts.length===0||Math.max(...s.lefts)-Math.min(...s.lefts)<=1,`${where}: control columns ${s.lefts}`).toBe(true);
   if(s.headingLeft!==null)for(const l of s.stackedLefts)expect(Math.abs(l-s.headingLeft),`${where}: stacked control left`).toBeLessThanOrEqual(1);
   // 3. No label shorter than three letters, except X and Y.
   for(const l of s.labels){
    if(l.text==='')continue;
    if(l.text==='X'||l.text==='Y')continue;
    expect(l.text.replace(/[^\p{L}]/gu,'').length,`${where}: label "${l.text}"`).toBeGreaterThanOrEqual(3);
   }
   // 4. No control's text overflows.
   expect(s.overflow,`${where}: overflowing controls`).toEqual([]);
   // 5. Fields and selects are the label's size (--fs-body, 12 px), the same as every label and command in the form.
   for(const f of s.fieldFonts)expect(f,`${where}: field font size`).toBe(12);
   // 6. Selects use the product's own chevron.
   for(const a of s.appearance)expect(a,`${where}: select appearance`).toBe('none');
   // 7. A unit appears once per section.
   expect(s.units,`${where}: repeated units`).toEqual([]);
   // 7b. A labelled action's word sits 8 px inside its button, and an action group stays inside its row.
   for(const inset of s.wordInset)expect(inset,`${where}: action word inset`).toBeGreaterThanOrEqual(8);
   for(const overrun of s.groupOverrun)expect(overrun,`${where}: action group past its row`).toBeLessThanOrEqual(1);
   // 7d. In Spanish no English word shows in a section: a label, heading or control that stayed in English is a missed translation.
   if(lang==='es')expect(s.text.match(ENGLISH_WORD),`${where}: English text`).toBeNull();
   // 7c. Every action glyph is drawn with a stroke, as the desktop's icons are.
   for(const stroke of s.strokes)expect(stroke,`${where}: action glyph stroke`).not.toBe('none');
   // 8. The Stitch section: switches and choices instead of ranges, one border width, and no loose sentence or caption.
   if(s.id==='secStitch'){
    // The shared phone and tablet form field height.
    expect(s.heights,`${where}: control heights`).toEqual([controlHeight]);
    // The row spacing and pull compensation sliders are drawn on the desktop form only; phones and tablets have none.
    if(controlHeight===40) expect(s.ranges,`${where}: range inputs`).toBeLessThanOrEqual(2);
    else expect(s.ranges,`${where}: range inputs`).toBe(0);
    expect(s.borders.length,`${where}: border widths ${s.borders}`).toBeLessThanOrEqual(1);
    expect(s.stray,`${where}: text outside a label, heading or control`).toEqual([]);
   }
  }

  // 9. With an object selected, no document section shows.
  const hasObject=state!=='nothing';
  if(hasObject){
   const docShown=sections.filter(s=>DOC_HEADINGS.test(s.headingText)).map(s=>s.headingText);
   expect(docShown,'document sections shown with an object selected').toEqual([]);
  }

  expect(errors).toEqual([]);
 });
}

// Quitar clears the start, finish and ripple points. It is a word, so it never shares a glyph with the selection bar's delete.
test('Quitar on a phone is a word with no glyph', async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('/?lang=es');
 await clearDialogs(page);
 await setUp(page,'satin-path');
 const clear=page.locator('#pinClear');
 await expect(clear).toHaveText('Quitar');
 await expect(clear.locator('svg')).toHaveCount(0);
});

// When a sheet opens, the hoop must lie wholly in the canvas area the sheet leaves visible: above the sheet in portrait,
// beside it in landscape. Measured from the page, after the sheet's opening refit has settled.
async function visibleCanvasArea(page){
 return page.evaluate(()=>{
  const r=el=>{const b=el.getBoundingClientRect();return {l:b.left,t:b.top,r:b.right,b:b.bottom};};
  const canvas=r(document.querySelector('.layout main .canvas'));
  const sheet=document.querySelector('.layout>aside.panel.sheet-open');
  if(!sheet)return canvas;
  const s=r(sheet);
  // A side sheet takes the canvas's right part; a bottom sheet its lower part.
  if(s.r-s.l>=(canvas.r-canvas.l)*0.9)return {...canvas,b:Math.min(canvas.b,s.t)};
  return {...canvas,r:Math.min(canvas.r,s.l)};
 });
}

async function expectHoopInVisibleArea(page){
 const area=await visibleCanvasArea(page);
 const hoop=await page.locator('#hoopOuter').boundingBox();
 expect(hoop,'hoop is drawn').not.toBeNull();
 expect(hoop.x,'hoop left edge in the visible canvas').toBeGreaterThanOrEqual(area.l-0.5);
 expect(hoop.y,'hoop top edge in the visible canvas').toBeGreaterThanOrEqual(area.t-0.5);
 expect(hoop.x+hoop.width,'hoop right edge in the visible canvas').toBeLessThanOrEqual(area.r+0.5);
 expect(hoop.y+hoop.height,'hoop bottom edge in the visible canvas').toBeLessThanOrEqual(area.b+0.5);
}

for(const [width,height] of SIZES)for(const state of ['nothing','rectangle']){
 test(`hoop stays in the visible canvas with Properties open on ${width}x${height}, ${state}`,async({page})=>{
  await page.setViewportSize({width,height});
  await page.goto('/');
  await clearDialogs(page);
  await setUp(page,state);
  await openPropertiesOnPhone(page,width,height);
  await page.waitForTimeout(450);
  await expectHoopInVisibleArea(page);
 });
}

test('hoop stays in the visible canvas with Layers open on 844x390',async({page})=>{
 await page.setViewportSize({width:844,height:390});
 await page.goto('/');
 await clearDialogs(page);
 await page.locator('#phoneMenu').click();
 await (await revealMenuRow(page.locator('#phoneMenuList'),'menuLayers')).click();
 await expect(page.locator('#layersSheet')).toHaveClass(/sheet-open/);
 await page.waitForTimeout(450);
 await expectHoopInVisibleArea(page);
});
