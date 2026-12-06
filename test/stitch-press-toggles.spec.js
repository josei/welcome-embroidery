import {test,expect} from '@playwright/test';

// Raised fill and Border are on/off buttons: aria-pressed carries the state, and the row shows On or Off in words,
// so the setting reads without colour. The fill pattern choices are named buttons, and the chosen one is pressed.
test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

test('Raised fill and Border are switches whose checked state says on or off', async({page})=>{
 page.on('dialog',d=>d.accept());
 await page.goto('/');
 await page.locator('#rect').click();
 await page.locator('#type').selectOption('fill');

 const raised=page.locator('#fillRaised');
 await expect(raised).toHaveAttribute('role','switch');
 await expect(raised).not.toBeChecked();
 await raised.click();
 await expect(raised).toBeChecked();

 const border=page.locator('#border');
 await expect(border).not.toBeChecked();
 await border.click();
 await expect(border).toBeChecked();
});

test('Each fill pattern tile shows its name and the chosen pattern is checked', async({page})=>{
 page.on('dialog',d=>d.accept());
 await page.goto('/');
 await page.locator('#rect').click();
 await page.locator('#type').selectOption('fill');

 await page.locator('#fillMethodChoice').click();
 const group=page.getByRole('radiogroup',{name:'Fill pattern'});
 await expect(group.getByRole('radio',{name:'Rows (tatami)'})).toHaveText(/Rows \(tatami\)/);
 await expect(group.getByRole('radio',{name:'Spiral'})).toHaveText(/Spiral/);
 await group.getByRole('radio',{name:'Spiral'}).click();
 await page.locator('#fillMethodChoice').click();
 await expect(page.getByRole('radiogroup',{name:'Fill pattern'}).getByRole('radio',{name:'Spiral'})).toHaveAttribute('aria-checked','true');
 await expect(page.getByRole('radiogroup',{name:'Fill pattern'}).getByRole('radio',{name:'Rows (tatami)'})).toHaveAttribute('aria-checked','false');
});

// On a phone the Properties panel is a sheet, and the two settings are switches: the knob's position and the checked state
// say on or off, with no word beside the switch, in portrait and in landscape, in English and Spanish.
const PHONES=[[390,844],[844,390]];
for(const [width,height] of PHONES) for(const lang of ['en','es']){
 test(`Raised fill and Border are switches read by knob position at ${width}x${height} (${lang})`,async({page})=>{
  await page.setViewportSize({width,height});
  await page.goto(lang==='en'?'/':`/?lang=${lang}`);
  await page.locator('#rect').click();
  await page.locator('#barProperties').click();
  await expect(page.locator('#inspector')).toHaveClass(/sheet-open/);
  await page.evaluate(()=>{const s=document.getElementById('type');s.value='fill';s.dispatchEvent(new Event('change',{bubbles:true}));});

  // The knob is the switch's ::before; it moves 18 px to the right when the switch is on.
  const knobX=id=>page.locator(`#${id}`).evaluate(b=>new DOMMatrixReadOnly(getComputedStyle(b,'::before').transform).m41);
  for(const id of ['fillRaised','border']){
   const sw=page.locator(`#${id}`);
   await sw.scrollIntoViewIfNeeded();
   await expect(sw).toHaveAttribute('role','switch');
   await expect(sw).not.toBeChecked();
   await expect.poll(()=>knobX(id)).toBeCloseTo(0,0);
   await sw.click();
   await expect(sw).toBeChecked();
   await expect.poll(()=>knobX(id)).toBeCloseTo(18,0);
   await sw.click();
   await expect(sw).not.toBeChecked();
   await expect.poll(()=>knobX(id)).toBeCloseTo(0,0);
  }
 });
}
