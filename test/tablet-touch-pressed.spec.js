import {test,expect} from '@playwright/test';

// Tablet chrome under touch, at 768x1024 with a touch screen, in English and Spanish. While a finger is down, each control
// draws its own pressed fill. A tap must not leave the browser's grey tap box behind, and a disabled control keeps its
// colour after a tap. The press is sent with the DevTools touch input, which holds the touch down until it is released,
// so the pressed style is read while it is on screen. Chromium only: the touch input is a Chromium protocol.
test.use({hasTouch:true,viewport:{width:768,height:1024}});
test.beforeEach(async({page,browserName})=>{
 test.skip(browserName!=='chromium','the touch press is sent with the Chromium DevTools protocol');
 await page.addInitScript(()=>{delete window.showSaveFilePicker;});
});

const TRANSPARENT='rgba(0, 0, 0, 0)';

// The editor's first paint, with any restore prompt answered "no" so a fresh document is shown.
const openEditor=async(page,lang)=>{
 await page.goto(lang==='en'?'/':`/?lang=${lang}`);
 if(await page.locator('#restoreDialog[open]').count())await page.locator('#restoreNo').click();
 await expect(page.locator('#phoneMenu')).toBeVisible();
};

// A tap that starts somewhere neutral sets the page to touch input, as a real finger would.
const markTouchInput=page=>page.evaluate(()=>document.body.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch',bubbles:true})));

const style=locator=>locator.evaluate(el=>{
 const cs=getComputedStyle(el);
 return {bg:cs.backgroundColor,border:cs.borderTopColor,color:cs.color,tap:cs.webkitTapHighlightColor};
});

// Headless Chromium does not keep :active on a held touch, so the state a finger produces is forced through the DevTools
// CSS domain, on the control the touch lands on. A finger that is down leaves the control hovered and active; a tap that
// has lifted leaves it hovered (the sticky hover a touch screen keeps). Each read happens with the forced states on.
const withPseudoStates=async(page,locator,states,read)=>{
 const cdp=await page.context().newCDPSession(page);
 await cdp.send('DOM.enable');
 await cdp.send('CSS.enable');
 await locator.evaluate(el=>el.setAttribute('data-touch-probe',''));
 const {root}=await cdp.send('DOM.getDocument',{depth:0});
 const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:root.nodeId,selector:'[data-touch-probe]'});
 await locator.evaluate(el=>el.removeAttribute('data-touch-probe'));
 await cdp.send('CSS.forcePseudoState',{nodeId,forcedPseudoClasses:states});
 try{return await read();}
 finally{await cdp.send('CSS.forcePseudoState',{nodeId,forcedPseudoClasses:[]});}
};

// A press on a control: the pressed fill must differ from the rest fill, and no grey tap box may be drawn. A colour-change
// marker is filled with its thread's colour, so its pressed state is read from its border instead.
const expectPressedFill=async(page,locator,key='bg')=>{
 await markTouchInput(page);
 await expect(locator).toBeVisible();
 const rest=await style(locator);
 const held=await withPseudoStates(page,locator,['hover','active'],()=>style(locator));
 expect(held.tap,'tap highlight while pressed').toBe(TRANSPARENT);
 expect(held[key],'pressed look differs from rest look').not.toBe(rest[key]);
};

// A disabled control keeps its colour while a finger is down and after the tap leaves its sticky hover behind.
const expectColourKeptAfterTap=async(page,locator)=>{
 await markTouchInput(page);
 await expect(locator).toBeVisible();
 const rest=await style(locator);
 const held=await withPseudoStates(page,locator,['hover','active'],()=>style(locator));
 const after=await withPseudoStates(page,locator,['hover'],()=>style(locator));
 expect(held.color,'colour while pressed').toBe(rest.color);
 expect(after.color,'colour after the tap').toBe(rest.color);
 expect(after.tap,'tap highlight after the tap').toBe(TRANSPARENT);
};

