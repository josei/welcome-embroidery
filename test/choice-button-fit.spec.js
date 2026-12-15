import {test,expect} from '@playwright/test';
import {revealMenuRow} from './menu-reveal.js';

// The choice buttons in Properties (stitch type, line ends, corners, fill pattern, run style, sew as, and the font button). Each
// shows its short name on one whole-word line inside its own box, beside a chevron. Every option of every choice is chosen for real
// through the choice's hidden select, then the button and the tiles it opens are measured in the page.

const SIZES=[[360,640],[390,844],[844,390],[768,1024],[1024,768],[1440,900]];
const LANGS=['es','en'];

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

async function clearDialogs(page){
 if(await page.locator('#restoreDialog[open]').count())await page.locator('#restoreNo').click();
 if(await page.locator('#discardDialog[open]').count())await page.locator('#discardDiscard').click();
}

// Tablets (768 wide, taller than tall) and the desktop keep Properties open beside the canvas; the other sizes open the sheet.
async function openProperties(page,width,height){
 const sheet=page.locator('#inspector');
 if(width>=1024){if(await sheet.isVisible())return;}
 else if(width>=768&&height>width)return;
 if(await sheet.evaluate(el=>el.classList.contains('sheet-open')))return;
 if(await page.locator('#barProperties').isVisible())await page.locator('#barProperties').click();
 else{await page.locator('#phoneMenu').click();await (await revealMenuRow(page.locator('#phoneMenuList'),'menuProperties')).click();}
 await expect(sheet).toHaveClass(/sheet-open/);
}

// Runs in the page. The choice buttons that are on screen, by id, with the option values of their select.
function visibleChoices(){
 const visible=el=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(el).visibility!=='hidden'&&!el.closest('[hidden]');};
 return [...document.querySelectorAll('#inspector .form-choice-button')].filter(visible).filter(btn=>btn.id.endsWith('Choice')).map(btn=>{
  const select=document.getElementById(btn.id.replace(/Choice$/,''));
  return {id:btn.id,
   options:select?[...select.options].filter(o=>!o.disabled&&o.value!=='').map(o=>o.value):[],
   disabled:btn.disabled};
 });
}

// Runs in the page. Measures a choice button with its name on it. Returns the findings as text, so a failure names the control.
function inspectButton(btnId){
 // The line boxes of a text run: a break inside a word (two non-space characters on different lines) is a problem.
 function wordBreaks(textNode,text){
  const out=[];
  if(!textNode)return out;
  let prevTop=null;
  for(let i=0;i<text.length;i++){
   const r=document.createRange();r.setStart(textNode,i);r.setEnd(textNode,i+1);
   const box=r.getBoundingClientRect();
   if(/\s/.test(text[i])){prevTop=null;continue;}
   const top=Math.round(box.top);
   if(prevTop!==null&&top!==prevTop)out.push(`"${text}" breaks inside a word at "${text.slice(Math.max(0,i-2),i+1)}"`);
   prevTop=top;
  }
  return out;
 }
 const btn=document.getElementById(btnId);
 const name=btn.querySelector('.form-choice-name');
 const shown=[...name.children].find(s=>!s.hasAttribute('aria-hidden'));
 const problems=[];
 const bb=btn.getBoundingClientRect(), cs=getComputedStyle(btn);
 const range=document.createRange();range.selectNodeContents(shown);
 const rects=[...range.getClientRects()].filter(r=>r.width>0);
 const tops=new Set(rects.map(r=>Math.round(r.top)));
 if(tops.size!==1)problems.push(`name "${shown.textContent}" is on ${tops.size} lines`);
 if(rects.some(r=>r.top<bb.top-0.5||r.bottom>bb.bottom+0.5))problems.push(`name "${shown.textContent}" is outside the button's height`);
 const right=Math.max(...rects.map(r=>r.right));
 if(right>bb.right-parseFloat(cs.paddingRight)+0.5)problems.push(`name "${shown.textContent}" runs into the chevron space`);
 if(name.scrollWidth>name.clientWidth+1||btn.scrollWidth>btn.clientWidth+1)problems.push(`"${shown.textContent}" is clipped`);
 if(getComputedStyle(name).overflowWrap==='anywhere'||getComputedStyle(shown).overflowWrap==='anywhere')problems.push('name uses overflow-wrap: anywhere');
 problems.push(...wordBreaks(shown.firstChild,shown.textContent));
 return {text:shown.textContent,problems,
  stacked:(()=>{const row=btn.closest('.form-row');const label=row.querySelector('.form-label');const control=row.querySelector('.form-control');
   const rowBox=row.getBoundingClientRect();
   const share=parseFloat(getComputedStyle(row).getPropertyValue('--label-share'))/100;
   const room=rowBox.width-(share*rowBox.width-4)-8;
   const before=btn.style.width;btn.style.width='max-content';const maxContent=btn.getBoundingClientRect().width;btn.style.width=before;
   const stacked=control.getBoundingClientRect().top>=label.getBoundingClientRect().bottom-1;
   const heading=row.closest('section[data-sec],details[data-sec]')?.querySelector('h3, h4, summary');
   return {stacked,maxContent,room,
    headingLeft:heading?heading.getBoundingClientRect().left:label.getBoundingClientRect().left,
    controlLeft:control.getBoundingClientRect().left,controlRight:control.getBoundingClientRect().right,rowRight:rowBox.right};
  })(),
  bg:cs.backgroundImage};
}

