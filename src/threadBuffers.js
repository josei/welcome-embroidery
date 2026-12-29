// @ts-check
// The thread preview's buffers, built without WebGL so node can measure them. Stitches become pieces (planThreadPieces); the
// pieces become the vertex, index and per-piece texture arrays the preview uploads (packThreadBuffers, packPieceTexture).
// Nothing here touches a GL context: the same arrays are what the preview sends to the GPU.
import {splitSegment, ribbonWidths, stackRises, THREAD_MM} from './threadPieces.js';

// Pieces per row of the per-piece textures. Every texture row is this wide, so it stays inside the smallest size WebGL2 guarantees.
export const PIECE_COLS=512;
export const hex=(/** @type {any} */ c)=>{const m=/^#?([0-9a-f]{6})$/i.exec(c||'');
const v=m?parseInt(m[1],16):0x527461;
return [(v>>16&255)/255,(v>>8&255)/255,(v&255)/255];
};

// Every piece has the same number of corners, so the draw takes the first n pieces in sewing order: the index count of those
// pieces is read from a table (see trianglesFor). Each piece's indices are only its own triangles.
// A ribbon piece uses twelve corners in strip order: six stations, one row each side (x: station, y: -1/1 across it).
// A satin stitch is a round tube: the same six stations, with eight corners round each (x: station, y: cos of the angle).
const STATIONS=6,RING=8,RIBBON_CORNERS=12;
const CORNERS_PER_PIECE=STATIONS*RING;
// A ribbon is ten triangles, thirty indices. A tube's grid is three bands of eight quads, two triangles each: 48 triangles at most,
// 144 indices. A tube with a real end at a station has fewer (its fan is one triangle a ring); see trianglesFor.
const RIBBON_INDICES=(RIBBON_CORNERS-2)*3,TUBE_INDICES=(STATIONS-3)*RING*6;
const STRIP_CORNERS=new Float32Array([0,-1,0,1,1,-1,1,1,2,-1,2,1,3,-1,3,1,4,-1,4,1,5,-1,5,1]);
// The texture rows a set of pieces takes, with `perPiece` texels to each piece (see PIECE_COLS in the vertex shader).
export function textureRows(/** @type {number} */ n,/** @type {number} */ perPiece){return Math.max(1,Math.ceil(n/PIECE_COLS))*perPiece;}
// Every piece's corners as the corner attribute (station, across) and the ring attribute (cos, sin, tube flag) read them.
// A tube's corner k is station k/RING at angle k%RING of a full turn; a ribbon's corners are the strip, and its other corners stay zero.
function cornersFor(/** @type {number} */ n,/** @type {Uint8Array} */ tubes){
 const corners=new Float32Array(n*CORNERS_PER_PIECE*2),ring=new Float32Array(n*CORNERS_PER_PIECE*3);
 for(let p=0;p<n;p++){const base=p*CORNERS_PER_PIECE;
  if(tubes[p]){for(let k=0;k<CORNERS_PER_PIECE;k++){const c=Math.cos(2*Math.PI*(k%RING)/RING),s=Math.sin(2*Math.PI*(k%RING)/RING),o=base+k;
   corners[2*o]=Math.floor(k/RING);corners[2*o+1]=c;ring[3*o]=c;ring[3*o+1]=s;ring[3*o+2]=1;}}
  else corners.set(STRIP_CORNERS,base*2);
 }
 return {corners,ring};
}
// The triangles of each piece. A tube is a grid over its middle stations: each station pair and each pair of rings makes two
// triangles. The two outer pairs are left out, and a radius-0 station is one point, so a fan there keeps one triangle a ring.
// A ribbon's strip is ten triangles, triangle i taking corners i, i+1, i+2 with the first two swapped on odd i.
// Returns the indices and, for each count of leading pieces, how many indices they take: end[k] is the index count of pieces 0..k-1.
function trianglesFor(/** @type {number} */ n,/** @type {Uint8Array} */ tubes,/** @type {ArrayLike<number>} */ caps){
 const out=new Uint32Array(n*TUBE_INDICES),end=new Uint32Array(n+1);let o=0;
 for(let p=0;p<n;p++){const base=p*CORNERS_PER_PIECE;
  if(tubes[p]){
   // A station with radius 0 at a real end is one point, so all its rings share its first corner. A joint between two pieces
   // has the full radius there, so its ring stays whole.
   const c0=caps[2*p]>.5,c1=caps[2*p+1]>.5;const at=(/** @type {number} */ st,/** @type {number} */ r)=>base+st*RING+(((st===1&&c0)||(st===STATIONS-2&&c1))?0:r);
   for(let i=1;i<STATIONS-2;i++)for(let r=0;r<RING;r++){
    const a=at(i,r),b=at(i+1,r),c=at(i+1,(r+1)%RING),d=at(i,(r+1)%RING);
    // A triangle with two equal corners has no area, so it is left out.
    if(a!==b&&b!==c&&a!==c){out[o++]=a;out[o++]=b;out[o++]=c;}
    if(a!==c&&c!==d&&a!==d){out[o++]=a;out[o++]=c;out[o++]=d;}
   }
  }else{
   for(let i=0;i<RIBBON_CORNERS-2;i++){const a=base+i,b=a+1,c=a+2;
    if(i%2===0){out[o++]=a;out[o++]=b;}else{out[o++]=b;out[o++]=a;}out[o++]=c;}
  }
  end[p+1]=o;
 }
 return {indices:out.slice(0,o),end};
}

