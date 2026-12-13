import {test,expect} from '@playwright/test';

// The top bar is one row whose heights come from one set of tokens: --top-bar-h is the bar's height, --chrome-h the height of
// each control in it. At every size here the bar is that height, every control and the name field are the control height,
// every glyph-only control is square, they share one row, nothing scrolls sideways, the name is whole or ends in an ellipsis,
// and an opened Menu hangs from the bar's bottom edge. Touch is checked at every size; mouse above 600 px, where it differs.

const SIZES=[[360,640],[390,844],[844,390],[768,1024],[601,900],[1024,768],[1025,768],[1100,820],[932,430]];
const LANGS=['es','en'];

// Measures the bar in one page. The tokens are read by a probe element, so the check uses the value the layout uses.
async function measureBar(page){
 return page.evaluate(()=>{
  const probe=(css)=>{const p=document.createElement('div');p.style.height=css;p.style.position='absolute';p.style.visibility='hidden';document.body.appendChild(p);const h=p.getBoundingClientRect().height;p.remove();return h;};
  const bar=document.querySelector('.top');
  const r=e=>e.getBoundingClientRect();
  const visible=e=>{const cs=getComputedStyle(e);const b=r(e);return cs.display!=='none'&&cs.visibility!=='hidden'&&b.width>0&&b.height>0;};
  const controls=[...document.querySelectorAll('.top .chrome-control, .top .chrome-field, .top .segmented')].filter(visible);
  const squares=[...document.querySelectorAll('.top .chrome-square')].filter(visible);
  const name=document.querySelector('.top #name');
  const menu=document.querySelector('.top .menu-trigger');
  return {
   barH:r(bar).height, expectBarH:probe('var(--top-bar-h)'), expectControlH:probe('var(--chrome-h)'),
   controls:controls.map(e=>({id:e.id||e.className.split(' ')[0],h:r(e).height,cy:(r(e).top+r(e).bottom)/2})),
   squares:squares.map(e=>({id:e.id||e.className.split(' ')[0],w:r(e).width,h:r(e).height})),
   nameVisible:!!name&&visible(name),
   nameClipped:!!name&&name.scrollWidth>name.clientWidth+1,
   nameEllipsis:!!name&&getComputedStyle(name).textOverflow==='ellipsis',
   barScrollsSideways:bar.scrollWidth>bar.clientWidth+1,
   docScrollsSideways:document.documentElement.scrollWidth>innerWidth,
   barBottom:r(bar).bottom,
   menuTrigger:!!menu&&visible(menu),
  };
 });
}

async function checkBar(page,{w,h,lang,pointer,shot}){
 await page.setViewportSize({width:w,height:h});
 await page.goto(`/?lang=${lang}`);
 await expect(page.locator('.top')).toBeVisible();
 const m=await measureBar(page);
 const where=`${w}x${h} ${lang} ${pointer}`;
 expect(Math.abs(m.barH-m.expectBarH),`${where}: bar height equals --top-bar-h`).toBeLessThanOrEqual(0.5);
 for(const c of m.controls) expect(Math.abs(c.h-m.expectControlH),`${where}: ${c.id} is the control height`).toBeLessThanOrEqual(0.5);
 for(const s of m.squares) expect(Math.abs(s.w-s.h),`${where}: ${s.id} is square`).toBeLessThanOrEqual(0.5);
 const centres=m.controls.map(c=>c.cy);
 for(const cy of centres) expect(Math.abs(cy-centres[0]),`${where}: controls share one row`).toBeLessThanOrEqual(1);
 expect(m.barScrollsSideways,`${where}: the bar does not scroll sideways`).toBe(false);
 expect(m.docScrollsSideways,`${where}: the page does not scroll sideways`).toBe(false);
 if(m.nameVisible) expect(!m.nameClipped||m.nameEllipsis,`${where}: the name is whole or ends in an ellipsis`).toBe(true);
 if(shot) await page.locator('.top').screenshot({path:`test-results/top-bar-sizes/${w}x${h}-${lang}.png`});
 return m;
}

test.describe('touch',()=>{
 test.use({hasTouch:true});
 for(const [w,h] of SIZES) for(const lang of LANGS)
  test(`top bar ${w}x${h} ${lang} touch: one row of control-height controls, no sideways scroll`,async({page})=>{
   await checkBar(page,{w,h,lang,pointer:'touch',shot:true});
  });
});

test.describe('mouse',()=>{
 test.use({hasTouch:false});
 for(const [w,h] of SIZES.filter(([w])=>w>600)) for(const lang of LANGS)
  test(`top bar ${w}x${h} ${lang} mouse: one row of control-height controls, no sideways scroll`,async({page})=>{
   await checkBar(page,{w,h,lang,pointer:'mouse',shot:false});
  });
});

test('top bar 390x844 es: the opened Menu hangs from the bar\'s bottom edge', async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('/?lang=es');
 await expect(page.locator('.top')).toBeVisible();
 const m=await measureBar(page);
 expect(m.menuTrigger,'the phone Menu is in the bar').toBe(true);
 await page.locator('.top .menu-trigger').click();
 const sheet=await page.locator('#phoneMenuList').boundingBox();
 expect(sheet,'the Menu sheet is open').not.toBeNull();
 expect(Math.abs(sheet.y-m.barBottom),'sheet top equals bar bottom').toBeLessThanOrEqual(0.5);
});
