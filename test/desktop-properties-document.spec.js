import {test,expect} from '@playwright/test';

// On the desktop form the hoop preset lives in the Document section of Properties, shown with nothing selected.
test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

for(const lang of ['en','es']){
 const q=lang==='en'?'/':'/?lang=es';
 // The Document heading names its unit once: "DOCUMENT · MM" or "DOCUMENTO · MM".
const docHeading=lang==='en'?/^DOCUMENT · MM$/:/^DOCUMENTO · MM$/;

 test(`desktop Properties reaches the hoop preset from the Document section (${lang})`,async({page})=>{
  page.on('dialog',d=>d.accept());
  await page.setViewportSize({width:1600,height:1000});
  await page.goto(q);
  await page.locator('#inspector').waitFor();
  const preset=page.locator('#inspector #hoopPreset');
  await expect(preset).toHaveCount(1);
  await expect(preset).toBeVisible();
  const section=preset.locator('xpath=ancestor::*[self::section or self::details][1]');
  const heading=section.locator('h3, h4, summary').first();
  await expect(heading).toHaveText(docHeading);
  await preset.selectOption('5x7in');
  await expect(preset.locator('option:checked')).toHaveText('5×7 in');
 });
}


// The desktop form has no visible row note: the default and override notes live in the row spacing field's title.
for(const [lang,q,note] of [['en','/','Inherits 0.4 mm from document'],['es','/?lang=es','Hereda 0,4 mm del documento']]){
 test(`desktop row spacing title carries the inherited note (${lang})`,async({page})=>{
  page.on('dialog',d=>d.accept());
  await page.setViewportSize({width:1440,height:900});
  await page.goto(q);
  await page.locator('#rect').click();
  await page.locator('#inspector #spacing').waitFor();
  await expect(page.locator('#inspector #spacing')).toHaveAttribute('title',new RegExp(note.replace(/[.]/g,'\\.')));
 });
}

// The rotate control is an icon beside the height field in the Document section, named in each language.
for(const [lang,q,name] of [['en','/','Rotate hoop'],['es','/?lang=es','Girar el bastidor']]){
 test(`desktop Document section reaches the rotate control (${lang})`,async({page})=>{
  page.on('dialog',d=>d.accept());
  await page.setViewportSize({width:1440,height:900});
  await page.goto(q);
  await page.locator('#inspector').waitFor();
  const rotate=page.locator('#inspector #hoopRotate');
  await expect(rotate).toHaveCount(1);
  await expect(rotate).toBeVisible();
  await expect(rotate).toHaveAttribute('aria-label',name);
  await expect(rotate).toHaveAttribute('title',name);
  const section=rotate.locator('xpath=ancestor::*[self::section or self::details][1]');
  await expect(section.locator('h3, h4, summary').first()).toHaveText(lang==='en'?/^DOCUMENT · MM$/:/^DOCUMENTO · MM$/);
  await rotate.click();
 });
}
