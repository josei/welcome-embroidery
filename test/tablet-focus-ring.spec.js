import {test,expect} from '@playwright/test';
import {revealMenuRow} from './menu-reveal.js';

// At the tablet portrait size, keyboard focus on every chrome control draws the one shared ring: a 2 px teal outline, inset 2 px.
// Each control is reached with Tab from the start of the page. The test then reads the computed outline back, and samples the
// drawn pixels of the control's own screenshot along its top edge, to check the ring is there and is 2 px deep.
const TEAL=[28,122,103];
const VIEW={width:768,height:1024};

const near=(p,c,tol=60)=>Math.hypot(p[0]-c[0],p[1]-c[1],p[2]-c[2])<=tol;
const lum=c=>{const f=v=>{v/=255;return v<=0.03928?v/12.92:((v+0.055)/1.055)**2.4};return 0.2126*f(c[0])+0.7152*f(c[1])+0.0722*f(c[2]);};
const ratio=(a,b)=>{const [x,y]=[lum(a),lum(b)].sort((p,q)=>q-p);return (x+0.05)/(y+0.05);};

// Tab from the top of the page until the control has focus. Fails if the control is not reachable by Tab.
async function tabTo(page,selector){
 await page.evaluate(()=>document.activeElement&&document.activeElement.blur());
 const target=page.locator(selector).first();
 for(let i=0;i<150;i++){
  await page.keyboard.press('Tab');
  if(await target.evaluate(el=>el===document.activeElement).catch(()=>false))return;
 }
 throw new Error(`Tab never reached ${selector}`);
}

// The page's pixels around the control, as RGBA. The clip has a 4 px margin so the ring is kept even when the control's box
// sits on a fractional pixel, and `at` takes coordinates relative to the control's own top-left corner.
async function pixels(page,selector){
 const box=await page.locator(selector).first().boundingBox();
 const m=4;
 const png=await page.screenshot({clip:{x:box.x-m,y:box.y-m,width:box.width+2*m,height:box.height+2*m}});
 const img=await page.evaluate(async b64=>{
  const im=new Image();im.src='data:image/png;base64,'+b64;await im.decode();
  const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;
  const g=c.getContext('2d');g.drawImage(im,0,0);
  return {w:c.width,h:c.height,data:Array.from(g.getImageData(0,0,c.width,c.height).data)};
 },png.toString('base64'));
 const s=img.w/(box.width+2*m);
 const at=(xCss,yCss)=>{const i=(Math.floor((yCss+m)*s)*img.w+Math.floor((xCss+m)*s))*4;return img.data.slice(i,i+3);};
 return {box,img,s,at};
}

async function focusStyle(page,selector){
 return page.locator(selector).first().evaluate(el=>{
  const cs=getComputedStyle(el);
  return {outlineStyle:cs.outlineStyle,outlineWidth:cs.outlineWidth,outlineColor:cs.outlineColor,outlineOffset:cs.outlineOffset,boxShadow:cs.boxShadow};
 });
}

// Checks the computed outline, then the drawn top edge: two rows of teal at the edge, and the third row not teal.
// The seek slider draws the same edge as an inset box-shadow (see styles.css), so its ring is checked that way.
async function expectSharedRing(page,selector,{inset=false,ring=selector}={}){
 await tabTo(page,selector);
 await expect(page.locator(selector).first()).toBeFocused();
 const s=await focusStyle(page,ring);
 if(inset){
  expect(s.outlineStyle,`${selector} outline is off`).toBe('none');
  expect(s.boxShadow,`${selector} inset 2 px teal ring`).toBe('rgb(28, 122, 103) 0px 0px 0px 2px inset');
 }else{
  expect(s.outlineStyle,`${selector} outline style`).toBe('solid');
  expect(s.outlineWidth,`${selector} outline width`).toBe('2px');
  expect(s.outlineColor,`${selector} outline colour`).toBe('rgb(28, 122, 103)');
  expect(s.outlineOffset,`${selector} outline offset`).toBe('-2px');
 }
 const px=await pixels(page,selector);
 const x=px.box.width/2;
 expect(near(px.at(x,0.5),TEAL),`${selector} top row 0 is teal`).toBe(true);
 expect(near(px.at(x,1.5),TEAL),`${selector} top row 1 is teal`).toBe(true);
 expect(near(px.at(x,2.5),TEAL),`${selector} row 2 is not teal`).toBe(false);
}

for(const lang of ['es','en']){
 test.describe(`tablet focus ring (${lang}-${lang==='es'?'ES':'US'})`,()=>{
  test.use({viewport:VIEW});

  test.beforeEach(async({page})=>{
   await page.addInitScript(()=>{delete window.showSaveFilePicker;});
   await page.goto(`/?lang=${lang}`);
   if(await page.locator('#restoreDialog[open]').count())await page.locator('#restoreNo').click();
   await page.keyboard.press('Escape');
   await page.locator('#rect').click();
   await expect(page.locator('.object-row.selected').first()).toBeAttached();
  });

  test('export draws the shared teal ring when Tab reaches it',async({page})=>{
   await expectSharedRing(page,'#export',{ring:'.export-split'});
  });

  test('design name field draws the shared teal ring when Tab reaches it',async({page})=>{
   await expectSharedRing(page,'.top #name');
  });

  test('seek slider draws the shared teal ring, and its playhead is drawn over the ring',async({page})=>{
   if(await page.locator('[data-view=stitches]').isVisible())await page.locator('[data-view=stitches]').click();
   else{
    await page.locator('#phoneMenu').click();
    await (await revealMenuRow(page.locator('#phoneMenuList'),'menuView-stitches')).click();
   }
   await expect(page.locator('#seek')).toBeVisible();
   await expectSharedRing(page,'#seek',{inset:true});
   // Move the playhead to the start, where its thumb sits over the left edge of the slider, then read the pixels again.
   // The stitch view can re-render the slider after it is first set, so the value is set again until it holds.
   await expect.poll(async()=>{
    await page.locator('#seek').evaluate(el=>{el.value=el.min;el.dispatchEvent(new Event('input',{bubbles:true}));});
    return page.locator('#seek').inputValue();
   },{timeout:6000}).toBe('0');
   await expect(page.locator('#seek')).toBeFocused();
   const px=await pixels(page,'#seek');
   // The playhead is a dark bar at the left edge; the ring must be painted under it, not over it.
   const head=px.at(1.5,px.box.height/2);
   expect(near(head,[29,33,31],80),`playhead pixel at the left edge is dark, got ${head}`).toBe(true);
  });

  test('selected tool tile keeps the shared ring on top of its selected fill',async({page})=>{
   const tile='.chrome-tile.is-selected';
   await expect(page.locator(tile).first()).toBeVisible();
   await tabTo(page,tile);
   await expect(page.locator(tile).first()).toBeFocused();
   const s=await focusStyle(page,tile);
   expect(s.outlineStyle).toBe('solid');
   expect(s.outlineWidth).toBe('2px');
   expect(s.outlineColor).toBe('rgb(28, 122, 103)');
   expect(s.outlineOffset).toBe('-2px');
   expect(s.boxShadow).toBe('none');
   const px=await pixels(page,tile);
   const x=px.box.width/2;
   expect(near(px.at(x,0.5),TEAL),'tile ring row 0 is teal').toBe(true);
   expect(near(px.at(x,2.5),TEAL),'tile row 2 is not teal').toBe(false);
   expect(ratio(TEAL,px.at(x,2.5)),'teal ring against the selected fill').toBeGreaterThanOrEqual(3);
  });
 });
}
