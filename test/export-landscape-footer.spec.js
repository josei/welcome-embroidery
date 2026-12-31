import {test,expect} from '@playwright/test';

// On a landscape phone the Export footer keeps its note and its button on one row, so the form has the height for its rows.

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

for(const lang of ['es','en']) test(`Export footer shares one row on 844x390 (${lang})`,async({page})=>{
 await page.setViewportSize({width:844,height:390});
 await page.goto(`/?lang=${lang}`);
 await expect(page.locator('.canvas')).toBeVisible();
 await page.locator('#export').click();
 await expect(page.locator('#exportDialog')).toBeVisible();
 const m=await page.evaluate(()=>{
  const d=document.querySelector('#exportDialog');
  const db=d.getBoundingClientRect();
  const body=d.querySelector('.export-body');
  const rows=[...body.querySelectorAll('.form-row')].filter(r=>!r.hidden && r.offsetParent);
  const bb=body.getBoundingClientRect();
  const visibleRows=rows.filter(r=>{const b=r.getBoundingClientRect();return b.top>=bb.top-0.5&&b.bottom<=bb.bottom+0.5;}).length;
  const status=d.querySelector('.export-status').getBoundingClientRect();
  const btn=d.querySelector('#download').getBoundingClientRect();
  const wide=[...d.querySelectorAll('*')].filter(el=>el.getBoundingClientRect().right>db.right+0.5 && getComputedStyle(el).display!=='none').map(el=>el.id||el.className||el.tagName);
  return {visibleRows,sameRow:Math.abs(status.top-btn.top)<btn.height,statusH:status.height,btnH:btn.height,wide,docScrollX:document.documentElement.scrollWidth-innerWidth};
 });
 await page.keyboard.press('Escape');
 expect(m.visibleRows,'four form rows visible without scrolling the form').toBeGreaterThanOrEqual(4);
 expect(m.sameRow,'note and button share one row').toBe(true);
 expect(m.wide,'nothing wider than the dialog').toEqual([]);
 expect(m.docScrollX,'nothing scrolls sideways').toBeLessThanOrEqual(0);
});
