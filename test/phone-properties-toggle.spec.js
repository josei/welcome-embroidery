import {test,expect} from '@playwright/test';

// The Properties toggle in the Layers header is the sliders icon alone, the same glyph the desktop inspector and the Menu use.
// Its name stays "Properties" (or "Propiedades") for screen readers and its tooltip. The expanded state shows as the pressed tint.
// The toggle renders only where the inspector folds below the canvas (a short window, 500 px tall or less); at phone and tablet
// sizes it is hidden by layout, so those sizes are checked on the markup alone. The Layers sheet heading stays words.

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

const names={en:'Properties',es:'Propiedades'};
const hiddenSizes=[[390,844],[844,390],[768,1024]];

for(const [w,h] of hiddenSizes) for(const lang of ['en','es']) test(`Properties toggle markup is an icon with its word as label at ${w}x${h} (${lang})`,async({page})=>{
 await page.setViewportSize({width:w,height:h});
 await page.goto(`/?lang=${lang}`);
 const toggle=page.locator('.layers-head .inspector-toggle');
 expect(await toggle.count()).toBe(1);
 expect(await toggle.evaluate(e=>e.textContent.trim()),'no visible text').toBe('');
 expect(await toggle.locator('svg use').getAttribute('href'),'sliders icon').toBe('#i-sliders');
 expect(await toggle.getAttribute('aria-label')).toBe(names[lang]);
 expect(await toggle.getAttribute('title')).toBe(names[lang]);
});

// A landscape tablet (1024x768) has the portrait tablet's composition: Layers and Properties are both open in one right-hand column,
// so the Layers header has no toggle to show, press or fold.
for(const lang of ['en','es']) test(`no Properties toggle at 1024x768: Layers and Properties are both open (${lang})`,async({page})=>{
 await page.setViewportSize({width:1024,height:768});
 await page.goto(`/?lang=${lang}`);
 await expect(page.locator('#layersSheet')).toBeVisible();
 await expect(page.locator('#inspector')).toBeVisible();
 await expect(page.locator('.layers-head .inspector-toggle')).toBeHidden();
 const headingText=(await page.locator('.layers-head h2').textContent())?.trim();
 expect(headingText,'Layers heading stays as words').toBeTruthy();
});
