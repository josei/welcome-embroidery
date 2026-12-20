import {test,expect} from '@playwright/test';

// The sewing-tip switches in Settings are the form's shared switch, so a checked one takes the product's teal, the same
// colour as every other on-state switch, rather than the browser's default blue.

test('a checked sewing-tip switch in Settings uses the product teal at 1440x900',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto('/?lang=en');
 await expect(page.locator('.segmented button.active')).toBeVisible();
 await page.locator('#settingsBtn').click();
 await expect(page.locator('#settingsDialog')).toBeVisible();
 const tick=page.locator('#tipsList input[type=checkbox]').first();
 await expect(tick).toBeVisible();
 const colours=await page.evaluate(()=>{
  const sw=document.querySelector('#tipsList input[type=checkbox]');
  const probe=document.createElement('div');
  probe.style.background='var(--teal)';
  document.body.append(probe);
  const teal=getComputedStyle(probe).backgroundColor;
  probe.remove();
  return {checked:sw.checked,background:getComputedStyle(sw).backgroundColor,teal,native:getComputedStyle(sw).appearance};
 });
 expect(colours.checked).toBe(true);
 expect(colours.background).toBe(colours.teal);
 expect(colours.native).toBe('none');
});
