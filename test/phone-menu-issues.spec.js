import {test,expect} from '@playwright/test';

// On a phone the Menu's first row, Avisos, opens the issues sheet, which lists each sewing tip and issue as text. The count is a
// badge on the Menu button, and the Avisos row is the only route to the tips on these screens.

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

// Restores a design with one square placed past the 400 mm hoop, from the autosave the editor offers back.
async function openSquareOutsideHoop(page, lang){
 const {initialDocument,applyOperations}=await import('../src/engine.js');
 const doc=initialDocument();doc.objects=[];doc.hoop=400;doc.name='Probe';doc.revision=1;
 applyOperations(doc,[{op:'add_shape',id:'s0',kind:'rect',x:300,y:0,width:20,height:15.1,thread:'#cc3333',stitch:'fill'}]);
 await page.goto(`/?lang=${lang}`);
 await page.evaluate(d=>localStorage.setItem('welcome.autosave:'+sessionStorage.getItem('welcome.tabId'),JSON.stringify({doc:d,clean:false,savedAt:Date.now()})),doc);
 await page.goto(`/?lang=${lang}`);
 await page.locator('#restoreYes').click();
 await expect(page.locator('.object-row')).toHaveCount(1);
}

test('390x844 es: the Menu Avisos row is first and opens the issues sheet with its warning text', async({page})=>{
 page.on('dialog',d=>d.accept());
 await page.setViewportSize({width:390,height:844});
 await openSquareOutsideHoop(page,'es');
 await page.locator('#phoneMenu').click();
 await expect(page.locator('#phoneMenuList #menuIssues')).toBeVisible();
 await expect(page.locator('#phoneMenuList [role="menuitem"]').first()).toHaveAttribute('id','menuIssues');
 await page.locator('#menuIssues').click();
 await expect(page.locator('#issuesSheet[open]')).toHaveCount(1);
 await expect(page.locator('#issuesSheet')).toContainText('Rectángulo sobrepasa el bastidor en 120,2 mm. Muévelo o elige un bastidor más grande.');
 await expect(page.locator('#inspector')).not.toHaveClass(/sheet-open/);
});

for (const [w,h] of [[390,844],[360,640]]) {
 test(`${w}x${h} es: the Menu badge counts the issue, and opening the sheet closes with the shared close button`, async({page})=>{
  page.on('dialog',d=>d.accept());
  await page.setViewportSize({width:w,height:h});
  await openSquareOutsideHoop(page,'es');
  await expect(page.locator('#phoneMenu .chrome-badge')).toHaveText('!1');
  await expect(page.locator('#issuesBtn')).toHaveCount(0);
  await page.locator('#phoneMenu').click();
  await page.locator('#menuIssues').click();
  await expect(page.locator('#issuesSheet[open]')).toHaveCount(1);
  await expect(page.locator('#issuesSheet')).toContainText('Rectángulo sobrepasa el bastidor en 120,2 mm. Muévelo o elige un bastidor más grande.');
  await expect(page.locator('#messagesDialog[open]')).toHaveCount(0);
  await page.locator('#issuesSheet .dialog-head button').click();
  await expect(page.locator('#issuesSheet[open]')).toHaveCount(0);
 });
}
