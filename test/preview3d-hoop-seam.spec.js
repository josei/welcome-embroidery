import {test,expect} from '@playwright/test';
import {openFabric3d} from './preview3d-fabric-helpers.js';

// The cloth at the hoop line must not step in luminance: no dark ridge where the hoop meets the cloth outside it. Read from the
// canvas's own pixels, across the hoop's projected edge.
// PROVISIONAL: the band widths and the 6-level bound are set before the first measured run; recalibrate from the logged values.
const MAX_STEP_LEVELS=6;

// Runs in the page. The hoop's four edges are projected into screen space from its known size (the cloth's plane, z = 0). The first
// edge in view is taken (top, bottom, left, right): at a phone's size the hoop is wider than the screen, so its side edges are
// off-canvas. Across that edge's midpoint, along the screen normal, the mean luminance (0 to 255) of the band just outside the
// hoop and the band just inside it is compared. Returns the edge's name and its canvas position, or edge "" when none is in view.
function seamStep(c){
 const BAND_PX=12,GAP_PX=2;
 const hw=Number(c.dataset.hoopW)/2,hh=Number(c.dataset.hoopH)/2;
 const r=c.getBoundingClientRect(),w=c.width,h=c.height;
 const toCanvas=p=>p&&({x:Math.round((p.x-r.left)*w/r.width),y:Math.round((p.y-r.top)*h/r.height)});
 const centre=toCanvas(c.threadPreview.projectMm(0,0,0));
 const edges=[['top',0,-hh],['bottom',0,hh],['left',-hw,0],['right',hw,0]].map(([name,x,y])=>({name,...toCanvas(c.threadPreview.projectMm(x,y,0))}));
 const inView=e=>e.x!=null&&e.x>=0&&e.x<w&&e.y>=0&&e.y<h;
 const e=edges.find(inView);
 if(!e||!centre)return {edge:'',rim:0,inner:0,step:Infinity};
 const d=ctx=>ctx.getImageData(0,0,w,h).data;
 const t=document.createElement('canvas');t.width=w;t.height=h;const x=t.getContext('2d',{willReadFrequently:true});
 x.drawImage(c,0,0);const px=d(x);
 const lum=(X,Y)=>{if(X<0||X>=w||Y<0||Y>=h)return NaN;const k=(Y*w+X)*4;return .2126*px[k]+.7152*px[k+1]+.0722*px[k+2];};
 // The screen normal points outward from the hoop's centre: the band outside is on that side, the band inside on the other.
 const vertical=e.name==='top'||e.name==='bottom';
 const s=vertical?Math.sign(e.y-centre.y):Math.sign(e.x-centre.x);
 const at=k=>vertical?lum(e.x,e.y+s*k):lum(e.x+s*k,e.y);
 const band=(a,b)=>{let sum=0,n=0;for(let k=a;k<b;k++){const v=at(k);if(!Number.isNaN(v)){sum+=v;n++;}}return n?sum/n:NaN;};
 const rim=band(GAP_PX,GAP_PX+BAND_PX),inner=band(-GAP_PX-BAND_PX,-GAP_PX);
 return {edge:e.name,x:e.x,y:e.y,rim:+rim.toFixed(2),inner:+inner.toFixed(2),step:+Math.abs(rim-inner).toFixed(2)};
}

test.use({viewport:{width:390,height:844},deviceScaleFactor:3});

test('the cloth at the hoop line has no luminance step above 6 levels',async({page})=>{
 const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available');
 test.setTimeout(90000);
 const canvas=await openFabric3d(page,'woven',{width:390,height:844});
 const m=await canvas.evaluate(seamStep);
 console.log('hoop-seam',JSON.stringify(m));
 expect(m.edge,'a hoop edge is in view').not.toBe('');
 expect(m.step,'luminance step at the hoop line, in levels').toBeLessThanOrEqual(MAX_STEP_LEVELS);
});
