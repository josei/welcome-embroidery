import {test,expect} from '@playwright/test';

// Measures whether woven, knit and towel fabric in the 3D preview read as their structure. The camera looks straight down at a
// 6 mm view height on a 390 x 640 phone at 3x density, with no threads in the scene. Each measure is computed from the pixels of the
// canvas's central square, so the test checks what a person would see, not the shader source.

// Runs in the page: the canvas's central square, box-filtered to N x N, as luminance, and the mean-tone structure measures.
// windowHmm, when given, limits the square to a central window of that many mm (never wider than the canvas), so the
// samples per pitch stay the same at every canvas shape.
function fabricStructure(c,{viewHmm,N,windowHmm}){
 const side=Math.min(c.width,c.height,windowHmm?Math.round(windowHmm/viewHmm*c.height):Infinity),sx=(c.width-side)/2,sy=(c.height-side)/2;
 const t=document.createElement('canvas');t.width=t.height=N;const x=t.getContext('2d');x.imageSmoothingQuality='high';
 x.drawImage(c,sx,sy,side,side,0,0,N,N);const d=x.getImageData(0,0,N,N).data;
 const L=new Float32Array(N*N);for(let i=0;i<N*N;i++)L[i]=(.2126*d[i*4]+.7152*d[i*4+1]+.0722*d[i*4+2])/255;
 const mmPerPx=viewHmm*(side/c.height)/N;
 const gx=new Float32Array(N*N),gy=new Float32Array(N*N);
 for(let y=1;y<N-1;y++)for(let i=1;i<N-1;i++){const k=y*N+i;gx[k]=(L[k+1]-L[k-1])/2;gy[k]=(L[k+N]-L[k-N])/2;}
 const blur=(a,r)=>{const o=new Float32Array(N*N),tmp=new Float32Array(N*N);
  for(let y=0;y<N;y++){let s=0;for(let i=-r;i<=r;i++)s+=a[y*N+Math.min(N-1,Math.max(0,i))];
   for(let i=0;i<N;i++){tmp[y*N+i]=s/(2*r+1);s+=a[y*N+Math.min(N-1,i+r+1)]-a[y*N+Math.max(0,i-r)];}}
  for(let i=0;i<N;i++){let s=0;for(let y=-r;y<=r;y++)s+=tmp[Math.min(N-1,Math.max(0,y))*N+i];
   for(let y=0;y<N;y++){o[y*N+i]=s/(2*r+1);s+=tmp[Math.min(N-1,y+r+1)*N+i]-tmp[Math.max(0,y-r)*N+i];}}return o;};
 const tensor=r=>{const a=new Float32Array(N*N),b=new Float32Array(N*N),e=new Float32Array(N*N);
  for(let k=0;k<N*N;k++){a[k]=gx[k]*gx[k];b[k]=gy[k]*gy[k];e[k]=gx[k]*gy[k];}return [blur(a,r),blur(b,r),blur(e,r)];};
 // Strength of the sinusoid at (fx, fy) cycles per mm, normalised by the field's RMS: 1 would be a pure sinusoid.
 const coef=(f,fx,fy)=>{let re=0,im=0,ss=0,n=0;const lo=N*.1|0,hi=N*.9|0;
  for(let y=lo;y<hi;y++)for(let i=lo;i<hi;i++){const v=f[y*N+i],ph=2*Math.PI*((i*fx+y*fy)*mmPerPx);re+=v*Math.cos(ph);im+=v*Math.sin(ph);ss+=v*v;n++;}
  return Math.hypot(re,im)/n/Math.sqrt(ss/n)*Math.SQRT2;};
 const best=(f,dir,p0,p1)=>{let b={v:0,p:0};for(let p=p0;p<=p1+1e-9;p+=.01){const fr=1/p;const v=coef(f,dir[0]*fr,dir[1]*fr);if(v>b.v)b={v,p};}return b;};
 const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
 const out={mmPerPx:+mmPerPx.toFixed(4)};
 // Woven: the sign of the dominant gradient axis alternates like a checkerboard one yarn pitch wide.
 {const r=Math.max(1,Math.round(.08/mmPerPx));const [a,b]=tensor(r);const s=new Float32Array(N*N);
  for(let k=0;k<N*N;k++)s[k]=(a[k]-b[k])/(a[k]+b[k]+1e-9);
  let bb={v:0};for(let p=.45;p<=.55+1e-9;p+=.01){const v=coef(s,1/(2*p),1/(2*p));if(v>bb.v)bb={v};}out.wovenChecker=+bb.v.toFixed(3);
  // Dark spots: dark pixels (below 60% of the median) in components no longer than half a pitch, per crossing.
  const sorted=[...L].sort((p,q)=>p-q),med=sorted[sorted.length>>1],dk=L.map(v=>v<med*.6?1:0);
  const p=.5,seen=new Uint8Array(N*N);let spots=0;const lo=N*.1|0,hi=N*.9|0;
  for(let y=lo;y<hi;y++)for(let i=lo;i<hi;i++){const k0=y*N+i;if(!dk[k0]||seen[k0])continue;const st=[k0];seen[k0]=1;let n=0,x0=i,x1=i,y0=y,y1=y;
   while(st.length){const k=st.pop();n++;const kx=k%N,ky=(k/N)|0;x0=Math.min(x0,kx);x1=Math.max(x1,kx);y0=Math.min(y0,ky);y1=Math.max(y1,ky);
    for(const o of [1,-1,N,-N]){const j=k+o;const jx=j%N,jy=(j/N)|0;if(jx<lo||jx>=hi||jy<lo||jy>=hi||seen[j]||!dk[j])continue;seen[j]=1;st.push(j);}}
   if(n<3)continue;const ext=Math.max(x1-x0+1,y1-y0+1)*mmPerPx;if(ext<=.5*p)spots++;}
  const area=((hi-lo)*mmPerPx)**2;out.wovenSpotsPerCrossing=+(spots/(area/(p*p))).toFixed(2);}
 // Knit: the legs lean in opposite directions along x at the wale pitch, and brightness has columns at that pitch.
 {const r=Math.max(1,Math.round(.06/mmPerPx));const [a,b,e]=tensor(r);const q=new Float32Array(N*N);
  for(let k=0;k<N*N;k++)q[k]=2*e[k]/(a[k]+b[k]+1e-9);
  out.knitLean=+best(q,[1,0],.75,.85).v.toFixed(3);
  // The mean is taken once: recomputing it for every pixel made this section O(pixels²), about 35 s per reading.
  const mu=mean(L);const lc=best(L.map(v=>v-mu),[1,0],.75,.85);out.knitColumns=+lc.v.toFixed(3);out.knitColumnPitch=+lc.p.toFixed(2);}
 // Towel: the strongest repeat between 0.3 and 1.5 mm on a 128 x 128 average (a tuft grid scores high), and the depth share.
 {const M=128,f=N/M,l=new Float32Array(M*M);for(let y=0;y<M;y++)for(let i=0;i<M;i++){let s=0;for(let v=0;v<f;v++)for(let u=0;u<f;u++)s+=L[(y*f+v)*N+i*f+u];l[y*M+i]=s/(f*f);}
  const mu=mean(l);let va=0;for(const v of l)va+=(v-mu)**2;va/=l.length;const mm=mmPerPx*f,R=Math.round(1.5/mm),r0=.3/mm;let peak=0;
  for(let dy=-R;dy<=R;dy++)for(let dx=0;dx<=R;dx++){const dd=Math.hypot(dx,dy);if(dd<r0||dd>R)continue;let s=0,n=0;
   for(let y=Math.max(0,-dy);y<Math.min(M,M-dy);y++)for(let i=0;i<M-dx;i++){s+=(l[y*M+i]-mu)*(l[(y+dy)*M+i+dx]-mu);n++;}
   peak=Math.max(peak,s/n/va);}
  out.towelRepeat=+peak.toFixed(3);
  const sorted=[...L].sort((p,q)=>p-q),med=sorted[sorted.length>>1];out.towelDepth=+(L.filter(v=>v<med*.6).length/L.length).toFixed(3);}
 return out;
}

