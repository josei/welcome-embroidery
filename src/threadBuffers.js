// @ts-check
// The thread preview's buffers, built without WebGL so node can measure them. Stitches become pieces (planThreadPieces); the
// pieces become the vertex, index, per-piece and arc texture arrays the preview uploads (packThreadBuffers, packPieceTexture,
// packArcTexture). Nothing here touches a GL context: the same arrays are what the preview sends to the GPU.
import {splitSegment, ribbonWidths, satinSpacings, satinFlatScale, stackRises, roundBends, bendRises, THREAD_MM, SHOULDER_MM, needleDip, shoulderHeight} from './threadPieces.js';

// Shoulder stations between a satin tube's real end and the shoulder's top. The 3D tube is drawn as straight segments
// between stations, so these stations follow the quarter-round: with SHOULDER_STATIONS of them the shoulder is three
// segments, each 30 degrees of the round, and their chords sit within about 3.5% of a tube's radius from the curve.
export const SHOULDER_STATIONS = 2;

/**
 * Distance from a satin stitch's real end to shoulder station `j`, in millimetres. Station 0 is the real end, and station
 * SHOULDER_STATIONS + 1 is the shoulder's top. The stations are at equal angles round the quarter-round, so the straight
 * segments between them sag evenly. A piece shorter than two shoulders caps them at `sideMm`, the shoulder's length on
 * that piece (the shorter of SHOULDER_MM and half the piece). The 3D preview's shader places its stations with this formula.
 * @param {number} j
 * @param {number} sideMm
 */
export function shoulderStationMm(j, sideMm) {
  const angle = (Math.PI * j) / (2 * (SHOULDER_STATIONS + 1));
  return Math.min(SHOULDER_MM * (1 - Math.cos(angle)), sideMm);
}

/**
 * How far a satin stitch's real end sinks at `distMm` from it: the sink's depth, falling away with the round cap's height
 * (see shoulderHeight), so the tip closes at the cloth's level. The 3D preview's shader mirrors this product.
 * @param {number} distMm
 */
export function satinEndSink(distMm) {
  return needleDip(distMm) * shoulderHeight(distMm);
}

// Pieces per row of the per-piece textures. Every texture row is this wide, so it stays inside the smallest size WebGL2 guarantees.
export const PIECE_COLS=512;
export const hex=(/** @type {any} */ c)=>{const m=/^#?([0-9a-f]{6})$/i.exec(c||'');
const v=m?parseInt(m[1],16):0x527461;
return [(v>>16&255)/255,(v>>8&255)/255,(v&255)/255];
};

