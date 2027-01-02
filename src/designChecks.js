// @ts-check
// Design checks: plain-language sewing advice for a design, with the fixes that clear each problem. The engine re-exports
// designWarnings and shapeArea, so callers keep importing them from engine.js.
import {geometry} from './outlines.js';
import {objectBounds} from './transforms.js';
import {pathOutline,distP,railsFromCenterline} from './pathGeometry.js';
import {isRegistryFont,getFont} from './fonts.js';
import {FABRIC_PROFILES} from './fabrics.js';
import {objectLabel,hasName} from './objectNames.js';
import {t} from './i18n.js';

/** @typedef {import('./transforms.js').Obj & {mask?: boolean, photo?: boolean}} Item */
/** @typedef {{op: string, ids?: string[], id?: string, dx?: number, dy?: number, stitch?: string, satinWidth?: number}} Fix */
/** @typedef {{id: string, name: string, message: string, category: string, fix?: Fix[]}} Warning */
/** @typedef {{objects: Item[], hoop: number, hoopH?: number, settings?: {fabric?: string}}} Design */

// A length in mm for a message, cut (not rounded) to two decimals so a value just under a threshold never reads as the threshold: 4.49 shows as 4.49, not 4.5.
/** @type {(v: number) => string} */
const mm=v=>String(Math.floor(v*100+1e-9)/100);

/**
 * The area of one closed ring (shoelace formula).
 * @type {(r: Array<[number, number]>) => number}
 */
// ---- stitch planning per object: underlay, auto-fill, satin ---------------------------------------------------
export const ringArea=r=>{let a=0;for(let i=1;i<r.length;i++)a+=r[i-1][0]*r[i][1]-r[i][0]*r[i-1][1];return Math.abs(a/2);};

/**
 * @param {Array<Array<[number, number]>>} rings
 * @returns {number}
 */
export function shapeArea(rings){const as=rings.map(ringArea).sort((a,b)=>b-a);return Math.max(0,as[0]-as.slice(1).reduce((n,v)=>n+v,0));}

// Plain-language sewing advice for a design, so an agent (or a person) hears about likely problems before sewing. Thresholds follow common embroidery practice.
/**
 * The box a placed stitch layer covers on the hoop: its rectangle, turned by its rotation about its centre.
 * @param {any} o
 * @returns {number[]} [minX, minY, maxX, maxY]
 */
export function layerBox(o){
  const a=(Number(o.rotation)||0)*Math.PI/180,c=Math.cos(a),sn=Math.sin(a),cx=o.x+o.w/2,cy=o.y+o.h/2,hw=o.w/2,hh=o.h/2;
  const pts=[[-hw,-hh],[hw,-hh],[hw,hh],[-hw,hh]].map(([x,y])=>[cx+x*c-y*sn,cy+x*sn+y*c]);
  return [Math.min(...pts.map(p=>p[0])),Math.min(...pts.map(p=>p[1])),Math.max(...pts.map(p=>p[0])),Math.max(...pts.map(p=>p[1]))];
}

/**
 * @param {Design} doc
 * @returns {Warning[]}
 */
