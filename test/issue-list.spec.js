import {test,expect} from '@playwright/test';
import {openPanel,closePanel} from '../scripts/walk-helpers.mjs';

// The issues list is one component on every surface that shows issues: the phone's Avisos dialog and the tablet and desktop
// card. Its buttons are the form's height and text size, a pair fills its row in equal halves, and the dialog is Export's width.
// A design past the hoop and a duplicate object give one problem and one tip, so the list has both kinds of row.

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

const SIZES=[[360,640],[390,844],[844,390],[768,1024],[1440,900]];
// A phone opens the issues in the Avisos dialog from the Menu; a tablet or desktop shows them on the selection's card.
const isPhone=(w,h)=>Math.min(w,h)<=500||(w<=844&&h<=390);

// Restores a design with one object past the 400 mm hoop and two identical objects inside it, which is a duplicate tip.
async function openDesignWithIssues(page){
 const {initialDocument,applyOperations}=await import('../src/engine.js');
 const doc=initialDocument();doc.objects=[];doc.hoop=400;doc.name='Lista';doc.revision=1;
 applyOperations(doc,[
  {op:'add_shape',id:'s0',kind:'rect',x:300,y:0,width:20,height:15.1,thread:'#cc3333',stitch:'fill'},
  {op:'add_shape',id:'s1',kind:'rect',x:-50,y:-30,width:20,height:15.1,thread:'#2266aa',stitch:'fill'},
  {op:'add_shape',id:'s2',kind:'rect',x:-50,y:-30,width:20,height:15.1,thread:'#2266aa',stitch:'fill'},
 ]);
 await page.goto('/?lang=es');
 await page.evaluate(d=>localStorage.setItem('welcome.autosave:'+sessionStorage.getItem('welcome.tabId'),JSON.stringify({doc:d,clean:false,savedAt:Date.now()})),doc);
 await page.goto('/?lang=es');
 await page.locator('#restoreYes').click();
 await expect(page.locator('.object-row')).toHaveCount(3);
}

// Opens the list the way a user reaches it at this size, and returns its root element.
async function listFor(page,w,h){
 if(isPhone(w,h)){
  await page.locator('#phoneMenu').click();
  await page.locator('#menuIssues').click();
  await expect(page.locator('#issuesSheet[open]')).toHaveCount(1);
  return page.locator('#issuesSheet [data-issue-list]');
 }
 // Select all three objects, so the card lists the problem and the tip.
 const rows=page.locator('.object-row');
 await rows.nth(0).click();
 await rows.nth(1).click({modifiers:['Shift']});
 await rows.nth(2).click({modifiers:['Shift']});
 await expect(page.locator('#sewTips')).toBeVisible();
 return page.locator('#sewTips [data-issue-list]');
}

for(const [w,h] of SIZES) test(`${w}x${h} es: every button in the issues list is form height, body text, and a pair fills its row in equal halves`,async({page})=>{
 page.on('dialog',d=>d.accept());
 await page.setViewportSize({width:w,height:h});
 await openDesignWithIssues(page);
 const list=await listFor(page,w,h);
 await expect(list.locator('.issue-row')).toHaveCount(2);
 // The tokens the list must match, read from the page rather than assumed.
 const tokens=await page.evaluate(()=>{
  const probe=document.createElement('div');document.body.append(probe);
  const read=v=>{probe.style.fontSize=v;return getComputedStyle(probe).fontSize;};
  const h=(()=>{probe.style.height='var(--form-h)';return getComputedStyle(probe).height;})();
  const out={formH:h,fsBody:read('var(--fs-body)')};probe.remove();return out;
 });
 const report=await list.evaluate(ul=>{
  const buttons=[...ul.querySelectorAll('button')].map(b=>{const r=b.getBoundingClientRect();return {text:b.textContent.trim(),height:r.height,font:getComputedStyle(b).fontSize};});
  const pairs=[...ul.querySelectorAll('.form-button-pair')].map(pair=>{
   const [a,b]=[...pair.children].map(c=>c.getBoundingClientRect());
   const gap=parseFloat(getComputedStyle(pair).columnGap);
   return {equal:Math.abs(a.width-b.width)<0.5,fills:Math.abs(pair.getBoundingClientRect().width-(a.width+b.width+gap))<1};
  });
  const fonts=[...ul.querySelectorAll('*')].map(el=>getComputedStyle(el).fontSize);
  return {buttons,pairs,fonts,count:buttons.length};
 });
 expect(report.count).toBeGreaterThanOrEqual(3);
 for(const b of report.buttons){
  expect(b.height,`${b.text} height`).toBeCloseTo(parseFloat(tokens.formH),0);
  expect(b.font,`${b.text} font size`).toBe(tokens.fsBody);
 }
 for(const p of report.pairs){expect(p.equal,'pair halves are equal').toBe(true);expect(p.fills,'pair fills its row').toBe(true);}
 for(const f of report.fonts) expect(f,'list text size').toBe(tokens.fsBody);
});

