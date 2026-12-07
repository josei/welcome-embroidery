import {test,expect} from '@playwright/test';
import {initialDocument} from '../src/document.js';

// In Spanish, a Layers row's tooltip and accessible name read in the UI language. The starter design's object names
// (Wildflower, Stem, Leaf...) are translated before the label is built, so no English name from it appears there.
const englishNames=initialDocument().objects.map(o=>o.name).filter(Boolean);

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

test('every Layers row in Spanish has a title and accessible name with no English object name',async({page})=>{
 await page.setViewportSize({width:1280,height:900});
 await page.goto('/?lang=es');
 const rows=page.locator('.object-row');
 await expect(rows).not.toHaveCount(0);
 const count=await rows.count();
 expect(count).toBeGreaterThan(0);
 for(let i=0;i<count;i++){
  const row=rows.nth(i);
  const title=await row.getAttribute('title');
  const label=await row.getAttribute('aria-label');
  for(const name of englishNames){
   expect(title,`title of row ${i}`).not.toContain(name);
   expect(label,`aria-label of row ${i}`).not.toContain(name);
  }
 }
});
