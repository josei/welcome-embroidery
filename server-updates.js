import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {execFile} from 'node:child_process';
import {pathToFileURL} from 'node:url';

// The desktop app can run an editor bundle newer than the one it was installed with. The bundle is built from the
// latest commit on main and published next to the web editor, with a manifest that names its tarball, its SHA-256
// and the shell and server it needs. Nothing here runs unless the server was started by the desktop shell.

// Bumped when the server's API changes in a way an editor bundle can depend on. A manifest with another value is skipped.
export const SERVER_API=1;
// The oldest desktop shell that can run a bundle built from main. Bundles built now need no newer shell.
export const MIN_SHELL='0.1.0';
export const DEFAULT_UPDATE_URL='https://josei.github.io/welcome-embroidery/app-update/manifest.json';
export const UPDATES_DIR='editor-updates';
// The Settings switch "Check for editor updates" is saved here by the desktop shell, beside the updates folder. The
// file holds {"enabled": true|false}. A missing or unreadable file means on, the default.
export const UPDATE_CHECK_FILE='update-check.json';
export const TARBALL_NAME='editor.tar.gz';
// The public half of the key that signs every manifest, as an Ed25519 SPKI PEM. The private half is held by the
// publisher (see README, "Signing the desktop update manifest"). Null until a key pair is generated: with no key,
// every manifest is refused and the bundled editor is the only one that runs.
export const UPDATE_PUBLIC_KEY_PEM=null;
// A bundle dated further ahead than this is refused, so a wrong clock or a forged date cannot make it win.
export const FUTURE_SKEW_MS=24*60*60*1000;

const MARKER='bundle.json';
// Names which bundle is current and which one was current before it. It lives beside the updates folder, not in it.
const POINTER='editor-current.json';
const COMMIT_NAME=/^[0-9a-f]{7,40}$/;
const TIMEOUT_MS=20000;
const MAX_TARBALL_BYTES=64*1024*1024;

// Semver-style "major.minor.patch". Returns null for anything else.
export const parseVersion=text=>{const m=/^(\d+)\.(\d+)\.(\d+)$/.exec(String(text??''));return m?[Number(m[1]),Number(m[2]),Number(m[3])]:null;};

// Negative when a < b, zero when equal, positive when a > b. Both must parse.
export const compareVersions=(a,b)=>{const x=parseVersion(a),y=parseVersion(b);if(!x||!y)throw new Error('Not a version: '+(x?b:a));for(let i=0;i<3;i++)if(x[i]!==y[i])return x[i]-y[i];return 0;};

// Stable text for a manifest without its signature: keys sorted at every level, so publisher and checker agree.
const canonicalJson=v=>{
  if(Array.isArray(v))return `[${v.map(canonicalJson).join(',')}]`;
  if(v&&typeof v==='object')return `{${Object.keys(v).sort().map(k=>`${JSON.stringify(k)}:${canonicalJson(v[k])}`).join(',')}}`;
  return JSON.stringify(v);
};
const signedBytes=m=>{const {signature,...rest}=m;return Buffer.from(canonicalJson(rest));};

// Returns the manifest with an Ed25519 signature over everything except the signature field.
export const signManifest=(m,privateKeyPem)=>({...m,signature:crypto.sign(null,signedBytes(m),crypto.createPrivateKey(privateKeyPem)).toString('base64')});

// Null when the manifest carries a valid signature from the given public key, else the reason. Fails closed.
export const signatureProblem=(m,publicKeyPem)=>{
  if(!m||typeof m!=='object')return 'manifest is not an object';
  if(!publicKeyPem)return 'no update signing key is set in this app';
  if(typeof m.signature!=='string'||!m.signature)return 'manifest is not signed';
  try{
    return crypto.verify(null,signedBytes(m),crypto.createPublicKey(publicKeyPem),Buffer.from(m.signature,'base64'))
      ?null:'manifest signature does not match';
  }catch{return 'manifest signature is malformed';}
};

// Null when a build date is plausible, else the reason. A date more than a day ahead of this clock is refused.
export const futureProblem=(built,now=Date.now())=>{
  const t=Date.parse(built??'');
  if(Number.isNaN(t))return 'version.built is not a date';
  if(t>now+FUTURE_SKEW_MS)return 'version.built is more than a day ahead of this clock';
  return null;
};

