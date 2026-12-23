import {test,expect} from '@playwright/test';

// A desktop drop-down list taller than the window scrolls inside itself, so its last rows stay reachable on short windows.
// Desktop menus exist above 1100 px wide (narrower widths use the tablet Menu), so the sizes are wide and short.
const SIZES=[[1280,800],[1280,600]];

for(const lang of ['en','es']) for(const [width,height] of SIZES){
 test.describe(`desktop menus at ${width}x${height} (${lang})`,()=>{
  test.use({viewport:{width,height}});
  test.beforeEach(async({page})=>{
   await page.addInitScript(l=>localStorage.setItem('welcome.lang',l),lang);
   await page.goto('/');
   await expect(page.locator('html')).toHaveAttribute('lang',lang);
   await page.locator('#rect').click();
  });

  for(const id of ['fileMenu','editMenu','arrangeMenu']){
   test(`${id} fits the window and its last row can be reached and clicked`,async({page})=>{
    await page.locator(`#${id}`).click();
    const list=page.locator(`#${id}List`);
    await expect(list).toBeVisible();
    const box=await list.boundingBox();
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y+box.height).toBeLessThanOrEqual(height);
    // Keyboard: End moves focus to the last enabled row and brings it into the list's view.
    const items=list.locator('[role="menuitem"]:not(:disabled)');
    const last=items.last();
    await items.first().focus();
    await page.keyboard.press('End');
    await expect(last).toBeFocused();
    await expect(last).toBeInViewport();
    // Mouse: wheel over the list until it reaches the bottom, then the last row is clicked and the menu closes.
    await list.hover();
    for(let i=0;i<20 && !(await list.evaluate(el=>el.scrollTop+el.clientHeight>=el.scrollHeight-1));i++) await page.mouse.wheel(0,400);
    await expect(last).toBeInViewport();
    await last.click();
    await expect(list).toHaveCount(0);
   });
  }

  test(`the Arrange list scrolls inside itself when it is taller than the window (${lang})`,async({page})=>{
   await page.locator('#arrangeMenu').click();
   const overflow=await page.locator('#arrangeMenuList').evaluate(el=>({scroll:el.scrollHeight,client:el.clientHeight,overflowY:getComputedStyle(el).overflowY}));
   expect(overflow.overflowY).toBe('auto');
   if(height<700) expect(overflow.scroll).toBeGreaterThan(overflow.client);
  });
 });
}
