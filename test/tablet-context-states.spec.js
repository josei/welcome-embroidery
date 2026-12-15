import {test,expect} from '@playwright/test';
import {mkdirSync} from 'node:fs';

// A tablet tile shows a press as the desktop's pressed mint fill, with no edge. A keyboard focus keeps a clear fill with the
// teal outline, so a pressed tile and a focused tile read as different controls.
test('a pressed context-bar tile differs from a focused one at 768x1024',async({page})=>{
 await page.setViewportSize({width:768,height:1024});
 await page.goto('/');
 const tile=page.locator('#zoomIn');
 await expect(tile).toBeVisible();
 const read=()=>tile.evaluate(e=>{const s=getComputedStyle(e);return {bg:s.backgroundColor,shadow:s.boxShadow,outline:s.outlineStyle};});
 const box=await tile.boundingBox();
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
 await page.mouse.down();
 const pressed=await read();
 await page.mouse.up();
 await page.mouse.move(0,0);
 await tile.focus();
 await page.keyboard.press('Shift+Tab');
 await page.keyboard.press('Tab');
 const focused=await read();
 expect(pressed.bg).not.toBe(focused.bg);
 expect(pressed.shadow).toBe('none');
 expect(focused.outline).toBe('solid');
});

// Captures of each control's hover, focus and pressed states on the tablet: the view switch, the zoom and context-bar tiles,
// and the playback controls on Stitches and 3D. Written as PNG crops to test-results/tablet-states/ (gitignored).
const CAPTURES=[
 {name:'portrait-en',locale:'en-US',w:768,h:1024},
 {name:'portrait-es',locale:'es-ES',w:768,h:1024},
 {name:'landscape-en',locale:'en-US',w:1024,h:768},
 {name:'landscape-es',locale:'es-ES',w:1024,h:768},
];
const DIR='test-results/tablet-states';

// Holds the pointer on the element for a pressed capture, then releases it. Each state is cropped to `area`, the bar or
// strip the control sits in, so the crop shows the control in its neighbourhood.
async function captureStates(page,target,name,area){
 const el=page.locator(target).first();
 const shot=area??el;
 const b=await el.boundingBox();
 await page.mouse.move(b.x+b.width/2,b.y+b.height/2);
 await page.waitForTimeout(50);
 await shot.screenshot({path:`${DIR}/${name}-hover.png`});
 await page.mouse.move(0,0);
 await el.focus();
 await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab');
 await shot.screenshot({path:`${DIR}/${name}-focus.png`});
 await el.evaluate(e=>e.blur());
 await page.mouse.move(b.x+b.width/2,b.y+b.height/2);
 await page.mouse.down();
 await shot.screenshot({path:`${DIR}/${name}-pressed.png`});
 await page.mouse.up();
 await page.mouse.move(0,0);
}

for(const c of CAPTURES){
 test(`tablet control states are captured (${c.name})`,async({browser,baseURL})=>{
  const ctx=await browser.newContext({baseURL,locale:c.locale,viewport:{width:c.w,height:c.h},hasTouch:false});
  const page=await ctx.newPage();
  await page.goto('/');
  mkdirSync(DIR,{recursive:true});
  const bar=page.locator('.context-bar').first();
  await expect(bar).toBeVisible();
  for(const sel of ['#zoomIn','#zoomOut','#zoomPct','#handTool','#zoomFit','#zoomAll']){
   const el=page.locator(sel).first();
   if(!(await el.isVisible())) continue;
   await captureStates(page,sel,`${c.name}-${sel.slice(1)}`,bar);
  }
  // The view switch has its own strip above the canvas.
  const strip=page.locator('[role="group"]:has(> button[data-view])').first();
  for(const view of ['design','stitches','preview']){
   await captureStates(page,`[data-view=${view}]`,`${c.name}-view-${view}`,strip);
  }
  // Playback controls exist only on Stitches and 3D.
  for(const view of ['stitches','preview']){
   await page.locator(`[data-view=${view}]`).first().click();
   const play=page.locator('.playback-bar').first();
   await expect(play).toBeVisible();
   for(const sel of ['#resetPlayback','#play']){
    await captureStates(page,sel,`${c.name}-${view}-${sel.slice(1)}`,play);
   }
  }
  await ctx.close();
 });
}

