import {revealMenuRow} from './menu-reveal.js';
import {test,expect} from '@playwright/test';
import {createRequire} from 'node:module';

// Every control a user can reach by name (a screen reader, or voice control saying the words on screen) has an accessible
// name the DOM gives it. This runs axe-core's name rules at the phone, tablet and desktop sizes, in both languages, with
// nothing selected and with one object selected. A control whose name starts with a word it does not show, or has no name
// at all, is reported by axe as a serious or critical violation.

const require=createRequire(import.meta.url);
const AXE_SOURCE=require.resolve('axe-core/axe.min.js');
const NAME_RULES=['button-name','label','select-name','label-content-name-mismatch'];
const SIZES=[[360,640],[390,844],[844,390],[768,1024],[1600,1000]];

test.use({hasTouch:true});
test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

async function seed(page,lang){
 const {initialDocument,applyOperations}=await import('../src/engine.js');
 const doc=initialDocument();doc.objects=[];doc.hoop=400;doc.name='Probe';doc.revision=1;
 applyOperations(doc,[{op:'add_shape',id:'s0',kind:'rect',x:0,y:0,width:20,height:15.1,thread:'#cc3333',stitch:'fill'}]);
 await page.goto(lang==='en'?'/':`/?lang=${lang}`);
 await page.evaluate(d=>localStorage.setItem('welcome.autosave:'+sessionStorage.getItem('welcome.tabId'),JSON.stringify({doc:d,clean:false,savedAt:Date.now()})),doc);
 await page.goto(lang==='en'?'/':`/?lang=${lang}`);
 await page.locator('#restoreYes').click();
 await expect(page.locator('.object-row')).toHaveCount(1);
 await expect(page.locator('#count')).toContainText(/\d/);
 await page.waitForTimeout(300);
}

async function selectObject(page){
 const row=page.locator('.object-row[data-id="s0"]');
 if(!(await row.isVisible())&&await page.locator('#phoneMenu').isVisible()){
  await page.locator('#phoneMenu').click();
  await (await revealMenuRow(page.locator('#phoneMenuList'),'menuLayers')).click();
 }
 await row.click();
 await expect(row).toHaveClass(/selected/);
 await page.waitForTimeout(200);
}

async function nameViolations(page){
 await page.addScriptTag({path:AXE_SOURCE});
 const result=await page.evaluate(rules=>window.axe.run(document,{runOnly:{type:'rule',values:rules}}).then(r=>r.violations.map(v=>({
  id:v.id,impact:v.impact,nodes:v.nodes.map(n=>n.target.join(' ')+' '+(n.failureSummary||'').replace(/\s+/g,' ').trim())}))),NAME_RULES);
 return result.filter(v=>v.impact==='serious'||v.impact==='critical');
}

for(const [width,height] of SIZES) for(const lang of ['en','es']) {
 for(const selected of [false,true]) {
  const state=selected?'one object selected':'nothing selected';
  test(`${width}x${height} ${lang}, ${state}: no chrome control has a serious or critical accessible-name violation`,async({page})=>{
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.setViewportSize({width,height});
   await seed(page,lang);
   if(selected)await selectObject(page);
   const violations=await nameViolations(page);
   expect(violations.map(v=>`${v.id}: ${v.nodes.join(' | ')}`)).toEqual([]);
   expect(errors).toEqual([]);
  });
 }
}
