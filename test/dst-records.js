// Test helper (not a test file): decodes the records of a DST file.
// The DST record decoder: each 3-byte record is a signed move in 0.1 mm, with a jump flag on bit 0x80 of the third byte.
/** @param {number} b0 @param {number} b1 @param {number} b2 */
function recordMove(b0,b1,b2){
  const ax=(b0&1?1:0)-(b0&2?1:0)+3*((b1&1?1:0)-(b1&2?1:0))+9*((b0&4?1:0)-(b0&8?1:0))+27*((b1&4?1:0)-(b1&8?1:0))+81*((b2&4?1:0)-(b2&8?1:0));
  const ay=-((b0&128?1:0)-(b0&64?1:0)+3*((b1&128?1:0)-(b1&64?1:0))+9*((b0&32?1:0)-(b0&16?1:0))+27*((b1&32?1:0)-(b1&16?1:0))+81*((b2&32?1:0)-(b2&16?1:0)));
  return {x:ax,y:ay};
}

/**
 * The records of a DST file as moves: {kind: 'stitch'|'jump'|'colour'|'end', dx, dy}, with the three-record trim pattern grouped as 'trim'.
 * @param {Uint8Array} bytes
 */
export function decodeRecords(bytes){
  /** @type {{kind: string, dx: number, dy: number}[]} */ const out=[];
  for(let i=512;i+2<bytes.length;i+=3){
    const [b0,b1,b2]=bytes.subarray(i,i+3);
    if(b2===0xF3){out.push({kind:'end',dx:0,dy:0});break;}
    if(b2===0xC3){out.push({kind:'colour',dx:0,dy:0});continue;}
    const m=recordMove(b0,b1,b2);
    out.push({kind:b2&0x80?'jump':'stitch',dx:m.x,dy:m.y});
  }
  /** @type {{kind: string, dx: number, dy: number}[]} */ const grouped=[];
  for(let i=0;i<out.length;i++){
    const r=out[i],t=out.slice(i,i+3);
    if(r.kind==='jump'&&t.length===3&&t[0].dx===2&&t[0].dy===2&&t[1].dx===-4&&t[1].dy===-4&&t[2].dx===2&&t[2].dy===2&&t.every(q=>q.kind==='jump')){
      grouped.push({kind:'trim',dx:0,dy:0});i+=2;continue;}
    grouped.push(r);
  }
  return grouped;
}

