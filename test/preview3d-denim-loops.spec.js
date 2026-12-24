import {test,expect} from '@playwright/test';
import {openFabric3d,settle} from './preview3d-fabric-helpers.js';

// Denim at the zoom limit must not show the towel's loop rings. The towel's loops sit on a cell about 0.8 mm across, so their
// rings put energy at spatial frequencies of about 1.25 cycles per mm. The check takes the 2D spectrum of the luminance over
// the whole view at the zoom limit (about 1.5 mm, a little over one loop per millimetre), and compares the energy between
// 0.9 and 1.5 cycles per mm with the energy between 0.2 and 3 cycles per mm.
// Readings at the same view, 1.50 mm, 1440 x 900, 2x: denim 0.49, towel 1.45. The towel's own zoom limit is a 1.62 mm view,
// so its reading at 1.50 mm was taken with the zoom cap temporarily lifted; that switch is not in the code.
// The bound sits between the two readings.
const MAX_LOOP_BAND_SHARE=0.8;

// Runs in the page: the luminance over the centre square of the canvas as N x N samples, its 2D spectrum on a grid of 0.25
// window cycles, and the two band means. viewHmm is the view's height in mm, and the square is the whole view height.
function loopBandShare(c,{N,viewHmm}){
 const side=Math.min(c.width,c.height),sx=(c.width-side)/2,sy=(c.height-side)/2;
 const t=document.createElement('canvas');t.width=t.height=N;const x=t.getContext('2d');x.imageSmoothingQuality='high';
 x.drawImage(c,sx,sy,side,side,0,0,N,N);const d=x.getImageData(0,0,N,N).data;
 const L=new Float64Array(N*N);let m=0;for(let i=0;i<N*N;i++){L[i]=(.2126*d[i*4]+.7152*d[i*4+1]+.0722*d[i*4+2])/255;m+=L[i];}m/=N*N;
 for(let i=0;i<N*N;i++)L[i]-=m;
 const winMm=viewHmm*(side/c.height);
 const band=[],loop=[];
 for(let ky=-8;ky<=8+1e-9;ky+=.25)for(let kx=0;kx<=8+1e-9;kx+=.25){
  if(kx===0&&ky<=0)continue;
  let re=0,im=0;const fx=kx/N,fy=ky/N;
  for(let y=0;y<N;y++)for(let i=0;i<N;i++){const a=2*Math.PI*(fx*i+fy*y);const v=L[y*N+i];re+=v*Math.cos(a);im-=v*Math.sin(a);}
  const p=(re*re+im*im)/(N*N),f=Math.hypot(kx,ky)/winMm;
  if(f<.15)continue;
  if(f>=.2&&f<=3)band.push(p);
  if(f>=.9&&f<=1.5)loop.push(p);
 }
 const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
 return mean(loop)/mean(band);
}

test.use({viewport:{width:1440,height:900},deviceScaleFactor:2});

test('denim at the zoom limit has no towel loop rings',async({page})=>{
 const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available');
 test.setTimeout(120000);
 const canvas=await openFabric3d(page,'denim',{width:1440,height:900});
 // Zoom in with the pointer over the cloth until the zoom stops at its limit. Nothing is sewn at the start of the sequence, so the
 // centre of the view is bare cloth.
 const box=await canvas.boundingBox();
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
 for(let i=0;i<30;i++){
  const z=Number(await canvas.getAttribute('data-zoom')),lim=Number(await canvas.getAttribute('data-zoom-limit'));
  if(Math.abs(z-lim)<.01)break;
  await page.mouse.wheel(0,-1500);await page.waitForTimeout(100);
 }
 await settle(canvas);
 const viewHmm=await canvas.evaluate(el=>2*Number(el.dataset.distance)/Number(el.dataset.lens));
 const share=await canvas.evaluate(loopBandShare,{N:128,viewHmm});
 console.log('denim-loop-band-share',share.toFixed(3));
 await canvas.screenshot({path:'test-results/denim-zoom-limit-1440x900.png'});
 expect(share,'share of spectral energy at the towel loop pitch').toBeLessThanOrEqual(MAX_LOOP_BAND_SHARE);
});