/**
 * Splits a plan's stitches into the thread pieces the preview draws, with the stacking rise of each thread.
 * @param {any} plan a compiled plan: `colors` and `stitches`
 */
export function planThreadPieces(plan) {
      const segStitch=/** @type {number[]} */([]);const segs=[],satinFlags=/** @type {boolean[]} */ ([]),segGroup=[],segUnder=[];let runId=-1,lastSat=-2,pieces=/** @type {number[]} */ ([]),caps=/** @type {number[]} */ ([]);let last=null,color=plan.colors?.[0]||'#527461',n=plan.stitches.length;
      let segEnd=new Array(n);
        // Segments are collected first and split after, because a satin segment's width depends on the stitches beside it.
        for(let i=0;i<n;i++){segEnd[i]=segs.length/8;const s=plan.stitches[i];
        if(s.cmd==='color'){color=s.thread||color;last=[s.x,s.y];continue;}if(s.cmd==='jump'){last=[s.x,s.y];continue;}if(s.cmd==='trim'||s.cmd==='end'){last=
        null;continue;}if(s.cmd!=='stitch')continue;
        if(last&&(last[0]!==s.x||last[1]!==s.y)){const [r,g,b]=hex(s.thread||color);segStitch.push(i);segs.push(last[0],last[1],s.x,s.y,r,g,b,i/Math.max(1,n));satinFlags.push(s.satin===true);
          // Consecutive satin stitches are one satin run: its legs do not stack on each other.
          if(s.satin===true){if(lastSat!==i-1)runId++;lastSat=i;segGroup.push(runId);}else segGroup.push(-1);segUnder.push(s.underlay===true||s.travel===true);}last=[s.x,s.y];}
      // Split every segment now that its ribbon width is known, then map each stitch's first segment to its first piece.
      const widths=ribbonWidths(segs.filter((_,k)=>k%8<4),satinFlags),pieceStart=[0],pieceTubes=/** @type {number[]} */ ([]),pieceWidths=/** @type {number[]} */ ([]),pieceGrooves=/** @type {number[]} */ ([]),pieceUnders=/** @type {number[]} */ ([]),pieceRests=/** @type {number[]} */ ([]);
      // Each thread stacks on the earlier threads it overlaps (see stackRises). The rise is written where the sequence was, and the shader reads it as the piece's height.
      const {rise:rises,top:tops,rest:rests}=stackRises(segs.filter((_,k)=>k%8<4),widths,satinFlags,segGroup,segUnder);for(let k=0;k<rises.length;k++)segs[k*8+7]=rises[k];
      const riseTopMm=tops.reduce((m,t)=>Math.max(m,t),0);
      for(let k=0;k<segs.length/8;k++){const o=k*8,first=pieces.length/8;splitSegment(pieces,caps,segs[o],segs[o+1],segs[o+2],segs[o+3],segs[o+4],segs[o+5],segs[o+6],segs[o+7],widths[k],pieceWidths,pieceGrooves);
        for(let p=first;p<pieces.length/8;p++){pieceTubes.push(satinFlags[k]?1:0);pieceUnders.push(segUnder[k]?1:0);pieceRests.push(rests[2*k],rests[2*k+1]);}pieceStart.push(pieces.length/8);}
      const widestRibbonMm=widths.reduce((m,w)=>Math.max(m,w),THREAD_MM);
      const tubeWidestMm=widths.reduce((m,w,k)=>satinFlags[k]?Math.max(m,w):m,0);
      segEnd=segEnd.map(k=>pieceStart[k]);segEnd.push(pieces.length/8);const count=pieces.length/8;
  return {segStitch, segs, satinFlags, pieceStart, segEnd, count, pieces, caps, pieceWidths, pieceGrooves, pieceUnders, pieceRests, pieceTubes, riseTopMm, widestRibbonMm, tubeWidestMm};
}

