import {test,expect} from '@playwright/test';

// Checks the fabric textures in the 3D preview: the bare-cloth contrast of each fabric at phone and tablet sizes, and the denim's
// periodic bands at its default zoom. Each measure is computed from the pixels of the canvas's central
// square, so the test checks what a person would see.

// Runs in the page, so it is self-contained. Reads the canvas's central square, box-filtered to 256 x 256, as luminance on a 0 to 255
// scale, and returns the measure asked for by mode:
// - 'std': the bare-cloth standard deviation of the luminance.
// - 'swing': the denim's band swing. The twill runs on the diagonal, so luminance is averaged along lines of constant x + y, and
//   the swing is (max - min) of that profile as a share of its mean, in %.
function measureCloth(c,{mode,viewHmm}){
 const N=256;
 const side=Math.min(c.width,c.height),sx=(c.width-side)/2,sy=(c.height-side)/2;
 const t=document.createElement('canvas');t.width=t.height=N;const x=t.getContext('2d');x.imageSmoothingQuality='high';
 x.drawImage(c,sx,sy,side,side,0,0,N,N);const d=x.getImageData(0,0,N,N).data;
 const L=new Float32Array(N*N);for(let i=0;i<N*N;i++)L[i]=.2126*d[i*4]+.7152*d[i*4+1]+.0722*d[i*4+2];
 if(mode==='std'){let m=0;for(const v of L)m+=v;m/=L.length;let s=0;for(const v of L)s+=(v-m)**2;return Math.sqrt(s/L.length);}
 const sums=new Float64Array(2*N),counts=new Float64Array(2*N);
 for(let y=0;y<N;y++)for(let i=0;i<N;i++){sums[i+y]+=L[y*N+i];counts[i+y]++;}
 const prof=[];for(let k=0;k<2*N-1;k++)prof.push(sums[k]/counts[k]);
 // A 5-line average removes the per-line noise, so only the bands are left.
 const sm=prof.map((_,i)=>{let s=0,n=0;for(let j=i-2;j<=i+2;j++)if(j>=0&&j<prof.length){s+=prof[j];n++;}return s/n;});
 const seg=sm.slice(N/8,N*15/8);const lo=Math.min(...seg),hi=Math.max(...seg);
 const mean=sm.reduce((a,b)=>a+b,0)/sm.length;
 return +((hi-lo)/mean*100).toFixed(2);
}

