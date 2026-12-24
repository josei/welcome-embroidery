import {test,expect} from '@playwright/test';
import {openFabric3d,settle} from './preview3d-fabric-helpers.js';

// Denim at the zoom limit must draw indigo and white twill, not the towel's loop rings. Both fabrics are seen at the same view: the
// centre of the zoomed-in view, 1.5 mm tall, at 1440 x 900 and 2x, with nothing sewn.
//
// The towel's loops are round, so their rings put energy evenly around the origin of the 2D spectrum of the luminance. The twill's
// energy sits away from the warp and weft axes. The check takes the spectrum over 0.9 to 1.5 cycles per mm (the towel's loop pitch)
// and returns the share of that energy within 15 degrees of either axis. Evenly spread energy gives about 0.33 (the share of a full
// circle that those two sectors cover), and the twill gives less.
//
// Readings at the same view: denim twill 0.085, towel 0.288. The bound sits between them.
const MAX_AXIS_SHARE_OF_LOOP_BAND=0.2;

// Runs in the page: the luminance over the centre square of the canvas as N x N samples, and its spectrum on a grid of 0.25 window
// cycles. viewHmm is the view's height in mm; the square is the whole view height.
function axisShareOfLoopBand(c,{N,viewHmm}){
 const side=Math.min(c.width,c.height),sx=(c.width-side)/2,sy=(c.height-side)/2;
 const t=document.createElement('canvas');t.width=t.height=N;const x=t.getContext('2d');x.imageSmoothingQuality='high';
 x.drawImage(c,sx,sy,side,side,0,0,N,N);const d=x.getImageData(0,0,N,N).data;
 const L=new Float64Array(N*N);let m=0;for(let i=0;i<N*N;i++){L[i]=(.2126*d[i*4]+.7152*d[i*4+1]+.0722*d[i*4+2])/255;m+=L[i];}m/=N*N;
 for(let i=0;i<N*N;i++)L[i]-=m;
 const winMm=viewHmm*(side/c.height);
 let all=0,axis=0;
 for(let ky=-8;ky<=8+1e-9;ky+=.25)for(let kx=0;kx<=8+1e-9;kx+=.25){
  if(kx===0&&ky<=0)continue;
  const f=Math.hypot(kx,ky)/winMm;
  if(f<.9||f>1.5)continue;
  let re=0,im=0;const fx=kx/N,fy=ky/N;
  for(let y=0;y<N;y++)for(let i=0;i<N;i++){const a=2*Math.PI*(fx*i+fy*y);const v=L[y*N+i];re+=v*Math.cos(a);im-=v*Math.sin(a);}
  const p=(re*re+im*im)/(N*N);
  const ang=Math.abs(Math.atan2(ky,kx)*180/Math.PI)%180;
  const nearAxis=Math.min(ang,Math.abs(ang-180),Math.abs(ang-90))<=15;
  all+=p;if(nearAxis)axis+=p;
 }
 return axis/all;
}

test.use({viewport:{width:1440,height:900},deviceScaleFactor:2});

// Zooms in with the pointer over the cloth until the zoom stops at its limit, then returns the view's height in mm and the check's
// reading.
async function zoomedReading(page,canvas){
 const box=await canvas.boundingBox();
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
 for(let i=0;i<30;i++){
  const z=Number(await canvas.getAttribute('data-zoom')),lim=Number(await canvas.getAttribute('data-zoom-limit'));
  if(Math.abs(z-lim)<.01)break;
  await page.mouse.wheel(0,-1500);await page.waitForTimeout(100);
 }
 await settle(canvas);
 const viewHmm=await canvas.evaluate(el=>2*Number(el.dataset.distance)/Number(el.dataset.lens));
 return canvas.evaluate(axisShareOfLoopBand,{N:128,viewHmm});
}

// Denim still draws towel loops on this branch, so this check fails until the indigo and white twill shader is on main. It is marked
// fixme rather than deleted: remove the fixme once the twill is merged, and the check then guards it.
test.fixme('denim at the zoom limit has no towel loop rings',async({page})=>{
 const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available');
 test.setTimeout(120000);
 const canvas=await openFabric3d(page,'denim',{width:1440,height:900});
 const share=await zoomedReading(page,canvas);
 console.log('denim-zoom-limit-axis-share',share.toFixed(3));
 await canvas.screenshot({path:'test-results/denim-zoom-limit-1440x900.png'});
 expect(share,'share of loop-band energy along the warp and weft axes').toBeLessThanOrEqual(MAX_AXIS_SHARE_OF_LOOP_BAND);
});

test('towel loops at the same zoom limit are caught by the same check',async({page})=>{
 const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available');
 test.setTimeout(120000);
 const canvas=await openFabric3d(page,'towel',{width:1440,height:900});
 const share=await zoomedReading(page,canvas);
 console.log('towel-zoom-limit-axis-share',share.toFixed(3));
 expect(share,'share of loop-band energy along the warp and weft axes').toBeGreaterThan(MAX_AXIS_SHARE_OF_LOOP_BAND);
});
