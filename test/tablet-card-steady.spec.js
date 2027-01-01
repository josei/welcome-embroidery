import {test,expect} from '@playwright/test';

// The selection card on a tablet keeps one wording, icon and colour for a hoop problem while the design compiles, and the
// badge counts it the same way. A design past the 400 mm hoop is restored, its object is selected, and the card is sampled
// every 100 ms while a width edit sends the design through a compile.

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

async function openDesignPastHoop(page,lang){
 const {initialDocument,applyOperations}=await import('../src/engine.js');
 const doc=initialDocument();doc.objects=[];doc.hoop=400;doc.name='Tablet';doc.revision=1;
 applyOperations(doc,[
  {op:'add_shape',id:'s0',kind:'rect',x:300,y:0,width:20,height:15.1,thread:'#cc3333',stitch:'fill'},
 ]);
 await page.goto(`/?lang=${lang}`);
 await page.evaluate(d=>localStorage.setItem('welcome.autosave:'+sessionStorage.getItem('welcome.tabId'),JSON.stringify({doc:d,clean:false,savedAt:Date.now()})),doc);
 await page.goto(`/?lang=${lang}`);
 await page.locator('#restoreYes').click();
 await expect(page.locator('.object-row')).toHaveCount(1);
}

for(const lang of ['es','en']) test(`768x1024 ${lang}: a hoop problem keeps one wording, icon and colour through a compile`,async({page})=>{
 page.on('dialog',d=>d.accept());
 await page.setViewportSize({width:768,height:1024});
 await openDesignPastHoop(page,lang);
 await page.locator('.object-row').nth(0).click();
 await expect(page.locator('#sewTips')).toBeVisible();
 await expect(page.locator('#sewTips .issue-row')).toHaveCount(1);
 // Sample the card and the badge's count every 100 ms, from before the edit until the compile has settled.
 await page.evaluate(()=>{
  const card=()=>{
   const el=document.getElementById('sewTips');
   if(!el||el.hidden)return 'hidden';
   const rows=[...el.querySelectorAll('.issue-row')].map(r=>`${r.querySelector('use')?.getAttribute('href')}|${r.querySelector('svg').getAttribute('class')}|${r.querySelector('p')?.textContent}`);
   return JSON.stringify({heading:el.querySelector('b')?.textContent??'',rows});
  };
  window.__samples=[];
  window.__timer=setInterval(()=>window.__samples.push(card()),100);
 });
 const width=page.locator('#sizeW');
 await width.fill('21');
 await width.press('Enter');
 await page.waitForTimeout(2000);
 const samples=await page.evaluate(()=>{clearInterval(window.__timer);return window.__samples;});
 expect(samples.length).toBeGreaterThan(5);
 expect(new Set(samples).size,'card wording, icon and colour change during the compile').toBe(1);
 const first=JSON.parse(samples[0]);
 expect(first.rows[0].split('|')[0]).toBe('#i-issues');
 expect(first.rows[0].split('|')[1]).toContain('issue');
});
