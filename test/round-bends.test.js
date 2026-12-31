import {test} from 'node:test';
import assert from 'node:assert/strict';
import {roundBends,BEND_RADIUS_MM,THREAD_MM} from '../src/threadPieces.js';

// A segment in the form roundBends takes: sewing order, one thread colour, real ends at both ends.
const seg=(x0,y0,x1,y1,o,extra={})=>({x0,y0,x1,y1,o,key:'1,2,3',satin:false,under:false,cs:1,ce:1,group:-1,r:1,g:2,b:3,...extra});
const turnDeg=(a,b)=>{const la=Math.hypot(a[0],a[1]),lb=Math.hypot(b[0],b[1]);return Math.acos(Math.max(-1,Math.min(1,(a[0]*b[0]+a[1]*b[1])/(la*lb))))*180/Math.PI;};

test('a right-angle bend becomes a curve of the bend radius, in chords no more than 8 degrees apart', () => {
 const out=roundBends([seg(0,0,4,0,0),seg(4,0,4,4,1)]);
 assert.ok(out.length>2,'the corner is replaced by chords');
 // Each chord joins the one before it, so the path is continuous.
 for(let k=1;k<out.length;k++)assert.ok(Math.abs(out[k].x0-out[k-1].x1)<1e-9&&Math.abs(out[k].y0-out[k-1].y1)<1e-9,`chord ${k} starts where chord ${k-1} ends`);
 // Every turn between neighbouring chords is at most 8 degrees.
 for(let k=1;k<out.length;k++){const a=[out[k-1].x1-out[k-1].x0,out[k-1].y1-out[k-1].y0],b=[out[k].x1-out[k].x0,out[k].y1-out[k].y0];assert.ok(turnDeg(a,b)<=8.0001,`turn ${k} is ${turnDeg(a,b)}`);}
 // The joints inside the bend are not stitch ends, so they do not dip into the cloth.
 for(let k=0;k+1<out.length;k++)assert.ok(out[k].ce===0&&out[k+1].cs===0,`joint ${k} is not a real end`);
 // The first and last segments keep their real ends.
 assert.equal(out[0].cs,1);assert.equal(out[out.length-1].ce,1);
 // The arc is centred BEND_RADIUS_MM from its tangent points, so the chords' vertices lie on one circle of that radius.
 const tangentPts=[out[0].x1,out[0].y1];
 assert.ok(Math.abs(tangentPts[0]-(4-BEND_RADIUS_MM))<1e-9&&Math.abs(tangentPts[1])<1e-9,'the first tangent point sits one radius before the corner');
 const centre=[4-BEND_RADIUS_MM,BEND_RADIUS_MM];
 for(let k=0;k<out.length-1;k++){const d=Math.hypot(out[k].x1-centre[0],out[k].y1-centre[1]);assert.ok(Math.abs(d-BEND_RADIUS_MM)<1e-6,`vertex ${k} is ${d} from the centre`);}
});

test('straight stitches and satin segments are left as they were', () => {
 const straight=roundBends([seg(0,0,4,0,0),seg(4,0,8,0,1)]);
 assert.equal(straight.length,2);assert.equal(straight[0].x1,4);assert.equal(straight[0].ce,1);
 const satin=roundBends([seg(0,0,4,0,0,{satin:true}),seg(4,0,4,4,1,{satin:true})]);
 assert.equal(satin.length,2);assert.equal(satin[0].x1,4);
});

test('a reversal too tight for a thread width is left as a corner', () => {
 const out=roundBends([seg(0,0,4,0,0),seg(4,0,0.1,0.05,1)]);
 assert.equal(out.length,2);
});

test('a bend between two threads of different colour is not joined', () => {
 const out=roundBends([seg(0,0,4,0,0),seg(4,0,4,4,1,{key:'9,9,9'})]);
 assert.equal(out.length,2);
});

test('a bend on a short leg takes no more than its share of that leg', () => {
 // The first leg is 1.2 mm, so its tangent point is at most 0.45 of it (0.54 mm) back from the corner.
 const out=roundBends([seg(0,0,1.2,0,0),seg(1.2,0,1.2,4,1)]);
 assert.ok(out.length>2,'the short-leg corner is rounded');
 assert.ok(Math.abs(out[0].x1-(1.2-0.45*1.2))<1e-9,`the first leg ends at its tangent point (${out[0].x1})`);
 const chords=out.filter(s=>s.cs===0&&s.ce===0);assert.ok(chords.length>0&&chords.every(s=>Math.hypot(s.x1-s.x0,s.y1-s.y0)<=0.54*Math.PI/2),'every chord is shorter than the arc');
 assert.ok(THREAD_MM>0);
});

test('the twist distance runs on through a bend, from the start of its run', () => {
 const out=roundBends([seg(0,0,4,0,0),seg(4,0,4,4,1),seg(4,4,9,4,2)]);
 // The first chord of the run starts at zero, and every chord after it starts where the one before it ends along the thread.
 assert.equal(out[0].gbase,0);
 for(let k=1;k<out.length;k++){
  const prev=out[k-1],len=Math.hypot(prev.x1-prev.x0,prev.y1-prev.y0);
  assert.ok(Math.abs(out[k].gbase-(out[k-1].gbase+len))<1e-9,`piece ${k} carries on from piece ${k-1}`);
 }
});