// Each piece has its own run of corners, starting at its offset in the piece order: a tube takes TUBE_CORNERS, a ribbon two per
// station it uses. The draw takes the first n pieces in sewing order: the index count of those pieces is read from a table
// (see trianglesFor). Each piece's indices are only its own triangles.
// A ribbon piece uses a strip across its stations, one row each side (x: station, y: -1/1 across it). A straight piece has six
// stations and the rest repeat the last; a bend has one station per ARC_STATION_RAD of its circle, up to RIBBON_STATIONS (a half turn at that spacing, plus its two pushes).
// A satin stitch is a round tube: a grid of stations along it, with eight corners round each (x: station, y: cos of the angle).
// The tube's stations are the push past its start, its real start, the start shoulder (SHOULDER_STATIONS interior, then its top),
// the far shoulder mirrored, its real end, and the push past its end. A straight ribbon uses six of them (see STRAIGHT_STATIONS).
const STRAIGHT_STATIONS=6,TUBE_STATIONS=2*SHOULDER_STATIONS+6,RING=8,RIBBON_STATIONS=192,RIBBON_CORNERS=RIBBON_STATIONS*2;
// A bend's centre line is sampled on its circle every this many radians: 1 degree, so the twist and highlight lines run through each station without a corner at the zoom limit.
const ARC_STATION_RAD=1*Math.PI/180;
const TUBE_CORNERS=TUBE_STATIONS*RING;
// A ribbon is a strip of triangles, one fewer than its corners. A tube's grid is TUBE_STATIONS-3 bands of eight quads, two triangles each; a real end's fan is one triangle a ring.
const RIBBON_INDICES=(RIBBON_CORNERS-2)*3,TUBE_INDICES=(TUBE_STATIONS-3)*RING*6;
const STRIP_CORNERS=(()=>{const a=new Float32Array(RIBBON_CORNERS*2);for(let i=0;i<RIBBON_STATIONS;i++){a.set([i,-1,i,1],i*4);}return a;})();
// A straight ribbon's six stations, in the tube's numbering: the start push, the real start, the start shoulder's top, the far
// shoulder's top, the real end, and the far push. Their distances along the thread are the ones the shader gives them.
const STRAIGHT_RIBBON_STATIONS=[0,1,SHOULDER_STATIONS+2,SHOULDER_STATIONS+3,TUBE_STATIONS-2,TUBE_STATIONS-1];
const STRAIGHT_STRIP=new Float32Array(STRAIGHT_RIBBON_STATIONS.flatMap((s)=>[s,-1,s,1]));
// The texture rows a set of pieces takes, with `perPiece` texels to each piece (see PIECE_COLS in the vertex shader).
export function textureRows(/** @type {number} */ n,/** @type {number} */ perPiece){return Math.max(1,Math.ceil(n/PIECE_COLS))*perPiece;}
// Every piece's corners as the corner attribute (station, across) and the ring attribute (cos, sin, tube flag) read them.
// A tube's corner k is station k/RING at angle k%RING of a full turn; a ribbon's corners are the strip, and its other corners stay zero.
// start[p] is piece p's first corner, and start[n] the total (see packThreadBuffers).
function cornersFor(/** @type {number} */ n,/** @type {Uint8Array} */ tubes,/** @type {Uint8Array} */ stations,/** @type {Uint8Array} */ bends,/** @type {Uint32Array} */ start){
 const corners=new Float32Array(start[n]*2),ring=new Float32Array(start[n]*3);
 for(let p=0;p<n;p++){const base=start[p];
  if(tubes[p]){for(let k=0;k<TUBE_CORNERS;k++){const c=Math.cos(2*Math.PI*(k%RING)/RING),s=Math.sin(2*Math.PI*(k%RING)/RING),o=base+k;
   corners[2*o]=Math.floor(k/RING);corners[2*o+1]=c;ring[3*o]=c;ring[3*o+1]=s;ring[3*o+2]=1;}}
  else corners.set((bends[p]?STRIP_CORNERS:STRAIGHT_STRIP).subarray(0,4*stations[p]),base*2);
 }
 return {corners,ring};
}
// The triangles of each piece. A tube is a grid over its middle stations: each station pair and each pair of rings makes two
// triangles. The two outer pairs are left out, and a radius-0 station is one point, so a fan there keeps one triangle a ring.
// A ribbon's strip is a triangle per corner pair, triangle i taking corners i, i+1, i+2 with the first two swapped on odd i.
// Returns the indices and, for each count of leading pieces, how many indices they take: end[k] is the index count of pieces 0..k-1.
// A ribbon's strip runs across its own stations only (stations[p] of them), so the corners past them are never drawn.
function trianglesFor(/** @type {number} */ n,/** @type {Uint8Array} */ tubes,/** @type {ArrayLike<number>} */ caps,/** @type {Uint8Array} */ stations,/** @type {Uint32Array} */ start){
 const out=new Uint32Array(n*Math.max(TUBE_INDICES,RIBBON_INDICES)),end=new Uint32Array(n+1);let o=0;
 for(let p=0;p<n;p++){const base=start[p];
  if(tubes[p]){
   // A station with radius 0 at a real end is one point, so all its rings share its first corner. A joint between two pieces
   // has the full radius there, so its ring stays whole.
   const c0=caps[2*p]>.5,c1=caps[2*p+1]>.5;const at=(/** @type {number} */ st,/** @type {number} */ r)=>base+st*RING+(((st===1&&c0)||(st===TUBE_STATIONS-2&&c1))?0:r);
   for(let i=1;i<TUBE_STATIONS-2;i++)for(let r=0;r<RING;r++){
    const a=at(i,r),b=at(i+1,r),c=at(i+1,(r+1)%RING),d=at(i,(r+1)%RING);
    // A triangle with two equal corners has no area, so it is left out.
    if(a!==b&&b!==c&&a!==c){out[o++]=a;out[o++]=b;out[o++]=c;}
    if(a!==c&&c!==d&&a!==d){out[o++]=a;out[o++]=c;out[o++]=d;}
   }
  }else{
   for(let i=0;i<2*stations[p]-2;i++){const a=base+i,b=a+1,c=a+2;
    if(i%2===0){out[o++]=a;out[o++]=b;}else{out[o++]=b;out[o++]=a;}out[o++]=c;}
  }
  end[p+1]=o;
 }
 return {indices:out.slice(0,o),end};
}

