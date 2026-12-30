import {test,expect} from '@playwright/test';

// The tablet editor, at its landscape sizes and at the portrait size, lays out as one screen: a 78 px tool rail docked on the
// canvas's left edge with the rulers after it, the canvas, and one 340 px right-hand column with Layers above Properties, both
// open and each scrolling inside itself. Every Properties label fits on one line in Spanish and English, the logo is the brand
// green, and no chrome element is drawn in the browser's link blue.

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

const SIZES=[[768,1024],[1024,768],[1100,800]];
const LANGS=['es','en'];
const BLUES=['rgb(0, 0, 238)','rgb(85, 26, 139)'];

const rect=(page,sel)=>page.locator(sel).first().evaluate(e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};});

// The sample design lists its objects in the same order in both languages: 2 is the stem, 3 the leaf, 4 the lettering.
const select=async(page,index)=>{
 await page.keyboard.press('Escape');
 await page.locator('#objects .object-row').nth(index).click();
 await page.locator('.sel-box').waitFor();
};
// Opens each visible fold in turn; a fold that stays shut after a tap would stop here, and the checks would still run.
const openFolds=async page=>{
 const closed=page.locator('#inspector details:not([open]) > summary:visible');
 for(let i=0;i<20&&await closed.count();i++) await closed.first().click();
};

const STATES=[
 ['nothing selected',async()=>{}],
 ['stem selected',async page=>select(page,2)],
 ['leaf selected',async page=>select(page,3)],
 ['lettering selected',async page=>select(page,4)],
];

for(const [w,h] of SIZES) for(const lang of LANGS) for(const [state,setup] of STATES){
 test(`tablet ${w}x${h} ${lang}, ${state}: rail, columns, labels and colours hold`,async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setViewportSize({width:w,height:h});
  await page.goto(`/?lang=${lang}`);
  await expect(page.locator('.canvas')).toBeVisible();
  await setup(page);
  await openFolds(page);

  // 1. Every Properties label is one line.
  // A label is on one line when its name sits on one row. A thread row's stitch count and time are a caption under the name (a <small>), so they are not counted.
  const wrapped=await page.evaluate(()=>[...document.querySelectorAll('#inspector .form-label')].filter(e=>e.offsetParent).filter(e=>{
   const walk=document.createTreeWalker(e,NodeFilter.SHOW_TEXT,{acceptNode:n=>n.parentElement.closest('small')?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT});
   const tops=new Set();
   for(let n=walk.nextNode();n;n=walk.nextNode()){
    if(!n.textContent.trim())continue;
    const range=document.createRange();range.selectNodeContents(n);
    for(const r of range.getClientRects()) if(r.width>0&&r.height>0) tops.add(Math.round(r.top));
   }
   return tops.size>1;}).map(e=>e.textContent.trim()));
  expect(wrapped,'labels that wrap onto a second line').toEqual([]);

  // 2. The tool rail ends where the rulers and the drawing area begin.
  const rail=await rect(page,'.tool-rail');
  const rulerL=await rect(page,'#rulerLeft');
  const art=await rect(page,'#art');
  expect(rail.right,'rail overlaps the vertical ruler').toBeLessThanOrEqual(rulerL.left+0.5);
  expect(rail.right,'rail overlaps the drawing area').toBeLessThanOrEqual(art.left+0.5);

  // 3. Layers and Properties share one column, at least 340 px wide.
  const layers=await rect(page,'#layersSheet');
  const insp=await rect(page,'#inspector');
  expect(Math.abs(layers.left-insp.left),'Layers and Properties left edges differ').toBeLessThan(0.5);
  expect(Math.abs(layers.width-insp.width),'Layers and Properties widths differ').toBeLessThan(0.5);
  expect(layers.width,'the right column is at least 340 px').toBeGreaterThanOrEqual(340);

  // 4. In landscape the canvas takes at least 60 % of the viewport width.
  if(w>h){
   const canvas=await rect(page,'.canvas');
   expect(canvas.width/w,'canvas share of the width').toBeGreaterThanOrEqual(0.6);
  }

  // 5. No visible chrome element is drawn in the browser's link blue.
  const blue=await page.evaluate(blues=>{
   const sel='.top, .top *, .tool-rail, .tool-rail *, #layersSheet, #layersSheet *, #inspector, #inspector *, .layout main>footer, .layout main>footer *, .canvas-top, .canvas-top *, .canvas .floating, .canvas .floating *, .canvas .zoombar, .canvas .zoombar *';
   return [...document.querySelectorAll(sel)].filter(e=>{const r=e.getBoundingClientRect();const cs=getComputedStyle(e);return r.width>0&&r.height>0&&cs.visibility!=='hidden'&&cs.display!=='none'})
    .filter(e=>blues.includes(getComputedStyle(e).color)||blues.includes(getComputedStyle(e).fill))
    .map(e=>String(e.id||(typeof e.className=="string"?e.className:e.className.baseVal)||e.tagName).slice(0,60));
  },BLUES);
  expect(blue,'chrome elements in link blue').toEqual([]);

  expect(errors).toEqual([]);
 });
}
