import {test,expect} from '@playwright/test';

// The desktop Export dialog's fields stay inside the dialog's content edge, so nothing in it scrolls sideways.

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

for(const lang of ['es','en']) for(const size of [{width:1280,height:800},{width:1440,height:900}]){
 test(`Export dialog fits its edge at ${size.width}x${size.height} (${lang})`,async({page})=>{
  await page.setViewportSize(size);
  await page.goto(`/?lang=${lang}`);
  await expect(page.locator('.canvas')).toBeVisible();
  await page.locator('#export').click();
  await expect(page.locator('#exportDialog')).toBeVisible();
  const m=await page.evaluate(()=>{
   const d=document.querySelector('#exportDialog');
   const db=d.getBoundingClientRect();
   const form=d.querySelector('form');
   const fb=form.getBoundingClientRect();
   const cs=getComputedStyle(form);
   const contentRight=fb.right-parseFloat(cs.paddingRight);
   const wide=[...d.querySelectorAll('*')].filter(el=>el.getBoundingClientRect().right>db.right+0.5 && getComputedStyle(el).display!=='none').map(el=>el.id||el.className||el.tagName);
   const controls=[...d.querySelectorAll('.form-row>.form-control')].map(c=>c.getBoundingClientRect().right);
   return {dialogRight:db.right,contentRight,wide,controlRights:controls};
  });
  await page.keyboard.press('Escape');
  expect(m.wide,'no descendant wider than the dialog').toEqual([]);
  for(const r of m.controlRights) expect(Math.abs(r-m.contentRight),'control column ends at the content edge').toBeLessThanOrEqual(1);
 });
}
