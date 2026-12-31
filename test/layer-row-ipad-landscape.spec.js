import {test,expect} from '@playwright/test';

// An iPad in landscape above 1100 px wide (1180, 1194 and 1366 px) with touch takes the touch layer row: 44 px Hide and Lock
// buttons, shown at rest, and the row's text ends left of Hide. A mouse at the same sizes keeps the desktop row, and a desktop
// window at 1440 px keeps its 28 px buttons.

test.beforeEach(async({page})=>{
 await page.addInitScript(()=>{delete window.showSaveFilePicker;});
 page.on('dialog',d=>d.accept());
});

const TOUCH_CASES=[
 {w:1180,h:820},
 {w:1194,h:834},
 {w:1366,h:1024},
];

async function clearDialogs(page){
 if(await page.locator('#restoreDialog[open]').count())await page.locator('#restoreNo').click();
 if(await page.locator('#discardDialog[open]').count())await page.locator('#discardDiscard').click();
}

async function measure(page){
 return page.evaluate(()=>{
  const rows=[...document.querySelectorAll('.object-row, .group-row')].filter(r=>r.offsetParent);
  return rows.map(row=>{
   const line=row.closest('.object-line');
   const eye=line.querySelector('.row-eye').getBoundingClientRect();
   const lock=line.querySelector('.row-lock').getBoundingClientRect();
   const text=row.querySelector('.row-text').getBoundingClientRect();
   const eyeStyle=getComputedStyle(line.querySelector('.row-eye'));
   return {
    tag:row.textContent.trim().slice(0,40),
    eye:{w:Math.round(eye.width),h:Math.round(eye.height),left:eye.left,visible:eyeStyle.opacity==='1'},
    lock:{w:Math.round(lock.width),h:Math.round(lock.height)},
    textRight:text.right,
   };
  });
 });
}

for(const lang of ['es','en']) for(const {w,h} of TOUCH_CASES){
 test(`iPad landscape layer rows use 44 px Hide and Lock clear of the text (${lang}, ${w}x${h}, touch)`,async({browser})=>{
  test.setTimeout(180000);
  const ctx=await browser.newContext({viewport:{width:w,height:h},hasTouch:true});
  const page=await ctx.newPage();
  await page.goto(`/?lang=${lang}`);
  await expect(page.locator('header.top')).toBeVisible();
  await clearDialogs(page);
  await expect(page.locator('.object-row').nth(1)).toBeVisible();
  await page.locator('.object-row').nth(0).click();
  await page.locator('.object-row').nth(1).click({modifiers:['Shift']});
  await page.keyboard.press('Control+g');
  await expect(page.locator('.group-row')).toHaveCount(1);

  const rows=await measure(page);
  expect(rows.length,'rows measured').toBeGreaterThanOrEqual(3);
  for(const r of rows){
   const who=`row "${r.tag}"`;
   expect(r.eye.w,`${who} Hide width`).toBe(44);
   expect(r.eye.h,`${who} Hide height`).toBe(44);
   expect(r.lock.w,`${who} Lock width`).toBe(44);
   expect(r.lock.h,`${who} Lock height`).toBe(44);
   expect(r.eye.visible,`${who} Hide visible at rest`).toBe(true);
   expect(r.textRight,`${who} text ends left of Hide`).toBeLessThanOrEqual(r.eye.left);
  }
  const columns=await page.locator('.layout').evaluate(e=>parseFloat(getComputedStyle(e).gridTemplateColumns.split(' ')[0]));
  expect(Math.round(columns),'Layers column width').toBe(256);
  await ctx.close();
 });
}

test('a mouse on a 1440 px desktop keeps 28 px row buttons',async({browser})=>{
 test.setTimeout(180000);
 const ctx=await browser.newContext({viewport:{width:1440,height:900},hasTouch:false});
 const page=await ctx.newPage();
 await page.goto('/?lang=en');
 await expect(page.locator('header.top')).toBeVisible();
 await clearDialogs(page);
 await expect(page.locator('.object-row').nth(1)).toBeVisible();
 await page.locator('.object-row').first().hover();
 const box=await page.locator('.object-line').first().locator('.row-eye').boundingBox();
 expect(Math.round(box.width)).toBe(28);
 expect(Math.round(box.height)).toBe(28);
 await ctx.close();
});