export function designWarnings(doc){
  // A warning may carry a fix: the edit operations that clear it, applied as one undo step. Only the unambiguous cases have one.
  /** @type {Warning[]} */ const out=[];
  const hoopW=doc.hoop,hoopH=doc.hoopH??doc.hoop,seen=new Map();
  // Objects that share a name are numbered by their place among them in the list ("Rectangle 2"), so a duplicate tip can say which to delete.
  /** @type {Map<string, number>} */ const sameNameTotal=new Map(),nameOrdinal=new Map();
  for(const o of doc.objects)if(hasName(o)){const n=o.name?.trim()??'';sameNameTotal.set(n,(sameNameTotal.get(n)??0)+1);}
  /** @type {Map<string, number>} */ const nameCount=new Map();
  for(const o of doc.objects)if(hasName(o)){const n=o.name?.trim()??'';nameCount.set(n,(nameCount.get(n)??0)+1);nameOrdinal.set(o,nameCount.get(n)??0);}
  /** The label for a duplicate tip: a name shared with another object gets its number among them. @param {Item} o @returns {string} */
  const tipLabel=o=>{const n=o.name?.trim()??'';return hasName(o)&&(sameNameTotal.get(n)??0)>1?`${n} ${nameOrdinal.get(o)}`:objectLabel(o,'other');};
  /** @type {(o: Item, message: string, category: string, fix?: Fix[]) => void} */
  const w=(o,message,category,fix)=>{out.push({id:o.id,name:o.name||o.kind,message,category,...(fix?{fix}:{})});};
  // The hoop tip for one object's box, padded by `pad` on every side. It is the same check the compile makes, so the tip exists
  // before the compile runs and the Menu badge never changes its state once the compile lands.
  /** @type {(o: Item, b: number[], pad: number) => void} */
  const hoopTip=(o,b,pad)=>{
    const hb=[b[0]-pad,b[1]-pad,b[2]+pad,b[3]+pad];
    if(hb[0]<-hoopW/2||hb[1]<-hoopH/2||hb[2]>hoopW/2||hb[3]>hoopH/2){
      // The fix moves the object inside the hoop, when it is no bigger than the hoop.
      // A filled outline that the compile pads stops a hair inside the edge: exactly on it, the compile's rounding can still count a
      // sliver past the hoop. Any other object goes exactly to the edge.
      const inset=pad?.01:0,fits=hb[2]-hb[0]<=hoopW&&hb[3]-hb[1]<=hoopH,dx=hb[0]<-hoopW/2?-hoopW/2+inset-hb[0]:hb[2]>hoopW/2?hoopW/2-inset-hb[2]:0,
        dy=hb[1]<-hoopH/2?-hoopH/2+inset-hb[1]:hb[3]>hoopH/2?hoopH/2-inset-hb[3]:0;
      w(o,`${objectLabel(o)} reaches outside the ${hoopW}×${hoopH} mm hoop.`,'hoop',fits?[{op:'translate',ids:[o.id],dx:+dx.toFixed(3),dy:+dy.toFixed(3)}]:undefined);
    }
  };
  for(const o of doc.objects){
    if(o.visible===false||o.mask)continue;
    // An imported stitch layer is its placed box, rotated with the layer: the compile's hoop check measures that same box.
    if(o.kind==='stitch_layer'){hoopTip(o,layerBox(o),0);continue;}
    // A satin column is measured by its rails, as the compile measures it, so a column that overruns only through its rails is a tip now.
    /** @type {number[]} */ let b;try{const rl=o.stitch==='satin'&&o.kind==='path'?railsFromCenterline(/** @type {any} */ (o)):null;
      if(rl){const pts=[...rl.a,...rl.b];b=[Math.min(...pts.map(p=>p[0])),Math.min(...pts.map(p=>p[1])),Math.max(...pts.map(p=>p[0])),Math.max(...pts.map(p=>p[1]))];}
      else b=objectBounds(o);}catch{continue;}const bw=b[2]-b[0],
      bh=b[3]-b[1],label=objectLabel(o);
    // The compile measures a fill with its pull compensation added on every side, so the hoop check measures the same outline. Without
    // it a fix that moves the object to the hoop's edge would leave the compile reporting the compensation as an overrun.
    const pad=o.stitch==='fill'&&o.kind!=='text'?(/** @type {any} */ (o).compensation??/** @type {any} */ (doc).settings?.compensation??0):0;
    hoopTip(o,b,pad);
    const key=[o.kind,o.stitch,o.thread,Math.round(b[0]),Math.round(b[1]),Math.round(b[2]),Math.round(b[3])].join('|');
      if(seen.has(key))w(o,`${hasName(o)&&(sameNameTotal.get(o.name?.trim()??'')??0)>1?tipLabel(o):label} is a duplicate of ${seen.get(key)}: it would be sewn twice. Delete one.`,'duplicate',[{op:'delete',id:o.id}]);
      else seen.set(key,tipLabel(o));
    const filled=o.stitch==='fill'&&o.kind!=='text'&&(o.kind!=='path'||o.closed);
    if(filled&&!o.photo){const lines=geometry(o,0).filter(l=>l.length>=4);
      if(lines.length){const area=shapeArea(lines),per=lines.reduce((n,r)=>n+r.reduce((m,p,i)=>i?m+distP(p,r[i-1]):m,0),0),mean=per?2*area/per:0;
      // The too-small tip names the limit it checks: a side at or under 2 mm reads as the side advice, otherwise the 6 mm² area limit is the one broken.
      if(Math.min(bw,bh)<=2)w(
        o,`${label} is ${mm(bw)}×${mm(bh)} mm, too small for a clean fill. Make it at least about 2 mm across, or use a satin column ` +
        `or running stitch.`,
        'fill',[{op:'set_object',id:o.id,stitch:'run'}]);
      else if(area<6)w(
        o,`${label} is ${mm(bw)}×${mm(bh)} mm (${mm(area)} mm²), too small for a clean fill: a fill needs at least 6 mm². Make it larger, or use a satin column ` +
        `or running stitch.`,
        'fill',[{op:'set_object',id:o.id,stitch:'run'}]);
      else if(Math.min(bw,bh)<4.5||area<25)w(
        o,`${label} is a small fill (${mm(bw)}×${mm(bh)} mm): it will sew, but the rows are very short and can look dense or rough. A ` +
        `satin stitch or a slightly larger shape usually sews cleaner.`,
        'fill');
      else if(mean<1.4)w(o,`${label} is mostly narrower than 1.4 mm, so a fill will skip or look thin. Use a satin column along its center line.`,'fill');}}
    if(o.kind==='path'&&!filled){const len=pathOutline(/** @type {import('./pathGeometry.js').PathLike} */(o)).reduce((n,p,i,a)=>i?n+distP(p,a[i-1]):0,0);
      if(len<2)w(o,`${label} is only ${len.toFixed(1)} mm long; stitches this short are skipped or bunch up.`,'short');
      if(o.stitch==='satin'){const wd=Math.max(Number(o.satinWidth)||3,Number(o.satinWidthEnd)||0);
        if((Number(o.satinWidth)||3)<1)w(
        o,`${label} is a satin column under 1 mm wide, which is hard to sew cleanly. Use a running stitch, or widen it to at least 1.5 mm.`,
        'satin',[{op:'set_object',id:o.id,satinWidth:1.5}]);
        if(wd>7)w(o,`${label} is a satin column wider than 7 mm; long satin stitches snag. Use a fill, or split it into narrower columns.`,'satin');}}
    if(o.kind==='text'&&Number(o.h)<5&&isRegistryFont(o.font)&&getFont(o.font)?.kind!=='line')w(
      o,`${label} is only ${Number(o.h).toFixed(1)} mm tall; text under about 5 mm rarely sews cleanly in a satin or fill font.`,'lettering');
  }
  const fabric=doc.settings?.fabric,profile=fabric&&fabric!=='woven'?FABRIC_PROFILES[fabric]:null,first=profile&&
    doc.objects.find(o=>o.visible!==false&&!o.mask&&o.kind!=='stitch_layer');
  if(first)out.push({id:first.id,name:first.name||first.kind,message:t('Stabilizer for {label}: {tip}',{label:t(profile.label),tip:t(profile.stabilizer)}),category:'fabric'});
  return out;
}

// The sewing tip categories, in the order the Tips settings list shows them. Each warning from designWarnings carries one of these ids.
/** @type {Array<{id: string, label: string}>} */
export const TIP_CATEGORIES=[{id:'hoop',label:'Outside the hoop'},{id:'duplicate',label:'Duplicate objects'},{id:'fill',label:'Small or thin fills'},
  {id:'short',label:'Very short paths'},{id:'satin',label:'Satin columns too narrow or too wide'},{id:'lettering',label:'Small text'},
  {id:'fabric',label:'Fabric stabilizer'}];
// Drops the tips whose category is hidden. A hidden id that is not a category matches nothing, so it is ignored.
/**
 * @param {Warning[]} warnings
 * @param {string[]} [hidden]
 * @returns {Warning[]}
 */
export function visibleTips(warnings,hidden=[]){const off=new Set(hidden);return warnings.filter(w=>!off.has(w.category));}
