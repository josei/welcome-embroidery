import {test,expect} from '@playwright/test';
import {revealMenuRow} from './menu-reveal.js';

// Every enabled chrome button must show its hover and its pressed state as a change to its own fill, border or text
// colour, read from computed styles. Pseudo-elements such as the tooltip are not part of the element's computed style,
// so a tooltip cannot satisfy the check. Checked at a phone and a desktop size, in Spanish, on the editor, the 3D view
// and Stitches, since the 3D camera presets, Tracción and Stitches' controls only exist in those views.
const SIZES=[[390,844],[1440,900]];
const PROPS=['background-color','border-top-color','color'];
// A state counts as visible when the colour channels of one of these properties move by at least this much in total (0-765).
const MIN_CHANGE=30;
const channels=c=>(c.match(/[\d.]+/g)||[]).slice(0,3).map(Number);
const moved=(a,b)=>PROPS.some(p=>{const x=channels(a[p]),y=channels(b[p]);return x.reduce((t,v,i)=>t+Math.abs(v-(y[i]??0)),0)>=MIN_CHANGE;});
const VIEWS=['design','preview','stitches'];
test.setTimeout(180000);

async function openView(page,view){
 if(view==='design') return;
 if(await page.locator('#phoneMenu').isVisible()){
  await page.locator('#phoneMenu').click();
  await (await revealMenuRow(page.locator('#phoneMenuList'),`menuView-${view}`)).click();
 }else await page.locator(`[data-view=${view}]`).click();
 await page.waitForTimeout(300);
}

for(const [w,h] of SIZES) for(const view of VIEWS) test(`every enabled chrome button changes visibly on hover and press at ${w}x${h} (es, ${view})`,async({page})=>{
 page.on('dialog',d=>d.accept());
 await page.setViewportSize({width:w,height:h});
 await page.goto('/?lang=es');
 if(await page.locator('#restoreDialog[open]').count())await page.locator('#restoreNo').click();
 await page.waitForLoadState('networkidle');
 await openView(page,view);

 // The page re-renders after clicks, so the buttons are listed again before each one is probed.
 const probeList=()=>page.evaluate(()=>{
  document.querySelectorAll('[data-probe]').forEach(b=>b.removeAttribute('data-probe'));
  const list=[...document.querySelectorAll('button')].filter(b=>{
   const r=b.getBoundingClientRect();
   return r.width>0&&r.height>0&&!b.disabled&&getComputedStyle(b).visibility!=='hidden'&&!b.closest('dialog:not([open])')&&!b.closest('[hidden]');
  });
  list.forEach((b,i)=>b.setAttribute('data-probe',String(i)));
  return list.map(b=>b.id||b.getAttribute('aria-label')||b.textContent.trim().slice(0,30)||b.className);
 });
 const count=(await probeList()).length;
 expect(count).toBeGreaterThan(0);

 const style=loc=>loc.evaluate((el,props)=>{
  const s=getComputedStyle(el);
  return Object.fromEntries(props.map(p=>[p,s.getPropertyValue(p)]));
 },PROPS);
 const problems=[];
 for(let i=0;i<count;i++){
  const names=await probeList();
  const label=names[i];
  const loc=page.locator(`[data-probe="${i}"]`);
  if(!label||!(await loc.isVisible().catch(()=>false))) continue;
  await page.mouse.move(0,0);
  await page.keyboard.press('Escape');
  await loc.scrollIntoViewIfNeeded();
  const rest=await style(loc);
  await loc.hover({force:true});
  await page.waitForTimeout(250);
  const hovered=await style(loc);
  await page.mouse.down();
  await page.waitForTimeout(250);
  const pressed=await style(loc);
  await page.mouse.up();
  await page.mouse.move(0,0);
  await page.keyboard.press('Escape');
  const differs=moved;
  if(!differs(rest,hovered)) problems.push(`${label}: hover is not visible`);
  if(!differs(rest,pressed)) problems.push(`${label}: pressed is not visible`);
 }
 expect(problems,`chrome buttons without a visible hover or press (${view})`).toEqual([]);
});
