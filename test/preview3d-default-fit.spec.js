import {test,expect} from '@playwright/test';
import {openStudio} from './open-studio.js';

// The default 3D view fits the whole design inside the canvas on either axis. Every stitch end is projected (not a sample),
// and each must sit at least 2% of the canvas inside every edge and be the canvas itself at that point, so nothing
// (such as the bottom bar) covers the lettering.

const SIZES=[
 {name:'phone-portrait-360',width:360,height:640},
 {name:'phone-portrait',width:390,height:844},
 {name:'phone-landscape',width:844,height:390},
 {name:'tablet',width:768,height:1024},
];
const MARGIN=0.02;

test.use({hasTouch:true,launchOptions:process.env.WELCOME_CHROME_PATH?{executablePath:process.env.WELCOME_CHROME_PATH}:{}});
test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

for(const {name,width,height} of SIZES){
 test(`${width}x${height}: every stitch end of the default 3D view lies inside the canvas (${name})`,async({page})=>{
  await page.setViewportSize({width,height});
  await page.goto('/?lang=en');
  await page.locator('#preview3d').waitFor({state:'attached'});
  await openStudio(page);

  const result=await page.locator('#preview3d').evaluate((c,MARGIN)=>{
   const api=c.threadPreview,box=c.getBoundingClientRect(),ends=api.endsMm(),n=ends.length/2;
   const outside=[],covered=[];
   let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
   for(let k=0;k<n;k++){
    const q=api.projectMm(ends[2*k],ends[2*k+1],0);
    minX=Math.min(minX,q.x);maxX=Math.max(maxX,q.x);minY=Math.min(minY,q.y);maxY=Math.max(maxY,q.y);
    const inside=q.x-box.left>=box.width*MARGIN&&box.right-q.x>=box.width*MARGIN&&q.y-box.top>=box.height*MARGIN&&box.bottom-q.y>=box.height*MARGIN;
    if(!inside)outside.push(k);
    const hit=document.elementFromPoint(q.x,q.y);
    if(hit!==c&&!c.contains(hit))covered.push(k);
   }
   return {n,outside,covered,minX,maxX,minY,maxY,box:{l:box.left,t:box.top,w:box.width,h:box.height}};
  },MARGIN);

  expect(result.n).toBeGreaterThan(0);
  expect(result.outside,'stitch ends outside the canvas or inside its 2% margin').toEqual([]);
  expect(result.covered,'stitch ends hidden behind another element').toEqual([]);
 });
}