// Runs in the page. The open grid: each tile's name on at most two whole-word lines, the glyph at 22 by 22, and the tile's title.
function inspectTiles(btnId){
 // The line boxes of a text run: a break inside a word (two non-space characters on different lines) is a problem.
 function wordBreaks(textNode,text){
  const out=[];
  if(!textNode)return out;
  let prevTop=null;
  for(let i=0;i<text.length;i++){
   const r=document.createRange();r.setStart(textNode,i);r.setEnd(textNode,i+1);
   const box=r.getBoundingClientRect();
   if(/\s/.test(text[i])){prevTop=null;continue;}
   const top=Math.round(box.top);
   if(prevTop!==null&&top!==prevTop)out.push(`"${text}" breaks inside a word at "${text.slice(Math.max(0,i-2),i+1)}"`);
   prevTop=top;
  }
  return out;
 }
 const pop=document.querySelector(`#${btnId.replace(/Choice$/,'')}`)?.closest('.form-choice')?.querySelector('.form-choice-pop');
 const problems=[];
 const tiles=pop?[...pop.querySelectorAll('.tile')]:[];
 for(const tile of tiles){
  const label=tile.getAttribute('aria-label');
  const span=tile.querySelector('span');
  const range=document.createRange();range.selectNodeContents(span);
  const rects=[...range.getClientRects()].filter(r=>r.width>0);
  const lines=new Set(rects.map(r=>Math.round(r.top)));
  if(lines.size>2)problems.push(`tile "${label}" name is on ${lines.size} lines`);
  problems.push(...wordBreaks(span.firstChild,span.textContent).map(p=>`tile: ${p}`));
  if(getComputedStyle(span).overflowWrap==='anywhere')problems.push(`tile "${label}" uses overflow-wrap: anywhere`);
  if(tile.scrollHeight>tile.clientHeight+1)problems.push(`tile "${label}" overflows its height`);
  const icon=tile.querySelector('svg.icon')?.getBoundingClientRect();
  if(!icon||Math.abs(icon.width-22)>0.5||Math.abs(icon.height-22)>0.5)problems.push(`tile "${label}" glyph is not 22 by 22`);
 }
 return {problems,tiles:tiles.map(tile=>({value:tile.dataset.value,label:tile.getAttribute('aria-label'),checked:tile.getAttribute('aria-checked')==='true'})),
  bg:pop?getComputedStyle(document.getElementById(btnId)).backgroundImage:'none'};
}

const SELECTED_ROW_CHECKS=[];