// The default view aims at the hoop's centre. The design's centre is moved to the middle of the canvas first, so the close-up is
// taken from the design's centre, as the woven check was written for.
async function centreDesign(page,canvas){
 for(let i=0;i<2;i++){
  const d=await canvas.evaluate(c=>{
   const r=c.getBoundingClientRect(),[cx,cy]=c.threadPreview.designCentre();
   const q=c.threadPreview.projectMm(cx,cy);
   if(!q)return null;
   return {from:{x:q.x,y:q.y},to:{x:r.left+r.width/2,y:r.top+r.height/2}};
  });
  if(!d||Math.hypot(d.from.x-d.to.x,d.from.y-d.to.y)<2)return;
  await page.keyboard.down('Shift');
  await page.mouse.move(d.from.x,d.from.y);await page.mouse.down();
  await page.mouse.move(d.to.x,d.to.y,{steps:8});await page.mouse.up();
  await page.keyboard.up('Shift');
 }
}

// Opens the default design with every object hidden, so no threads are drawn, on the chosen fabric, and the 3D preview looking straight down.
// centre pins the view to the design's centre first; the woven check needs it.
async function topDownPreview(page,fabric,viewHmm,size={width:390,height:640},{centre=false}={}){
 // The document and the view are set up at desktop width, where every view and setting is one button; then the phone width is restored.
 page.on('dialog',d=>d.accept());
 await page.setViewportSize({width:1600,height:1000});
 await page.goto('/');
 await expect(page.locator('#count')).toContainText('Ready to sew');
 await page.locator('button[data-view="design"]').click();
 await page.locator('#secDoc').evaluate(d=>{d.open=true;});
 await page.locator('#fabric').selectOption(fabric);
 // The fabric change recompiles the plan: the count shows Compiling… until the new plan is in. A finished compile puts the playback
 // back at the start, so the seek waits for the plan.
 await expect(page.locator('#count')).toContainText('Compiling…');
 await expect(page.locator('#count')).toContainText('Ready to sew');
 // Seek the stitch playback to 0: the 3D view then draws the cloth with no threads sewn yet.
 await page.locator('button[data-view="stitches"]').click();
 await page.locator('#seek').evaluate(el=>{el.value='0';el.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.locator('button[data-view="preview"]').click();
 await page.setViewportSize(size);
 await page.addStyleTag({content:'#previewTiles{visibility:hidden!important}'});
 const canvas=page.locator('#preview3d');await expect(canvas).toBeVisible();
 if(centre)await centreDesign(page,canvas);
 // Drag 200 px straight down from the canvas's top-left corner to clear the tilt. A press on the cloth dents it rather than orbiting,
 // so the drag starts on empty space. Then wheel in until the view is viewHmm mm tall.
 const box=await canvas.boundingBox();
 await page.mouse.move(box.x+4,box.y+4);await page.mouse.down();await page.mouse.move(box.x+4,box.y+204,{steps:4});await page.mouse.up();
 await waitForRest(canvas);
 const d0=Number(await canvas.getAttribute('data-distance'));
 const z=0.6115*d0/viewHmm;
 // The wheel is aimed at the canvas centre as the page lays it out now, not at the box read after the resize.
 const zoom0=await canvas.getAttribute('data-zoom');
 await page.evaluate((z)=>{const c=document.getElementById('preview3d');const r=c.getBoundingClientRect();
  c.dispatchEvent(new WheelEvent('wheel',{deltaY:-Math.log(z)/.0015,clientX:r.left+r.width/2,clientY:r.top+r.height/2,bubbles:true,cancelable:true}));},z);
 // The zoom is applied on the wheel, and the cloth is read only once it is at rest.
 await expect.poll(()=>canvas.getAttribute('data-zoom')).not.toBe(zoom0);
 await waitForRest(canvas);
 return canvas;
}

test.use({viewport:{width:390,height:640},deviceScaleFactor:3});
const PASS={
 woven:{wovenSpotsPerCrossing:[0.5,2.0],wovenChecker:[0.08,Infinity]},
 knit:{knitLean:[0.45,Infinity],knitColumns:[0.45,Infinity]},
 towel:{towelRepeat:[-Infinity,0.30],towelDepth:[0.06,Infinity]},
};

// The woven and knit structure must read at each phone and tablet size. The towel check runs at the phone size only.
// The woven measure reads a fixed 3 mm central window at 256 samples: about 43 samples per 0.5 mm pitch at every size.
const WOVEN={viewHmm:6,N:256,windowHmm:3};
// The denim bands are 0.02 either side of the reading once denim is drawn as indigo and white twill yarns (mean tone 0.465,
// contrast 0.545; the flat stripe it replaces read 0.364 and 0.078), so a shader change that shifts the blue or the weave fails
// the test, and a run-to-run difference in the pixels does not.
const DENIM={mean:[0.445,0.485],contrast:[0.525,0.565]};
const SIZES=[{width:360,height:640},{width:390,height:640},{width:390,height:844},{width:844,height:390},{width:768,height:1024}];
for(const fabric of ['woven','knit']){
 for(const size of SIZES){
  test(`the ${fabric} fabric reads as its structure from above at a 6 mm view, ${size.width}×${size.height}`,async({page})=>{
   const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available');
   test.setTimeout(90000);
   const canvas=await topDownPreview(page,fabric,6,size,{centre:fabric==='woven'});
   const m=await canvas.evaluate(fabricStructure,fabric==='woven'?WOVEN:{viewHmm:6,N:256});
   // The numbers are logged so the same measures can be read against main's shader.
   console.log('fabric-structure',fabric,size.width+'x'+size.height,JSON.stringify(m));
   await canvas.screenshot({path:`test-results/fabric-${fabric}-${size.width}x${size.height}-6mm.png`});
   for(const [key,[lo,hi]] of Object.entries(PASS[fabric])){
    expect(m[key],key).toBeGreaterThanOrEqual(lo);
    expect(m[key],key).toBeLessThanOrEqual(hi);
   }
  });
 }
}

test('the towel fabric reads as its structure from above at a 6 mm view',async({page})=>{
 const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available');
 test.setTimeout(90000);
 const canvas=await topDownPreview(page,'towel',6);
 const m=await canvas.evaluate(fabricStructure,{viewHmm:6,N:256});
 console.log('fabric-structure','towel',JSON.stringify(m));
 await canvas.screenshot({path:'test-results/fabric-towel-6mm.png'});
 for(const [key,[lo,hi]] of Object.entries(PASS.towel)){
  expect(m[key],key).toBeGreaterThanOrEqual(lo);
  expect(m[key],key).toBeLessThanOrEqual(hi);
 }
});

test('a restored WebGL context redraws the fabric with its structure',async({page})=>{
 const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available');
 test.setTimeout(90000);
 const canvas=await topDownPreview(page,'woven',6);
 const before=await canvas.evaluate(fabricStructure,WOVEN);
 await canvas.evaluate(c=>{window.loseExt=c.getContext('webgl2').getExtension('WEBGL_lose_context');window.loseExt.loseContext();});
 await expect.poll(()=>canvas.evaluate(c=>c.getContext('webgl2').isContextLost())).toBe(true);
 const lostKey=await canvas.evaluate(frameKey);
 await canvas.evaluate(()=>window.loseExt.restoreContext());
 // The restored context draws again: wait for the frame to leave the lost one, then for it to rest.
 await expect.poll(()=>canvas.evaluate(frameKey)).not.toBe(lostKey);
 await waitForRest(canvas);
 const after=await canvas.evaluate(fabricStructure,WOVEN);
 expect(after.wovenSpotsPerCrossing,'dark spots after the context is restored').toBeGreaterThanOrEqual(0.5);
 expect(after.wovenSpotsPerCrossing).toBeLessThanOrEqual(2.0);
 expect(Math.abs(after.wovenChecker-before.wovenChecker),'weave checker before and after the restore').toBeLessThan(0.02);
});

// The canvas's central square at 256 x 256 as luminance: its mean tone and its contrast (the spread of tone over its mean). A
// denim twill has both, and neither depends on the exact pixels, so the reading holds from one run to the next.
function denimTone(c){
 const side=Math.min(c.width,c.height),sx=(c.width-side)/2,sy=(c.height-side)/2;
 const t=document.createElement('canvas');t.width=t.height=256;const x=t.getContext('2d');
 x.drawImage(c,sx,sy,side,side,0,0,256,256);const d=x.getImageData(0,0,256,256).data;
 const L=new Float32Array(256*256);for(let i=0;i<L.length;i++)L[i]=(.2126*d[i*4]+.7152*d[i*4+1]+.0722*d[i*4+2])/255;
 const mean=L.reduce((s,v)=>s+v,0)/L.length;let va=0;for(const v of L)va+=(v-mean)**2;
 return {mean:+mean.toFixed(4),contrast:+(Math.sqrt(va/L.length)/mean).toFixed(4)};
}

// A cheap fingerprint of the whole canvas, so the reading waits until the cloth has stopped moving.
function frameKey(c){
 const t=document.createElement('canvas');t.width=t.height=32;const x=t.getContext('2d');x.drawImage(c,0,0,32,32);
 return [...x.getImageData(0,0,32,32).data].join(',');
}

// Waits until the cloth is at rest: the same frame is drawn three times in a row, 150 ms apart.
async function waitForRest(canvas){
 let last='',same=0;
 await expect.poll(async()=>{const key=await canvas.evaluate(frameKey);same=key===last?same+1:0;last=key;return same;},{timeout:15000,intervals:[150]}).toBeGreaterThanOrEqual(3);
}

// Share of the canvas's central square that is indigo, and share that is near-white weft. Each is read from the rendered colours,
// so a flat blue with no yarns, or a white-only plane, would fail one of them.
function denimPopulations(c){
 const side=Math.min(c.width,c.height),sx=(c.width-side)/2,sy=(c.height-side)/2;
 const t=document.createElement('canvas');t.width=t.height=256;const x=t.getContext('2d');
 x.drawImage(c,sx,sy,side,side,0,0,256,256);const d=x.getImageData(0,0,256,256).data;
 let blue=0,white=0;const n=256*256;
 for(let i=0;i<n;i++){const r=d[i*4],g=d[i*4+1],b=d[i*4+2];
  if(b>r+40&&b>g+15)blue++;
  if(r>200&&g>200&&b>195)white++;}
 return {blue:+(blue/n).toFixed(3),white:+(white/n).toFixed(3)};
}

// The two denim checks read the same rest state and change nothing, so they share one load. The describe runs serially on one worker,
// so the page the first test opens is the page the second reads.
test.describe('denim at a 6 mm view',()=>{
 test.describe.configure({mode:'serial'});
 let page,canvas,webgl=false;
 test.beforeAll(async({browser},testInfo)=>{
  testInfo.setTimeout(90000);
  const context=await browser.newContext({baseURL:testInfo.project.use.baseURL,viewport:{width:390,height:640},deviceScaleFactor:3});
  page=await context.newPage();
  webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));
  if(webgl)canvas=await topDownPreview(page,'denim',6);
 });
 test.afterAll(async()=>{await page?.context().close();});

 test('denim reads as its twill tone and contrast from above at a 6 mm view',async()=>{
  test.skip(!webgl,'WebGL2 is not available');
  const m=await canvas.evaluate(denimTone);
  // The numbers are logged so the same measures can be read against main's shader.
  console.log('fabric-denim',JSON.stringify(m));
  await canvas.screenshot({path:'test-results/fabric-denim-6mm.png'});
  expect(m.mean,'mean tone of the denim').toBeGreaterThanOrEqual(DENIM.mean[0]);
  expect(m.mean,'mean tone of the denim').toBeLessThanOrEqual(DENIM.mean[1]);
  expect(m.contrast,'denim twill contrast').toBeGreaterThanOrEqual(DENIM.contrast[0]);
  expect(m.contrast,'denim twill contrast').toBeLessThanOrEqual(DENIM.contrast[1]);
 });

 test('denim shows an indigo population and a white population from above at a 6 mm view',async()=>{
  test.skip(!webgl,'WebGL2 is not available');
  const m=await canvas.evaluate(denimPopulations);
  console.log('fabric-denim-populations',JSON.stringify(m));
  expect(m.blue,'share of indigo pixels').toBeGreaterThanOrEqual(0.15);
  expect(m.white,'share of near-white weft pixels').toBeGreaterThanOrEqual(0.15);
 });
});

