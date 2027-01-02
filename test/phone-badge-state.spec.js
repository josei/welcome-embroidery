import {test,expect} from '@playwright/test';
import {revealMenuRow} from './menu-reveal.js';
import {pinnedMachineFixture} from './fixture-archive.js';

// The Menu badge has one state per meaning: a sewing tip is a teal count with no glyph, and a problem is the red warning glyph
// with its count. Moving an object past the hoop turns the tip into the problem before the compile runs, and the compile does not
// change the badge again. Corregir moves the object inside the hoop and keeps the view on the design.

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

// Restores a small square inside the hoop, which the design checks as a sewing tip (a fill too small to sew).
async function openSmallSquare(page, lang){
 const {initialDocument,applyOperations}=await import('../src/engine.js');
 const doc=initialDocument();doc.objects=[];doc.hoop=400;doc.name='Probe';doc.revision=1;
 applyOperations(doc,[{op:'add_shape',id:'s0',kind:'rect',x:0,y:0,width:1.5,height:1.5,thread:'#cc3333',stitch:'fill'}]);
 await page.goto(`/?lang=${lang}`);
 await page.evaluate(d=>localStorage.setItem('welcome.autosave:'+sessionStorage.getItem('welcome.tabId'),JSON.stringify({doc:d,clean:false,savedAt:Date.now()})),doc);
 await page.goto(`/?lang=${lang}`);
 await page.locator('#restoreYes').click();
 await expect(page.locator('.object-row')).toHaveCount(1);
 await expect(page.locator('#phoneMenu .chrome-badge')).toHaveText('1');
}

// Opens Properties from the bar where the phone shows it, or from the Menu otherwise.
async function openProperties(page){
 if(await page.locator('#barProperties').isVisible()) await page.locator('#barProperties').click();
 else{await page.locator('#phoneMenu').click();await (await revealMenuRow(page.locator('#phoneMenuList'),'menuProperties')).click();}
}

// The badge's state as a reader sees it: its class, its glyph and its count.
const badgeState=page=>page.locator('#phoneMenu .chrome-badge').evaluate(b=>({
 cls:b.className,glyph:b.querySelector('use')?.getAttribute('href')??null,text:b.textContent.trim(),
}));

for(const lang of ['es','en']) for(const [w,h] of [[390,844],[844,390]]) test(`${w}x${h} ${lang}: a tip stays teal and a problem is the red warning, before and after the compile`,async({page})=>{
 page.on('dialog',d=>d.accept());
 await page.setViewportSize({width:w,height:h});
 await openSmallSquare(page,lang);
 // At rest inside the hoop: a sewing tip is a teal count with no glyph.
 expect(await badgeState(page)).toEqual({cls:'chrome-badge',glyph:null,text:'1'});
 if(w===390&&lang==='es') await page.locator('#phoneMenu').screenshot({path:'test-results/badge-states/tip-at-rest.png'});

 // Move the square past the hoop through its Properties field, then sample the badge every 20 ms until the compile has settled.
 await openProperties(page);
 await page.locator('#posX').fill('300');
 await page.evaluate(()=>{window.__s=[];window.__t=setInterval(()=>{const b=document.querySelector('#phoneMenu .chrome-badge');
  window.__s.push(b?`${b.className}|${b.querySelector('use')?.getAttribute('href')??''}|${b.textContent.trim()}`:'none');},20);});
 await page.locator('#posX').press('Tab');
 await expect(page.locator('#phoneMenu .chrome-badge')).toHaveClass(/warning/);
 await page.waitForTimeout(1500);
 const samples=await page.evaluate(()=>{clearInterval(window.__t);return window.__s;});
 // Every sample in the move and the compile is the problem state: never a teal count with no glyph.
 expect(new Set(samples.filter(s=>s!=='none')).size,'the badge changes state during the compile').toBe(1);
 expect(samples.find(s=>s!=='none')).toBe('chrome-badge warning|#i-issues|1');

 // At rest after the compile: the same red warning glyph and count.
 expect(await badgeState(page)).toEqual({cls:'chrome-badge warning',glyph:'#i-issues',text:'1'});
 if(w===390&&lang==='es') await page.locator('#phoneMenu').screenshot({path:'test-results/badge-states/problem-after-compile.png'});
});

