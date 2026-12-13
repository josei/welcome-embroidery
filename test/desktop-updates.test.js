import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {Readable} from 'node:stream';
import {
  checkForEditorUpdate,chooseEditorRoot,compareVersions,compatibilityProblem,manifestProblem,
  sha256Hex,verifyTarball,discardBundle,SERVER_API,MIN_SHELL,TARBALL_NAME,
} from '../server-updates.js';

const run=promisify(execFile);
const URL_BASE='https://updates.example.test/app-update/';
const COMMIT_OLD='1111111aaaaaaa',COMMIT_NEW='2222222bbbbbbb';
const SHELL='0.1.0';

// Builds a tarball of a fixture editor. Pass files without index.html to make a bundle that cannot start.
const makeTarball=async(files)=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'welcome-bundle-'));
  for(const [name,text] of Object.entries(files)){
    await fs.mkdir(path.dirname(path.join(dir,'src',name)),{recursive:true});
    await fs.writeFile(path.join(dir,'src',name),text);
  }
  const out=path.join(dir,'out.tar.gz');
  await run('tar',['-czf',out,'-C',path.join(dir,'src'),'.']);
  const bytes=await fs.readFile(out);
  await fs.rm(dir,{recursive:true,force:true});
  return bytes;
};

const manifestFor=(bytes,commit,built,overrides={})=>({
  version:{commit,built},url:TARBALL_NAME,sha256:sha256Hex(bytes),size:bytes.length,
  min_shell:MIN_SHELL,server_api:SERVER_API,...overrides,
});

// A fake network: serves a manifest and a tarball, and records the requests made.
const network=({manifest,bytes,manifestStatus=200,truncate=false})=>{
  const requests=[];
  const fetchImpl=async(url)=>{
    requests.push(String(url));
    if(String(url)===URL_BASE+'manifest.json'){
      if(manifestStatus!==200)return {ok:false,status:manifestStatus};
      return {ok:true,status:200,json:async()=>manifest};
    }
    const body=truncate?bytes.subarray(0,bytes.length-10):bytes;
    return {ok:true,status:200,body:Readable.from([body])};
  };
  return {fetchImpl,requests};
};

const tempDirs=[];
const tempData=async()=>{const d=await fs.mkdtemp(path.join(os.tmpdir(),'welcome-data-'));tempDirs.push(d);return d;};
test.after(async()=>{for(const d of tempDirs)await fs.rm(d,{recursive:true,force:true});});

const fixtureBundle=(label)=>({'index.html':`<!doctype html><title>${label}</title>`,'app.js':`// ${label}`});
const bundledRoot=()=>'/fixture/bundled/dist';

test('versions compare numerically, not as text', ()=>{
  assert.ok(compareVersions('0.10.0','0.9.0')>0);
  assert.equal(compareVersions('1.2.3','1.2.3'),0);
  assert.throws(()=>compareVersions('x','1.0.0'));
});

test('a bundle needing a newer desktop app is not compatible', ()=>{
  const m={min_shell:'0.2.0',server_api:SERVER_API};
  assert.match(compatibilityProblem(m,{shellVersion:'0.1.0'}),/0\.2\.0 or newer/);
  assert.equal(compatibilityProblem(m,{shellVersion:'0.2.0'}),null);
});

test('a bundle for another server API is not compatible', ()=>{
  const m={min_shell:'0.1.0',server_api:SERVER_API+1};
  assert.match(compatibilityProblem(m,{shellVersion:'0.1.0'}),/server API/);
});

test('a manifest with a missing or malformed field is rejected', ()=>{
  const good={version:{commit:COMMIT_NEW,built:'2026-12-13T00:00:00Z'},url:TARBALL_NAME,sha256:'a'.repeat(64),size:10,min_shell:'0.1.0',server_api:SERVER_API};
  assert.equal(manifestProblem(good),null);
  assert.ok(manifestProblem({...good,sha256:'xyz'}));
  assert.ok(manifestProblem({...good,url:'../escape.tar.gz'}));
  assert.ok(manifestProblem({...good,size:0}));
});

