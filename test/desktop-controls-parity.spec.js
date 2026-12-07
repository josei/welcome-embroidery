import {test,expect} from '@playwright/test';

// The Export split, the zoom bar and the Export dialog render the same elements and the same styles at every width: the phone and
// tablet layouts rearrange them but do not bring in their own versions. Compared against the desktop, in English and Spanish.

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

const SIZES=[
 {name:'phone 390x844',width:390,height:844},
 {name:'tablet 768x1024',width:768,height:1024},
 {name:'desktop 1280x800',width:1280,height:800},
];

async function snapshot(page){
 return page.evaluate(()=>{
  const style=(el,props)=>{if(!el)return null;const cs=getComputedStyle(el);return Object.fromEntries(props.map(p=>[p,cs.getPropertyValue(p)]));};
  const exp=document.querySelector('#export');
  // The zoom commands by id. The desktop zoom bar and the tablet context bar both hold these tiles; the tablet's are checked by glyph.
  const zoomIds=['handTool','zoomFit','zoomAll','zoomOut','zoomPct','zoomIn'];
  return {
   exportIds:[...exp.closest('.export-split').querySelectorAll('button')].map(b=>b.id),
   exportStyle:style(exp,['background-color','color','border-radius','font-weight','font-family']),
   zoomGlyphs:Object.fromEntries(zoomIds.filter(id=>document.getElementById(id)).map(id=>[id,document.querySelector(`#${id} use`)?.getAttribute('href')??null])),
   // The phone context bar's stepper is a tile (not a desktop zoom bar), so it is compared by its glyphs.
   stepIcons:['zoomOut','zoomIn'].map(id=>document.querySelector(`#${id} use`)?.getAttribute('href')??null),
  };
 });
}

for(const lang of ['en','es']) test(`Export and the zoom bar share the desktop's ids, icons and fills at each width (${lang})`,async({page})=>{
 const shots={};
 for(const size of SIZES){
  await page.setViewportSize({width:size.width,height:size.height});
  await page.goto(`/?lang=${lang}`);
  await expect(page.locator('.canvas')).toBeVisible();
  await expect(page.locator('#export')).toBeVisible();
  shots[size.name]=await snapshot(page);
 }
 const desk=shots['desktop 1280x800'];
 for(const name of ['phone 390x844','tablet 768x1024']){
  const s=shots[name];
  expect(s.exportIds,`${name} Export split buttons`).toEqual(desk.exportIds);
  expect(s.exportStyle,`${name} Export fill and type`).toEqual(desk.exportStyle);
  if(name.startsWith('phone')){
   expect(s.stepIcons,`${name} zoom stepper glyphs`).toEqual(desk.stepIcons);
   continue;
  }
  // The tablet has no floating zoom bar: its zoom commands are tiles in the context bar. Each one has the desktop's glyph.
  expect(s.zoomGlyphs,`${name} zoom commands and glyphs`).toEqual(desk.zoomGlyphs);
 }
});

test('the Export dialog has the same buttons, selects and fills at phone and desktop sizes (en)',async({page})=>{
 const dialogStyle=async()=>page.evaluate(()=>{
  const cs=el=>{const c=getComputedStyle(el);return {background:c.backgroundColor,color:c.color,radius:c.borderRadius,border:c.borderTopWidth,font:c.fontFamily};};
  return {
   download:cs(document.querySelector('#download')),
   select:cs(document.querySelector('#format')),
   fileName:cs(document.querySelector('#exportFileStem')),
  };
 });
 const results={};
 for(const size of [{name:'phone',width:390,height:844},{name:'desktop',width:1280,height:800}]){
  await page.setViewportSize({width:size.width,height:size.height});
  await page.goto('/?lang=en');
  await page.locator('#export').click();
  await expect(page.locator('#exportDialog')).toBeVisible();
  results[size.name]=await dialogStyle();
  await page.keyboard.press('Escape');
  await expect(page.locator('#exportDialog')).toBeHidden();
 }
 expect(results.phone).toEqual(results.desktop);
});
