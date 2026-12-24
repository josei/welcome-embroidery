import {test,expect} from '@playwright/test';
import {mkdirSync} from 'node:fs';

// On a phone and a portrait tablet the issue count is a badge on the Menu button. Its states differ without hover: no issues
// shows no badge, and an issue shows the warning pill with a warning glyph before the count, so the warning does not rely on colour.

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

// Restores a design with the given squares placed past the 400 mm hoop, from the autosave the editor offers back. With no
// squares past the hoop, one square sits inside it.
async function openDesign(page, lang, outside){
 const {initialDocument,applyOperations}=await import('../src/engine.js');
 const doc=initialDocument();doc.objects=[];doc.hoop=400;doc.name='Probe';doc.revision=1;
 const xs=outside?Array.from({length:outside},(_,i)=>300+i*25):[0];
 applyOperations(doc,xs.map((x,i)=>({op:'add_shape',id:'s'+i,kind:'rect',x,y:0,width:20,height:15.1,thread:'#cc3333',stitch:'fill'})));
 await page.goto(`/?lang=${lang}`);
 await page.evaluate(d=>localStorage.setItem('welcome.autosave:'+sessionStorage.getItem('welcome.tabId'),JSON.stringify({doc:d,clean:false,savedAt:Date.now()})),doc);
 await page.goto(`/?lang=${lang}`);
 await page.locator('#restoreYes').click();
 await expect(page.locator('.object-row')).toHaveCount(xs.length);
}

const sizes=[[360,640],[390,844],[844,390],[768,1024]];
for(const lang of ['es','en']) for(const [w,h] of sizes) test(`${w}x${h} ${lang}: the issue badge sits inside the Menu button with its count and warning mark`,async({page})=>{
 page.on('dialog',d=>d.accept());
 await page.setViewportSize({width:w,height:h});
 const dir='walk-screenshots/issue-chip';mkdirSync(dir,{recursive:true});
 const shot=name=>page.screenshot({path:`${dir}/${w}x${h}-${lang}-${name}.png`});
 const badge=page.locator('#phoneMenu .chrome-badge');
 const trigger=page.locator('#phoneMenu');
 const inside=async()=>{
  const b=await badge.boundingBox();expect(b,'badge is laid out').not.toBeNull();
  const t=await trigger.boundingBox();
  expect(b.x,'badge starts inside the Menu button').toBeGreaterThanOrEqual(t.x);
  expect(b.y,'badge starts inside the Menu button').toBeGreaterThanOrEqual(t.y);
  expect(b.x+b.width,'badge ends inside the Menu button').toBeLessThanOrEqual(t.x+t.width+0.5);
  expect(b.y+b.height,'badge ends inside the Menu button').toBeLessThanOrEqual(t.y+t.height+0.5);
  expect(b.x+b.width,'badge inside the screen').toBeLessThanOrEqual(w);
 };

 // No issues: no badge, and the Menu's name carries no count.
 await openDesign(page,lang,0);
 await expect(badge).toHaveCount(0);
 await expect(trigger).toHaveAttribute('aria-label',/^(Menú|Menu)$/);
 await shot('none');

 // One issue: the warning pill with a warning glyph before the count.
 await page.evaluate(()=>localStorage.clear());
 await openDesign(page,lang,1);
 await expect(badge).toBeVisible();
 await expect(badge).toHaveClass(/warning/);
 await expect(badge).toHaveText('1');
 await inside();
 await expect(trigger).toHaveAttribute('aria-label',/\S/);
 await expect(trigger).toHaveAttribute('title',/\S/);
 await shot('one');

 // Several issues: the same pill with the count.
 await page.evaluate(()=>localStorage.clear());
 await openDesign(page,lang,3);
 await expect(badge).toHaveText('3');
 await inside();
 await shot('several');
});
