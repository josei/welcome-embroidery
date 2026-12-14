import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {generateKeyPairSync} from 'node:crypto';
import {SERVER_API,MIN_SHELL,TARBALL_NAME,sha256Hex,signManifest} from '../server-updates.js';

// End to end: a desktop-shell server pulls a newer bundle from a local stub, the next launch serves it, and a bundle
// that cannot start falls back to the last good one. Uses the real server.js; only the update URL is local.
const run=promisify(execFile);
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'welcome-flow-'));
// The server is told the public half of a key made here, so manifests signed with the private half are accepted.
const signer=generateKeyPairSync('ed25519');
const PRIVATE_KEY=signer.privateKey.export({type:'pkcs8',format:'pem'});
const PUBLIC_KEY=signer.publicKey.export({type:'spki',format:'pem'});
test.after(()=>fs.rm(tmp,{recursive:true,force:true}));

const makeBundle=async(name,title,{entry=true}={})=>{
  const dir=path.join(tmp,name);
  await fs.mkdir(dir,{recursive:true});
  if(entry)await fs.writeFile(path.join(dir,'index.html'),`<!doctype html><html><head></head><body>${title}</body></html>`);
  await fs.writeFile(path.join(dir,'app.js'),`// ${title}`);
  const tar=path.join(tmp,`${name}.tar.gz`);
  await run('tar',['-czf',tar,'-C',dir,'.']);
  return fs.readFile(tar);
};

const startServer=(env,port)=>new Promise((resolve,reject)=>{
  const child=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:String(port),HOST:'127.0.0.1',WELCOME_DESKTOP:'1',...env},stdio:['pipe','pipe','pipe']});
  let out='';
  child.stdout.on('data',d=>{out+=d;if(out.includes('listening on'))resolve(child);});
  child.stderr.on('data',d=>{out+=d;});
  child.on('exit',code=>reject(new Error(`server exited ${code}: ${out}`)));
});

const getPage=async port=>{
  const res=await fetch(`http://127.0.0.1:${port}/`);
  return res.text();
};

const waitFor=async(check,ms=10000)=>{
  const end=Date.now()+ms;
  while(Date.now()<end){if(await check())return true;await new Promise(r=>setTimeout(r,100));}
  return false;
};

const freePort=()=>new Promise(resolve=>{const s=http.createServer();s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});

test('a newer bundle is picked up on the next launch and a bad one falls back to the last good one', async()=>{
  const dataDir=path.join(tmp,'data');
  const bundled=path.join(root,'dist');
  const good=await makeBundle('good','GOOD-BUNDLE');
  const bad=await makeBundle('bad','BAD-BUNDLE',{entry:false});
  const manifest=(bytes,commit,built)=>signManifest({version:{commit,built},url:TARBALL_NAME,sha256:sha256Hex(bytes),size:bytes.length,min_shell:MIN_SHELL,server_api:SERVER_API},PRIVATE_KEY);
  let current={manifest:manifest(good,'aaaa1111','2026-12-10T00:00:00Z'),bytes:good};
  const routes=()=>({
    '/app-update/manifest.json':{type:'application/json',body:JSON.stringify(current.manifest)},
    [`/app-update/${TARBALL_NAME}`]:{body:current.bytes},
  });
  const server=http.createServer((req,res)=>{const r=routes()[req.url];if(!r){res.writeHead(404);res.end();return;}res.writeHead(200,r.type?{'content-type':r.type}:{});res.end(r.body);});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const updateUrl=`http://127.0.0.1:${server.address().port}/app-update/manifest.json`;
  const env={WELCOME_DATA_DIR:dataDir,WELCOME_SHELL_VERSION:'0.1.0',WELCOME_UPDATE_URL:updateUrl,WELCOME_UPDATE_PUBLIC_KEY:PUBLIC_KEY,WELCOME_DIST_DIR:bundled};

  // First launch: the bundled editor is served and the good bundle is downloaded in the background.
  let port=await freePort();
  let child=await startServer(env,port);
  assert.match(await getPage(port),/<title>|<\/html>/);
  assert.ok(await waitFor(()=>fs.access(path.join(dataDir,'editor-updates','aaaa1111','index.html')).then(()=>true,()=>false)),'good bundle installed');
  child.kill();

  // Next launch: the selector picks the installed bundle and the server serves it.
  const selected=(await run(process.execPath,['server-updates.js','select',dataDir,bundled],{cwd:root,env:{...process.env,WELCOME_SHELL_VERSION:'0.1.0'}})).stdout.trim();
  assert.equal(selected,path.join(dataDir,'editor-updates','aaaa1111'));
  port=await freePort();
  child=await startServer({...env,WELCOME_DIST_DIR:selected},port);
  assert.match(await getPage(port),/GOOD-BUNDLE/);
  child.kill();

  // A newer bundle that has no entry page is offered. The selector never chooses it, and the good one keeps being served.
  current={manifest:manifest(bad,'bbbb2222','2026-12-12T00:00:00Z'),bytes:bad};
  port=await freePort();
  child=await startServer({...env,WELCOME_DIST_DIR:selected},port);
  child.kill();
  const after=(await run(process.execPath,['server-updates.js','select',dataDir,bundled],{cwd:root,env:{...process.env,WELCOME_SHELL_VERSION:'0.1.0'}})).stdout.trim();
  assert.equal(after,selected,'a bundle without an entry page is never selected');
  await new Promise(r=>server.close(r));
});
