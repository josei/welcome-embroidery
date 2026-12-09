import {test,expect} from '@playwright/test';
import {revealMenuRow} from './menu-reveal.js';

// Each form control in Properties draws four states inside its own box: rest, hover, focus and pressed. A state must change
// some pixels inside the control, and no pixel outside the control's box may change. Checked on a phone and on the desktop.

const SIZES=[[390,844],[1440,900]];
// The kinds of control the shared form components draw. The first visible one of each kind is measured.
const KINDS={
 select:{selector:'#inspector select.form-field:enabled',pressed:false},
 field:{selector:'#inspector input.form-field:not([type=checkbox]):not([type=range]):enabled',pressed:false},
 textarea:{selector:'#inspector textarea.form-field:enabled',pressed:false},
 button:{selector:'#inspector button.form-button:enabled',pressed:true},
 command:{selector:'#inspector .form-command:enabled',pressed:true},
 choice:{selector:'#inspector .form-choice-button:enabled',pressed:true},
 tile:{selector:'#inspector .tile-grid .tile:enabled:not([aria-checked=true])',pressed:true},
 action:{selector:'#inspector .form-action-button:enabled',pressed:true},
 thread:{selector:'#inspector .thread-btn:enabled',pressed:true},
 'switch':{selector:'#inspector .form-switch:enabled',pressed:false},
};
// The pad around a control that each capture keeps, so anything drawn outside its box is seen.
const PAD=12;

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

async function clearDialogs(page){
 if(await page.locator('#restoreDialog[open]').count())await page.locator('#restoreNo').click();
 if(await page.locator('#discardDialog[open]').count())await page.locator('#discardDiscard').click();
}
async function openProperties(page,width,height){
 if(width>=1025&&await page.locator('#inspector').isVisible())return;
 if(width>=768&&height>width)return;
 const sheet=page.locator('#inspector');
 if(await sheet.evaluate(el=>el.classList.contains('sheet-open')))return;
 if(await page.locator('#barProperties').isVisible())await page.locator('#barProperties').click();
 else{await page.locator('#phoneMenu').click();await (await revealMenuRow(page.locator('#phoneMenuList'),'menuProperties')).click();}
 await expect(sheet).toHaveClass(/sheet-open/);
}

// A capture of the control and its surroundings, as PNG data, plus the control's box inside that capture.
async function capture(page,el){
 const b=await el.boundingBox();
 const vp=page.viewportSize();
 const x=Math.max(0,b.x-PAD),y=Math.max(0,b.y-PAD);
 const right=Math.min(vp.width,b.x+b.width+PAD),bottom=Math.min(vp.height,b.y+b.height+PAD);
 const png=await page.screenshot({clip:{x,y,width:right-x,height:bottom-y}});
 return {png:png.toString('base64'),box:{x:b.x-x,y:b.y-y,w:b.width,h:b.height}};
}

// Runs in the page. Decodes both captures and counts the pixels that differ inside and outside the control's box.
function compareCaptures([rest,state]){
 const load=src=>new Promise((ok,fail)=>{const img=new Image();img.onload=()=>ok(img);img.onerror=fail;img.src=`data:image/png;base64,${src}`;});
 const pixels=async png=>{
  const img=await load(png);
  const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;
  const g=c.getContext('2d');g.drawImage(img,0,0);
  return {w:c.width,h:c.height,data:g.getImageData(0,0,c.width,c.height).data};
 };
 return Promise.all([pixels(rest.png),pixels(state.png)]).then(([a,b])=>{
  let inside=0,outside=0;
  const {x,y,w,h}=rest.box;
  for(let py=0;py<a.h;py++)for(let px=0;px<a.w;px++){
   const i=(py*a.w+px)*4;
   const differs=a.data[i]!==b.data[i]||a.data[i+1]!==b.data[i+1]||a.data[i+2]!==b.data[i+2]||a.data[i+3]!==b.data[i+3];
   if(!differs)continue;
   const cx=px+0.5,cy=py+0.5;
   if(cx>=x&&cx<=x+w&&cy>=y&&cy<=y+h)inside++;else outside++;
  }
  return {inside,outside};
 });
}

for(const [width,height] of SIZES)test(`form control states at ${width}x${height}`,async({page})=>{
 await page.setViewportSize({width,height});
 await page.goto('/?lang=en');
 await clearDialogs(page);
 page.on('dialog',d=>d.accept());
 await page.locator('#rect').click();
 await openProperties(page,width,height);
 const failures=[];
 for(const [kind,selector] of Object.entries(KINDS)){
  const el=page.locator(selector.selector).filter({visible:true}).first();
  if(!(await el.count())){failures.push(`${kind}: no visible control to measure`);continue;}
  await el.scrollIntoViewIfNeeded();
  await page.mouse.move(0,0);
  await el.evaluate(e=>e.blur());
  // Each state is measured against the state before it: focus against rest, hover against focus, pressed against hover.
  // The pointer leaves the control before the button is released, so no click lands.
  const rest=await capture(page,el);
  await page.keyboard.press('Shift');
  await el.focus();
  const focus=await capture(page,el);
  await el.hover();
  const hover=await capture(page,el);
  const steps=[['focus',focus],['hover',hover]];
  if(kind!=='switch'&&selector.pressed){
   await page.mouse.down();
   steps.push(['pressed',await capture(page,el)]);
   await page.mouse.move(0,0);
   await page.mouse.up();
  }
  let prev=rest;
  for(const [state,cap] of steps){
   const {inside,outside}=await page.evaluate(compareCaptures,[prev,cap]);
   if(inside===0)failures.push(`${kind} ${state}: no pixels change inside the control`);
   if(outside>0)failures.push(`${kind} ${state}: ${outside} pixels change outside the control`);
   prev=cap;
  }
  await page.mouse.move(0,0);
 }
 expect(failures,'every control state is drawn inside its box').toEqual([]);
});
