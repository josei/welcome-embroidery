import {test,expect} from '@playwright/test';
import {pinnedMachineFixture} from './fixture-archive.js';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {revealMenuRow} from './menu-reveal.js';

// Nothing scrolls sideways and nothing runs past its panel. Every check runs on the whole editor, not on the folds one change
// touched: each state is built, Properties and Layers are opened, every fold is opened, and the page is measured. A new control
// anywhere that overflows the screen or its sheet fails here.
const SIZES=[[360,640],[390,844],[844,390],[768,1024]];
const LANGS=[['es','?lang=es'],['en','']];
const STATES=['nothing','rectangle','ellipse','fill-path','satin-path','ripple-fill','line','lettering','photo','imported','several'];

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
  const photoInput=(await page.locator('#menuPhotoFile').count())?page.locator('#menuPhotoFile'):page.locator('#photoFile');
  await photoInput.setInputFiles({name:'thin-band.png',mimeType:'image/png',buffer:readFileSync(path.resolve(process.cwd(),'test/fixtures/thin-band.png'))});
  await expect(page.locator('#selHint')).toBeHidden();
  return;
 }
 if(state==='imported'){
  await page.locator('#machineFile').setInputFiles({name:'sample.jef',mimeType:'application/octet-stream',buffer:Buffer.from(pinnedMachineFixture('jef').bytes)});
  await expect(page.locator('.object-row')).toHaveCount(1);
  return;
 }
 if(state==='several'){await page.locator('#rect').click();if(await page.locator('#ellipse').isVisible())await page.locator('#ellipse').click();else await page.keyboard.press('o');await page.keyboard.press('Control+a');return;}
}

// Opens Properties the way a user does: a tablet and the desktop already show it beside the canvas.
async function openProperties(page,width,height){
 if((width>=768&&height>width)||(width>=901&&height>=501))return;
 const sheet=page.locator('#inspector');
 if(await sheet.evaluate(el=>el.classList.contains('sheet-open')))return;
 if(await page.locator('#barProperties').isVisible())await page.locator('#barProperties').click();
 else{await page.locator('#phoneMenu').click();await (await revealMenuRow(page.locator('#phoneMenuList'),'menuProperties')).click();}
 await expect(sheet).toHaveClass(/sheet-open/);
}

// The findings for the page as it stands: the page, every scroll container, and every visible element against the panel it sits in.
// It returns text, so a failure names the element and the number.
function audit(){
 const describe=el=>el.id?`#${el.id}`:(el.getAttribute('aria-label')||el.className&&String(el.className).split(' ')[0]||el.tagName);
 const visible=el=>{
  const r=el.getBoundingClientRect(),cs=getComputedStyle(el);
  return r.width>0&&r.height>0&&cs.visibility!=='hidden'&&cs.display!=='none'&&!el.closest('[hidden]')&&!el.classList.contains('sr-only');
 };
 const findings=[];
 const docWidth=document.documentElement.scrollWidth;
 if(docWidth>window.innerWidth+1)findings.push(`the page scrolls sideways (${docWidth} > ${window.innerWidth})`);
 const panels=[...document.querySelectorAll('#inspector, #layersSheet, #fontPanel, [role=listbox], [role=menu], .form-choice-pop, .font-show-pop, [role=dialog]:not(dialog), .sheet, [role=dialog][open], .bar, [class*="-bar"], [class*="bar-"], [id$="Bar"]')].filter(visible);
 for(const panel of new Set(panels)){
  if(panel.scrollWidth>panel.clientWidth+1)findings.push(`${describe(panel)} scrolls sideways (${panel.scrollWidth} > ${panel.clientWidth})`);
  const edge=panel.getBoundingClientRect().right;
  for(const el of panel.querySelectorAll('*')){
   if(!visible(el))continue;
   const r=el.getBoundingClientRect();
   if(r.right>edge+1)findings.push(`${describe(el)} ends ${Math.round(r.right-edge)}px past the right edge of ${describe(panel)}`);
  }
 }
 // Every element that scrolls on its own axis is checked too, so an overflow hidden by a clip still shows.
 for(const el of document.querySelectorAll('*')){
  if(!visible(el))continue;
  const ox=getComputedStyle(el).overflowX;
  if(['auto','scroll'].includes(ox)&&el.scrollWidth>el.clientWidth+1)findings.push(`${describe(el)} scrolls sideways (${el.scrollWidth} > ${el.clientWidth})`);
 }
 return findings;
}

for(const [width,height] of SIZES)for(const [lang,query] of LANGS)for(const state of STATES){
 test(`nothing scrolls sideways at ${width}x${height} ${lang} with ${state}`,async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setViewportSize({width,height});
  await page.goto(`/${query}`);
  await clearDialogs(page);
  await setUp(page,state);
  await openProperties(page,width,height);
  // Every fold open, so the rows of each section are on the page.
  await page.locator('#inspector details').evaluateAll(els=>els.forEach(el=>{el.open=true;}));
  const findings=await page.evaluate(audit);
  expect(findings,'sideways scroll findings').toEqual([]);
  // Every picker and popover opens too, and is measured the same way. Each one is opened, measured, then closed.
  // The thread popover opens from a thread button in Properties, when the selection has one.
  const threadButtons=page.locator('#inspector .thread-btn');
  if(await threadButtons.count()&&await threadButtons.first().isVisible()){
   await threadButtons.first().click();
   await expect(page.locator('#threadPop')).toBeVisible();
   expect(await page.evaluate(audit),'thread popover sideways scroll findings').toEqual([]);
   await page.keyboard.press('Escape');
   await expect(page.locator('#threadPop')).toBeHidden();
  }
  // Each choice control in Properties opens its own listbox; every one that is shown is opened, measured and closed.
  const choices=page.locator('#inspector .form-choice-button');
  const choiceCount=await choices.count();
  for(let i=0;i<choiceCount;i++){
   const choice=choices.nth(i);
   if(!(await choice.isVisible()))continue;
   await choice.click();
   await expect(choice).toHaveAttribute('aria-expanded','true');
   expect(await page.evaluate(audit),`choice ${i} popover sideways scroll findings`).toEqual([]);
   await page.keyboard.press('Escape');
   await expect(choice).toHaveAttribute('aria-expanded','false');
  }
  // The font picker opens when a lettering object shows its button.
  if(await page.locator('#fontButton').isVisible()){
   await page.locator('#fontButton').click();
   await expect(page.locator('#fontPanel')).toBeVisible();
   expect(await page.evaluate(audit),'font picker sideways scroll findings').toEqual([]);
   // The Show listbox is a popover of the picker, so it is opened and measured too.
   await page.locator('#fontFilterChoice').click();
   await expect(page.locator('.font-show-pop')).toBeVisible();
   expect(await page.evaluate(audit),'font Show listbox sideways scroll findings').toEqual([]);
   await page.locator('#fontFilterChoice').click();
   await page.keyboard.press('Escape');
  }
  // The phone Menu is a dropdown too, so it is opened and measured last: opening it closes Properties.
  if(await page.locator('#phoneMenu').isVisible()){
   await page.locator('#phoneMenu').click();
   await expect(page.locator('#phoneMenuList')).toBeVisible();
   expect(await page.evaluate(audit),'phone Menu sideways scroll findings').toEqual([]);
   await page.keyboard.press('Escape');
  }
  expect(errors).toEqual([]);
 });
}