/**
 * Splits a plan's stitches into the thread pieces the preview draws: the stacking rise of each thread, the bends rounded into
 * tubes of centre line vertices, and the per-piece values the shader reads. Everything the scene and its tests need comes back
 * here, so the preview only stores it.
 * @param {any} plan a compiled plan: `colors`, `stitches` and `objects`
 */
export function planThreadPieces(plan) {
  const n=plan.stitches.length;
  const segStitch=/** @type {number[]} */([]);const segs=/** @type {number[]} */ ([]),satinFlags=/** @type {boolean[]} */ ([]),segGroup=/** @type {number[]} */([]),segUnder=/** @type {boolean[]} */([]),segCs=/** @type {number[]} */([]),segCe=/** @type {number[]} */([]),segReach=/** @type {number[]} */([]),segGbase=/** @type {number[]} */([]),segArc=/** @type {number[]} */([]);
  const segCirc=/** @type {any[]} */ ([]);let runId=-1,lastSat=-2,pieces=/** @type {number[]} */ ([]),caps=/** @type {number[]} */ ([]);let last=null,color=plan.colors?.[0]||'#527461';
  const segEnd=/** @type {number[]} */(new Array(n));
  // Segments are collected first, their bends rounded, and split after, because a satin segment's width depends on the stitches beside it.
  const collected=/** @type {any[]} */([]);
  for(let i=0;i<n;i++){const s=plan.stitches[i];
  if(s.cmd==='color'){color=s.thread||color;last=[s.x,s.y];continue;}if(s.cmd==='jump'){last=[s.x,s.y];continue;}if(s.cmd==='trim'||s.cmd==='end'){last=
  null;continue;}if(s.cmd!=='stitch')continue;
  if(last&&(last[0]!==s.x||last[1]!==s.y)){const [r,g,b]=hex(s.thread||color);
    // Consecutive satin stitches are one satin run: its legs do not stack on each other.
    let group=-1;if(s.satin===true){if(lastSat!==i-1)runId++;lastSat=i;group=runId;}
    collected.push({x0:last[0],y0:last[1],x1:s.x,y1:s.y,r,g,b,o:i,key:`${r},${g},${b}`,satin:s.satin===true,under:s.underlay===true||s.travel===true,cs:1,ce:1,group});}last=[s.x,s.y];}
  // Each segment's bends are rounded (see roundBends), then it is written out flat with the plan stitch it belongs to.
  for(const it of roundBends(collected)){segStitch.push(it.o);segs.push(it.x0,it.y0,it.x1,it.y1,it.r,it.g,it.b,it.o/Math.max(1,n));satinFlags.push(it.satin);segGroup.push(it.group);segUnder.push(it.under);segCs.push(it.cs);segCe.push(it.ce);segReach.push(it.reach);segGbase.push(it.gbase);segArc.push(it.arc);segCirc.push(it.circle||null);}
  // A plan stitch's segments start where the segments before it end.
  {let k=0;for(let i=0;i<n;i++){while(k<segStitch.length&&segStitch[k]<i)k++;segEnd[i]=k;}}
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for(const c of collected){x0=Math.min(x0,c.x0,c.x1);y0=Math.min(y0,c.y0,c.y1);x1=Math.max(x1,c.x0,c.x1);y1=Math.max(y1,c.y0,c.y1);}
  const bounds=x0<Infinity?{x0,x1,y0,y1}:null;
  // Split every segment now that its ribbon width is known, then map each stitch's first segment to its first piece.
  const widths=ribbonWidths(segs.filter((_,k)=>k%8<4),satinFlags),flats=satinSpacings(segs.filter((_,k)=>k%8<4),satinFlags).map(satinFlatScale),pieceFlats=/** @type {number[]} */ ([]),pieceStart=[0],pieceTubes=/** @type {number[]} */ ([]),pieceWidths=/** @type {number[]} */ ([]),pieceGrooves=/** @type {number[]} */ ([]),pieceUnders=/** @type {number[]} */ ([]),pieceRests=/** @type {number[]} */ ([]),pieceReaches=/** @type {number[]} */ ([]),pieceArc=/** @type {number[]} */ ([]),arcVerts=/** @type {number[]} */ ([]);
  // Each thread stacks on the earlier threads it overlaps (see stackRises). The rise is written where the sequence was, and the shader reads it as the piece's height.
  const {rise:rises,top:tops,rest:rests}=stackRises(segs.filter((_,k)=>k%8<4),widths,satinFlags,segGroup,segUnder);for(let k=0;k<rises.length;k++)segs[k*8+7]=rises[k];
  const riseTopMm=tops.reduce((m,t)=>Math.max(m,t),0);
  const nseg=segs.length/8;
  for(let k=0;k<nseg;){
    const first=pieces.length/8;
    // The chords of one rounded bend are one piece, so a bend is one tube: its run of chords is found first.
    let m=k;if(segArc[k]>0)while(m+1<nseg&&segArc[m+1]===segArc[k])m++;
    if(segArc[k]>0){
      let rest0=0,rest1=0,reach=0;for(let j=k;j<=m;j++){rest0=Math.max(rest0,rests[2*j]);rest1=Math.max(rest1,rests[2*j+1]);reach=Math.max(reach,segReach[j]);}
      // Each half of the ribbon keeps its own leg's rise at the bend's ends, so the join is level across the ribbon. The
      // chord rises set the height between them (see bendRises), and both halves share those in the middle.
      const chordRises=[];for(let j=k;j<=m;j++)chordRises.push(rises[j]);
      // The centre line's vertices, from the first chord's start to the last one's end.
      // The centre line lies exactly on the bend's circle, from its start to its end, every ARC_STATION_RAD.
      const circ=segCirc[k];
      const P=/** @type {number[][]} */([]);
      if(circ){const S=Math.max(1,Math.ceil(circ.phi/ARC_STATION_RAD));for(let i=0;i<=S;i++){const ang=circ.a0+circ.sgn*circ.phi*i/S;P.push([circ.ox+circ.r*Math.cos(ang),circ.oy+circ.r*Math.sin(ang)]);}}
      else{P.push([segs[8*k],segs[8*k+1]]);for(let j=k;j<=m;j++)P.push([segs[8*j+2],segs[8*j+3]]);}
      const cnt=P.length,heading=(/** @type {number} */ j)=>Math.atan2(segs[8*j+3]-segs[8*j+1],segs[8*j+2]-segs[8*j]);
      // The legs either side leave the bend along their own direction, so the bend's ends point the same way.
      const legIn=heading(k-1),legOut=heading(m+1);
      // Vertices: a push past the start along the leg, the centre line (with its arc length and tangent), then a push past the end.
      const fr=[0];for(let i=0;i<cnt;i++)fr.push(cnt>1?i/(cnt-1):0);fr.push(1);
      let arcLen=0;for(let i=1;i<cnt;i++)arcLen+=Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]);
      const [riseNear,riseFar]=bendRises(rests,chordRises,k-1,m+1,fr,arcLen);
      const V=[[P[0][0]-reach*Math.cos(legIn),P[0][1]-reach*Math.sin(legIn),-reach,legIn,0]];
      let g=0;
      for(let i=0;i<cnt;i++){
        if(i>0)g+=Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]);
        // The tangent is the circle's own, so the direction turns smoothly from one station to the next.
        const th=circ?Math.atan2(circ.sgn*Math.cos(circ.a0+circ.sgn*circ.phi*i/(cnt-1)),-circ.sgn*Math.sin(circ.a0+circ.sgn*circ.phi*i/(cnt-1))):i===0?legIn:i===cnt-1?legOut:Math.atan2(P[i+1][1]-P[i-1][1],P[i+1][0]-P[i-1][0]);
        V.push([P[i][0],P[i][1],g,th,i+1]);
      }
      V.push([P[cnt-1][0]+reach*Math.cos(legOut),P[cnt-1][1]+reach*Math.sin(legOut),g+reach,legOut,cnt+1]);
      pieces.push(P[0][0],P[0][1],P[cnt-1][0],P[cnt-1][1],segs[8*k+4],segs[8*k+5],segs[8*k+6],segs[8*k+7]);
      caps.push(0,0);pieceWidths.push(widths[k]);pieceFlats.push(1);pieceGrooves.push(segGbase[k]);pieceTubes.push(0);pieceUnders.push(segUnder[k]?1:0);
      pieceRests.push(rest0,rest1);pieceReaches.push(reach);pieceArc.push(arcVerts.length/4,V.length,g);
      // Each vertex takes two texels: its point, arc length and tangent, then its rise on the near and far halves.
      for(const v of V)arcVerts.push(v[0],v[1],v[2],v[3],riseNear[v[4]],riseFar[v[4]],0,0);
      for(let j=k;j<=m;j++)pieceStart.push(pieces.length/8);
      k=m+1;continue;
    }
    const o=k*8;splitSegment(pieces,caps,segs[o],segs[o+1],segs[o+2],segs[o+3],segs[o+4],segs[o+5],segs[o+6],segs[o+7],widths[k],pieceWidths,pieceGrooves,[segCs[k],segCe[k]],segGbase[k]);
    for(let p=first;p<pieces.length/8;p++){pieceFlats.push(satinFlags[k]?flats[k]:1);pieceTubes.push(satinFlags[k]?1:0);pieceUnders.push(segUnder[k]?1:0);pieceRests.push(rests[2*k],rests[2*k+1]);pieceReaches.push(segReach[k]);pieceArc.push(0,0,0);}
    pieceStart.push(pieces.length/8);k++;
  }
  const widestRibbonMm=widths.reduce((m,w)=>Math.max(m,w),THREAD_MM);
  const tubeWidestMm=widths.reduce((m,w,k)=>satinFlags[k]?Math.max(m,w):m,0);
  const segEndPieces=segEnd.map(k=>pieceStart[k]);segEndPieces.push(pieces.length/8);const count=pieces.length/8;
  // Every real stitch end, and each stitch's start, is where the cloth dips.
  const xy=[],owner=[],satin=[];for(let p=0;p<caps.length/2;p++){if(caps[p*2]===1){xy.push(pieces[p*8],pieces[p*8+1]);owner.push(p);satin.push(pieceTubes[p]);}if(caps[p*2+1]===1){xy.push(pieces[p*8+2],pieces[p*8+3]);owner.push(p);satin.push(pieceTubes[p]);}}
  // A few real stitch ends, with the direction away from their stitch, for tests to locate on screen.
  const ends=[];for(let p=0;p<caps.length/2;p++){if(caps[p*2+1]===1)ends.push(p);}
  const endSpots=[];const stride=Math.max(1,Math.floor(ends.length/64));
  for(let k=0;k<ends.length;k+=stride){const p=ends[k],dx=pieces[p*8+2]-pieces[p*8],dy=pieces[p*8+3]-pieces[p*8+1],l=Math.hypot(dx,dy)||1;
    endSpots.push({x:pieces[p*8+2],y:pieces[p*8+3],ux:dx/l,uy:dy/l});}
  // Every real stitch end, tagged with the stitch it ends, whether that stitch is satin, and the object it belongs to. Read by tests only.
  const objs=(plan.objects||[]).map((/** @type {any} */ o,/** @type {number} */ r,/** @type {any[]} */ all)=>{const end=r+1<all.length?all[r+1].start:n;let bx0=Infinity,by0=Infinity,bx1=-Infinity,by1=-Infinity;
    for(let q=o.start;q<end;q++){const s=plan.stitches[q];if(s.cmd!=='stitch')continue;bx0=Math.min(bx0,s.x);by0=Math.min(by0,s.y);bx1=Math.max(bx1,s.x);by1=Math.max(by1,s.y);}
    return {id:o.id,name:o.name,stitch:o.stitch,start:o.start,end,bounds:{x0:bx0,y0:by0,x1:bx1,y1:by1}};});
  const objAt=(/** @type {number} */ i)=>{let lo=-1;for(let r=0;r<objs.length;r++){if(objs[r].start<=i)lo=r;else break;}return lo;};
  const taggedE=[];for(let k=0;k<segStitch.length;k++){for(let p=pieceStart[k];p<pieceStart[k+1];p++){if(caps[p*2+1]!==1)continue;
    const dx=pieces[p*8+2]-pieces[p*8],dy=pieces[p*8+3]-pieces[p*8+1],l=Math.hypot(dx,dy)||1,r=objAt(segStitch[k]);
    taggedE.push({x:pieces[p*8+2],y:pieces[p*8+3],ux:dx/l,uy:dy/l,stitch:segStitch[k],satin:satinFlags[k],object:r<0?null:objs[r].id});}}
  return {segStitch, segs, satinFlags, pieceStart, segEnd: segEndPieces, count, pieces, caps, pieceWidths, pieceFlats, pieceGrooves, pieceUnders, pieceRests, pieceReaches, pieceArc, arcVerts, pieceTubes, riseTopMm, widestRibbonMm, tubeWidestMm, bounds, endXY: Float32Array.from(xy), endPiece: Int32Array.from(owner), endSatin: Uint8Array.from(satin), endSpots, taggedEnds: {objects: objs, ends: taggedE}};
}

