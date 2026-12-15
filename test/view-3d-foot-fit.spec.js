import {test,expect} from '@playwright/test';

// The desktop 3D view's foot holds the playback bar and the five 3D tiles. Where the foot is narrow the tiles take a row of their
// own above the track, so the track never runs under a tile, the summary is not clipped, and the status row stays in the window.
const SIZES=[[1024,768],[1180,800],[1280,800],[1366,768],[1440,900]];

const measure=page=>page.evaluate(()=>{
 const rect=el=>{const b=el.getBoundingClientRect();return {left:b.left,top:b.top,right:b.right,bottom:b.bottom};};
 const tiles=[...document.querySelectorAll('#previewTiles .chrome-tile')].map(tile=>{
  const b=tile.getBoundingClientRect();
  const hit=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);
  return {id:tile.id,hitsTile:Boolean(hit&&(hit===tile||tile.contains(hit)))};
 });
 const summary=document.getElementById('playbackSummary');
 const status=document.querySelector('.layout main>footer #cursorPosition');
 const footer=document.querySelector('.layout main>footer');
 return {
  tiles,
  summaryClipped:summary.scrollWidth>summary.clientWidth,
  statusBottom:status.getBoundingClientRect().bottom,
  footerBottom:footer.getBoundingClientRect().bottom,
  viewport:window.innerHeight,
  pageScrolls:document.scrollingElement.scrollHeight>window.innerHeight+0.5,
 };
});

for(const lang of ['es','en']){
 for(const [w,h] of SIZES){
  test(`${w}x${h} ${lang}: after playback each tile takes its clicks and the status row is in the window`,async({page})=>{
   const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));
   test.skip(!webgl,'WebGL2 is not available in this browser');
   await page.setViewportSize({width:w,height:h});
   await page.goto(lang==='en'?'/?lang=en':'/?lang=es');
   await page.locator('button[data-view="preview"]:visible').first().click();
   await expect(page.locator('#preview3d')).toHaveAttribute('data-instances',/^[1-9]\d*$/,{timeout:8000});
   await page.locator('#play').click();
   await page.waitForTimeout(1500);
   const m=await measure(page);
   for(const tile of m.tiles)expect(tile.hitsTile,`${tile.id} takes the click at its centre`).toBe(true);
   expect(m.summaryClipped,'playback summary is not clipped').toBe(false);
   expect(m.statusBottom,'status row is inside the window').toBeLessThanOrEqual(m.viewport);
   expect(m.footerBottom,'footer is inside the window').toBeLessThanOrEqual(m.viewport+0.5);
   expect(m.pageScrolls,'page does not need scrolling').toBe(false);
  });
 }
}

test('1280x800 es: the 3D foot after playback', async ({page}) => {
 const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));
 test.skip(!webgl,'WebGL2 is not available in this browser');
 await page.setViewportSize({width:1280,height:800});
 await page.goto('/?lang=es');
 await page.locator('button[data-view="preview"]:visible').first().click();
 await expect(page.locator('#preview3d')).toHaveAttribute('data-instances',/^[1-9]\d*$/,{timeout:8000});
 await page.locator('#play').click();
 await page.waitForTimeout(1500);
 await page.screenshot({path:'test-results/view-3d-foot-es-1280x800.png'});
});
