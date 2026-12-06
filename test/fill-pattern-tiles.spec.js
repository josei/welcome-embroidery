import {test,expect} from '@playwright/test';

// The Fill pattern picker is a choice button that opens the same tile grid as Stitch type: tiles with a picture, three across.
// Its labels are unique, and none repeats a Stitch type label, so each name in the inspector means one control.
test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

const SIZES=[[1440,900],[768,1024],[390,844]];
for(const [width,height] of SIZES) for(const lang of ['en','es']){
 test(`Fill pattern is a grid of tiles in its form row at ${width}x${height} (${lang})`,async({page})=>{
  page.on('dialog',d=>d.accept());
  await page.setViewportSize({width,height});
  await page.goto(lang==='en'?'/':`/?lang=${lang}`);
  await page.locator('#rect').click();
  if(width<=600){
   await page.locator('#barProperties').click();
   await expect(page.locator('#inspector')).toHaveClass(/sheet-open/);
  }
  await page.locator('#type').selectOption('fill');

  // The Fill pattern is a choice button: its tiles show in the popover it opens, three across.
  await page.locator('#fillMethodChoice').click();
  const tiles=page.locator('.form-choice-pop .tile');
  await expect(tiles).toHaveCount(10);
  expect(await page.locator('.form-choice-pop .tile-row').first().evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(3);
  if(width<=768){
   const boxes=await tiles.evaluateAll(bs=>bs.map(b=>{const r=b.getBoundingClientRect();return [r.width,r.height];}));
   for(const [w,h] of boxes){expect(w).toBeGreaterThanOrEqual(44);expect(h).toBeGreaterThanOrEqual(44);}
  }
 });
}

test('Every Fill pattern label is unique and none repeats a Stitch type label',async({page})=>{
 await page.goto('/');
 await page.locator('#rect').click();
 await page.locator('#type').selectOption('fill');
 await page.locator('#fillMethodChoice').click();
 const fill=await page.locator('.form-choice-pop .tile').evaluateAll(ts=>ts.map(t=>t.getAttribute('aria-label')));
 await page.keyboard.press('Escape');
 const stitch=await page.locator('#type option').evaluateAll(os=>os.map(o=>o.textContent.trim()).filter(Boolean));
 expect(fill.length).toBe(10);
 expect(new Set(fill).size).toBe(fill.length);
 for(const label of fill) expect(stitch).not.toContain(label);
});

test('Selecting a Fill pattern tile chooses that pattern and presses it',async({page})=>{
 await page.goto('/');
 await page.locator('#rect').click();
 await page.locator('#type').selectOption('fill');
 await page.locator('#fillMethodChoice').click();
 await page.locator('.form-choice-pop').getByRole('radio',{name:'Loop fill'}).click();
 await expect(page.locator('#fillMethod')).toHaveValue('motif');
 await expect(page.locator('#fillMethodChoice')).toContainText('Loop fill');
});
