import {test,expect} from '@playwright/test';
import {openFabric3d,lookDownAt,centreLuma} from './preview3d-fabric-helpers.js';

// At 10 mm the towel shows loops, not a grid. The loops are cut to a 0.8 mm cell with a random offset, so the luminance must not
// repeat at the cell pitch along either axis. Measured as the normalised autocorrelation at that lag, on the canvas's pixels.
// PROVISIONAL bound: set before the first measured run on a browser; recalibrate from the logged values.
const CELL_MM=0.8,MAX_GRID_CORRELATION=0.35,VIEW_MM=10;

// Runs in the page: the normalised autocorrelation of the luminance at the cell pitch along x and along y, on a 256 x 256 sample.
function gridCorrelation(c,{N,cellMm,viewHmm}){
 const side0=Math.min(c.width,c.height),sx=(c.width-side0)/2,sy=(c.height-side0)/2;
 const t=document.createElement('canvas');t.width=t.height=N;const x=t.getContext('2d');x.imageSmoothingQuality='high';
 x.drawImage(c,sx,sy,side0,side0,0,0,N,N);const d=x.getImageData(0,0,N,N).data;
 const L=[];for(let i=0;i<N*N;i++)L.push((.2126*d[i*4]+.7152*d[i*4+1]+.0722*d[i*4+2])/255);
 const side=Math.min(c.width,c.height);
 const mmPerPx=viewHmm*(side/c.height)/N,lag=Math.round(cellMm/mmPerPx);
 const mean=L.reduce((s,v)=>s+v,0)/L.length;let va=0;for(const v of L)va+=(v-mean)**2;
 const r=(dx,dy)=>{let s=0,n=0;for(let y=0;y<N-dy;y++)for(let i=0;i<N-dx;i++){s+=(L[y*N+i]-mean)*(L[(y+dy)*N+i+dx]-mean);n++;}return s/n/(va/L.length);};
 return {lagPx:lag,alongX:+r(lag,0).toFixed(3),alongY:+r(0,lag).toFixed(3)};
}

test.use({viewport:{width:390,height:844},deviceScaleFactor:3});

test('towel at 10 mm shows loops, not a grid of cells',async({page})=>{
 const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available');
 test.setTimeout(120000);
 const canvas=await openFabric3d(page,'towel',{width:390,height:844});
 await lookDownAt(page,canvas,VIEW_MM);
 const m=await canvas.evaluate(gridCorrelation,{N:256,cellMm:CELL_MM,viewHmm:VIEW_MM});
 console.log('towel-pile-10mm',JSON.stringify(m));
 await canvas.screenshot({path:'test-results/towel-pile-10mm.png'});
 expect(m.alongX,'luminance correlation at the cell pitch along x').toBeLessThanOrEqual(MAX_GRID_CORRELATION);
 expect(m.alongY,'luminance correlation at the cell pitch along y').toBeLessThanOrEqual(MAX_GRID_CORRELATION);
});