// The woven weave at the zoom limit. At the limit the camera stays put and the lens narrows, so the view is 2 × distance ÷ lens tall.
// Everything below reads the canvas's own camera values and maps each pixel to design millimetres, so the readings do not depend on
// the 0.6115 scale the 6 mm view uses above.
// Weave constants, from the shader's woven() in src/preview3d.js: the pitch, the yarn's half-width across, the yarn's thickness
// above the crossing centre (TH) and its crimp amplitude (A). They are copied here so the test can predict where each yarn is.
const WEAVE={P:.5,RW:.21,TH:.07,A:.05};

// Runs in the page. Returns, for the warp and the weft, the mean brightness of the float on top across one yarn's width (12 bins from
// −0.21 to +0.21 mm), using only the crown of the float (where the yarn's height is above 0.7 of its crimp amplitude).
// centreOverOuter is the centre third's mean over the rest, minus one; maxStepOverRange is the largest bin-to-bin change over the spread.
function wovenLimitProfile(c,{P,RW,TH,A}){
 const W=c.width,H=c.height,ds=c.dataset;
 const distance=Number(ds.distance),lens=Number(ds.lens),tx=Number(ds.targetX),ty=Number(ds.targetY);
 const viewH=2*distance/lens,mm=viewH/H;
 const t=document.createElement('canvas');t.width=W;t.height=H;const x=t.getContext('2d');x.drawImage(c,0,0);
 const d=x.getImageData(0,0,W,H).data;
 const L=new Float32Array(W*H);for(let i=0;i<W*H;i++)L[i]=(.2126*d[i*4]+.7152*d[i*4+1]+.0722*d[i*4+2])/255;
 // Pixel to design millimetres: the view's centre is (targetX, targetY), and row 0 is taken as the top edge.
 const top=new Uint8Array(W*H),zw=new Float32Array(W*H),zf=new Float32Array(W*H),cw=new Float32Array(W*H),cf=new Float32Array(W*H);
 for(let row=0;row<H;row++)for(let col=0;col<W;col++){
  const k=row*W+col,X=tx+(col-W/2)*mm,Y=ty+(row-H/2)*mm;
  const gx=X/P,gy=Y/P,idx=Math.floor(gx),idy=Math.floor(gy);
  const ax=(gx-idx-.5)*P,ay=(gy-idy-.5)*P;
  const zW=A*Math.cos(Math.PI*(gy-.5)+Math.PI*idx),zF=-A*Math.cos(Math.PI*(gx-.5)+Math.PI*idy);
  const CW=ax/RW,CF=ay/RW;
  const hw=Math.abs(CW)<1?zW+TH*Math.sqrt(Math.max(0,1-CW*CW)):-9;
  const hf=Math.abs(CF)<1?zF+TH*Math.sqrt(Math.max(0,1-CF*CF)):-9;
  zw[k]=zW;zf[k]=zF;cw[k]=CW;cf[k]=CF;
  top[k]=hw<=-9&&hf<=-9?0:hw>=hf?1:2;
 }
 const profile=which=>{
  const z=which===1?zw:zf,c2=which===1?cw:cf;
  const sum=new Float64Array(12),cnt=new Float64Array(12);
  for(let k=0;k<W*H;k++){
   if(top[k]!==which||z[k]<=.7*A)continue;
   const b=Math.min(11,Math.max(0,Math.floor((c2[k]+1)/2*12)));sum[b]+=L[k];cnt[b]++;
  }
  const bins=Array.from(sum,(s,i)=>cnt[i]?s/cnt[i]:NaN);
  const centre=(bins[4]+bins[5]+bins[6]+bins[7])/4;
  const outer=[...bins.slice(0,4),...bins.slice(8)].reduce((s,v)=>s+v,0)/8;
  let maxStep=0;for(let i=1;i<12;i++)maxStep=Math.max(maxStep,Math.abs(bins[i]-bins[i-1]));
  const range=Math.max(...bins)-Math.min(...bins);
  return {bins:bins.map(v=>+v.toFixed(4)),centreOverOuter:+(centre/outer-1).toFixed(3),maxStepOverRange:+(maxStep/range).toFixed(3)};
 };
 return {viewH:+viewH.toFixed(4),mmPerPx:+mm.toFixed(5),zoom:Number(ds.zoom),zoomLimit:Number(ds.zoomLimit),tilt:Number(ds.tilt),warp:profile(1),weft:profile(2)};
}