// Opens the default design with every object hidden, on the chosen fabric, and the 3D preview looking straight down. With viewHmm
// set, the view is zoomed until it is that many mm tall; without it, the preview keeps its default zoom.
async function preview(page,fabric,size,viewHmm=null){
 page.on('dialog',d=>d.accept());
 await page.setViewportSize({width:1600,height:1000});
 await page.goto('/');
 await expect(page.locator('#count')).toContainText('Ready to sew');
 await page.locator('button[data-view="design"]').click();
 await page.locator('#secDoc').evaluate(d=>{d.open=true;});
 await page.locator('#fabric').selectOption(fabric);
 await page.waitForTimeout(1500);
 await page.locator('button[data-view="stitches"]').click();
 await page.locator('#seek').evaluate(el=>{el.value='0';el.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.locator('button[data-view="preview"]').click();
 await page.setViewportSize(size);
 await page.addStyleTag({content:'#previewTiles{visibility:hidden!important}'});
 const canvas=page.locator('#preview3d');await expect(canvas).toBeVisible();
 if(viewHmm){
  const box=await canvas.boundingBox();
  await page.mouse.move(box.x+4,box.y+4);await page.mouse.down();await page.mouse.move(box.x+4,box.y+204,{steps:4});await page.mouse.up();
  await page.waitForTimeout(60);
  const d0=Number(await canvas.getAttribute('data-distance'));
  const z=0.6115*d0/viewHmm;
  await page.evaluate((z)=>{const c=document.getElementById('preview3d');const r=c.getBoundingClientRect();
   c.dispatchEvent(new WheelEvent('wheel',{deltaY:-Math.log(z)/.0015,clientX:r.left+r.width/2,clientY:r.top+r.height/2,bubbles:true,cancelable:true}));},z);
  await page.waitForTimeout(120);
 }
 // The frame is read only once it is at rest: the same frame is drawn three times in a row, 150 ms apart.
 let last='',same=0;
 await expect.poll(async()=>{const key=await canvas.evaluate(c=>{const t=document.createElement('canvas');t.width=t.height=32;const x=t.getContext('2d');x.drawImage(c,0,0,32,32);return [...x.getImageData(0,0,32,32).data].join(',');});same=key===last?same+1:0;last=key;return same;},{timeout:15000,intervals:[150]}).toBeGreaterThanOrEqual(3);
 return canvas;
}

const FABRICS=['woven','knit','towel','denim'];
const SIZES=[{width:390,height:844},{width:768,height:1024}];
const BARE_STD_MIN=4;

test.use({deviceScaleFactor:3});
for(const size of SIZES){
 test.describe(`at ${size.width}×${size.height}`,()=>{
  test.use({viewport:size});
  for(const fabric of FABRICS){
   test(`the ${fabric} cloth keeps a bare-patch standard deviation of at least ${BARE_STD_MIN}, ${size.width}×${size.height}`,async({page})=>{
    const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available');
    test.setTimeout(90000);
    const canvas=await preview(page,fabric,size,6);
    const std=await canvas.evaluate(measureCloth,{mode:'std',viewHmm:6});
    console.log('fabric-bare-std',fabric,size.width+'x'+size.height,std.toFixed(2));
    await canvas.screenshot({path:`test-results/cloth-${fabric}-${size.width}x${size.height}.png`});
    expect(std,'bare-patch std').toBeGreaterThanOrEqual(BARE_STD_MIN);
   });
  }
 });
}

// The denim's default-zoom band swing is logged for review rather than asserted: the base's denim shading sets it.
test('denim at its default zoom is measured and saved for review',async({page})=>{
 const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available');
 test.setTimeout(90000);
 const canvas=await preview(page,'denim',{width:390,height:844});
 const swing=await canvas.evaluate(measureCloth,{mode:'swing',viewHmm:0});
 console.log('denim-band-swing-1x',swing);
 await canvas.screenshot({path:'test-results/cloth-denim-1x-390x844.png'});
});


// Reads the canvas's central square at full resolution (not box-filtered, so a 1 px step survives) and returns the measure asked for by mode:
// - 'towel': the normalised chroma (R - B) / (R + G + B) of the darkest 25 % of pixels by luminance (shadow) and of the top 40 % (base), their
//   ratio, and the flat share: every third pixel, 5 x 5 windows of those samples (15 px), the share of windows whose luminance standard
//   deviation is under 0.8 levels.
function measureRender(c,{mode}){
 const side=Math.min(c.width,c.height),sx=(c.width-side)>>1,sy=(c.height-side)>>1;
 const t=document.createElement('canvas');t.width=t.height=side;const x=t.getContext('2d');x.drawImage(c,sx,sy,side,side,0,0,side,side);
 const d=x.getImageData(0,0,side,side).data;const N=side;const L=new Float32Array(N*N);
 for(let i=0;i<N*N;i++)L[i]=.2126*d[i*4]+.7152*d[i*4+1]+.0722*d[i*4+2];
 const pct=(q)=>{const s=Float32Array.from(L).sort();return s[Math.floor(q*(s.length-1))];};
 if(mode==='towel'){
  const lo=pct(.25),hi=pct(.6);let ds=0,dn=0,ls=0,ln=0;
  for(let i=0;i<N*N;i++){
   const s=d[i*4]+d[i*4+1]+d[i*4+2];if(s<=0)continue;
   const ch=(d[i*4]-d[i*4+2])/s;
   if(L[i]<=lo){ds+=ch;dn++;}
   if(L[i]>=hi){ls+=ch;ln++;}
  }
  const M=Math.floor(N/3);const S=new Float32Array(M*M);
  for(let y=0;y<M;y++)for(let i=0;i<M;i++)S[y*M+i]=L[(3*y)*N+3*i];
  let flat=0,tot=0;
  for(let y=0;y+5<=M;y++)for(let i=0;i+5<=M;i++){
   let m=0,q=0;for(let v=0;v<5;v++)for(let u=0;u<5;u++){const z=S[(y+v)*M+i+u];m+=z;q+=z*z;}
   m/=25;const sd=Math.sqrt(Math.max(q/25-m*m,0));if(sd<.8)flat++;tot++;
  }
  return {shadowChroma:+(ds/dn).toFixed(4),baseChroma:+(ls/ln).toFixed(4),ratio:+((ds/dn)/(ls/ln)).toFixed(2),flatPct:+(flat/tot*100).toFixed(2)};
 }
 throw new Error('unknown mode '+mode);
}

// Runs in the page; reads the canvas's central square, box-filtered to 256 x 256, and returns the towel's 10 to 90 % edge width in px
// (median over the strong edges of the shadow holes).
function measureTowelEdge(c){
 const N=256;
 const side=Math.min(c.width,c.height),sx=(c.width-side)/2,sy=(c.height-side)/2;
 const t=document.createElement('canvas');t.width=t.height=N;const x=t.getContext('2d');x.imageSmoothingQuality='high';
 x.drawImage(c,sx,sy,side,side,0,0,N,N);const d=x.getImageData(0,0,N,N).data;
 const L=new Float32Array(N*N);for(let i=0;i<N*N;i++)L[i]=.2126*d[i*4]+.7152*d[i*4+1]+.0722*d[i*4+2];
 const widths=[];
 for(let y=0;y<N;y++){
  const r=(i)=>L[y*N+i];
  for(let i=14;i<N-14;i++){
   const c=r(i+6)-r(i-6);if(Math.abs(c)<40)continue;
   // Keep one candidate per edge: the strongest point within 6 px.
   let strong=true;for(let j=i-6;j<=i+6;j++){if(j<8||j>=N-8)continue;if(Math.abs(r(j+6)-r(j-6))>Math.abs(c))strong=false;}
   if(!strong)continue;
   const sgn=Math.sign(c);const seg=[];for(let j=i-12;j<=i+12;j++)seg.push(r(j));
   const lo=Math.min(...seg),hi=Math.max(...seg);if(hi-lo<40)continue;
   const lvl=(f)=>lo+f*(hi-lo);
   const pick=(f)=>{for(let j=i-12;j<=i+12;j++){if(sgn>0?r(j)>=lvl(f):r(j)<=lvl(1-f))return j;}return null;};
   const a=pick(.1),b=pick(.9);if(a===null||b===null)continue;
   widths.push(Math.abs(b-a));
  }
 }
 widths.sort((a,b)=>a-b);
 return widths.length?{width:widths[Math.floor(widths.length/2)],edges:widths.length}:{width:0,edges:0};
}

for(const size of SIZES){
 test.describe(`knit, towel at ${size.width}×${size.height}`,()=>{
  test.use({viewport:size});
  for(const h of [6,2]){
   test(`the knit render is saved for review at ${h} mm, ${size.width}×${size.height}`,async({page})=>{
    const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available');
    test.setTimeout(120000);
    const canvas=await preview(page,'knit',size,h);
    await canvas.screenshot({path:`test-results/cloth-knit-${h}mm-${size.width}x${size.height}.png`});
   });
  }
  test(`the towel's shadow is tinted and not a flat grey band, ${size.width}×${size.height}`,async({page})=>{
   const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available');
   test.setTimeout(120000);
   const canvas=await preview(page,'towel',size,6);
   const tone=await canvas.evaluate(measureRender,{mode:'towel'});
   const edge=await canvas.evaluate(measureTowelEdge);
   console.log('towel-tone',size.width+'x'+size.height,JSON.stringify(tone));
   console.log('towel-edge-width',size.width+'x'+size.height,JSON.stringify(edge));
   await canvas.screenshot({path:`test-results/cloth-towel-${size.width}x${size.height}.png`});
   expect(tone.ratio,'towel shadow tone ratio').toBeGreaterThanOrEqual(1.25);
   expect(tone.flatPct,'towel flat share, %').toBeLessThanOrEqual(0.8);
   expect(edge.width,'towel edge 10-90 % width, px').toBeGreaterThanOrEqual(3);
  });
 });
}
