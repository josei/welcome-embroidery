import {test,expect} from '@playwright/test';
import {createRequire} from 'node:module';

// The tablet's keyboard order follows the screen. Tab reads the top bar in the order the eye follows (Save sits beside
// Export), and it goes from the Layers rows straight into Properties instead of through the canvas and its tools. The
// heading levels run without a skip. This walks Tab at 768x1024 in Spanish, with nothing selected and with one object
// selected, and records each stop.

const require=createRequire(import.meta.url);
const AXE_SOURCE=require.resolve('axe-core/axe.min.js');
const MAX_STOPS=160;

test.use({hasTouch:false});
test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

async function seed(page){
 const {initialDocument,applyOperations}=await import('../src/engine.js');
 const doc=initialDocument();doc.objects=[];doc.hoop=400;doc.name='Probe';doc.revision=1;
 applyOperations(doc,[{op:'add_shape',id:'s0',kind:'rect',x:0,y:0,width:20,height:15.1,thread:'#cc3333',stitch:'fill'}]);
 await page.goto('/?lang=es');
 await page.evaluate(d=>localStorage.setItem('welcome.autosave:'+sessionStorage.getItem('welcome.tabId'),JSON.stringify({doc:d,clean:false,savedAt:Date.now()})),doc);
 await page.goto('/?lang=es');
 await page.locator('#restoreYes').click();
 await expect(page.locator('.object-row')).toHaveCount(1);
 await expect(page.locator('#count')).toContainText(/\d/);
 await page.waitForTimeout(300);
}

async function selectObject(page){
 const row=page.locator('.object-row[data-id="s0"]');
 await row.click();
 await expect(row).toHaveClass(/selected/);
 await page.waitForTimeout(200);
}

// Where a focused element sits: a stop's region is the top bar, the Layers list, Properties, the canvas area or the
// bottom bar. The name is what a screen reader would say, so the walk reads as the user hears it.
async function focusedStop(page){
 return page.evaluate(()=>{
  const el=document.activeElement;
  if(!el||el===document.body) return null;
  const region=el.closest('#layersSheet')?'layers'
   :el.closest('#inspector')?'properties'
   :el.closest('header.top')?'top'
   :el.closest('main')?(el.closest('.canvas, .canvas-top, .tool-row')?'canvas':'main')
   :'other';
  const name=el.getAttribute('aria-label')||el.id||el.textContent.trim().slice(0,30)||el.tagName.toLowerCase();
  const view=el.closest('[role="group"]:has(> button[data-view])')!==null;
  return {region,view,id:el.id||'',name:name.replace(/\s+/g,' ').trim(),tag:el.tagName.toLowerCase()};
 });
}

async function walk(page){
 await page.locator('body').click({position:{x:1,y:1}});
 const stops=[];
 for(let i=0;i<MAX_STOPS;i++){
  await page.keyboard.press('Tab');
  const stop=await focusedStop(page);
  if(!stop) break;
  if(stops.length&&stops[0].id===stop.id&&stops[0].name===stop.name&&stops[0].region===stop.region&&stops.length>1) break;
  stops.push(stop);
 }
 return stops;
}

function indexOfStop(stops,pred){return stops.findIndex(pred);}

for(const selected of [false,true]) {
 const state=selected?'one object selected':'nothing selected';
 test(`768x1024 es, ${state}: the top bar reads Menu, name, Export and Save; Layers flow into Properties`,async({page},testInfo)=>{
  await page.setViewportSize({width:768,height:1024});
  await seed(page);
  if(selected) await selectObject(page);
  const stops=await walk(page);
  await testInfo.attach(`tab-walk-${selected?'selected':'nothing-selected'}.txt`,{
   body:stops.map((s,i)=>`${i+1}. [${s.region}] ${s.tag}${s.id?'#'+s.id:''} "${s.name}"`).join('\n'),contentType:'text/plain'});

  // The top bar: the menu first, then the name, Export and Save as a pair with nothing between them.
  const menu=indexOfStop(stops,s=>s.id==='phoneMenu');
  const name=indexOfStop(stops,s=>s.id==='name');
  const exp=indexOfStop(stops,s=>s.id==='export');
  const save=indexOfStop(stops,s=>s.id==='save');
  expect(menu,'the Menu is a stop').toBeGreaterThanOrEqual(0);
  expect(name).toBeGreaterThan(menu);
  expect(exp).toBeGreaterThan(name);
  expect(save).toBeGreaterThan(name);
  expect(Math.abs(save-exp),'Save and Export are adjacent stops').toBe(1);
  // The 2D / Stitches / 3D switch is one Tab stop, before the name.
  const views=stops.map((s,i)=>s.view?i:-1).filter(i=>i>=0);
  expect(views.length,'the view switch is one Tab stop').toBe(1);
  expect(views[0]).toBeLessThan(name);
  // Nothing from the canvas or the bottom bar sits inside the top bar's run of stops.
  const topRun=stops.slice(menu,Math.max(exp,save)+1);
  expect(topRun.every(s=>s.region==='top'),'no canvas stop inside the top bar run').toBe(true);

  // Layers rows, then Properties: the last Layers stop comes before the first Properties stop, with no canvas or bottom-bar stop between.
  const layersIdx=stops.map((s,i)=>s.region==='layers'?i:-1).filter(i=>i>=0);
  const propsIdx=stops.map((s,i)=>s.region==='properties'?i:-1).filter(i=>i>=0);
  expect(layersIdx.length,'the Layers rows are stops').toBeGreaterThan(0);
  expect(propsIdx.length,'Properties has stops').toBeGreaterThan(0);
  const lastLayers=layersIdx.at(-1), firstProps=propsIdx[0];
  expect(firstProps).toBeGreaterThan(lastLayers);
  const between=stops.slice(lastLayers+1,firstProps).filter(s=>s.region!=='layers');
  expect(between.map(s=>`${s.region} ${s.name}`),'no canvas, tool or bar stop between Layers and Properties').toEqual([]);
 });
}

test('768x1024 es: the heading order has no skipped level',async({page})=>{
 await page.setViewportSize({width:768,height:1024});
 await seed(page);
 await page.addScriptTag({path:AXE_SOURCE});
 const violations=await page.evaluate(()=>window.axe.run(document,{runOnly:{type:'rule',values:['heading-order']}}).then(r=>r.violations.map(v=>v.nodes.map(n=>n.target.join(' ')+' '+(n.failureSummary||'').replace(/\s+/g,' ').trim()))));
 expect(violations.flat()).toEqual([]);
});
