// @ts-check
import {compile,encode} from './engine.js';
import {loadFont,getFont,isRegistryFont,documentFontIds,registerDocumentFonts} from './fonts.js';
// Text uses fonts the worker may not have yet: fetch the bundled ones this document needs, and register the ones stored in it.
const fontJson=path=>
  fetch(new URL('../'+path,import.meta.url)).then(r=>{if(!r.ok)throw Error(`Font file ${path} could not be loaded (${r.status}).`);return r.json();});
async function ensureFonts(doc){registerDocumentFonts(doc);
  await Promise.all(documentFontIds(doc).filter(id=>!id.startsWith('custom/')&&!getFont(id)).map(id=>loadFont(id,fontJson)));}
import {decodeEmbroidery} from './readers.js';
import {readBackFormat} from './exportStitchCount.js';
function base64(bytes){let text='';for(let i=0;i<bytes.length;i+=0x8000)text+=String.fromCharCode(...bytes.subarray(i,Math.min(i+0x8000,bytes.length)));
  return btoa(text);}
// A writtenCount task counts the stitches in the file the writer produces, by reading the written bytes back with the
// format's reader. The writers keep or split long moves by their own rules, so counting the plan would mean repeating
// those rules here and matching every writer exactly. Reading the file back gives the number the download holds.
self.onmessage=async e=>
  {const {id,generation,type,document,format,color,bytes,fileName,label}=e.data;
  try{
  if(type==='compile'){await ensureFonts(document);const plan=compile(document);self.postMessage({id,generation,ok:true,plan});}else if(type==='export'){
  await ensureFonts(document);const plan=compile(document);const output=encode(plan,format,color,document.hoop,document,label);
  self.postMessage({id,generation,ok:true,plan,bytes:output},[output.buffer]);}else if(type==='writtenCount'){
  await ensureFonts(document);const plan=compile(document);const bytes=encode(plan,format,color,document.hoop,document,label);
  const written=decodeEmbroidery(bytes,readBackFormat(format)).stitches.filter(s=>s.cmd==='stitch').length;
  self.postMessage({id,generation,ok:true,written,preview:plan.count,revision:document.revision});}else if(type==='import'){
  if(!(bytes instanceof ArrayBuffer)||bytes.byteLength>1_048_576)throw Error('Machine-file imports are limited to 1 MiB.');const data=new Uint8Array(bytes),
  decoded=decodeEmbroidery(data,format);if(decoded.stitches.length>250_000)throw Error('This design exceeds the 250,000 stitch import limit.');const digest=
  await crypto.subtle.digest('SHA-256',data),sha256=[...new Uint8Array(digest)].map(v=>v.toString(16).padStart(2,'0')).join('');
  self.postMessage({id,generation,ok:true,decoded,sourceBytesBase64:base64(data),sha256,fileName});}else throw Error(`Unsupported worker task: ${type}`);}catch(
  error){self.postMessage({id,generation,ok:false,error:error?.message||String(error),details:error?.details});}};
