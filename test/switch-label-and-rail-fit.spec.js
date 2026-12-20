import {test,expect} from '@playwright/test';

// The desktop Properties switch words keep their own width in English and Spanish, and a tall tool rail stops above the zoom bar.
// Phones and tablets show the form's knob switches, which have no word.
const PANEL_SIZES=[[375,667],[390,844],[768,1024],[1024,768]];

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

for(const lang of ['en','es']){
 for(const [width,height] of PANEL_SIZES){
  test(`switch words are not squeezed in the Properties panel at ${width}x${height} (${lang})`,async({page})=>{
   await page.setViewportSize({width,height});
   await page.goto(lang==='en'?'/':'/?lang=es');
   await page.locator('#rect').click();
   if(width<=600){
    await page.locator('#barProperties').click();
   }
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const words=page.locator('span.switch-state:visible');
   // On phones and tablets, and on a 1024 px tablet, the Properties form's switches are knobs with no word beside them, so no word shows there.
   if(width<=1024){
    expect(await words.count(),'no switch word beside a switch on the form layout').toBe(0);
    await expect(page.locator('#secStitch input[role=switch]').first(),'a Stitch switch is shown').toBeAttached();
    return;
   }
   expect(await words.count(),'at least one switch word is shown').toBeGreaterThan(0);
   const sizes=await words.evaluateAll(els=>els.map(e=>[e.scrollWidth,e.clientWidth]));
   for(const [scroll,client] of sizes) expect(scroll,'switch word fits its box').toBeLessThanOrEqual(client);
  });
 }
}

test('a tall tool rail stops above the zoom bar at 1024x768',async({page})=>{
 await page.setViewportSize({width:1024,height:768});
 await page.goto('/');
 await page.locator('#rect').click();
 await page.evaluate(()=>{const spacer=document.createElement('div');spacer.style.height='900px';document.querySelector('.canvas .tool-rail').appendChild(spacer);});
 const boxes=await page.evaluate(()=>{
  const box=e=>{const b=e.getBoundingClientRect();return {x:b.x,y:b.y,right:b.right,bottom:b.bottom};};
  // A tablet has no floating zoom bar: its zoom controls sit in the context bar under the canvas.
  return {rail:box(document.querySelector('.canvas .tool-rail')),zoom:[...document.querySelectorAll('.canvas .zoombar button, .context-bar .context-zoom button')].filter(e=>e.getClientRects().length).map(box)};
 });
 expect(boxes.zoom.length,'zoom controls are shown').toBeGreaterThan(0);
 for(const z of boxes.zoom){
  const overlaps=boxes.rail.x<z.right&&z.x<boxes.rail.right&&boxes.rail.y<z.bottom&&z.y<boxes.rail.bottom;
  expect(overlaps,'tool rail does not overlap a zoom control').toBe(false);
 }
});
