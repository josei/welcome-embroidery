// DST writes a trim before a jump that crosses unsewn area, so the thread is not left floating across a counter or gap.
import test from 'node:test';
import assert from 'node:assert/strict';
import {applyOperations,compile,encode,initialDocument} from '../src/engine.js';
import {encodePes} from '../src/encoders/pes.js';
import {encodeDst} from '../src/encoders/dst.js';
import {decodeEmbroidery} from '../src/readers.js';
import {loadBundledFonts} from '../server-fonts.js';
import {decodeRecords} from './dst-records.js';

loadBundledFonts(new URL('..',import.meta.url).pathname);

/** A hand-made plan: a run, a 1.75 mm jump across the unsewn gap between two runs, then another run. */
function gapPlan(){
  const t='#527461',stitches=[
    {x:0,y:0,cmd:'jump',thread:t},{x:0,y:0,cmd:'stitch',thread:t},{x:5,y:0,cmd:'stitch',thread:t},
    {x:6.75,y:0,cmd:'jump',thread:t},{x:6.75,y:0,cmd:'stitch',thread:t},{x:10,y:0,cmd:'stitch',thread:t},{x:10,y:0,cmd:'end',thread:t}];
  return {errors:[],stitches,count:stitches.length,bounds:[0,0,10,0],planned:false};
}

test('a DST jump across an unsewn gap is preceded by a trim, and the PES writer still has its jump segment there',()=>{
  const plan=gapPlan();
  const records=decodeRecords(encodeDst(plan,'Gap'));
  // The gap jump: the last needle of the first run, then a trim, then the jump that lands on the second run.
  const trimAt=records.findIndex(r=>r.kind==='trim');
  assert.ok(trimAt>=0,'a trim is written');
  assert.equal(records.filter(r=>r.kind==='trim').length,1,'one trim, for the one gap');
  assert.equal(records[trimAt+1].kind,'jump','the trim is immediately followed by a jump');
  assert.equal(records[trimAt-1].kind,'stitch','the trim follows the last needle before the gap');
  // PES keeps its own jump segment (flag 1) for the same move, unchanged by this writer.
  const pes=decodeEmbroidery(encodePes(plan,'Gap'),'pes');
  assert.ok(pes.stitches.some(s=>s.cmd==='jump'),'the PES export has its jump');
});

test('a DST design with no jump across unsewn area is written without trims', ()=>{
  const d={schema:'welcome/1',name:'Solid',revision:0,hoop:110,settings:{spacing:.4,angle:0,underlay:false,compensation:0,trims:false},objects:[]};
  applyOperations(d,[{op:'add_path',id:'a',x:0,y:0,points:[[0,0],[10,0],[10,5]],thread:'#527461'}]);
  const plan=compile(d),records=decodeRecords(encode(plan,'dst','#527461',110,d));
  assert.equal(records.filter(r=>r.kind==='trim').length,0,'no trims are added');
});

test('the sample lettering at 0.4 mm: a trim sits before each jump that crosses unsewn area, and no other trims are added',()=>{
  const doc=initialDocument(),plan=compile(doc);
  assert.equal(doc.settings.spacing,0.4,'the sample is sewn at 0.4 mm');
  const records=decodeRecords(encode(plan,'dst',undefined,doc.hoop,doc));
  const trims=records.filter(r=>r.kind==='trim').length;
  assert.ok(trims>0,'the sample has jumps across its counters, so it has trims');
  assert.equal(plan.stitches.filter(s=>s.cmd==='trim').length,0,'the plan has no trims, so every trim here is written by the DST export');
  records.forEach((r,i)=>{if(r.kind==='trim')assert.equal(records[i+1]?.kind,'jump','every trim is followed by a jump');});
  // Walk the stream: a jump after a trim must cross unsewn area, and a jump without one must not.
  const sewnNeedles=[];let x=0,y=0;
  for(const r of records){if(r.kind==='stitch'){const x1=x+r.dx,y1=y+r.dy,n=Math.max(Math.abs(r.dx),Math.abs(r.dy),1);
    for(let k=0;k<=n;k++)sewnNeedles.push([Math.round(x+r.dx*k/n),Math.round(y+r.dy*k/n)]);x=x1;y=y1;}else if(r.kind==='jump'){x+=r.dx;y+=r.dy;}}
  const sewn=new Set(sewnNeedles.map(([a,b])=>`${a},${b}`));
  const unsewnAt=(px,py)=>{for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++)if(dx*dx+dy*dy<=6.25&&sewn.has(`${px+dx},${py+dy}`))return false;return true;};
  const crosses=(x0,y0,x1,y1)=>{const n=Math.max(Math.abs(x1-x0),Math.abs(y1-y0));for(let k=1;k<n;k++)if(unsewnAt(Math.round(x0+(x1-x0)*k/n),Math.round(y0+(y1-y0)*k/n)))return true;return false;};
  // A jump run (consecutive jump records, split for length) is one move: it is checked from its first needle to its last.
  x=0;y=0;let mismatches=0,sewnYet=false;
  for(let i=0;i<records.length;i++){const r=records[i];
    if(r.kind==='stitch'){x+=r.dx;y+=r.dy;sewnYet=true;continue;}
    if(r.kind!=='jump'){continue;}
    const trimmed=records[i-1]?.kind==='trim';
    const x0=x,y0=y;let j=i;
    while(j<records.length&&records[j].kind==='jump'){x+=records[j].dx;y+=records[j].dy;j++;}
    // Nothing is sewn before the first stitch, so the move from the origin is never trimmed.
    if(sewnYet&&crosses(x0,y0,x,y)!==trimmed)mismatches++;
    i=j-1;
  }
  assert.equal(mismatches,0,'trims sit exactly before the jumps that cross unsewn area');
});
