import {test,expect} from '@playwright/test';

// The phone Menu lists each command once: Export is the top bar's split button, so an open Menu shows exactly one
// Export control, and that control still opens the Export dialog. Checked at the four phone and tablet sizes in both
// languages.
const SIZES=[[360,640],[390,844],[844,390],[768,1024]];
const LANGS=[['es','es-ES'],['en','en-US']];

for(const [w,h] of SIZES) for(const [lang,label] of LANGS) test(`Export appears once with the phone Menu open at ${w}x${h} ${label}`,async({page})=>{
 await page.addInitScript(()=>{delete window.showSaveFilePicker;});
 await page.setViewportSize({width:w,height:h});
 await page.goto(`/?lang=${lang}`);
 await page.locator('#phoneMenu').click();
 await expect(page.locator('#phoneMenuList')).toBeVisible();
 const exportName=lang==='es'?/^Exportar$/:/^Export$/;
 const menuRows=page.locator('#phoneMenuList').getByRole('button',{name:exportName});
 const menuDataRows=page.locator('#phoneMenuList [data-command="menuExport"]');
 const topBar=page.locator('#export');
 const controls=(await menuRows.count())+(await menuDataRows.count())+(await topBar.count());
 expect(await menuRows.count(),'no Export row inside the open Menu').toBe(0);
 expect(await menuDataRows.count(),'no menuExport row in the open Menu').toBe(0);
 expect(await topBar.count(),'one Export control in the top bar').toBe(1);
 expect(controls,'Export appears exactly once on screen').toBe(1);
 await page.locator('#export').click();
 await expect(page.locator('#exportDialog')).toHaveJSProperty('open',true);
});