/**
 * The vertex and index arrays of `n` pieces: each piece's corners, ring values, owner corner, triangles, and the index count of
 * each leading run of pieces (see trianglesFor).
 * @param {number} n
 * @param {Uint8Array} tubes
 * @param {ArrayLike<number>} caps
 */
export function packThreadBuffers(n, tubes, caps) {
  const {corners, ring} = cornersFor(n, tubes);
  const tris = trianglesFor(n, tubes, caps);
  const owner = new Float32Array(n * CORNERS_PER_PIECE);
  for (let p = 0; p < n; p++) owner.fill(p, p * CORNERS_PER_PIECE, (p + 1) * CORNERS_PER_PIECE);
  return {corners, ring, owner, indices: tris.indices, end: tris.end};
}

/**
 * The static values of each piece, four texels a piece: its ends, colour and rise; its caps and rests; its width, groove and under.
 * Returns the RGBA float data and the texture rows it fills.
 * @param {ArrayLike<number>} lastSegs
 * @param {ArrayLike<number>} lastCaps
 * @param {ArrayLike<number>} lastRests
 * @param {ArrayLike<number>} lastWidths
 * @param {ArrayLike<number>} lastGrooves
 * @param {ArrayLike<number>} lastUnders
 */
export function packPieceTexture(lastSegs, lastCaps, lastRests, lastWidths, lastGrooves, lastUnders) {
  const n = lastSegs.length / 8, rows = textureRows(n, 4), data = new Float32Array(PIECE_COLS * rows * 4);
  for (let p = 0; p < n; p++) {
    const block = Math.floor(p / PIECE_COLS) * 4, col = p % PIECE_COLS;
    const texel = (/** @type {number} */ row) => ((block + row) * PIECE_COLS + col) * 4;
    // Row 0 is the segment's start and end (x y, x y); row 1 is its colour and rise; row 2 its caps and rests; row 3 its width, groove and under.
    const s = p * 8, seg = texel(0);for (let j = 0; j < 4; j++) data[seg + j] = lastSegs[s + j];
    const col4 = texel(1);for (let j = 0; j < 4; j++) data[col4 + j] = lastSegs[s + 4 + j];
    const caps = texel(2);data[caps] = lastCaps[p * 2];data[caps + 1] = lastCaps[p * 2 + 1];data[caps + 2] = lastRests[p * 2];data[caps + 3] = lastRests[p * 2 + 1];
    const shape = texel(3);data[shape] = lastWidths[p];data[shape + 1] = lastGrooves[p];data[shape + 2] = lastUnders[p];
  }
  return {data, rows};
}
