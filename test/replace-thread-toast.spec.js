import {test,expect} from '@playwright/test';

// The toast after a thread is replaced names the thread, not its hex code, and agrees with the count: one object gets
// its own singular wording in Spanish, two or more the plural.
async function clearDialogs(page){
 if(await page.locator('#restoreDialog[open]').count())await page.locator('#restoreNo').click();
 if(await page.locator('#discardDialog[open]').count())await page.locator('#discardDiscard').click();
}

async function replaceFromPlan(page,rects){
 await page.locator('#rect').click();
 for(let i=1;i<rects;i++)await page.locator('#rect').click();
 // The thread plan is a document section: the objects are deselected before it is opened.
 await page.keyboard.press('Escape');
 await page.locator('#secPlan summary').click();
 await page.locator('.plan-thread-btn').first().click();
 await page.locator('#threadPop .thread-grid').first().locator('button').nth(2).click();
}

const CASES=[
 {lang:'en',rects:1,text:'Replaced Forest in 1 object.'},
 {lang:'en',rects:2,text:'Replaced Forest in 2 objects.'},
 {lang:'es',rects:1,text:'Se reemplazó Bosque en 1 objeto.'},
 {lang:'es',rects:2,text:'Se reemplazó Bosque en 2 objetos.'},
];

for(const {lang,rects,text} of CASES){
 test(`replacing a thread in ${rects} object${rects===1?'':'s'} says "${text}" in ${lang}`,async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.goto(`/?lang=${lang}`);await clearDialogs(page);await page.locator('#new').click();await clearDialogs(page);
  await replaceFromPlan(page,rects);
  const toast=page.locator('#toast');
  await expect(toast).toHaveText(text);
  await expect(toast).not.toContainText(/#[0-9a-f]{6}/i);
  expect(errors).toEqual([]);
 });
}
