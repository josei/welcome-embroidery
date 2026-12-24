import {test,expect} from '@playwright/test';
import {openFabric3d,settle,lookDownAt} from './preview3d-fabric-helpers.js';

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

// Denim at the zoom limit, on bare cloth. These guard a twill that has lost its diagonal or its two colours. The view is measured in
// design millimetres from the camera's own values, as the woven limit test does: the view is 2 × distance ÷ lens tall.
const DENIM_LIMIT={N:128};
function denimLimitReadings(c,{N}){
 const W=c.width,H=c.height,ds=c.dataset;
 const viewH=2*Number(ds.distance)/Number(ds.lens),mmPerPx=viewH/H;
 const side=Math.min(W,H),sx=(W-side)/2,sy=(H-side)/2;
 const t=document.createElement('canvas');t.width=t.height=N;const x=t.getContext('2d');x.imageSmoothingQuality='high';
 x.drawImage(c,sx,sy,side,side,0,0,N,N);const d=x.getImageData(0,0,N,N).data;
 const mmPerSample=side*mmPerPx/N;
 const L=new Float32Array(N*N);let mu=0;
 for(let i=0;i<N*N;i++){L[i]=(.2126*d[i*4]+.7152*d[i*4+1]+.0722*d[i*4+2])/255;mu+=L[i];}
 mu/=N*N;for(let i=0;i<N*N;i++)L[i]-=mu;
 // Normalised 2D autocorrelation for lags up to 1.5 mm in each direction, computed on the overlap of the square with its shift.
 const K=Math.min(N/2-1,Math.ceil(1.5/mmPerSample));
 const C=new Map();let c0=0;for(let i=0;i<N*N;i++)c0+=L[i]*L[i];
 const at=(dx,dy)=>{const key=dx+','+dy;if(C.has(key))return C.get(key);let s=0,n=0;
  for(let y=Math.max(0,-dy);y<Math.min(N,N-dy);y++)for(let i=Math.max(0,-dx);i<Math.min(N,N-dx);i++){s+=L[y*N+i]*L[(y+dy)*N+i+dx];n++;}
  const v=s/n/(c0/(N*N));C.set(key,v);return v;};
 // Twill: the strongest off-centre peak of the autocorrelation, and its direction in degrees from the horizontal.
 let peak=-Infinity,pdx=0,pdy=0,sum=0,n=0;// sum holds |C| so the mean is the typical size of the autocorrelation, not its signed average
 for(let dy=-K;dy<=K;dy++)for(let dx=-K;dx<=K;dx++){
  const r=Math.hypot(dx,dy)*mmPerSample;if(r<0.2||r>1.5)continue;
  const v=at(dx,dy);sum+=Math.abs(v);n++;
  if(v>peak){peak=v;pdx=dx;pdy=dy;}}
 const twillAngle=Math.atan2(Math.abs(pdy),Math.abs(pdx))*180/Math.PI;
 const twillRatio=peak/(sum/n);
 // Colour: indigo pixels are those that read blue; their warp-crown hue is the median of the brightest quarter. Weft pixels are the
 // near-white ones, whose saturation is the median of those.
 const hsv=(r,g,b)=>{const mx=Math.max(r,g,b),mn=Math.min(r,g,b),df=mx-mn;let h=0;
  if(df>0){if(mx===r)h=((g-b)/df)%6;else if(mx===g)h=(b-r)/df+2;else h=(r-g)/df+4;h*=60;if(h<0)h+=360;}
  return {h,s:mx?df/mx:0};};
 const ind=[],wh=[];
 for(let i=0;i<N*N;i++){const r=d[i*4],g=d[i*4+1],b=d[i*4+2];
  if(b>r+40&&b>g+15)ind.push({l:L[i]+mu,...hsv(r,g,b)});
  else if(r>200&&g>200&&b>195)wh.push(hsv(r,g,b).s);}
 ind.sort((p,q)=>p.l-q.l);const crown=ind.slice(Math.floor(ind.length*.75)).map(p=>p.h).sort((p,q)=>p-q);
 wh.sort((p,q)=>p-q);
 return {viewH:+viewH.toFixed(4),mmPerSample:+mmPerSample.toFixed(5),
  twillAngle:+twillAngle.toFixed(1),twillRatio:+twillRatio.toFixed(2),
  crownHue:+(crown.length?crown[crown.length>>1]:NaN).toFixed(1),weftSat:+(wh.length?wh[wh.length>>1]:NaN).toFixed(3)};
}

test.describe('denim at the zoom limit on bare cloth, 1440 × 900 at 2×',()=>{
 test.use({viewport:{width:1440,height:900},deviceScaleFactor:2});
 test('denim at the zoom limit is a twill with indigo warp and white weft',async({page})=>{
  const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available');
  test.setTimeout(120000);
  const canvas=await openFabric3d(page,'denim',{width:1440,height:900});
  await lookDownAt(page,canvas,6);
  await page.evaluate(()=>{const c=document.getElementById('preview3d');const r=c.getBoundingClientRect();
   c.dispatchEvent(new WheelEvent('wheel',{deltaY:-5000,clientX:r.left+r.width/2,clientY:r.top+r.height/2,bubbles:true,cancelable:true}));});
  await settle(canvas);
  await expect(canvas,'camera looks straight down at the limit').toHaveAttribute('data-tilt','0.000');
  const m=await canvas.evaluate(denimLimitReadings,DENIM_LIMIT);
  console.log('denim-zoom-limit',JSON.stringify(m));
  await canvas.screenshot({path:'test-results/denim-zoom-limit-1440x900.png'});
  // One cell per row along the diagonal in the shader's denim(), so the strongest repeat runs at 45 degrees.
  expect(m.twillAngle,'twill diagonal angle').toBeGreaterThanOrEqual(40);
  expect(m.twillAngle,'twill diagonal angle').toBeLessThanOrEqual(50);
  expect(m.twillRatio,'twill peak over the mean size of the autocorrelation in the annulus').toBeGreaterThanOrEqual(2);
  expect(m.crownHue,'warp crown hue').toBeGreaterThanOrEqual(210);
  expect(m.crownHue,'warp crown hue').toBeLessThanOrEqual(230);
  expect(m.weftSat,'weft saturation').toBeLessThan(0.15);
 });
});
