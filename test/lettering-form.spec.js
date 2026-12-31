import {test,expect} from '@playwright/test';
import {openPanel, closePanel} from '../scripts/walk-helpers.mjs';

// The lettering sheet's Texto, Espaciado and Lote rows are form rows: no native select beside the sr-only one, no unit in a
// label (the section heading names the unit), and no label or choice that wraps. Checked on a phone in Spanish.

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

// Runs in the page. Lists what the three groups show: native selects that are visible, labels that carry a unit, and
// labels or choice buttons whose text wraps onto a second line.
function measureGroups(){
 const visible=el=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(el).visibility!=='hidden';};
 // A text line is a distinct top edge among the text's own boxes; an icon beside the text does not count.
 const lines=el=>{
  const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
  const tops=new Set();
  for(let node=walker.nextNode();node;node=walker.nextNode()){
   if(!node.textContent.trim())continue;
   const range=document.createRange();range.selectNodeContents(node);
   for(const r of range.getClientRects()) if(r.height>0) tops.add(Math.round(r.top));
  }
  return tops.size||1;
 };
 const texto=document.querySelector('#secText');
 const lote=document.querySelector('#batchInfo')?.closest('.form-section');
 const groups={texto, lote};
 const out={visibleSelects:[], unitLabels:[], wrapped:[]};
 for(const [name,root] of Object.entries(groups)){
  if(!root)continue;
  for(const sel of root.querySelectorAll('select:not(.sr-only)')) if(visible(sel)&&sel.id!=='followPath') out.visibleSelects.push(`${name}:${sel.id}`);
  for(const label of root.querySelectorAll('.form-label')) if(visible(label)&&/\(mm\)/.test(label.textContent)) out.unitLabels.push(label.textContent.trim());
  for(const el of root.querySelectorAll('.form-label, .form-choice-button')) if(visible(el)&&lines(el)>1) out.wrapped.push(el.textContent.trim());
 }
 return out;
}

test('Texto and Lote at 360×640 in Spanish: no native select, no (mm) label, no wrapped label or choice',async({page})=>{
 await page.setViewportSize({width:360,height:640});
 await page.goto('/?lang=es');
 page.on('dialog',d=>d.accept());
 if(await page.locator('#restoreDialog[open]').count())await page.locator('#restoreNo').click();
 // Selects Welcome, the sample's lettering, and opens Properties on it.
 await openPanel(page,'layers');
 await page.locator('.object-row[data-id="letters"]').click();
 await closePanel(page,'#layersSheet');
 await page.locator('.sel-box').waitFor();
 await openPanel(page,'properties');
 await expect(page.locator('#secText')).toBeVisible();
 // The Matriz fold holds the Lote rows; it opens as the user taps it.
 if(!(await page.locator('#secArray').evaluate(el=>el.open)))await page.locator('#secArray > summary').click();
 await expect(page.locator('#batchInfo')).toBeVisible();
 const found=await page.evaluate(measureGroups);
 expect(found.visibleSelects,'native selects in Texto and Lote').toEqual([]);
 expect(found.unitLabels,'labels that carry (mm)').toEqual([]);
 expect(found.wrapped,'labels or choices that wrap').toEqual([]);
});