test.describe('woven at the zoom limit',()=>{
 for(const size of SIZES){
  test(`the woven yarn's crown reads at the zoom limit, ${size.width}×${size.height}`,async({page})=>{
   const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available');
   test.setTimeout(90000);
   const canvas=await topDownPreview(page,'woven',6,size);
   // A large wheel step clamps the zoom at the limit; the camera then stays at its distance and the lens narrows.
   await page.evaluate(()=>{const c=document.getElementById('preview3d');const r=c.getBoundingClientRect();
    c.dispatchEvent(new WheelEvent('wheel',{deltaY:-5000,clientX:r.left+r.width/2,clientY:r.top+r.height/2,bubbles:true,cancelable:true}));});
   await waitForRest(canvas);
   expect(await canvas.evaluate(c=>[c.dataset.zoom,c.dataset.zoomLimit]),'zoom sits at the limit').toEqual(await canvas.evaluate(c=>[c.dataset.zoomLimit,c.dataset.zoomLimit]));
   await expect(canvas,'camera looks straight down at the limit').toHaveAttribute('data-tilt','0.000');
   const m=await canvas.evaluate(wovenLimitProfile,WEAVE);
   console.log('fabric-woven-limit',size.width+'x'+size.height,JSON.stringify(m));
   await canvas.screenshot({path:`test-results/fabric-woven-limit-${size.width}x${size.height}.png`});
   expect(m.warp.centreOverOuter,'warp crown convexity').toBeGreaterThanOrEqual(0.03);
   expect(m.weft.centreOverOuter,'weft crown convexity').toBeGreaterThanOrEqual(0.03);
   expect(m.warp.maxStepOverRange,'largest warp step over the yarn width').toBeGreaterThanOrEqual(0.2);
  });
 }
});
