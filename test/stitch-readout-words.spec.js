import {test,expect} from '@playwright/test';
import {revealMenuRow} from './menu-reveal.js';

// On a phone and a tablet each Stitches readout shows a short word beside its glyph, so a first-time reader knows what the
// number counts. The full sentence stays the readout's accessible name and tooltip.

test.use({hasTouch:true});
test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

for(const [lang,words] of [['es',['Cambios','Cortes','Hilo']],['en',['Changes','Trims','Thread']]]) for(const [width,height] of [[360,640],[390,844],[844,390],[768,1024]])
 test(`${width}x${height} ${lang}: each Stitches readout has a visible word and a full name`,async({page})=>{
  await page.setViewportSize({width,height});
  const {initialDocument,applyOperations}=await import('../src/engine.js');
  const doc=initialDocument();doc.objects=[];doc.hoop=400;doc.name='Probe';doc.revision=1;
  applyOperations(doc,[
   {op:'add_shape',id:'s0',kind:'rect',x:0,y:0,width:20,height:15.1,thread:'#cc3333',stitch:'fill'},
   {op:'add_shape',id:'s1',kind:'rect',x:30,y:0,width:20,height:15.1,thread:'#2255aa',stitch:'fill'},
  ]);
  const q=lang==='en'?'/':`/?lang=${lang}`;
  await page.goto(q);
  await page.evaluate(d=>localStorage.setItem('welcome.autosave:'+sessionStorage.getItem('welcome.tabId'),JSON.stringify({doc:d,clean:false,savedAt:Date.now()})),doc);
  await page.goto(q);
  await page.locator('#restoreYes').click();
  await expect(page.locator('.object-row')).toHaveCount(2);
  if(await page.locator('[data-view=stitches]').isVisible()) await page.locator('[data-view=stitches]').click();
  else {await page.locator('#phoneMenu').click();await (await revealMenuRow(page.locator('#phoneMenuList'),'menuView-stitches')).click();}
  await expect(page.locator('#playbackSummary .figure')).toHaveCount(3);
  const figures=page.locator('#playbackSummary .figure');
  for(let i=0;i<3;i++){
   const f=figures.nth(i);
   await expect(f).toContainText(words[i]);
   await expect(f).toHaveAttribute('title',/\S/);
   await expect(f).toHaveAttribute('aria-label',/\S/);
  }
  const overflow=await page.evaluate(()=>{const e=document.getElementById('playbackSummary');return e.scrollWidth-e.clientWidth;});
  expect(overflow,'summary words do not clip').toBeLessThanOrEqual(0);
 });
