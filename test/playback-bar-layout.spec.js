import {test,expect} from '@playwright/test';
import {revealMenuRow} from './menu-reveal.js';

// The Stitches playback bar at phone and tablet widths is one layout: Play, the time and stitch readout, the thread track and
// the three counts (colour changes, trims, thread) on the bar's own rows, with no third line. The counts are a number over its
// word, and a zero count is drawn lighter, so the states differ without hover. The bar keeps the same height from the first
// frame, before the plan exists, to the frame the plan arrives. These checks run at four sizes in both languages on a large design.

const SIZES=[[360,640],[390,844],[844,390],[768,1024]];
const LANGS=['es','en'];

// A large design: 14 satin lines across five threads, so each line after the first starts a colour change (13 in all) and
// the plan has enough stitches and thread length to fill the readouts.
async function largeDesign(){
 const {initialDocument,applyOperations,validateDocument}=await import('../src/engine.js');
 const doc=initialDocument();doc.objects=[];doc.hoop=400;doc.name='Large';doc.revision=1;
 const threads=['#cc3333','#33aacc','#33cc77','#eeaa33','#8844cc'];
 const ops=[];
 for(let i=0;i<14;i++){
  ops.push({op:'add_path',id:`s${i}`,x:0,y:-180+i*26,points:[[-150,0],[150,0]],thread:threads[i%5],stitch:'satin',satinWidth:5});
 }
 applyOperations(doc,ops);
 validateDocument(doc);
 return doc;
}

async function openStitches(page,width,height,lang){
 const doc=await largeDesign();
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.setViewportSize({width,height});
 await page.goto(`/?lang=${lang}`);
 await page.evaluate(d=>localStorage.setItem('welcome.autosave:'+sessionStorage.getItem('welcome.tabId'),JSON.stringify({doc:d,clean:false,savedAt:Date.now()})),doc);
 await page.reload();
 await page.locator('#restoreYes').click();
 await expect(page.locator('.object-row')).toHaveCount(14);
 // Where the view switch is on screen it is used; a phone held sideways or upright opens the view from the Menu.
 if(await page.locator('[data-view=stitches]').isVisible())await page.locator('[data-view=stitches]').click();
 else{await page.locator('#phoneMenu').click();await (await revealMenuRow(page.locator('#phoneMenuList'),'menuView-stitches')).click();}
 await expect(page.locator('#play')).toBeVisible();
 return errors;
}

// Boxes and text for the bar, read in the page.
const measure=page=>page.evaluate(()=>{
 const box=e=>{const r=e.getBoundingClientRect();return {l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height};};
 const bar=document.querySelector('.playback-bar');
 const phone=document.querySelector('.phone-playback');
 const figures=[...document.querySelectorAll('#playbackSummary .figure')];
 return {
  bar:box(bar),
  phone:phone?box(phone).h:null,
  play:box(document.getElementById('play')),
  reset:box(document.getElementById('resetPlayback')),
  readout:box(document.querySelector('.playback-bar .playback-time')),
  children:[...bar.children].map(c=>({id:c.id||c.className,...box(c)})).filter(c=>c.w>0&&c.h>0),
  figures:figures.map(f=>({
   ...box(f),
   word:f.querySelector('.figure-word')?.textContent??'',
   value:f.querySelector('.figure-value')?.textContent??'',
   label:f.getAttribute('aria-label'),
   title:f.getAttribute('title'),
   state:f.dataset.state,
   clipped:f.scrollWidth>f.clientWidth,
   valueWeight:getComputedStyle(f.querySelector('.figure-value')).fontWeight,
  })),
  docScroll:document.documentElement.scrollWidth-document.documentElement.clientWidth,
  phoneScroll:phone?phone.scrollWidth-phone.clientWidth:0,
  barScroll:bar.scrollWidth-bar.clientWidth,
 };
});

const WORDS={es:['Cambios','Cortes','Hilo'],en:['Changes','Trims','Thread']};

for(const [w,h] of SIZES){
 for(const lang of LANGS){
  test(`the playback counts sit on the bar's own rows at ${w}x${h} in ${lang}`,async({page})=>{
   test.setTimeout(120000);
   const errors=await openStitches(page,w,h,lang);
   // The first frame, before the plan has numbers: the counts render as dashes at the same height.
   const first=await measure(page);
   await page.waitForFunction(()=>document.querySelector('#playbackSummary .figure-value')?.textContent!=='–',null,{timeout:60000});
   const m=await measure(page);

   expect(errors).toEqual([]);
   expect(m.figures).toHaveLength(3);

   // Inside the bar, on the same row as Play, with no third line.
   const wide=m.bar.w>=600;
   for(const f of m.figures){
    expect(f.l>=m.bar.l&&f.r<=m.bar.r&&f.t>=m.bar.t&&f.b<=m.bar.b,`figure "${f.label}" is outside the bar`).toBe(true);
    const mid=(f.t+f.b)/2;
    expect(mid>=m.play.t&&mid<=m.play.b,`figure "${f.label}" is not on Play's row`).toBe(true);
    expect(f.clipped,`figure "${f.label}" is clipped`).toBe(false);
    expect(f.l,`figure "${f.label}" overlaps the readout`).toBeGreaterThanOrEqual(m.readout.r+8);
   }
   const lastRow=Math.max(m.play.b,m.reset.b);
   for(const c of m.children){
    expect(c.b,`bar child ${c.id} ends below the controls`).toBeLessThanOrEqual(lastRow+0.5);
   }
   expect(m.bar.h).toBeLessThanOrEqual(wide?44.5:92.5);

   // Nothing scrolls sideways.
   expect(m.docScroll).toBeLessThanOrEqual(0);
   expect(m.phoneScroll).toBeLessThanOrEqual(0);
   expect(m.barScroll).toBeLessThanOrEqual(0);

   // Each count shows its word, and its name and tooltip are the full sentence.
   const [changes,trims,thread]=m.figures;
   WORDS[lang].forEach((word,i)=>expect(m.figures[i].word).toBe(word));
   for(const f of m.figures){
    expect(f.label).toBeTruthy();
    expect(f.title).toBe(f.label);
   }
   expect(changes.label).toMatch(lang==='es'?/cambios de color/:/color changes/);
   expect(trims.label).toMatch(lang==='es'?/cortes/:/trims/);
   expect(thread.label).toMatch(lang==='es'?/hilo/:/thread/);

   // The design has colour changes and no trims, so the two states differ without hover.
   expect(changes.state).toBe('live');
   expect(trims.state).toBe('zero');
   expect(thread.state).toBe('live');
   expect(Number(changes.valueWeight)-Number(trims.valueWeight)).toBeGreaterThanOrEqual(200);

   // Thread is whole metres from 10 m up.
   expect(thread.value).toMatch(/^\d+ m$|^\d+[.,]\d m$/);

   // The bar does not change height when the plan arrives.
   expect(first.phone).not.toBeNull();
   expect(m.phone).toBe(first.phone);
  });
 }
}
