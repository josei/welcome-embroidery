import {test,expect} from '@playwright/test';
import {openFabric3d} from './preview3d-fabric-helpers.js';

// The cloth at the hoop line must not step in luminance: no dark ridge where the hoop meets the cloth outside it. Read from the
// canvas's own pixels: the first cloth pixels inside the hoop's edge are compared with the band just inside them.
// PROVISIONAL: the band widths and the 6-level bound are set before the first measured run; recalibrate from the logged values.
const MAX_STEP_LEVELS=6;
const BAND_PX=12;
const BG=[231,233,228];

// Runs in the page: the mean luminance (0 to 255) of the two bands at the cloth's first pixels from the left, on the canvas's middle row.
function seamStep(c){
 const w=c.width,h=c.height,t=document.createElement('canvas');t.width=w;t.height=h;const x=t.getContext('2d',{willReadFrequently:true});
 x.drawImage(c,0,0);const d=x.getImageData(0,0,w,h).data,row=(h>>1)*w;
 const px=i=>{const k=(row+i)*4;return [d[k],d[k+1],d[k+2]];};
 const lum=i=>{const [r,g,b]=px(i);return .2126*r+.7152*g+.0722*b;};
 const isBg=i=>{const [r,g,b]=px(i);return Math.abs(r-BG[0])+Math.abs(g-BG[1])+Math.abs(b-BG[2])<12;};
 let edge=0;while(edge<w&&isBg(edge))edge++;
 const avg=(a,n)=>{let s=0;for(let i=a;i<a+n;i++)s+=lum(i);return s/n;};
 const rim=avg(edge+2,BAND_PX),inner=avg(edge+2+BAND_PX,BAND_PX);
 return {edge,rim:+rim.toFixed(2),inner:+inner.toFixed(2),step:+Math.abs(rim-inner).toFixed(2)};
}

test.use({viewport:{width:390,height:844},deviceScaleFactor:3});

test('the cloth at the hoop line has no luminance step above 6 levels',async({page})=>{
 const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available');
 test.setTimeout(90000);
 const canvas=await openFabric3d(page,'woven',{width:390,height:844});
 const m=await canvas.evaluate(seamStep);
 console.log('hoop-seam',JSON.stringify(m));
 expect(m.edge,'the hoop edge is in view').toBeGreaterThan(0);
 expect(m.step,'luminance step at the hoop line, in levels').toBeLessThanOrEqual(MAX_STEP_LEVELS);
});