test('a download with a different hash or length is rejected', async()=>{
  const bytes=await makeTarball(fixtureBundle('new'));
  const m=manifestFor(bytes,COMMIT_NEW,'2026-12-13T10:00:00Z');
  verifyTarball(bytes,m);
  const changed=Buffer.from(bytes);changed[changed.length-1]^=1;
  assert.throws(()=>verifyTarball(changed,m),/SHA-256/);
  assert.throws(()=>verifyTarball(bytes.subarray(0,bytes.length-10),m),/bytes/);
});

test('a newer compatible bundle is downloaded, verified and chosen', async()=>{
  const dataDir=await tempData();
  const bytes=await makeTarball(fixtureBundle('new'));
  const {fetchImpl}=network({manifest:manifestFor(bytes,COMMIT_NEW,'2026-12-13T10:00:00Z'),bytes});
  const result=await checkForEditorUpdate({dataDir,shellVersion:SHELL,manifestUrl:URL_BASE+'manifest.json',fetchImpl});
  assert.deepEqual(result,{status:'installed',commit:COMMIT_NEW});
  const root=await chooseEditorRoot({dataDir,bundledRoot:bundledRoot(),shellVersion:SHELL});
  assert.equal(root,path.join(dataDir,'editor-updates',COMMIT_NEW));
  assert.match(await fs.readFile(path.join(root,'index.html'),'utf8'),/new/);
  const leftovers=(await fs.readdir(path.join(dataDir,'editor-updates'))).filter(n=>n.startsWith('.'));
  assert.deepEqual(leftovers,[],'partial downloads are removed');
});

test('a bundle needing a newer desktop app is skipped without downloading it', async()=>{
  const dataDir=await tempData();
  const bytes=await makeTarball(fixtureBundle('future'));
  const manifest=manifestFor(bytes,COMMIT_NEW,'2026-12-13T10:00:00Z',{min_shell:'9.0.0'});
  const {fetchImpl,requests}=network({manifest,bytes});
  const result=await checkForEditorUpdate({dataDir,shellVersion:SHELL,manifestUrl:URL_BASE+'manifest.json',fetchImpl});
  assert.equal(result.status,'skipped');
  assert.equal(requests.length,1,'only the manifest was requested');
  assert.equal(await chooseEditorRoot({dataDir,bundledRoot:bundledRoot(),shellVersion:SHELL}),bundledRoot());
});

test('a bundle for another server API is skipped', async()=>{
  const dataDir=await tempData();
  const bytes=await makeTarball(fixtureBundle('other-api'));
  const manifest=manifestFor(bytes,COMMIT_NEW,'2026-12-13T10:00:00Z',{server_api:SERVER_API+1});
  const {fetchImpl}=network({manifest,bytes});
  const result=await checkForEditorUpdate({dataDir,shellVersion:SHELL,manifestUrl:URL_BASE+'manifest.json',fetchImpl});
  assert.equal(result.status,'skipped');
});

test('a truncated download is rejected and removed, and the bundled editor is kept', async()=>{
  const dataDir=await tempData();
  const bytes=await makeTarball(fixtureBundle('new'));
  const {fetchImpl}=network({manifest:manifestFor(bytes,COMMIT_NEW,'2026-12-13T10:00:00Z'),bytes,truncate:true});
  const result=await checkForEditorUpdate({dataDir,shellVersion:SHELL,manifestUrl:URL_BASE+'manifest.json',fetchImpl});
  assert.equal(result.status,'failed');
  assert.deepEqual((await fs.readdir(path.join(dataDir,'editor-updates'))),[]);
  assert.equal(await chooseEditorRoot({dataDir,bundledRoot:bundledRoot(),shellVersion:SHELL}),bundledRoot());
});

test('a hash mismatch with the right length is rejected', async()=>{
  const dataDir=await tempData();
  const good=await makeTarball(fixtureBundle('new'));
  const other=await makeTarball(fixtureBundle('tampered'));
  const manifest=manifestFor(good,COMMIT_NEW,'2026-12-13T10:00:00Z');
  const {fetchImpl}=network({manifest,bytes:other});
  const result=await checkForEditorUpdate({dataDir,shellVersion:SHELL,manifestUrl:URL_BASE+'manifest.json',fetchImpl});
  assert.equal(result.status,'failed');
  assert.match(result.reason,/SHA-256|bytes/);
});

