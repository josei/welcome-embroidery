import {test,expect} from '@playwright/test';

// On a phone the design name is the title of the top bar, and the save indicator has its own fixed slot after it.
// With the indicator showing, the name's visible text must end before the indicator, and the full name stays in the
// field's title. Checked at 360x640 and 390x844, in Spanish and English.

const SIZES=[[360,640],[390,844]];
test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

// Restores a design with a long name and one square, so the save indicator is shown in the bar.
async function openDesign(page,lang){
 const {initialDocument,applyOperations}=await import('../src/engine.js');
 const doc=initialDocument();doc.objects=[];doc.hoop=400;
 doc.name=lang==='es'?'Diseño con un nombre muy largo para la barra':'A very long design name for the top bar';
 doc.revision=1;
 applyOperations(doc,[{op:'add_shape',id:'s0',kind:'rect',x:0,y:0,width:20,height:15.1,thread:'#cc3333',stitch:'fill'}]);
 await page.goto(`/?lang=${lang}`);
 await page.evaluate(d=>localStorage.setItem('welcome.autosave:'+sessionStorage.getItem('welcome.tabId'),JSON.stringify({doc:d,clean:false,savedAt:Date.now()})),doc);
 await page.goto(`/?lang=${lang}`);
 await page.locator('#restoreYes').click();
 await expect(page.locator('.object-row')).toHaveCount(1);
}

for(const [w,h] of SIZES) for(const lang of ['es','en']) test(`phone title text stops before the save indicator at ${w}x${h} ${lang}`,async({page})=>{
 await page.setViewportSize({width:w,height:h});
 await openDesign(page,lang);
 const m=await page.evaluate(()=>{
  const field=document.querySelector('.top .name-field');
  const ind=field.querySelector('.save-status');
  const input=document.getElementById('name');
  const i=ind.getBoundingClientRect(),n=input.getBoundingClientRect(),cs=getComputedStyle(input);
  // The visible text: the input's content box, measured against the font the input draws with.
  const ctx=document.createElement('canvas').getContext('2d');
  ctx.font=`${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const textW=ctx.measureText(input.value).width;
  const contentLeft=n.left+parseFloat(cs.paddingLeft);
  const contentRight=n.right-parseFloat(cs.paddingRight);
  return {ind:{x:i.x,right:i.right,w:i.width},contentLeft,contentRight,textEnd:contentLeft+textW,
   textOverflow:cs.textOverflow,title:field.getAttribute('title'),shown:field.dataset.shown};
 });
 expect(m.ind.w,'indicator is drawn').toBeGreaterThan(0);
 // The name's text area ends where the indicator begins, so the name never runs under the indicator.
 expect(m.contentRight,'name text area ends before the indicator').toBeLessThanOrEqual(m.ind.x+0.5);
 // A name too long for the area is cut with an ellipsis, not clipped mid-letter.
 expect(m.textEnd>m.contentRight,'long name is cut').toBe(true);
 expect(m.textOverflow,'name ellipsizes').toBe('ellipsis');
 // The full name is the field's tooltip.
 expect(m.title,'full name in title').toBe(m.shown);
});
