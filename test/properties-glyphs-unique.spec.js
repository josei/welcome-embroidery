import {test,expect} from '@playwright/test';

// No two controls on the Properties screen share a glyph. The screen is every row and every tile grid of the inspector:
// each stitch type is chosen in turn, so the rows it shows are listed too, and each choice button is opened so its tiles
// are. A control is named by its group and its label, so one control listed twice is one entry, not a duplicate.

// WELCOME_CHROME_PATH, when set, is a Chromium executable to use instead of the one Playwright downloads.
test.use({launchOptions:process.env.WELCOME_CHROME_PATH?{executablePath:process.env.WELCOME_CHROME_PATH}:{}});
test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

const STITCH_TYPES=['fill','run','satin','motif','sequin','bead','bling'];

async function openWithOneShape(page,lang){
 const {initialDocument,applyOperations,validateDocument}=await import('../src/engine.js');
 const doc=initialDocument();doc.objects=[];doc.hoop=400;doc.name='Probe';doc.revision=1;
 applyOperations(doc,[
  {op:'add_shape',id:'s0',kind:'rect',x:0,y:0,width:20,height:15.1,thread:'#cc3333',stitch:'fill'},
 ]);
 validateDocument(doc);
 await page.goto(`/?lang=${lang}`);
 await page.evaluate(d=>localStorage.setItem('welcome.autosave:'+sessionStorage.getItem('welcome.tabId'),JSON.stringify({doc:d,clean:false,savedAt:Date.now()})),doc);
 await page.goto(`/?lang=${lang}`);
 await page.locator('#restoreYes').click();
 await expect(page.locator('.object-row')).toHaveCount(1);
 await page.locator('.object-row').first().click();
 await expect(page.locator('#inspector #typeChoice')).toBeVisible();
}

// Runs in the page. Every glyph a visible control of the inspector shows, with the control's name. The choice buttons are
// left out: each shows the glyph of the value it holds, which its open tile grid lists already.
function glyphsOnScreen(){
 const visible=el=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(el).visibility!=='hidden'&&!el.closest('[hidden]');};
 const out=[];
 for(const use of document.querySelectorAll('#inspector use')){
  const href=use.getAttribute('href')||'';
  if(!href||/chevron/.test(href))continue;
  const svg=use.closest('svg');
  if(!svg||!visible(svg))continue;
  const owner=use.closest('button,[role="radio"]');
  if(!owner||owner.classList.contains('form-choice-button'))continue;
  const group=owner.closest('[aria-label][role="radiogroup"]')?.getAttribute('aria-label')??'';
  const name=owner.getAttribute('aria-label')??owner.id??owner.textContent.trim();
  out.push({name:`${group}|${name}`,href});
 }
 return out;
}

// Lists the controls and their glyphs, then fails on any glyph two different controls share.
function duplicates(entries){
 const byGlyph={};
 for(const {name,href} of entries)(byGlyph[href]??=new Set()).add(name);
 return Object.entries(byGlyph).filter(([,names])=>names.size>1).map(([href,names])=>`${href}: ${[...names].join(' / ')}`);
}

// Walks the inspector: each stitch type is chosen, then every visible choice is opened and closed, so each tile grid is read.
async function screenGlyphs(page){
 const entries=[];
 const take=async()=>entries.push(...await page.evaluate(glyphsOnScreen));
 for(const type of [null,...STITCH_TYPES]){
  if(type){
   await page.locator('#inspector #typeChoice').click();
   const tile=page.locator(`#inspector #typeChoice ~ .form-choice-pop .tile[data-value="${type}"]`);
   if(await tile.isEnabled())await tile.click();
   if(await page.locator('#inspector #typeChoice').getAttribute('aria-expanded')==='true')await page.locator('#inspector #typeChoice').click();
   await expect(page.locator('#inspector #typeChoice')).toHaveAttribute('aria-expanded','false');
  }
  await take();
  const choices=page.locator('#inspector .form-choice-button');
  for(let i=0;i<await choices.count();i++){
   const b=choices.nth(i);
   if(!await b.isVisible()||await b.isDisabled())continue;
   await b.click();
   await take();
   await b.click();
   await expect(b).toHaveAttribute('aria-expanded','false');
  }
 }
 return entries;
}

for(const [width,height] of [[768,1024],[1440,900]]) for(const lang of ['es','en']) test(`${width}x${height} ${lang}: no two controls on the Properties screen share a glyph`,async({page})=>{
 await page.setViewportSize({width,height});
 await openWithOneShape(page,lang);
 const entries=await screenGlyphs(page);
 expect(entries.length,'glyphs on the Properties screen').toBeGreaterThan(20);
 expect(duplicates(entries)).toEqual([]);
});
