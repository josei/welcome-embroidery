import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {revealMenuRow} from './menu-reveal.js';

// Properties on phones and tablets is one form. A form row is either inline (its label in the label column, its control in
// the control column) or stacked: the label above and the select across the form. A row may stack only when its select's
// longest choice does not fit the control column, so no row gets its own layout. Every choice of every select is shown in
// full, every select keeps the product's chevron and fills its control column, and no label takes more than two lines.

const SIZES=[[360,640],[390,844],[844,390],[768,1024]];
const LANGS=['es','en'];
const STATES=['nothing','rectangle','satin-path','line','several','photo'];
// A select lays out a few pixels wider than its text measured on a canvas, so a select within this much of the column may stack.
const SELECT_SLACK=6;

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

async function clearDialogs(page){
 if(await page.locator('#restoreDialog[open]').count())await page.locator('#restoreNo').click();
 if(await page.locator('#discardDialog[open]').count())await page.locator('#discardDiscard').click();
}
async function drawOnCanvas(page,fractions){
 const box=await page.locator('#art').boundingBox();
 for(const [fx,fy] of fractions)await page.mouse.click(box.x+box.width*fx,box.y+box.height*fy);
}
async function setUp(page,state){
 page.on('dialog',d=>d.accept());
 if(state==='nothing')return;
 if(state==='rectangle'){await page.locator('#rect').click();return;}
 if(state==='line'){await page.locator('#line').click();await drawOnCanvas(page,[[0.3,0.5],[0.7,0.5]]);return;}
 if(state==='satin-path'){await page.locator('#path').click();await drawOnCanvas(page,[[0.3,0.6],[0.5,0.4],[0.7,0.6]]);await page.keyboard.press('Enter');return;}
 if(state==='several'){
  await page.locator('#rect').click();
  if(await page.locator('#ellipse').isVisible())await page.locator('#ellipse').click();else await page.keyboard.press('o');
  await page.keyboard.press('Control+a');return;
 }
 if(state==='photo'){
  await page.locator('#menuPhotoFile').setInputFiles({name:'thin-band.png',mimeType:'image/png',buffer:readFileSync(path.resolve(process.cwd(),'test/fixtures/thin-band.png'))});
 }
}
async function openProperties(page,width,height){
 if(width>=768&&height>width)return;
 const sheet=page.locator('#inspector');
 if(await sheet.evaluate(el=>el.classList.contains('sheet-open')))return;
 // With an object selected the Menu has no Properties row; the selection bar's Properties control is the phone's route then.
 if(await page.locator('#barProperties').isVisible())await page.locator('#barProperties').click();
 else{await page.locator('#phoneMenu').click();await (await revealMenuRow(page.locator('#phoneMenuList'),'menuProperties')).click();}
 await expect(sheet).toHaveClass(/sheet-open/);
}

