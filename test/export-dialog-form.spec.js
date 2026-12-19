import {test,expect} from '@playwright/test';

// The Export dialog is one form: a header that never scrolls, a body that is the only scroller, and a footer with one
// status line and the primary button. The header's × and title stay in view at every size, even after the body is scrolled
// to its end. Each size is checked in both languages.

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

const SIZES=[[360,640],[390,844],[844,390],[768,1024],[1440,900]];

// Restores a design whose one rectangle runs 86.5 mm past a 267.4 by 200 mm hoop, so export is blocked.
async function openOverrunDesign(page,lang){
 const {initialDocument,applyOperations}=await import('../src/engine.js');
 const doc=initialDocument();doc.objects=[];doc.hoop=267.4;doc.hoopH=200;doc.name='Probe';doc.revision=1;
 applyOperations(doc,[{op:'add_shape',id:'s0',kind:'rect',x:200,y:0,width:20,height:15.1,thread:'#cc3333',stitch:'fill'}]);
 doc.objects[0].name='Wildflower';
 await page.goto(`/?lang=${lang}`);
 await page.evaluate(d=>localStorage.setItem('welcome.autosave:'+sessionStorage.getItem('welcome.tabId'),JSON.stringify({doc:d,clean:false,savedAt:Date.now()})),doc);
 await page.reload();
 await page.locator('#restoreYes').click();
 await expect(page.locator('.object-row')).toHaveCount(1);
}

async function openExport(page,width,height,lang){
 await page.setViewportSize({width,height});
 await page.goto(`/?lang=${lang}`);
 await expect(page.locator('.canvas')).toBeVisible();
 await page.locator('#export').click();
 await expect(page.locator('#exportDialog')).toBeVisible();
}

for(const lang of ['en','es']) for(const [width,height] of SIZES){
 test(`the header stays in view after the body scrolls to its end at ${width}x${height} (${lang})`,async({page})=>{
  await openExport(page,width,height,lang);
  await page.locator('#exportDialog .export-body').evaluate(el=>{el.scrollTop=el.scrollHeight;});
  const m=await page.evaluate(()=>{
   const inside=el=>{const b=el.getBoundingClientRect();return b.top>=0&&b.bottom<=window.innerHeight&&b.left>=0&&b.right<=window.innerWidth;};
   return {close:inside(document.querySelector('#exportDialog .close-control')),title:inside(document.querySelector('#exportDialog h2'))};
  });
  expect(m.close,'the × is in view').toBe(true);
  expect(m.title,'the title is in view').toBe(true);
 });

 test(`the body holds only form rows and section headings, and the footer one status line at ${width}x${height} (${lang})`,async({page})=>{
  await openExport(page,width,height,lang);
  const m=await page.evaluate(()=>{
   const body=document.querySelector('#exportDialog .export-body');
   const loose=[];
   const walker=document.createTreeWalker(body,NodeFilter.SHOW_TEXT);
   for(let n=walker.nextNode();n;n=walker.nextNode()){
    if(!n.textContent.trim())continue;
    const el=n.parentElement;
    if(el.closest('[hidden]'))continue;
    if(el.closest('select,option,button'))continue;
    if(!el.closest('.form-row,.section-heading'))loose.push(n.textContent.trim());
   }
   const captionsInControls=document.querySelectorAll('#exportDialog .form-control p, #exportDialog .form-control .form-caption').length;
   const footer=[...document.querySelector('#exportDialog .export-foot').children].filter(c=>c.tagName!=='BUTTON');
   return {loose,captionsInControls,footerTextBlocks:footer.length};
  });
  expect(m.loose,'no text outside a form row or heading').toEqual([]);
  expect(m.captionsInControls).toBe(0);
  expect(m.footerTextBlocks,'one status line beside the button').toBe(1);
 });

 test(`no sentence repeats in the dialog at ${width}x${height} (${lang})`,async({page})=>{
  await openExport(page,width,height,lang);
  const text=await page.locator('#exportDialog').innerText();
  const sentences=text.split(/[.!?]\s+/).map(s=>s.trim()).filter(Boolean);
  expect(new Set(sentences).size,sentences.join(' | ')).toBe(sentences.length);
 });
}

test('a blocked export names its reason in the footer and disables the button (es)',async({page})=>{
 await page.setViewportSize({width:844,height:390});
 await openOverrunDesign(page,'es');
 await page.locator('#export').click();
 const footer=page.locator('#exportDialog .export-foot');
 await expect(footer.locator('#exportError')).toContainText('sobrepasa el bastidor');
 await expect(page.locator('#download')).toBeDisabled();
});

test('a long blocked reason in Spanish fits in two lines at 360 by 640, with the button at the right edge',async({page})=>{
 await openOverrunDesign(page,'es');
 await page.setViewportSize({width:360,height:640});
 await page.locator('#export').click();
 await expect(page.locator('#exportDialog #exportError')).toBeVisible();
 const m=await page.evaluate(()=>{
  const status=document.querySelector('#exportDialog #exportError');
  const button=document.querySelector('#exportDialog #download');
  const lh=parseFloat(getComputedStyle(status).lineHeight)||parseFloat(getComputedStyle(status).fontSize)*1.2;
  const sb=status.getBoundingClientRect(),bb=button.getBoundingClientRect(),dlg=document.querySelector('#exportDialog').getBoundingClientRect();
  return {lines:sb.height/lh,buttonRight:bb.right,dialogRight:dlg.right};
 });
 expect(m.lines,'the reason takes at most two lines').toBeLessThanOrEqual(2.2);
 expect(m.buttonRight,'the button stays inside the dialog').toBeLessThanOrEqual(m.dialogRight);
});
