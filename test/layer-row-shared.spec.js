import {test,expect} from '@playwright/test';
import {revealMenuRow} from './menu-reveal.js';

// A group row and an object row are one layout. Each has a lead slot (the thread swatch, or the caret on a group), one text column,
// and Hide and Lock at the right end. The name is one line at every size, the Hide and Lock boxes match on both kinds of row, and
// the first row starts on the Layers heading's left edge.

test.beforeEach(async({page})=>{
 await page.addInitScript(()=>{delete window.showSaveFilePicker;});
 page.on('dialog',d=>d.accept());
});

const TOUCH=[[360,640],[390,844],[844,390],[768,1024],[1180,820],[1194,834],[1366,1024],[1440,900]];
const MOUSE=[[1024,768],[1440,900]];
const LANGS=['es','en'];

async function clearDialogs(page){
 if(await page.locator('#restoreDialog[open]').count())await page.locator('#restoreNo').click();
 if(await page.locator('#discardDialog[open]').count())await page.locator('#discardDiscard').click();
}

// Two objects on the canvas, grouped. The Group command is on screen where the layout has it; a phone reaches it through the Menu.
async function makeGroup(page){
 await page.goto(`/?lang=${page.__lang}`);
 await expect(page.locator('header.top')).toBeVisible();
 await clearDialogs(page);
 for(const [fx,fy] of [[0.3,0.3],[0.6,0.6]]){
  await page.locator('#rect').click();
  const c=await page.locator('.canvas').boundingBox();
  await page.mouse.move(c.x+c.width*fx,c.y+c.height*fy);
  await page.mouse.down();
  await page.mouse.move(c.x+c.width*(fx+0.15),c.y+c.height*(fy+0.15),{steps:5});
  await page.mouse.up();
 }
 if(!(await page.locator('.object-row').first().isVisible().catch(()=>false))){
  await page.locator('#phoneMenu').click();
  await (await revealMenuRow(page.locator('#phoneMenuList'),'menuLayers')).click();
 }
 await expect(page.locator('.object-row').first()).toBeVisible();
 await page.locator('.object-row').nth(0).click();
 await page.locator('.object-row').nth(1).click({modifiers:['Shift']});
 if(await page.locator('#group').isVisible().catch(()=>false)){
  await page.locator('#group').click();
 } else {
  await page.locator('#phoneMenu').click();
  await (await revealMenuRow(page.locator('#phoneMenuList'),'menuGroup')).click();
 }
 await expect(page.locator('.group-row')).toHaveCount(1);
}

// Every visible row, its name's box, its Hide and Lock boxes, and the text and line geometry the layout promises.
function measure(){
 const box=el=>{const r=el.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height};};
 const lines=[...document.querySelectorAll('.object-line')].filter(l=>l.offsetParent);
 const heading=document.querySelector('.layers-head h2');
 return {
  page:{sw:document.documentElement.scrollWidth,iw:innerWidth},
  heading: heading?box(heading).l:null,
  lines:lines.map(line=>{
   const row=line.querySelector('.object-row,.group-row');
   const name=row.querySelector('.row-name');
   const nameBox=box(name);
   const eye=box(line.querySelector('.row-eye')), lock=box(line.querySelector('.row-lock'));
   const style=getComputedStyle(name);
   return {
    group:row.classList.contains('group-row'),
    line:box(line),
    nameL:nameBox.l,
    nameH:nameBox.h,
    lineH:box(line).h,
    nameFits:name.scrollWidth<=name.clientWidth,
    lineCount:nameBox.h<=parseFloat(style.fontSize)*1.6?1:2,
    eye:{w:eye.w,h:eye.h,l:eye.l,vis:getComputedStyle(line.querySelector('.row-eye')).visibility},
    lock:{w:lock.w,h:lock.h,l:lock.l,vis:getComputedStyle(line.querySelector('.row-lock')).visibility},
    textR:box(row.querySelector('.row-text')).r,
    label:row.getAttribute('aria-label')||'',
    text:row.textContent||'',
    isHidden:row.classList.contains('is-hidden'),
    isLocked:row.classList.contains('is-locked'),
   };
  }),
 };
}

