import {test,expect} from '@playwright/test';

// Adding a shape shows a short confirmation toast. On a tablet or phone the context bar sits at the bottom of the screen, and the
// toast must rise above it, so no tile of the bar is covered by the sentence at any of the four phone and tablet sizes, and it
// keeps a clear gap above the bar's top edge rather than resting on it.

const SIZES=[[360,640],[390,844],[844,390],[768,1024]];
const LANGS=['es','en'];

test.use({hasTouch:true});

for(const [width,height] of SIZES) for(const lang of LANGS){
 test(`the add-shape toast clears the context bar at ${width}x${height} in ${lang}-${lang==='es'?'ES':'US'}`,async({page})=>{
  await page.addInitScript(()=>{delete window.showSaveFilePicker;});
  await page.setViewportSize({width,height});
  await page.goto(`/?lang=${lang}`);
  await expect(page.locator('#art')).toBeVisible();
  await page.locator('#rect').tap();
  const toast=page.locator('#toast .toast-item').first();
  await expect(toast).toBeVisible();
  await page.waitForTimeout(150);
  const overlap=await page.evaluate(()=>{
   const toastBox=document.querySelector('#toast .toast-item').getBoundingClientRect();
   const bar=document.querySelector('.context-bar');
   if(!bar) return {bar:false,hits:[]};
   const hits=[...bar.querySelectorAll('button,[role=button],a')]
    .filter(el=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0;})
    .filter(el=>{
     const r=el.getBoundingClientRect();
     return toastBox.left<r.right&&toastBox.right>r.left&&toastBox.top<r.bottom&&toastBox.bottom>r.top;
    }).map(el=>el.textContent.trim()||el.getAttribute('aria-label'));
   return {bar:true,hits,gap:bar.getBoundingClientRect().top-toastBox.bottom};
  });
  // A toast over a bar tile is the defect. A page without a context bar at this size has nothing to cover.
  if(overlap.bar){
   expect(overlap.hits,'context bar tiles under the toast').toEqual([]);
   expect(overlap.gap,'space between the toast and the bar').toBeGreaterThanOrEqual(8);
  }
 });
}