/**
 * The vertex and index arrays of the pieces: each piece's corners, ring values, owner corner, triangles, and the index count of
 * each leading run of pieces (see trianglesFor). A piece's station count comes from its arc info (three values a piece, see
 * planThreadPieces' pieceArc): a bend's vertex count, or none for a straight piece.
 * @param {Uint8Array} tubes one flag a piece: 1 for a satin tube
 * @param {ArrayLike<number>} caps the two end caps of each piece
 * @param {ArrayLike<number>} pieceArc the arc info of each piece: first vertex, vertex count, arc length
 */
export function packThreadBuffers(tubes, caps, pieceArc) {
  const n=tubes.length;
  const stations=new Uint8Array(n),start=new Uint32Array(n+1);
  for(let p=0;p<n;p++)stations[p]=pieceArc[3*p+1]>0?pieceArc[3*p+1]:STRAIGHT_STATIONS;
  for(let p=0;p<n;p++)start[p+1]=start[p]+(tubes[p]?TUBE_CORNERS:2*stations[p]);
  const bends=new Uint8Array(n);for(let p=0;p<n;p++)bends[p]=pieceArc[3*p+1]>0?1:0;
  const {corners,ring}=cornersFor(n,tubes,stations,bends,start);
  const tris=trianglesFor(n,tubes,caps,stations,start);
  // Each corner names its piece, so the shader can look the piece's values up in the textures.
  const owner=new Float32Array(start[n]);for(let p=0;p<n;p++)owner.fill(p,start[p],start[p+1]);
  return {corners,ring,owner,indices:tris.indices,end:tris.end};
}