for(const [width,height] of SIZES)for(const lang of LANGS){
 test(`Choice buttons show every option's whole name beside a chevron at ${width}x${height} ${lang}`,async({page})=>{
  test.setTimeout(420000);
  await page.setViewportSize({width,height});
  await page.goto(lang==='en'?'/':`/?lang=${lang}`);
  await clearDialogs(page);
  await openProperties(page,width,height);
  const failures=[];
  const covered={};
  const offered={};
  const stackedBy={};
  const objects=await page.locator('.object-row').count();
  expect(objects,'the starter design has objects to choose for').toBeGreaterThan(0);
  // Chooses every option of every choice that is on screen. Each choice's options are tried one by one and an option counts as chosen
  // only when the choice keeps it, so an object that refuses a stitch type (a satin needs a path) does not fail the walk.
  const walkChoices=async()=>{
   await page.locator('#inspector details[data-sec]').evaluateAll(els=>els.forEach(d=>{d.open=true;}));
   for(const choice of await page.evaluate(visibleChoices)){
    if(choice.disabled)continue;
    const btn=page.locator(`#${choice.id}`);
    const select=page.locator(`#${choice.id.replace(/Choice$/,'')}`);
    for(const value of choice.options){
     const key=`${choice.id}=${value}`;
     offered[key]=true;
     if(covered[key])continue;
     if(!(await btn.isVisible()))break;
     await select.selectOption(value,{force:true});
     await page.waitForTimeout(150);
     if(await select.inputValue()!==value)continue;
     covered[key]=true;
     await page.mouse.move(0,0);
     const r=await page.evaluate(inspectButton,choice.id);
     for(const p of r.problems)failures.push(`${key}: ${p}`);
     const rest=r.bg;
     if(rest==='none')failures.push(`${key}: the chevron is not drawn at rest`);
     // Hovered: the chevron stays and the button keeps its box.
     await btn.hover();
     const hovered=await page.evaluate(id=>getComputedStyle(document.getElementById(id)).backgroundImage,choice.id);
     if(hovered==='none')failures.push(`${key}: the chevron is not drawn on hover`);
     // Pressed: the chevron stays while the mouse is down, then the release opens the grid.
     await page.mouse.down();
     const pressed=await page.evaluate(id=>getComputedStyle(document.getElementById(id)).backgroundImage,choice.id);
     if(pressed==='none')failures.push(`${key}: the chevron is not drawn when pressed`);
     await page.mouse.up();
     // Open: the chevron turns, and the grid lists every option with its name.
     await expect(btn,`${key}: the button opens`).toHaveAttribute('aria-expanded','true');
     const opened=await page.evaluate(inspectTiles,choice.id);
     for(const p of opened.problems)failures.push(`${key}: ${p}`);
     if(opened.bg===rest)failures.push(`${key}: the open chevron does not differ from the rest chevron`);
     const tile=opened.tiles.find(t=>t.value===value);
     const title=await btn.getAttribute('title');
     if(!tile)failures.push(`${key}: no tile for the chosen option`);
     else if(title!==tile.label)failures.push(`${key}: the button title "${title}" is not the tile's aria-label "${tile.label}"`);
     // Tapping the button again closes its grid. Escape is not used: the editor takes it to clear the selection.
     await btn.click();
     await expect(btn).toHaveAttribute('aria-expanded','false');
     (stackedBy[choice.id]??=[]).push({key,...r.stacked});
    }
   }
  };
  for(let o=0;o<objects;o++){
   await page.locator('.object-row').nth(o).evaluate(el=>el.click());
   // Each stitch type the object can take shows the rows that type brings, so every row is reached on some object.
   const types=await page.evaluate(()=>[...document.querySelectorAll('#type option')].filter(op=>!op.disabled&&op.value).map(op=>op.value));
   await walkChoices();
   for(const type of types){
    const typeSelect=page.locator('#type');
    if(!(await typeSelect.isVisible())||await typeSelect.inputValue()===type)continue;
    await typeSelect.selectOption(type,{force:true});
    await page.waitForTimeout(150);
    if(await typeSelect.inputValue()===type)await walkChoices();
   }
  }
  for(const key of Object.keys(offered))
   if(!covered[key])failures.push(`${key}: no object keeps this option, so it could not be chosen`);
  // The walk must reach every choice row, or the checks above would pass on nothing.
  const rowsReached=new Set(Object.keys(covered).map(k=>k.split('=')[0]));
  for(const id of ['typeChoice','capChoice','joinChoice','runStyleChoice','fillMethodChoice','textStitchChoice'])
   expect(rowsReached.has(id),`${id} was reached by the walk at ${width}x${height} ${lang}`).toBe(true);
  // Every row's options stack the same way, and a row stacks exactly when its widest name is wider than the room beside its label.
  for(const [id,rows] of Object.entries(stackedBy)){
   const flags=new Set(rows.map(r=>r.stacked));
   if(flags.size>1)failures.push(`${id}: the options stack differently (${rows.map(r=>`${r.key}=${r.stacked}`).join(', ')})`);
   for(const r of rows){
    if(r.stacked!==(r.maxContent>r.room))failures.push(`${r.key}: stacks=${r.stacked} but max-content ${Math.round(r.maxContent)}px vs room ${Math.round(r.room)}px`);
    if(r.stacked&&(Math.abs(r.controlLeft-r.headingLeft)>1||Math.abs(r.controlRight-r.rowRight)>1))failures.push(`${r.key}: a stacked button does not run from the heading edge to the form edge`);
   }
  }
  // Which rows stack under their label. Phones, the tablet in portrait and the wide desktop keep every row beside its label; the
  // 1024 by 768 panel gives its label column 55%, which leaves the control too narrow for the longer choice names, so those rows drop
  // under it. The per-row check above still holds each row to its own rule.
  const expectedStacks=width===1024&&height===768?(lang==='es'?['capChoice','fillMethodChoice','joinChoice','runStyleChoice','textStitchChoice','typeChoice']:['fillMethodChoice','joinChoice','runStyleChoice','typeChoice']):[];
  const stacking=Object.keys(stackedBy).filter(id=>stackedBy[id].some(r=>r.stacked)).sort();
  failures.push(...(JSON.stringify(stacking)===JSON.stringify([...expectedStacks].sort())?[]:[`rows that stack are ${JSON.stringify(stacking)}, expected ${JSON.stringify(expectedStacks)}`]));
  expect(failures,`choice button findings at ${width}x${height} ${lang}`).toEqual([]);
 });
}
