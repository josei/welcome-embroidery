import {expect} from '@playwright/test';

// Opens the Studio view of the default design. The view switch is used wherever it is drawn (desktop, tablet); on a phone the
// Menu's View group holds it. The design must be compiled first, so the wait is for the sewing-ready readout.
export async function openStudio(page){
 await expect.poll(()=>page.evaluate(()=>{
  const c=document.querySelector('#count');
  if(!c) return '';
  const labels=[...c.querySelectorAll('.figure[aria-label]')].map(e=>e.getAttribute('aria-label'));
  return [c.textContent,...labels].join(' ');
 }),{timeout:15000}).toMatch(/Ready to sew|listo para bordar/);

 const views=page.locator('[data-view=studio]');
 let clicked=false;
 for(let i=0;i<await views.count();i++){
  if(await views.nth(i).isVisible()){await views.nth(i).click();clicked=true;break;}
 }
 if(!clicked){
  await page.locator('#phoneMenu').click();
  const view=page.locator('#menuSection-View');
  if(await view.getAttribute('aria-expanded')==='false') await view.click();
  await page.locator('#menuView-studio').click();
 }
 await expect(page.locator('#studio')).toBeVisible({timeout:8000});
}