/**
 * The static values of each piece, five texels a piece: its ends, colour and rise; its caps and rests; its width, groove, under
 * and overhang; its bend's arc info. Returns the RGBA float data and the texture rows it fills.
 * @param {ArrayLike<number>} lastSegs
 * @param {ArrayLike<number>} lastCaps
 * @param {ArrayLike<number>} lastRests
 * @param {ArrayLike<number>} lastWidths
 * @param {ArrayLike<number>} lastGrooves
 * @param {ArrayLike<number>} lastUnders
 * @param {ArrayLike<number>} lastReaches
 * @param {ArrayLike<number>} lastPieceArc
 */
export function packPieceTexture(lastSegs, lastCaps, lastRests, lastWidths, lastGrooves, lastUnders, lastReaches, lastPieceArc, lastFlats = null) {
  const n=lastSegs.length/8,rows=textureRows(n,5),data=new Float32Array(PIECE_COLS*rows*4);
  for(let p=0;p<n;p++){
    const block=Math.floor(p/PIECE_COLS)*5,col=p%PIECE_COLS;
    const texel=(/** @type {number} */ row)=>((block+row)*PIECE_COLS+col)*4;
    // Row 0 is the segment's start and end (x y, x y); row 1 is its colour and rise; row 2 its caps and rests; row 3 its width, groove, under and overhang.
    const s=p*8,seg=texel(0);for(let j=0;j<4;j++)data[seg+j]=lastSegs[s+j];
    const col4=texel(1);for(let j=0;j<4;j++)data[col4+j]=lastSegs[s+4+j];
    const caps=texel(2);data[caps]=lastCaps[p*2];data[caps+1]=lastCaps[p*2+1];data[caps+2]=lastRests[p*2];data[caps+3]=lastRests[p*2+1];
    const shape=texel(3);data[shape]=lastWidths[p];data[shape+1]=lastGrooves[p];data[shape+2]=lastUnders[p];data[shape+3]=lastReaches[p];
    // Row 4 is the bend: its first vertex's texel, its vertex count and its arc length (a straight piece has no vertices), and
    // the height share of a satin tube's cross-section (1 is round).
    const arc=texel(4);data[arc]=lastPieceArc[3*p];data[arc+1]=lastPieceArc[3*p+1];data[arc+2]=lastPieceArc[3*p+2];data[arc+3]=lastFlats?lastFlats[p]:1;
  }
  return {data,rows};
}

/**
 * The bends' centre line vertices, two texels each: its point, arc length and tangent; then its rise on the near and far halves.
 * Returns the RGBA float data and the texture rows it fills.
 * @param {ArrayLike<number>} arcVerts
 */
export function packArcTexture(arcVerts) {
  const count=arcVerts.length/4,rows=Math.max(1,Math.ceil(count/PIECE_COLS));
  const data=new Float32Array(PIECE_COLS*rows*4);if(count)data.set(arcVerts);
  return {data,rows};
}