// The simulation bar and its markers need a plan. Two colour changes and a cluster of runs give a timeline with markers.
async function clusterDocument(){
 const {initialDocument,applyOperations,validateDocument}=await import('../src/engine.js');
 const doc=initialDocument();doc.objects=[];doc.hoop=400;doc.name='Clusters';doc.revision=1;
 applyOperations(doc,[
  {op:'add_path',id:'first',x:0,y:-160,points:[[-6,0],[6,0]],thread:'#cc3333',stitch:'run'},
  {op:'add_path',id:'long',x:0,y:-60,points:[[-180,0],[180,0]],thread:'#b5614f',stitch:'satin',satinWidth:5},
  {op:'add_path',id:'a',x:0,y:60,points:[[-6,0],[6,0]],thread:'#33aacc',stitch:'run'},
  {op:'add_path',id:'b',x:0,y:70,points:[[-6,0],[6,0]],thread:'#33cc77',stitch:'run'},
 ]);
 validateDocument(doc);
 return doc;
}

const openStitches=async(page,lang)=>{
 const doc=await clusterDocument();
 await page.goto(lang==='en'?'/':`/?lang=${lang}`);
 await page.evaluate(d=>localStorage.setItem('welcome.autosave:'+sessionStorage.getItem('welcome.tabId'),JSON.stringify({doc:d,clean:false,savedAt:Date.now()})),doc);
 await page.reload();
 await page.locator('#restoreYes').click();
 await expect(page.locator('.object-row')).toHaveCount(4);
 await page.locator('[data-view=stitches]').click();
 await expect(page.locator('#play')).toBeVisible();
 await page.waitForFunction(()=>{const s=document.getElementById('playbackSummary');const v=s?.querySelector('.figure-value');return v?v.textContent!=='–':!!s?.textContent;},null,{timeout:60000});
};

for(const lang of ['en','es']){
 test(`Menu shows its pressed fill under touch (${lang})`,async({page})=>{
  await openEditor(page,lang);
  await expectPressedFill(page,page.locator('#phoneMenu'));
 });

 test(`Save shows its pressed fill under touch (${lang})`,async({page})=>{
  await openEditor(page,lang);
  await expectPressedFill(page,page.locator('#save'));
 });

 test(`Export shows its pressed fill under touch (${lang})`,async({page})=>{
  await openEditor(page,lang);
  await expectPressedFill(page,page.locator('#export'));
 });

 test(`Undo and Redo keep their disabled colour after a tap (${lang})`,async({page})=>{
  await openEditor(page,lang);
  await expectColourKeptAfterTap(page,page.locator('#undo'));
  await expectColourKeptAfterTap(page,page.locator('#redo'));
 });

 test(`the view switch segments show their pressed fill under touch (${lang})`,async({page})=>{
  await openEditor(page,lang);
  await expectPressedFill(page,page.locator('[data-view=stitches]'));
  await expectPressedFill(page,page.locator('[data-view=preview]'));
 });

 test(`the 3D presets show their pressed fill under touch (${lang})`,async({page})=>{
  await openEditor(page,lang);
  await page.locator('[data-view=preview]').click();
  await expect(page.locator('#previewView')).toBeVisible();
  await expectPressedFill(page,page.locator('#previewView button').nth(1));
 });

 test(`Play and Restart show their pressed fill under touch (${lang})`,async({page})=>{
  await openStitches(page,lang);
  await expectPressedFill(page,page.locator('#play'));
  await expectPressedFill(page,page.locator('#resetPlayback'));
 });

 test(`the seek slider draws no grey tap box under touch (${lang})`,async({page})=>{
  await openStitches(page,lang);
  await markTouchInput(page);
  await expect(page.locator('#seek')).toBeVisible();
  const held=await withPseudoStates(page,page.locator('#seek'),['hover','active'],()=>style(page.locator('#seek')));
  expect(held.tap).toBe(TRANSPARENT);
 });

 test(`a colour-change marker shows its pressed fill under touch (${lang})`,async({page})=>{
  await openStitches(page,lang);
  await expectPressedFill(page,page.locator('.timeline-marker').first(),'border');
 });

 test(`a Layers row shows its pressed fill under touch (${lang})`,async({page})=>{
  await openEditor(page,lang);
  await expectPressedFill(page,page.locator('.object-row').first());
 });

 test(`a Layers row's eye and lock buttons show their pressed fill under touch (${lang})`,async({page})=>{
  await openEditor(page,lang);
  await expectPressedFill(page,page.locator('.row-btn.row-eye').first());
  await expectPressedFill(page,page.locator('.row-btn.row-lock').first());
 });
}
