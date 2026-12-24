import {test,expect} from '@playwright/test';

// A design past the hoop shows its problem once on a phone: the Menu badge counts it, and no second mark sits by the stitch count.
// The Avisos sheet offers the same Fix tip and Ignore actions as the tablet's tip card.

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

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

for(const lang of ['es','en']) for(const [w,h] of [[360,640],[390,844]]) test(`${w}x${h} ${lang}: a design past the hoop shows one indicator, and Avisos offers Fix tip and Ignore`,async({page})=>{
 page.on('dialog',d=>d.accept());
 await page.setViewportSize({width:w,height:h});
 await openSquareOutsideHoop(page,lang);
 const badge=page.locator('#phoneMenu .chrome-badge');
 await expect(badge).toHaveText('1');
 await expect(badge.locator('svg use')).toHaveAttribute('href','#i-issues');
 // The only indicator: no error mark by the count, and no separate issues button.
 await expect(page.locator('#count svg use[href="#i-error"]')).toHaveCount(0);
 await expect(page.locator('#issuesBtn')).toHaveCount(0);

 await page.locator('#phoneMenu').click();
 await page.locator('#menuIssues').click();
 const sheet=page.locator('#issuesSheet[open]');
 await expect(sheet).toHaveCount(1);
 const fix=lang==='es'?'Corregir':'Fix tip', ignore=lang==='es'?'Ignorar':'Ignore';
 await expect(sheet.locator('.tip-fix')).toHaveText(fix);
 await expect(sheet.locator('.tip-ignore')).toHaveText(ignore);
 await expect(sheet.locator('.tip-fix')).toBeVisible();
 await expect(sheet.locator('.tip-ignore')).toBeVisible();

 // Fix tip moves the object inside the hoop, which clears the problem and its badge.
 await sheet.locator('.tip-fix').click();
 await expect(page.locator('#phoneMenu .chrome-badge')).toHaveCount(0);
});

test('390x844 en: Ignore clears a past-the-hoop problem from the Menu badge and the Avisos list', async({page})=>{
 page.on('dialog',d=>d.accept());
 await page.setViewportSize({width:390,height:844});
 await openSquareOutsideHoop(page,'en');
 await page.locator('#phoneMenu').click();
 await page.locator('#menuIssues').click();
 const sheet=page.locator('#issuesSheet[open]');
 await sheet.locator('.tip-ignore').click();
 await expect(page.locator('#phoneMenu .chrome-badge')).toHaveCount(0);
 await expect(sheet.locator('.tip-ignore')).toHaveCount(0);
});