// Runs in the page. One entry per visible section that holds form rows.
function measure(){
 const visible=el=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(el).visibility!=='hidden';};
 const ctx=document.createElement('canvas').getContext('2d');
 const inspector=document.querySelector('#inspector');
 return [...inspector.querySelectorAll('section[data-sec], details[data-sec]')].filter(visible).map(sec=>{
  const heading=sec.querySelector('h3, h4, summary');
  const rows=[...sec.querySelectorAll('.form-row')].filter(visible).map(r=>{
   const labelEl=r.querySelector('.form-label');
   const L=labelEl.getBoundingClientRect(),C=r.querySelector('.form-control').getBoundingClientRect();
   const lineHeight=parseFloat(getComputedStyle(labelEl).fontSize)*1.35;
   const row={id:r.id||r.querySelector('[id]')?.id||'',label:labelEl.textContent.trim(),labelLeft:L.left,labelLines:Math.round(L.height/lineHeight),
    controlLeft:C.left,controlRight:C.right,controlWidth:C.width,stacked:C.top>=L.bottom-1,rowRight:r.getBoundingClientRect().right,select:null,button:!!r.querySelector('.form-button'),
    action:(()=>{const a=r.querySelector('.form-action-slot');return a?a.getBoundingClientRect().width+8:0;})()};
   const s=r.querySelector('.form-control > select:not(.sr-only)');
   if(s){
    const cs=getComputedStyle(s);
    ctx.font=`${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const options=[...s.options].map(o=>({text:o.text,width:Math.ceil(ctx.measureText(o.text).width)}));
    const longest=options.reduce((a,b)=>b.width>a.width?b:a,{text:'',width:0});
    const padding=parseFloat(cs.paddingLeft)+parseFloat(cs.paddingRight);
    row.select={id:s.id,width:s.getBoundingClientRect().width,padding,longest,appearance:cs.appearance,chevron:cs.backgroundImage!=='none'};
   }
   return row;
  });
  return {id:sec.id,heading:heading?heading.textContent.trim():'',headingLeft:heading?heading.getBoundingClientRect().left:null,rows};
 }).filter(s=>s.rows.length);
}

for(const [width,height] of SIZES)for(const lang of LANGS)for(const state of STATES){
 test(`form column fits at ${width}x${height} ${lang} with ${state}`,async({page})=>{
  await page.setViewportSize({width,height});
  await page.goto(`/?lang=${lang}`);
  await clearDialogs(page);
  await setUp(page,state);
  await openProperties(page,width,height);
  if(state==='satin-path')await page.locator('#type').selectOption('satin',{force:true});
  const sections=await page.evaluate(measure);
  expect(sections.length,'Properties shows form rows').toBeGreaterThan(0);
  for(const sec of sections){
   const where=`${sec.id} (${sec.heading})`;
   const inline=sec.rows.filter(r=>!r.stacked&&!r.button),stacked=sec.rows.filter(r=>r.stacked&&!r.button);
   const formRight=Math.max(...sec.rows.map(r=>r.rowRight));
   // The control column of this section: where inline controls start. One edge for all of them.
   const lefts=[...new Set(inline.map(r=>Math.round(r.controlLeft)))];
   expect(lefts.length,`${where}: inline control column edges ${lefts}`).toBeLessThanOrEqual(1);
   const columnWidth=lefts.length?formRight-lefts[0]:null;
   for(const r of sec.rows){
    const name=`${where}: "${r.label}"`;
    // A button row has no label: its label is hidden and the button takes the whole row.
    if(r.button){
     expect(r.controlWidth,`${name}: button takes the whole row`).toBeGreaterThanOrEqual(r.rowRight-sec.headingLeft-1);
     continue;
    }
    // Labels start at the heading's edge and take at most two lines.
    expect(Math.abs(r.labelLeft-sec.headingLeft),`${name} label left`).toBeLessThanOrEqual(1);
    expect(r.labelLines,`${name} label lines`).toBeLessThanOrEqual(2);
    if(r.select){
     // Every choice is shown in full: the longest option fits inside the select's padding, which holds the chevron.
     expect(r.select.width,`${name}: "${r.select.longest.text}" fits`).toBeGreaterThanOrEqual(r.select.longest.width+r.select.padding);
     expect(r.select.appearance,`${name}: product chevron, not the platform's`).toBe('none');
     expect(r.select.chevron,`${name}: chevron drawn`).toBe(true);
     // The select fills its control column: no older width rule shrinks it.
     expect(Math.abs(r.select.width-r.controlWidth),`${name}: select fills its column`).toBeLessThanOrEqual(1);
    }
   }
   for(const r of stacked){
    const name=`${where}: "${r.label}"`;
    // Only a select stacks, and only one whose longest choice would not fit the inline control column.
    expect(r.select,`${name}: only a select row stacks`).not.toBeNull();
    if(columnWidth!==null)expect(r.select.longest.width+r.select.padding,`${name}: stacks only when its longest choice is wider than the column`).toBeGreaterThan(columnWidth-r.action-SELECT_SLACK);
    // A stacked select starts at the heading's edge and ends at the form's edge.
    expect(Math.abs(r.controlLeft-sec.headingLeft),`${name}: stacked select left`).toBeLessThanOrEqual(1);
    expect(Math.abs(r.controlRight-(formRight-r.action)),`${name}: stacked select right`).toBeLessThanOrEqual(1);
   }
  }
 });
}