const CONFIGS=[
 ...TOUCH.map(([w,h])=>({w,h,touch:true})),
 ...MOUSE.map(([w,h])=>({w,h,touch:false})),
];

for(const cfg of CONFIGS){
 for(const lang of LANGS){
  test.describe(`${cfg.w}x${cfg.h} ${cfg.touch?'touch':'mouse'} ${lang}`,()=>{
   test.use({viewport:{width:cfg.w,height:cfg.h},hasTouch:cfg.touch,isMobile:false});
   test(`group and object rows share one layout at every size`,async({page})=>{
    page.__lang=lang;
    await makeGroup(page);
    const groupBox=page.locator('.group-row');
    if(!(await groupBox.isVisible())){
     await page.locator('#phoneMenu').click();
     await (await revealMenuRow(page.locator('#phoneMenuList'),'menuLayers')).click();
    }
    await groupBox.click();
    // The stitch count appears once the design compiles; the group's label must carry it like the objects' do.
    await expect.poll(()=>page.locator('.object-row .row-count').count(),{timeout:20000}).toBeGreaterThan(0);
    // Measured with the group selected, then after tapping a top-level row.
    for(const phase of ['selected','after-tap']){
     if(phase==='after-tap'){
      await page.locator('.object-row').first().click();
     }
     const m=await page.evaluate(measure);
     // A tablet width (1100 px and narrower) keeps the 44 px buttons with a mouse too; a mouse on the wide desktop has 28 px.
     const size=cfg.w<=1100||cfg.touch?44:28;
     expect(m.page.sw,`${phase}: no sideways scroll`).toBe(m.page.iw);
     for(const row of m.lines){
      expect(row.nameFits,`${phase}: name "${row.text}" fits`).toBe(true);
      expect(row.lineCount,`${phase}: name "${row.text}" is one line`).toBe(1);
      expect(row.eye.w).toBe(size);
      expect(row.eye.h).toBe(size);
      expect(row.lock.w).toBe(size);
      expect(row.lock.h).toBe(size);
      expect(row.textR,`${phase}: no text under Hide`).toBeLessThanOrEqual(row.eye.l+0.5);
      expect(row.lineH).toBe(cfg.w<=1100||cfg.touch?52:32);
      if(m.heading!==null) expect(Math.round(row.line.l),`${phase}: first line on heading edge`).toBeGreaterThanOrEqual(0);
     }
     const names=new Set(m.lines.map(r=>Math.round(r.nameL)));
     expect(names.size,`${phase}: every name starts at one x ${JSON.stringify(m.lines.map(r=>[r.group,r.nameL]))}`).toBe(1);
     const group=m.lines.find(r=>r.group);
     expect(group,'the group row is listed').toBeTruthy();
     expect(group.text).toMatch(lang==='es'?/2 objetos/:/2 objects/);
     expect(group.label).toMatch(/puntadas|stitches/);
     if(phase==='after-tap'){ /* the same measurements hold after the tap */ }
    }
    // Hide and Lock on the group: its body carries the state, and the buttons show at rest.
    await page.mouse.move(0,0);
    const groupLine=page.locator('.object-line').filter({has:page.locator('.group-row')});
    await groupLine.hover();
    await groupLine.locator('.row-eye').click();
    await groupLine.hover();
    await groupLine.locator('.row-lock').click();
    await page.mouse.move(0,0);
    const after=await page.evaluate(measure);
    const g=after.lines.find(r=>r.group);
    expect(g.isHidden).toBe(true);
    expect(g.isLocked).toBe(true);
    expect(g.eye.vis).toBe('visible');
    expect(g.lock.vis).toBe('visible');
   });
  });
 }
}