// Checks the fields a manifest must have before anything is downloaded. Returns null when valid, else the reason.
export const manifestProblem=(m,now=Date.now())=>{
  if(!m||typeof m!=='object')return 'manifest is not an object';
  if(!/^[0-9a-f]{7,40}$/.test(m.version?.commit??''))return 'version.commit is missing';
  const dateProblem=futureProblem(m.version?.built,now);
  if(dateProblem)return dateProblem;
  if(m.url!==TARBALL_NAME)return 'url is not the editor tarball';
  if(!/^[0-9a-f]{64}$/.test(m.sha256??''))return 'sha256 is not a SHA-256 hex digest';
  if(!Number.isSafeInteger(m.size)||m.size<=0||m.size>MAX_TARBALL_BYTES)return 'size is out of range';
  if(!parseVersion(m.min_shell))return 'min_shell is not a version';
  if(!Number.isSafeInteger(m.server_api))return 'server_api is not an integer';
  return null;
};

// Whether a bundle (manifest or installed marker) can run with this shell and server. Returns null when it can, else the reason.
export const compatibilityProblem=(m,{shellVersion,serverApi=SERVER_API})=>{
  if(!parseVersion(shellVersion))return 'shell version is unknown';
  if(!parseVersion(m.min_shell))return 'min_shell is not a version';
  if(compareVersions(m.min_shell,shellVersion)>0)return `needs desktop app ${m.min_shell} or newer`;
  if(m.server_api!==serverApi)return `needs server API ${m.server_api}, this server is ${serverApi}`;
  return null;
};

export const sha256Hex=buffer=>crypto.createHash('sha256').update(buffer).digest('hex');

// Throws unless the bytes match the manifest's length and hash. A truncated download fails the length check first.
export const verifyTarball=(buffer,m)=>{
  if(buffer.length!==m.size)throw new Error(`download is ${buffer.length} bytes, manifest says ${m.size}`);
  if(sha256Hex(buffer)!==m.sha256)throw new Error('download does not match the manifest SHA-256');
};

const runTar=(args,opts={})=>new Promise((resolve,reject)=>execFile('tar',args,{...opts,timeout:60000},(error,stdout,stderr)=>error?reject(new Error(`tar failed: ${stderr||error.message}`)):resolve(stdout)));

// Reads a bundle's marker and returns it only when the bundle is complete: marker present and index.html unpacked.
const readBundle=async dir=>{
  try{
    const marker=JSON.parse(await fs.readFile(path.join(dir,MARKER),'utf8'));
    await fs.access(path.join(dir,'index.html'));
    return {dir,marker};
  }catch{return null;}
};

const readPointer=async dataDir=>{
  try{
    const p=JSON.parse(await fs.readFile(path.join(dataDir,POINTER),'utf8'));
    return {current:COMMIT_NAME.test(p.current??'')?p.current:null,previous:COMMIT_NAME.test(p.previous??'')?p.previous:null};
  }catch{return {current:null,previous:null};}
};

// Makes the bundle a verified manifest named the current one; the bundle it replaces becomes the previous one.
const pointTo=async(dataDir,commit)=>{
  const pointer=await readPointer(dataDir);
  if(pointer.current===commit)return;
  await fs.mkdir(dataDir,{recursive:true});
  await fs.writeFile(path.join(dataDir,POINTER),JSON.stringify({current:commit,previous:pointer.current},null,2));
};

// The bundle the last verified manifest named, else the one before it, else the bundled editor. A bundle the shell
// cannot run, or one dated in the future, is passed over. Dates are never used to choose between bundles.
export const chooseEditorRoot=async({dataDir,bundledRoot,shellVersion,serverApi=SERVER_API,now=Date.now()})=>{
  const base=path.join(dataDir,UPDATES_DIR);
  const pointer=await readPointer(dataDir);
  for(const commit of [pointer.current,pointer.previous]){
    if(!commit)continue;
    const bundle=await readBundle(path.join(base,commit));
    if(bundle&&!compatibilityProblem(bundle.marker,{shellVersion,serverApi})&&!futureProblem(bundle.marker.built,now))return bundle.dir;
  }
  return bundledRoot;
};

// Whether the user has left the startup update check on. Only a file that says {"enabled": false} turns it off.
export const updateCheckEnabled=async dataDir=>{
  try{return JSON.parse(await fs.readFile(path.join(dataDir,UPDATE_CHECK_FILE),'utf8'))?.enabled!==false;}
  catch{return true;}
};

// Removes a bundle that failed to start. Only folders inside the updates folder are touched.
export const discardBundle=async({dataDir,dir})=>{
  const base=path.resolve(dataDir,UPDATES_DIR)+path.sep;
  const target=path.resolve(dir);
  if(!target.startsWith(base))throw new Error('Refusing to remove a folder outside the editor updates');
  await fs.rm(target,{recursive:true,force:true});
};