test('a straight stitch with no bend at either end starts its twist at zero', () => {
 const out=roundBends([seg(0,0,4,0,0),seg(4,0,8,0,1)]);
 assert.equal(out[0].gbase,0);assert.equal(out[1].gbase,0);
});

test('a bend whose centre radius is under one thread width stays a corner, and a wider one is an arc', () => {
 // On 0.9 mm legs a right angle's centre radius is 0.45 * 0.9 = 0.405 mm, under one thread width: no arc, each side keeps its end.
 const tight=roundBends([seg(0,0,0.9,0,0),seg(0.9,0,0.9,0.9,1)]);
 assert.equal(tight.length,2,'the tight corner is not drawn as an arc');
 assert.equal(tight[0].x1,0.9);assert.equal(tight[0].ce,1);assert.equal(tight[1].cs,1);
 // On 2.4 mm legs the same corner's centre radius is the full bend radius, so it is drawn as an arc.
 const wide=roundBends([seg(0,0,2.4,0,0),seg(2.4,0,2.4,2.4,1)]);
 assert.ok(wide.length>2,'the wide corner is rounded');
});

// The centre radius of a bend drawn as an arc: the tangent distance from its corner over tan(half the turn).
const centreRadius=(out,corner,phi)=>Math.hypot(out[0].x1-corner[0],out[0].y1-corner[1])/Math.tan(phi/2);
const isArc=out=>out.length>2;

test('a right-angle bend is an arc from 1.2 mm legs up, and a corner from 1.0 mm legs down', () => {
 for(const leg of [2.4,1.2]){
  const out=roundBends([seg(0,0,leg,0,0),seg(leg,0,leg,leg,1)]);
  assert.ok(isArc(out),`the ${leg} mm corner is drawn as an arc`);
  assert.ok(centreRadius(out,[leg,0],Math.PI/2)>=THREAD_MM-1e-9,`the ${leg} mm arc's centre radius is at least one thread width`);
 }
 for(const leg of [1.0,0.8,0.4]){
  const out=roundBends([seg(0,0,leg,0,0),seg(leg,0,leg,leg,1)]);
  assert.equal(out.length,2,`the ${leg} mm corner stays a corner`);
  assert.equal(out[0].ce,1,`the ${leg} mm corner keeps its stitch end on the first side`);
  assert.equal(out[1].cs,1,`the ${leg} mm corner keeps its stitch end on the second side`);
 }
});

test('a slanted tight corner stays a corner, and no drawn arc has a centre radius under one thread width', () => {
 // A 120-degree turn on 0.4 mm legs, and a sweep of turns on several leg lengths.
 const tight=roundBends([seg(0,0,0.4,0,0),seg(0.4,0,0.4+0.4*Math.cos(Math.PI*2/3),0.4*Math.sin(Math.PI*2/3),1)]);
 assert.equal(tight.length,2,'the slanted 0.4 mm corner stays a corner');
 assert.equal(tight[0].ce,1);
 for(const leg of [0.4,0.8,1.0,1.2,2.4,3.0])for(const deg of [20,45,60,90,120,150]){
  const phi=deg*Math.PI/180;
  const out=roundBends([seg(0,0,leg,0,0),seg(leg,0,leg+leg*Math.cos(phi),leg*Math.sin(phi),1)]);
  if(isArc(out))assert.ok(centreRadius(out,[leg,0],phi)>=THREAD_MM-1e-9,`a ${deg} degree bend on ${leg} mm legs has a centre radius of at least one thread width`);
 }
});

test('a fill U-turn is an arc when its row spacing is 1.2 mm or more, and a corner pair when tighter', () => {
 // A U-turn is two right angles joined by a connector as long as the row spacing. Its arcs' centre radius is limited by
 // the connector, so the spacing sets whether the turn is drawn as a curve.
 for(const s of [2.4,1.2]){
  const out=roundBends([seg(0,0,4,0,0),seg(4,0,4,s,1),seg(4,s,0,s,2)]);
  assert.ok(isArc(out),`the ${s} mm U-turn is drawn as arcs`);
  const radii=out.filter(p=>p.arc).map(p=>p.circle.r);
  assert.ok(radii.length>0&&radii.every(r=>r>=THREAD_MM-1e-9),`the ${s} mm U-turn's arcs have a centre radius of at least one thread width`);
 }
 for(const s of [1.0,0.8,0.4]){
  const out=roundBends([seg(0,0,4,0,0),seg(4,0,4,s,1),seg(4,s,0,s,2)]);
  assert.equal(out.length,3,`the ${s} mm U-turn stays two corners`);
  assert.equal(out[0].ce,1);assert.equal(out[1].cs,1);assert.equal(out[1].ce,1);assert.equal(out[2].cs,1);
 }
});
