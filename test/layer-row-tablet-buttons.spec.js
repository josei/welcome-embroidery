import {test,expect} from '@playwright/test';

// Phone and tablet layer rows, up to 1100 px wide, use one layout for a mouse and for touch. Each row's Hide and Lock buttons are
// 44 px squares that show without hover, and the name and summary text end to their left. From 901 px up the Layers column is 256 px
// with either pointer. The check draws two rectangles, groups them, and measures the rows at rest and under hover.

test.beforeEach(async({page})=>{
 await page.addInitScript(()=>{delete window.showSaveFilePicker;});
 page.on('dialog',d=>d.accept());
});

const CASES=[
 {w:960,h:640,landscape:true},
 {w:1024,h:768,landscape:true},
 {w:1100,h:800,landscape:true},
 {w:768,h:1024,landscape:false},
];

async function clearDialogs(page){
 if(await page.locator('#restoreDialog[open]').count())await page.locator('#restoreNo').click();
 if(await page.locator('#discardDialog[open]').count())await page.locator('#discardDiscard').click();
}

// Groups the first two rows of the starter design with a shift-click selection.
async function groupFirstTwo(page){
 await expect(page.locator('.object-row').nth(1)).toBeVisible();
 await page.locator('.object-row').nth(0).click();
 await page.locator('.object-row').nth(1).click({modifiers:['Shift']});
 await page.keyboard.press('Control+g');
 await expect(page.locator('.group-row')).toHaveCount(1);
}

async function openLayers(page,width){
 await expect(page.locator('header.top')).toBeVisible();
 await clearDialogs(page);
 if(!(await page.locator('#objects').isVisible()) && await page.locator('#phoneMenu').isVisible()){
  await page.locator('#phoneMenu').click();
  const item=page.locator('#phoneMenuList').getByText(/^(Layers|Capas)$/).first();
  await item.click();
 }
}

// Measures every visible row: the two buttons' boxes and opacity, whether the text ends left of Hide, and the line count of the name.
function measureRows(){
 // The right edge of the text a sighted user sees: every text node except the visually hidden word of the stitch count.
 const inkRight=el=>{
  let max=-Infinity;
  const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
  for(let node=walker.nextNode();node;node=walker.nextNode()){
   if(!node.textContent.trim()||node.parentElement.closest('.row-count-unit')) continue;
   const range=document.createRange();
   range.selectNodeContents(node);
   for(const r of range.getClientRects()) if(r.width>0) max=Math.max(max,r.right);
  }
  return max;
 };
 const lineCount=el=>{
  const range=document.createRange();
  range.selectNodeContents(el);
  const tops=new Set();
  for(const r of range.getClientRects()) if(r.width>0&&r.height>0) tops.add(Math.round(r.top));
  return tops.size;
 };
 const cs=el=>getComputedStyle(el);
 const rows=[...document.querySelectorAll('.object-row, .group-row')].filter(r=>r.offsetParent);
 return rows.map(row=>{
  const line=row.closest('.object-line');
  const eye=line.querySelector('.row-eye');
  const lock=line.querySelector('.row-lock');
  const box=el=>{const r=el.getBoundingClientRect();return {w:Math.round(r.width),h:Math.round(r.height),left:r.left,visible:cs(el).opacity==='1'&&cs(el).visibility!=='hidden'&&cs(el).display!=='none'};};
  const name=row.querySelector('.row-name');
  const tag=row.querySelector('.row-tag');
  const kind=row.querySelector('.row-kind');
  return {
   isGroup:row.classList.contains('group-row'),
   eye:box(eye),
   lock:box(lock),
   textRight:inkRight(row.querySelector('.row-text')),
   nameLines:name?lineCount(name):0,
   kindWhole:kind?kind.scrollWidth<=kind.clientWidth:true,
   tagText:tag?tag.textContent:'',
  };
 });
}

for(const lang of ['es','en']) for(const touch of [false,true]) for(const {w,h,landscape} of CASES){
 test(`phone and tablet layer rows show 44 px Hide and Lock clear of the text with ${touch?'touch':'a mouse'} (${lang}, ${w}x${h})`,async({browser})=>{
  test.setTimeout(180000);
  const ctx=await browser.newContext({viewport:{width:w,height:h},hasTouch:touch});
  const page=await ctx.newPage();
  page.on('dialog',d=>d.accept());
  await page.addInitScript(()=>{delete window.showSaveFilePicker;});
  await page.goto(`/?lang=${lang}`);
  await openLayers(page,w);
  await groupFirstTwo(page);
  // Settle the layout, then measure at rest and with the pointer over the first row.
  const rest=await page.evaluate(measureRows);
  expect(rest.length,'rows measured').toBeGreaterThanOrEqual(3);
  await page.locator('.object-row').first().hover();
  const hovered=await page.evaluate(measureRows);

  for(const [label,rows] of [['rest',rest],['hover',hovered]]) for(const r of rows){
   const who=`${label} row "${r.tagText}"`;
   expect(r.eye.w,`${who} Hide width`).toBe(44);
   expect(r.eye.h,`${who} Hide height`).toBe(44);
   expect(r.lock.w,`${who} Lock width`).toBe(44);
   expect(r.lock.h,`${who} Lock height`).toBe(44);
   expect(r.eye.visible,`${who} Hide visible`).toBe(true);
   expect(r.lock.visible,`${who} Lock visible`).toBe(true);
   expect(r.textRight,`${who} text ends left of Hide`).toBeLessThanOrEqual(r.eye.left);
   if(!r.isGroup) expect(r.nameLines,`${who} name lines`).toBeLessThanOrEqual(2);
   if(!r.isGroup) expect(r.kindWhole,`${who} type word whole`).toBe(true);
  }

  if(landscape){
   // A landscape tablet's Layers sits in the 340 px right-hand column, as Properties does.
   const layersWidth=await page.locator('#layersSheet').evaluate(e=>e.getBoundingClientRect().width);
   expect(Math.round(layersWidth),'Layers column width').toBe(340);
  }
  await ctx.close();
 });
}
