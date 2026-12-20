import {test,expect} from '@playwright/test';
import {revealMenuRow} from './menu-reveal.js';

// The footer of Export is one style at every size: the same computed button style, and one row of a status line and Download. Settings and the keyboard shortcut sheet have no footer: their Close is the × in the heading row. Every dialog's
// body keeps a 24 px side margin at every size.

const SIZES=[{width:390,height:844},{width:768,height:1024},{width:1440,height:900}];
const DIALOGS=[
 {name:'Settings',open:'#settingsBtn',menu:'menuSettings',dialog:'#settingsDialog',body:'h2'},
 {name:'Export',open:'#export',dialog:'#exportDialog',body:'h2'},
 {name:'Keyboard shortcuts',open:'#helpBtn',menu:'menuKeys',dialog:'#keysDialog',body:'h2'},
];

const FOOTER_DIALOG=DIALOGS[1];

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

async function footerAt(page,size,dialog){
 await page.setViewportSize(size);
 await page.goto('/?lang=en');
 await expect(page.locator('.canvas')).toBeVisible();
 const opener=page.locator(dialog.open);
 if(await opener.isVisible())await opener.click();
 else if(dialog.menu){
  await page.locator('#phoneMenu').click();
  await (await revealMenuRow(page.locator('#phoneMenuList'),dialog.menu)).click();
 } else await opener.evaluate(el=>el.click());
 await expect(page.locator(`${dialog.dialog}[open]`)).toHaveCount(1);
 const m=await page.evaluate(({sel,body})=>{
  const d=document.querySelector(sel);
  const dr=d.getBoundingClientRect();
  const buttons=[...d.querySelectorAll('.dialog-actions button, .export-foot button')];
  const last=buttons[buttons.length-1];
  const cs=last?getComputedStyle(last):null;
  const style={};
  if(cs)for(const p of ['display','minHeight','fontSize','fontWeight','padding','borderRadius','textAlign','backgroundColor','color','borderTopWidth'])style[p]=cs[p];
  const bodyEl=d.querySelector(body);
  const bodyLeft=bodyEl.getBoundingClientRect().left-dr.left;
  const stacked=buttons.length<2||buttons[0].getBoundingClientRect().bottom<=buttons[1].getBoundingClientRect().top;
  const widths=buttons.map(b=>Math.round(b.getBoundingClientRect().width));
  const footer=d.querySelector('.dialog-actions, .export-foot');
  const footerW=footer?Math.round(footer.getBoundingClientRect().width):0;
  const field=d.querySelector('#exportFileStem');
  const fieldW=field?Math.round(field.getBoundingClientRect().width):0;
  return {style,bodyLeft,stacked,widths,footerW,fieldW,count:buttons.length,height:last?Math.round(last.getBoundingClientRect().height):0};
 },{sel:dialog.dialog,body:dialog.body});
 await page.keyboard.press('Escape');
 await expect(page.locator(dialog.dialog)).toBeHidden();
 return m;
}

test('the Export footer button style is the same at every size',async({page})=>{
 const styles={};
 for(const size of SIZES) {
  const m=await footerAt(page,size,FOOTER_DIALOG);
  styles[`${FOOTER_DIALOG.name} ${size.width}`]=m.style;
 }
 // Export's footer is its one Download button, so that is the button compared.
 const reference=styles[`${FOOTER_DIALOG.name} 1440`];
 for(const [key,style] of Object.entries(styles)) expect(style,key).toEqual(reference);
});

test('the Export footer is one row at every size: the status line beside Download, Download at the right edge',async({page})=>{
 for(const size of SIZES) {
  await page.setViewportSize({width:size.width,height:size.height});
  await page.goto('/?lang=en');
  await expect(page.locator('.canvas')).toBeVisible();
  await page.locator('#export').click();
  await expect(page.locator('#exportDialog[open]')).toHaveCount(1);
  const m=await page.evaluate(()=>{
   const foot=document.querySelector('#exportDialog .export-foot');
   const status=foot.querySelector('.export-status').getBoundingClientRect();
   const download=document.querySelector('#download').getBoundingClientRect();
   const f=foot.getBoundingClientRect();
   return {rowCentres:Math.abs((status.top+status.bottom)/2-(download.top+download.bottom)/2),
    rightGap:Math.abs(f.right-download.right),height:download.height};
  });
  expect(m.rowCentres,`Export footer row at ${size.width}`).toBeLessThan(8);
  expect(m.rightGap,`Download at the right edge at ${size.width}`).toBeLessThan(2);
  expect(m.height,`Download touch height at ${size.width}`).toBeGreaterThanOrEqual(44);
  await page.keyboard.press('Escape');
 }
});

test('the dialog content has a 24 px side margin in every dialog at every size',async({page})=>{
 for(const size of SIZES) for(const dialog of DIALOGS){
  // Phones do not list Keyboard shortcuts in their Menu, so that dialog has no phone surface to check.
  if(size.width===390&&dialog.name==='Keyboard shortcuts')continue;
  const m=await footerAt(page,size,dialog);
  expect(m.bodyLeft,`${dialog.name} body margin at ${size.width}`).toBeCloseTo(24,0);
 }
});