test('an unpacked bundle without index.html is rejected and never chosen', async()=>{
  const dataDir=await tempData();
  const bytes=await makeTarball({'app.js':'// no entry page'});
  const {fetchImpl}=network({manifest:manifestFor(bytes,COMMIT_NEW,'2026-12-13T10:00:00Z'),bytes});
  const result=await checkForEditorUpdate({dataDir,shellVersion:SHELL,manifestUrl:URL_BASE+'manifest.json',fetchImpl});
  assert.equal(result.status,'failed');
  assert.equal(await chooseEditorRoot({dataDir,bundledRoot:bundledRoot(),shellVersion:SHELL}),bundledRoot());
});

test('the newest installed bundle is chosen, and the one before it is kept', async()=>{
  const dataDir=await tempData();
  const older=await makeTarball(fixtureBundle('older'));
  const newer=await makeTarball(fixtureBundle('newer'));
  const third=await makeTarball(fixtureBundle('third'));
  const install=async(bytes,commit,built)=>{
    const {fetchImpl}=network({manifest:manifestFor(bytes,commit,built),bytes});
    return checkForEditorUpdate({dataDir,shellVersion:SHELL,manifestUrl:URL_BASE+'manifest.json',fetchImpl});
  };
  await install(older,'aaaaaaa1','2026-12-01T00:00:00Z');
  await install(newer,'aaaaaaa2','2026-12-10T00:00:00Z');
  await install(third,'aaaaaaa3','2026-12-12T00:00:00Z');
  const root=await chooseEditorRoot({dataDir,bundledRoot:bundledRoot(),shellVersion:SHELL});
  assert.equal(path.basename(root),'aaaaaaa3');
  const kept=(await fs.readdir(path.join(dataDir,'editor-updates'))).sort();
  assert.deepEqual(kept,['aaaaaaa2','aaaaaaa3']);
});

test('a bundle installed with a newer desktop app is not chosen by an older shell', async()=>{
  const dataDir=await tempData();
  const bytes=await makeTarball(fixtureBundle('new'));
  const {fetchImpl}=network({manifest:manifestFor(bytes,COMMIT_NEW,'2026-12-13T10:00:00Z'),bytes});
  await checkForEditorUpdate({dataDir,shellVersion:'1.0.0',manifestUrl:URL_BASE+'manifest.json',fetchImpl});
  const marker=JSON.parse(await fs.readFile(path.join(dataDir,'editor-updates',COMMIT_NEW,'bundle.json'),'utf8'));
  marker.min_shell='0.5.0';
  await fs.writeFile(path.join(dataDir,'editor-updates',COMMIT_NEW,'bundle.json'),JSON.stringify(marker));
  assert.equal(await chooseEditorRoot({dataDir,bundledRoot:bundledRoot(),shellVersion:'0.1.0'}),bundledRoot());
  assert.equal(await chooseEditorRoot({dataDir,bundledRoot:bundledRoot(),shellVersion:'1.0.0'}),path.join(dataDir,'editor-updates',COMMIT_NEW));
});

test('an unreachable manifest leaves the bundled editor in place without an error', async()=>{
  const dataDir=await tempData();
  const fetchImpl=async()=>{throw new Error('offline');};
  const result=await checkForEditorUpdate({dataDir,shellVersion:SHELL,manifestUrl:URL_BASE+'manifest.json',fetchImpl});
  assert.equal(result.status,'unreachable');
  assert.equal(await chooseEditorRoot({dataDir,bundledRoot:bundledRoot(),shellVersion:SHELL}),bundledRoot());
});

test('an empty manifest URL turns updates off', async()=>{
  const result=await checkForEditorUpdate({dataDir:await tempData(),shellVersion:SHELL,manifestUrl:'',fetchImpl:async()=>{throw new Error('should not fetch');}});
  assert.equal(result.status,'disabled');
});

test('discarding a bundle removes only folders inside the updates folder', async()=>{
  const dataDir=await tempData();
  const inside=path.join(dataDir,'editor-updates',COMMIT_OLD);
  await fs.mkdir(inside,{recursive:true});
  await discardBundle({dataDir,dir:inside});
  await assert.rejects(fs.access(inside));
  await assert.rejects(discardBundle({dataDir,dir:path.join(dataDir,'..')}),/outside/);
});
