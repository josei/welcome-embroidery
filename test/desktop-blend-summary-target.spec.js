import {test,expect} from '@playwright/test';
import {createRequire} from 'node:module';

// WCAG 2.5.8: the colour-gradient fold's summary is a pointer target of at least 24x24 CSS px on desktop, and axe-core's
// target-size rule finds no violation on it, in both languages.
const require=createRequire(import.meta.url);
const AXE_SOURCE=require.resolve('axe-core/axe.min.js');

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

for(const lang of ['es','en']){
 test(`colour-gradient summary is a 24px target with no axe target-size violation at 1600x1000 (${lang})`,async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.setViewportSize({width:1600,height:1000});
  await page.goto(lang==='en'?'/':`/?lang=${lang}`);
  await page.locator('#new').click();
  if(await page.locator('#discardDialog[open]').count())await page.locator('#discardDiscard').click();
  await page.locator('#rect').click();
  await page.locator('#type').selectOption('fill');
  const summary=page.locator('#blendRow > summary');
  await expect(summary).toBeVisible();
  const box=await summary.boundingBox();
  expect(box.width,'summary width').toBeGreaterThanOrEqual(24);
  expect(box.height,'summary height').toBeGreaterThanOrEqual(24);
  await page.addScriptTag({content:await (await import('node:fs')).promises.readFile(AXE_SOURCE,'utf8')});
  const violations=await page.evaluate(()=>window.axe.run(document,{runOnly:{type:'rule',values:['target-size']}}).then(r=>r.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target.join(' '))}))));
  const blend=violations.flatMap(v=>v.nodes).filter(t=>t.includes('blendRow'));
  expect(blend,'axe target-size on #blendRow > summary').toEqual([]);
  expect(errors).toEqual([]);
 });
}