for(const [w,h] of SIZES) test(`${w}x${h} es: the list shows a problem with Avisos as its heading, and a tip alone with Consejos de bordado`,async({page})=>{
 page.on('dialog',d=>d.accept());
 await page.setViewportSize({width:w,height:h});
 await openDesignWithIssues(page);
 await listFor(page,w,h);
 if(isPhone(w,h)){
  // The dialog's heading is the count; the problem's row carries the glyph for a problem.
  await expect(page.locator('#issuesSheet .issue-glyph.issue')).toHaveCount(1);
  await expect(page.locator('#issuesSheet')).toContainText('Rectángulo sobrepasa el bastidor en 120,2 mm. Muévelo o elige un bastidor más grande.');
 }else{
  await expect(page.locator('#sewTips > b')).toHaveText('Avisos');
  // The card says the compile's wording, once: the hoop tip's own sentence is not listed too.
  await expect(page.locator('#sewTips')).toContainText('Rectángulo sobrepasa el bastidor en 120,2 mm.');
  await expect(page.locator('#sewTips')).not.toContainText('reaches outside');
 }
});

for(const [w,h] of SIZES.filter(([w,h])=>!isPhone(w,h))) test(`${w}x${h} es: a card with tips alone is headed Consejos de bordado`,async({page})=>{
 page.on('dialog',d=>d.accept());
 await page.setViewportSize({width:w,height:h});
 await page.goto('/?lang=es');
 const {initialDocument,applyOperations}=await import('../src/engine.js');
 const doc=initialDocument();doc.objects=[];doc.hoop=400;doc.name='Consejos';doc.revision=1;
 applyOperations(doc,[
  {op:'add_shape',id:'s1',kind:'rect',x:-50,y:-30,width:20,height:15.1,thread:'#2266aa',stitch:'fill'},
  {op:'add_shape',id:'s2',kind:'rect',x:-50,y:-30,width:20,height:15.1,thread:'#2266aa',stitch:'fill'},
 ]);
 await page.evaluate(d=>localStorage.setItem('welcome.autosave:'+sessionStorage.getItem('welcome.tabId'),JSON.stringify({doc:d,clean:false,savedAt:Date.now()})),doc);
 await page.goto('/?lang=es');
 await page.locator('#restoreYes').click();
 await expect(page.locator('.object-row')).toHaveCount(2);
 const rows=page.locator('.object-row');
 await rows.nth(0).click();
 await rows.nth(1).click({modifiers:['Shift']});
 await expect(page.locator('#sewTips > b')).toHaveText('Consejos de bordado');
 await expect(page.locator('#sewTips [data-issue-list] .issue-glyph.tip')).toHaveCount(1);
});

for(const [w,h] of SIZES.filter(([w,h])=>isPhone(w,h))) test(`${w}x${h} es: the Avisos dialog is Export's width at this size`,async({page})=>{
 page.on('dialog',d=>d.accept());
 await page.setViewportSize({width:w,height:h});
 await openDesignWithIssues(page);
 await listFor(page,w,h);
 const issues=await page.locator('#issuesSheet').evaluate(el=>el.getBoundingClientRect().width);
 const exported=await page.evaluate(()=>{
  const d=document.getElementById('exportDialog');d.showModal();const width=d.getBoundingClientRect().width;d.close();return width;
 });
 expect(issues).toBeCloseTo(exported,0);
});

test('390x844 es: the Menu badge keeps its warning while a value recompiles, and the list is still there', async({page})=>{
 page.on('dialog',d=>d.accept());
 await page.setViewportSize({width:390,height:844});
 await openDesignWithIssues(page);
 await expect(page.locator('#phoneMenu .chrome-badge')).toHaveClass(/warning/);
 // Select the second object the way a phone user does: from Layers, then Properties, where its X field is.
 await openPanel(page,'layers');
 await page.locator('.object-row').nth(1).click();
 await closePanel(page,'#layersSheet');
 await openPanel(page,'properties');
 // Move the object past the hoop edge, then record the count glyph and the badge class on every change.
 await page.evaluate(()=>{
  window.__badgeSamples=[];
  const sample=()=>{
   const use=document.querySelector('#count use');
   const badge=document.querySelector('#phoneMenu .chrome-badge');
   window.__badgeSamples.push({glyph:use?use.getAttribute('href'):null,warning:Boolean(badge&&badge.classList.contains('warning'))});
  };
  new MutationObserver(sample).observe(document.body,{subtree:true,childList:true,attributes:true,characterData:true});
  sample();
 });
 await page.locator('#posX').fill('300');
 await page.locator('#posX').press('Enter');
 await expect(page.locator('#phoneMenu .chrome-badge')).toHaveText('2');
 const samples=await page.evaluate(()=>window.__badgeSamples);
 expect(samples.length).toBeGreaterThan(0);
 // The compile must have shown its working glyph at least once, or the samples say nothing about it.
 expect(samples.some(s=>s.glyph==='#i-working'),'a compile showed the working glyph').toBe(true);
 for(const s of samples) if(s.glyph==='#i-working') expect(s.warning,'badge while compiling').toBe(true);
});
