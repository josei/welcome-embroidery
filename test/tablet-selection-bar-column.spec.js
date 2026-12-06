import {test,expect} from '@playwright/test';

// On a tablet the selection commands are the context bar under the canvas, one row in both orientations, as on the phone. Its
// buttons and icons share one centre line (horizontal), its first button has no divider before it, and the bar sits below the
// canvas rather than over it.
test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

for(const [width,height] of [[768,1024],[1024,768]]) test(`the tablet context bar has one centre line, no leading divider and sits under the canvas at ${width}x${height}`,async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.setViewportSize({width,height});
 await page.goto('/');
 await page.locator('#rect').click();
 await expect(page.locator('.context-bar')).toBeVisible();

 const geometry=await page.evaluate(()=>{
  const box=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,cx:r.left+r.width/2,cy:r.top+r.height/2};};
  const bar=document.querySelector('.context-bar');
  const buttons=[...bar.querySelectorAll('button')].filter(b=>b.getBoundingClientRect().width>0);
  const icons=buttons.map(b=>b.querySelector('svg')).filter(Boolean);
  return {
   bar:box(bar),
   canvas:box(document.querySelector('.canvas')),
   buttonCentres:buttons.map(b=>box(b).cy),
   iconCentres:icons.map(i=>box(i).cy),
   firstDividerHidden:['none','normal'].includes(getComputedStyle(buttons[0],'::before').content),
  };
 });

 expect(geometry.buttonCentres.length,'the bar has buttons').toBeGreaterThan(1);
 const spread=xs=>Math.max(...xs)-Math.min(...xs);
 expect(spread(geometry.buttonCentres),'every button shares one centre line').toBeLessThanOrEqual(1);
 expect(spread(geometry.iconCentres),'every icon shares one centre line').toBeLessThanOrEqual(1);
 expect(geometry.firstDividerHidden,'no divider at the top of the bar').toBe(true);
 expect(geometry.bar.top,'the bar sits under the canvas').toBeGreaterThanOrEqual(geometry.canvas.bottom-0.5);
 expect(errors).toEqual([]);
});
