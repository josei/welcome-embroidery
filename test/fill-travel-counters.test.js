// Fill travel inside letters: no sewn segment crosses an unfilled counter, hole or gap, at any row spacing.
import test from 'node:test';
import assert from 'node:assert/strict';
import {compile,initialDocument,textPrimitives} from '../src/engine.js';
import {loadBundledFonts} from '../server-fonts.js';
import {closedRing} from '../src/geom.js';

const FONT_ROOT=new URL('..',import.meta.url).pathname;
loadBundledFonts(FONT_ROOT);

// One thread width: a needle point this close to the outline is on the edge of the fill, not across it.
const THREAD_WIDTH=0.4;
// Sampling step along each sewn segment, in mm.
const STEP=0.05;

/** @param {number[][][]} rings @param {number[]} p */
function insideRings(rings,p){
  let inside=false;
  for(const ring of rings)for(let i=0,j=ring.length-2;i<ring.length-1;j=i++){
    const [xi,yi]=ring[i],[xj,yj]=ring[j];
    if((yi>p[1])!==(yj>p[1])&&p[0]<(xj-xi)*(p[1]-yi)/(yj-yi)+xi)inside=!inside;
  }
  return inside;
}

/** @param {number[][][]} rings @param {number[]} p */
function outlineDistance(rings,p){
  let best=Infinity;
  for(const ring of rings)for(let i=0;i<ring.length-1;i++){
    const [ax,ay]=ring[i],[bx,by]=ring[i+1],dx=bx-ax,dy=by-ay,l2=dx*dx+dy*dy;
    const t=l2?Math.max(0,Math.min(1,((p[0]-ax)*dx+(p[1]-ay)*dy)/l2)):0;
    best=Math.min(best,Math.hypot(p[0]-ax-dx*t,p[1]-ay-dy*t));
  }
  return best;
}

/**
 * The sewn stitches of a design, and the points along each sewn segment that lie outside the shape and more than one thread width from its outline.
 * @param {any[]} stitches the compiled stitch list
 * @param {number[][][]} rings the closed outlines of the shape, outers and counters alike
 */
function strayPoints(stitches,rings){
  const closed=rings.map(r=>closedRing(r)).filter(r=>r.length>=4);
  const bad=[];
  for(let i=1;i<stitches.length;i++){
    const a=stitches[i-1],b=stitches[i];
    if(b.cmd!=='stitch'||a.cmd!=='stitch')continue;
    const n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/STEP));
    for(let k=1;k<n;k++){
      const p=[a.x+(b.x-a.x)*k/n,a.y+(b.y-a.y)*k/n];
      if(!insideRings(closed,p)&&outlineDistance(closed,p)>THREAD_WIDTH)bad.push(p);
    }
  }
  return bad;
}

/**
 * Compiles one lettering object on its own at the given row spacing and returns its stray points.
 * @param {string} font
 * @param {string} text
 * @param {number} spacing
 * @param {Record<string, unknown>} [extra]
 */
function letteringStrays(font,text,spacing,extra={}){
  const doc=initialDocument();
  const obj={id:'t',name:'Lettering',kind:'text',text,x:0,y:0,w:30,h:11,thread:'#527461',stitch:'fill',fillMethod:'rows',font,...extra};
  doc.objects=[obj];
  doc.settings.spacing=spacing;
  const plan=compile(doc);
  const rings=(textPrimitives(/** @type {any} */(obj))||[]).filter(p=>p.rings).flatMap(p=>/** @type {number[][][]} */(p.rings));
  return strayPoints(plan.stitches,rings);
}

const SPACINGS=[0.25,0.3,0.4,0.5];

test('the sample lettering keeps its row spacing at 0.4 mm and sews no travel across its e counters',()=>{
  const doc=initialDocument();
  const letters=doc.objects.find(o=>o.id==='letters');
  assert.ok(letters,'the sample design has its lettering');
  assert.equal(doc.settings.spacing,0.4,'the sample design is sewn at 0.4 mm row spacing');
  for(const spacing of SPACINGS){
    const bad=letteringStrays(letters.font,letters.text,spacing,{w:letters.w,h:letters.h});
    assert.deepEqual(bad.slice(0,3),[],`"${letters.text}" at ${spacing} mm sews a line across an unfilled area`);
  }
});

for(const font of ['ttf/greatvibes','ttf/lato'])
  for(const text of ['a','o','g','d','b','p','q','e'])
    test(`${font} "${text}": no sewn segment crosses its counter at any row spacing`,()=>{
      for(const spacing of SPACINGS){
        const bad=letteringStrays(font,text,spacing);
        assert.deepEqual(bad.slice(0,3),[],`"${text}" in ${font} at ${spacing} mm sews across an unfilled area`);
      }
    });