const downloadTo=async(response,file)=>{
  const handle=await fs.open(file,'w');
  let total=0;
  try{
    for await(const chunk of response.body){
      total+=chunk.length;
      if(total>MAX_TARBALL_BYTES)throw new Error('download is larger than the editor limit');
      await handle.write(chunk);
    }
  }finally{await handle.close();}
  return total;
};

// Fetches the manifest and, when it describes a bundle this shell can run and that is not installed yet, downloads,
// verifies, unpacks and installs it. Every failure is returned as a status, never thrown, and nothing is retried here.
export const checkForEditorUpdate=async({dataDir,shellVersion,serverApi=SERVER_API,manifestUrl=DEFAULT_UPDATE_URL,publicKeyPem=UPDATE_PUBLIC_KEY_PEM,fetchImpl=fetch})=>{
  if(!manifestUrl)return {status:'disabled'};
  if(!(await updateCheckEnabled(dataDir)))return {status:'off'};
  if(!parseVersion(shellVersion))return {status:'skipped',reason:'shell version is unknown'};
  let manifest;
  try{
    const res=await fetchImpl(manifestUrl,{signal:AbortSignal.timeout(TIMEOUT_MS),cache:'no-store'});
    if(!res.ok)return {status:'unreachable',reason:`manifest HTTP ${res.status}`};
    manifest=await res.json();
  }catch(error){return {status:'unreachable',reason:error.message};}
  const problem=signatureProblem(manifest,publicKeyPem)??manifestProblem(manifest)??compatibilityProblem(manifest,{shellVersion,serverApi});
  if(problem)return {status:'skipped',reason:problem};

  const base=path.join(dataDir,UPDATES_DIR);
  const installed=path.join(base,manifest.version.commit);
  if(await readBundle(installed)){
    await pointTo(dataDir,manifest.version.commit);
    return {status:'current',commit:manifest.version.commit};
  }

  await fs.mkdir(base,{recursive:true});
  const suffix=crypto.randomBytes(6).toString('hex');
  const partial=path.join(base,`.partial-${suffix}.tar.gz`);
  const unpack=path.join(base,`.unpack-${suffix}`);
  try{
    const res=await fetchImpl(new URL(manifest.url,manifestUrl),{signal:AbortSignal.timeout(TIMEOUT_MS),cache:'no-store'});
    if(!res.ok)return {status:'unreachable',reason:`editor HTTP ${res.status}`};
    await downloadTo(res,partial);
    const buffer=await fs.readFile(partial);
    verifyTarball(buffer,manifest);
    await fs.mkdir(unpack,{recursive:true});
    await runTar(['-xzf',partial,'-C',unpack,'--no-same-owner']);
    await fs.access(path.join(unpack,'index.html'));
    await fs.writeFile(path.join(unpack,MARKER),JSON.stringify({
      commit:manifest.version.commit,built:manifest.version.built,sha256:manifest.sha256,
      min_shell:manifest.min_shell,server_api:manifest.server_api,
    },null,2));
    await fs.rename(unpack,installed);
    await pointTo(dataDir,manifest.version.commit);
    await pruneBundles(base,dataDir);
    return {status:'installed',commit:manifest.version.commit};
  }catch(error){
    return {status:'failed',reason:error.message};
  }finally{
    await fs.rm(partial,{force:true});
    await fs.rm(unpack,{recursive:true,force:true});
  }
};

// Keeps the bundle the manifest names and the one before it, and removes every other bundle folder.
const pruneBundles=async(base,dataDir)=>{
  const pointer=await readPointer(dataDir);
  const keep=new Set([pointer.current,pointer.previous].filter(Boolean));
  const entries=await fs.readdir(base,{withFileTypes:true});
  for(const e of entries)if(e.isDirectory()&&!e.name.startsWith('.')&&!keep.has(e.name))await fs.rm(path.join(base,e.name),{recursive:true,force:true});
};

// Command line used by the desktop shell, which needs the web root before the server starts:
//   node server-updates.js select <dataDir> <bundledRoot>   prints the root to serve
//   node server-updates.js discard <dataDir> <dir>          removes a bundle that failed to start
const isMain=process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href;
if(isMain){
  const [command,dataDir,target]=process.argv.slice(2);
  const shellVersion=process.env.WELCOME_SHELL_VERSION;
  if(command==='select'){
    process.stdout.write(await chooseEditorRoot({dataDir,bundledRoot:target,shellVersion})+'\n');
  }else if(command==='discard'){
    await discardBundle({dataDir,dir:target});
  }else{
    console.error('usage: node server-updates.js select|discard <dataDir> <path>');
    process.exit(2);
  }
}
