import {test,expect} from '@playwright/test';
import {openFabric3d} from './preview3d-fabric-helpers.js';

// Denim at the default zoom must not show concentric moiré arcs in the far field. The far field is the top part of the 3D view, where
// the twill's pitch is smaller than a pixel. Measured as the mean luminance gradient of that band, from the canvas's own pixels.
// PROVISIONAL bound: set before the first measured run on a browser; recalibrate from the logged value.
const FAR_GRADIENT_MAX=0.02;

// Runs in the page: mean absolute luminance gradient (per 1.0 luminance) over the top 40 % of the canvas, at 256 samples.
function farFieldGradient(c){
 const N=256,t=document.createElement('canvas');t.width=N;t.height=N;const x=t.getContext('2d');x.imageSmoothingQuality='high';
 x.drawImage(c,0,0,c.width,c.height,0,0,N,N);const d=x.getImageData(0,0,N,N).data;
 const L=p=>.2126*d[p]+.7152*d[p+1]+.0722*d[p+2];
 const rows=Math.round(N*.4);let sum=0,n=0;
 for(let y=1;y<rows;y++)for(let i=1;i<N-1;i++){const k=(y*N+i)*4;
  sum+=Math.abs(L(k)-L(k-4))+Math.abs(L(k)-L(k-N*4));n+=2;}
 return sum/n/255;
}

test.use({viewport:{width:844,height:390},deviceScaleFactor:2});

test('denim shows no concentric banding in the far field at 844 × 390',async({page})=>{
 const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available');
 test.setTimeout(90000);
 const canvas=await openFabric3d(page,'denim',{width:844,height:390});
 const gradient=await canvas.evaluate(farFieldGradient);
 console.log('denim-far-field-gradient',gradient.toFixed(4));
 await canvas.screenshot({path:'test-results/denim-far-field-844x390.png'});
 expect(gradient,'mean luminance gradient of the far field').toBeLessThanOrEqual(FAR_GRADIENT_MAX);
});
