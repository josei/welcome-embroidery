import {expect} from '@playwright/test';

// Opens the 3D preview of the default design once the page reports it is ready to sew. On a phone the sentence is only the
// figure's aria-label, not text, so both the count's text and the figure's label are read. Either language counts.
const readyText=page=>page.evaluate(()=>{
 const c=document.querySelector('#count');
 if(!c) return '';
 const labels=[...c.querySelectorAll('.figure[aria-label]')].map(e=>e.getAttribute('aria-label'));
 return [c.textContent,...labels].join(' ');
});

// Opens the 3D preview. A visible view switch is used wherever it is drawn (tablet, desktop); otherwise the phone Menu's
// View group holds it.
export async function open3d(page){
 await expect.poll(()=>readyText(page),{timeout:15000}).toMatch(/Ready to sew|listo para bordar/);

 const views=page.locator('[data-view=preview]');
 let clicked=false;
 for(let i=0;i<await views.count();i++){
  if(await views.nth(i).isVisible()){await views.nth(i).click();clicked=true;break;}
 }
 if(!clicked){
  // The phone Menu folds its groups, so the View group is opened by its heading before the switch can be reached.
  await page.locator('#phoneMenu').click();
  const view=page.locator('#menuSection-View');
  if(await view.getAttribute('aria-expanded')==='false') await view.click();
  await page.locator('#menuView-preview').click();
 }

 await expect(page.locator('#preview3d')).toHaveAttribute('data-instances',/^[1-9]\d*$/,{timeout:8000});
}
