import {revealMenuRow} from './menu-reveal.js';
import {test,expect} from '@playwright/test';

// On tablets the status line shows the issues button as the Issues icon and count. On a phone and a portrait tablet the count is a
// badge on the Menu button instead, and the issues sheet is the Menu's Avisos row. The messages button is the word, in the
// top bar's button style, at the same place in every view. The issues button keeps its full text as its accessible name and
// tooltip.

const words=s=>s.trim().split(/\s+/).filter(Boolean).length;

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

// Moves an object outside the hoop, which the editor reports as an issue.
async function moveOutOfHoop(page){
 await page.locator('button[data-view="stitches"]').click();
 await page.locator('.object-row').first().click();
 await page.locator('#posX').fill('300');
 await page.locator('#posX').press('Tab');
 await expect(page.locator('#count')).toHaveClass(/error/);
}

// Switches view from the view switch, or from the Menu where the switch is not shown (a landscape phone).
async function openView(page,view){
 const sw=page.locator(`.canvas-views button[data-view="${view}"]`);
 if(await sw.isVisible()) await sw.click();
 else{await page.locator('#phoneMenu').click();await (await revealMenuRow(page.locator('#phoneMenuList'),`menuView-${view}`)).click();}
}

// A 390-wide phone has no status row, so the messages button is not on the screen; Messages is a Menu row there.
test('390x844 en: the messages button is not on a phone screen; the Menu holds it', async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('/?lang=en');
 await expect(page.locator('.canvas')).toBeVisible();
 await expect(page.locator('#messagesBtn')).toHaveCount(0);
 await page.locator('#phoneMenu').click();
 await expect(await revealMenuRow(page.locator('#phoneMenuList'),'menuMessages')).toHaveCount(1);
});

for(const lang of ['en','es']) test(`768x1024 ${lang}: the Menu badge shows the count, with the full text as the Menu's name`,async({page})=>{
 page.on('dialog',d=>d.accept());
 await page.setViewportSize({width:768,height:1024});
 await page.goto(`/?lang=${lang}`);
 await expect(page.locator('.canvas')).toBeVisible();
 await moveOutOfHoop(page);
 await expect(page.locator('#issuesBtn')).toHaveCount(0);
 const badge=page.locator('#phoneMenu .chrome-badge');
 await expect(badge).toBeVisible();
 const text=(await badge.textContent()).trim();
 expect(text,'badge text is a count').toMatch(/^\d+$/);
 await expect(badge.locator('svg use'),'the warning glyph sits beside the count').toHaveAttribute('href','#i-issues');
 expect(words(text),'badge text is at most two words').toBeLessThanOrEqual(2);
 const label=await page.locator('#phoneMenu').getAttribute('aria-label');
 expect(label,'the accessible name does not start with a text glyph').not.toMatch(/^⚠/);
 expect(label).toMatch(lang==='es'?/aviso|consejo/:/issue|tip/);
 expect(await page.locator('#phoneMenu').getAttribute('title')).toContain(label);
});

test('1280x800 en: the issues button and messages button keep their words', async({page})=>{
 page.on('dialog',d=>d.accept());
 await page.setViewportSize({width:1280,height:800});
 await page.goto('/?lang=en');
 await expect(page.locator('.canvas')).toBeVisible();
 await moveOutOfHoop(page);
 await expect(page.locator('#issuesBtn')).toContainText('issue');
 // Messages is an icon in the desktop top bar: its name is the label, and the icon has no words.
 await expect(page.locator('#messagesBtn')).toHaveAttribute('aria-label','Messages');
 await expect(page.locator('#messagesBtn')).toHaveText('');
});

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

// One object past the hoop is both an issue and a sewing tip. The Menu badge counts that object once, and the Avisos row opens
// the issues sheet on a phone and a portrait tablet.
for(const [w,h] of [[390,844],[768,1024]]) test(`${w}x${h} es: one object past the hoop gives a badge total of 1 and the Avisos row opens the sheet`,async({page})=>{
 page.on('dialog',d=>d.accept());
 await page.setViewportSize({width:w,height:h});
 await openSquareOutsideHoop(page,'es');
 await expect(page.locator('#phoneMenu .chrome-badge')).toHaveText('1');
 await page.locator('#phoneMenu').click();
 await page.locator('#menuIssues').click();
 await expect(page.locator('#issuesSheet[open]')).toHaveCount(1);
 await page.keyboard.press('Escape');
});