// The desktop's pressed controls, for comparison with the tablet tiles. Writes crops and each control's pressed style.
test('desktop pressed controls are captured for comparison',async({browser,baseURL})=>{
 const ctx=await browser.newContext({baseURL,locale:'en-US',viewport:{width:1600,height:1000},hasTouch:false});
 const page=await ctx.newPage();
 await page.goto('/');
 mkdirSync(DIR,{recursive:true});
 const styles={};
 for(const sel of ['#zoomIn','#export']){
  const el=page.locator(sel).first();
  if(!(await el.isVisible())) continue;
  const b=await el.boundingBox();
  await page.mouse.move(b.x+b.width/2,b.y+b.height/2);
  await page.mouse.down();
  styles[sel]=await el.evaluate(e=>{const s=getComputedStyle(e);return {bg:s.backgroundColor,shadow:s.boxShadow};});
  await el.locator('xpath=..').screenshot({path:`${DIR}/desktop-${sel.slice(1)}-pressed.png`});
  await page.mouse.up();
  await page.mouse.move(0,0);
 }
 const {writeFileSync}=await import('node:fs');
 writeFileSync(`${DIR}/desktop-pressed-styles.json`,JSON.stringify(styles,null,1));
 await ctx.close();
});

// A pressed tablet tile takes the same fill as the desktop chrome tile when it is pressed, so the two read as one control.
test('a pressed context-bar tile matches the desktop chrome tile press at 768x1024',async({browser,baseURL})=>{
 const pressedFill=async(page,selector)=>{
  const el=page.locator(selector).first();
  await expect(el).toBeVisible();
  const b=await el.boundingBox();
  await page.mouse.move(b.x+b.width/2,b.y+b.height/2);
  await page.mouse.down();
  const bg=await el.evaluate(e=>getComputedStyle(e).backgroundColor);
  await page.mouse.up();
  await page.mouse.move(0,0);
  return bg;
 };
 const desktop=await browser.newContext({baseURL,locale:'en-US',viewport:{width:1600,height:1000},hasTouch:false});
 const desktopPage=await desktop.newPage();
 await desktopPage.goto('/');
 const desktopBg=await pressedFill(desktopPage,'#zoomIn');
 await desktop.close();

 const tablet=await browser.newContext({baseURL,locale:'en-US',viewport:{width:768,height:1024},hasTouch:false});
 const tabletPage=await tablet.newPage();
 await tabletPage.goto('/');
 const tabletBg=await pressedFill(tabletPage,'#zoomIn');
 await tablet.close();

 expect(tabletBg).toBe(desktopBg);
});

// The playback button's press uses the desktop primary button's pressed style, which differs from its hover.
test('a pressed play button differs from its hover at 768x1024',async({page})=>{
 await page.setViewportSize({width:768,height:1024});
 await page.goto('/');
 await page.locator('[data-view=stitches]').first().click();
 const play=page.locator('#play').first();
 await expect(play).toBeVisible();
 const box=await play.boundingBox();
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
 await page.waitForTimeout(50);
 const hover=await play.evaluate(e=>{const s=getComputedStyle(e);return {bg:s.backgroundColor,shadow:s.boxShadow};});
 await page.mouse.down();
 const pressed=await play.evaluate(e=>{const s=getComputedStyle(e);return {bg:s.backgroundColor,shadow:s.boxShadow};});
 await page.mouse.up();
 await page.mouse.move(0,0);
 expect(pressed.bg).not.toBe(hover.bg);
 expect(pressed.shadow).not.toBe('none');
});
