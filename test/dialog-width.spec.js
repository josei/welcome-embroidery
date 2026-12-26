import {test,expect} from '@playwright/test';

// Every dialog except the command palette is the Export dialog's width at the phone and tablet sizes. Each one's form starts
// at the heading's left edge, every block in the form (rows, fields, the footer button) starts there too, and no dialog
// scrolls sideways.

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

const DIALOGS=['exportDialog','traceDialog','saveAsDialog','settingsDialog','keysDialog','restoreDialog','discardDialog','fontsDialog','agentDialog','messagesDialog','issuesSheet'];
const SIZES=[{width:844,height:390},{width:768,height:1024}];

async function measure(page,lang){
 return page.evaluate((ids)=>{
  const out={};
  for(const id of ids){
   const d=document.getElementById(id);
   if(!d){out[id]=null;continue;}
   d.showModal();
   const b=d.getBoundingClientRect();
   const form=d.querySelector('form');
   const head=d.querySelector('h2');
   out[id]={
    width:b.width,
    formLeft:form?form.getBoundingClientRect().left-b.left+parseFloat(getComputedStyle(form).paddingLeft):null,
    // The left edge of every visible block in the form: rows, fields, the footer's button. Each one starts at the heading's edge.
    blockLefts:form?[...form.children].filter(c=>c.getClientRects().length&&!c.hidden).map(c=>c.getBoundingClientRect().left-b.left):[],
    headingLeft:head?head.getBoundingClientRect().left-b.left:null,
    scrollsSideways:d.scrollWidth>d.clientWidth+1,
   };
   d.close();
  }
  out.pageSideways=document.documentElement.scrollWidth>document.documentElement.clientWidth+1;
  return out;
 },DIALOGS);
}

for(const lang of ['es','en']) for(const size of SIZES){
 test(`every dialog is Export's width, with its form at the heading's left edge, at ${size.width}x${size.height} (${lang})`,async({page})=>{
  await page.setViewportSize(size);
  await page.goto(`/?lang=${lang}`);
  await expect(page.locator('.canvas')).toBeVisible();
  const m=await measure(page,lang);
  const exportWidth=m.exportDialog.width;
  for(const id of DIALOGS){
   expect(m[id],`${id} exists`).not.toBeNull();
   expect(m[id].width,`${id} width`).toBeCloseTo(exportWidth,0);
   expect(m[id].formLeft,`${id} form left edge`).toBeCloseTo(m[id].headingLeft,0);
   for(const left of m[id].blockLefts) expect(left,`${id} block left edge`).toBeCloseTo(m[id].headingLeft,0);
   expect(m[id].scrollsSideways,`${id} scrolls sideways`).toBe(false);
  }
  expect(m.pageSideways,'page scrolls sideways').toBe(false);
 });
}
