import {test,expect} from '@playwright/test';

// The four corner-radius fields name their corner in full, in both languages, and each field's accessible name is the full
// corner name. Their rows show the corner in words (Top-left corner), so no field is known only by an abbreviation.
const CORNERS=[
 {id:'radiusTL',en:'Top-left corner radius (mm)',es:'Radio de esquina superior izquierda (mm)'},
 {id:'radiusTR',en:'Top-right corner radius (mm)',es:'Radio de esquina superior derecha (mm)'},
 {id:'radiusBR',en:'Bottom-right corner radius (mm)',es:'Radio de esquina inferior derecha (mm)'},
 {id:'radiusBL',en:'Bottom-left corner radius (mm)',es:'Radio de esquina inferior izquierda (mm)'},
];

for(const [lang,key] of [['en','en'],['es','es']]){
 for(const width of [1280,1024]){
  test(`corner radius fields name their corner in ${lang} at ${width}px`,async({page})=>{
   await page.setViewportSize({width,height:800});
   await page.goto(`/?lang=${lang}`);
   await page.locator('#rect').click();
   await expect(page.locator('#radiusTL')).toBeVisible();
   for(const c of CORNERS){
    const field=page.locator(`#${c.id}`);
    await expect(field).toHaveAccessibleName(key==='es'?c.es:c.en);
   }
  });
 }
}