for(const lang of ['es','en']) for(const [w,h] of [[390,844],[844,390]]) test(`${w}x${h} ${lang}: Corregir clears the problem and the view stays on the design`,async({page})=>{
 page.on('dialog',d=>d.accept());
 await page.setViewportSize({width:w,height:h});
 await openSmallSquare(page,lang);
 await openProperties(page);
 await page.locator('#posX').fill('300');
 await page.locator('#posX').press('Tab');
 await expect(page.locator('#phoneMenu .chrome-badge')).toHaveClass(/warning/);
 await page.locator('#phoneMenu').click();
 await page.locator('#menuIssues').click();
 await page.locator('#issuesSheet .tip-fix').first().click();
 // The square is back inside the hoop: the problem is gone, and the sewing tip it still has is the teal count.
 await expect(page.locator('#phoneMenu .chrome-badge')).not.toHaveClass(/warning/);
 expect(await badgeState(page)).toEqual({cls:'chrome-badge',glyph:null,text:'1'});
 // The view stays at the design's zoom: a drop to the hoop's 13 % zoom would mean the view left the design.
 await expect(page.locator('#zoomPct')).not.toHaveText(/^13\s*%$/);
});

// An imported stitch layer moved past the hoop shows the problem before any compile, and the compile keeps it.
for(const lang of ['es','en']) for(const [w,h] of [[390,844],[844,390]]) test(`${w}x${h} ${lang}: an imported layer past the hoop is the warning before the compile`,async({page})=>{
 page.on('dialog',d=>d.accept());
 await page.setViewportSize({width:w,height:h});
 await page.goto(`/?lang=${lang}`);
 // The import button is not on the phone's bar, so the file goes straight to the import's file input.
 await page.locator('#machineFile').setInputFiles({name:'sample.jef',mimeType:'application/octet-stream',buffer:Buffer.from(pinnedMachineFixture('jef').bytes)});
 await expect(page.locator('.object-row')).toHaveCount(1);
 await expect(page.locator('.object-row').last()).toHaveAttribute('title',/Imported embroidery/);
 // Inside the hoop the layer has no problem, so the badge is absent at rest.
 await expect(page.locator('#phoneMenu .chrome-badge')).toHaveCount(0);
 await openProperties(page);
 // Move it past the hoop, then sample the badge from the moment the move is committed until the compile has settled.
 await page.locator('#posX').fill('300');
 await page.evaluate(()=>{window.__after=[];window.__moved=false;window.__t=setInterval(()=>{
  const b=document.querySelector('#phoneMenu .chrome-badge');
  if(window.__moved)window.__after.push(b?`${b.className}|${b.querySelector('use')?.getAttribute('href')??''}|${b.textContent.trim()}`:'none');},20);});
 await page.locator('#posX').press('Tab');
 await page.evaluate(()=>{window.__moved=true;});
 await expect(page.locator('#phoneMenu .chrome-badge')).toHaveClass(/warning/);
 await page.waitForTimeout(1500);
 const samples=await page.evaluate(()=>{clearInterval(window.__t);return window.__after;});
 // Every sample from the move on is the problem state: no gap with no badge, and never a teal count.
 expect(samples.length).toBeGreaterThan(0);
 expect(new Set(samples)).toEqual(new Set(['chrome-badge warning|#i-issues|1']));
 expect(await badgeState(page)).toEqual({cls:'chrome-badge warning',glyph:'#i-issues',text:'1'});
 if(w===390&&lang==='es') await page.locator('#phoneMenu').screenshot({path:'test-results/badge-states/imported-layer-problem.png'});
});
