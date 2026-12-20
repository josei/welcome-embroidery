import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {Readable} from 'node:stream';
import {generateKeyPairSync} from 'node:crypto';
import {
  checkForEditorUpdate,chooseEditorRoot,compareVersions,compatibilityProblem,manifestProblem,
  sha256Hex,verifyTarball,discardBundle,signManifest,signatureProblem,SERVER_API,MIN_SHELL,TARBALL_NAME,
} from '../server-updates.js';

const run=promisify(execFile);
const URL_BASE='https://updates.example.test/app-update/';
const COMMIT_OLD='1111111aaaaaaa',COMMIT_NEW='2222222bbbbbbb';
const SHELL='0.1.0';
const DAY=24*60*60*1000;
// Keys made for this test file only. The shipped public key is a placeholder until the publisher generates one.
const signer=generateKeyPairSync('ed25519');
const TEST_PRIVATE=signer.privateKey.export({type:'pkcs8',format:'pem'});
const TEST_PUBLIC=signer.publicKey.export({type:'spki',format:'pem'});
const OTHER=generateKeyPairSync('ed25519');
const OTHER_PRIVATE=OTHER.privateKey.export({type:'pkcs8',format:'pem'});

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

const unsignedManifest=(bytes,commit,built,overrides={})=>({
  version:{commit,built},url:TARBALL_NAME,sha256:sha256Hex(bytes),size:bytes.length,
  min_shell:MIN_SHELL,server_api:SERVER_API,...overrides,
});
const manifestFor=(bytes,commit,built,overrides={})=>signManifest(unsignedManifest(bytes,commit,built,overrides),TEST_PRIVATE);

// Runs the update check against the test key; every other option is passed through unchanged.
const check=options=>checkForEditorUpdate({publicKeyPem:TEST_PUBLIC,...options});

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
  const result=await check({dataDir,shellVersion:SHELL,manifestUrl:URL_BASE+'manifest.json',fetchImpl});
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
  const result=await check({dataDir,shellVersion:SHELL,manifestUrl:URL_BASE+'manifest.json',fetchImpl});
  assert.equal(result.status,'skipped');
  assert.equal(requests.length,1,'only the manifest was requested');
  assert.equal(await chooseEditorRoot({dataDir,bundledRoot:bundledRoot(),shellVersion:SHELL}),bundledRoot());
});

test('a bundle for another server API is skipped', async()=>{
  const dataDir=await tempData();
  const bytes=await makeTarball(fixtureBundle('other-api'));
  const manifest=manifestFor(bytes,COMMIT_NEW,'2026-12-13T10:00:00Z',{server_api:SERVER_API+1});
  const {fetchImpl}=network({manifest,bytes});
  const result=await check({dataDir,shellVersion:SHELL,manifestUrl:URL_BASE+'manifest.json',fetchImpl});
  assert.equal(result.status,'skipped');
});

test('a truncated download is rejected and removed, and the bundled editor is kept', async()=>{
  const dataDir=await tempData();
  const bytes=await makeTarball(fixtureBundle('new'));
  const {fetchImpl}=network({manifest:manifestFor(bytes,COMMIT_NEW,'2026-12-13T10:00:00Z'),bytes,truncate:true});
  const result=await check({dataDir,shellVersion:SHELL,manifestUrl:URL_BASE+'manifest.json',fetchImpl});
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
  const result=await check({dataDir,shellVersion:SHELL,manifestUrl:URL_BASE+'manifest.json',fetchImpl});
  assert.equal(result.status,'failed');
  assert.match(result.reason,/SHA-256|bytes/);
});

test('an unpacked bundle without index.html is rejected and never chosen', async()=>{
  const dataDir=await tempData();
  const bytes=await makeTarball({'app.js':'// no entry page'});
  const {fetchImpl}=network({manifest:manifestFor(bytes,COMMIT_NEW,'2026-12-13T10:00:00Z'),bytes});
  const result=await check({dataDir,shellVersion:SHELL,manifestUrl:URL_BASE+'manifest.json',fetchImpl});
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
    return check({dataDir,shellVersion:SHELL,manifestUrl:URL_BASE+'manifest.json',fetchImpl});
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
  await check({dataDir,shellVersion:'1.0.0',manifestUrl:URL_BASE+'manifest.json',fetchImpl});
  const marker=JSON.parse(await fs.readFile(path.join(dataDir,'editor-updates',COMMIT_NEW,'bundle.json'),'utf8'));
  marker.min_shell='0.5.0';
  await fs.writeFile(path.join(dataDir,'editor-updates',COMMIT_NEW,'bundle.json'),JSON.stringify(marker));
  assert.equal(await chooseEditorRoot({dataDir,bundledRoot:bundledRoot(),shellVersion:'0.1.0'}),bundledRoot());
  assert.equal(await chooseEditorRoot({dataDir,bundledRoot:bundledRoot(),shellVersion:'1.0.0'}),path.join(dataDir,'editor-updates',COMMIT_NEW));
});

test('an unreachable manifest leaves the bundled editor in place without an error', async()=>{
  const dataDir=await tempData();
  const fetchImpl=async()=>{throw new Error('offline');};
  const result=await check({dataDir,shellVersion:SHELL,manifestUrl:URL_BASE+'manifest.json',fetchImpl});
  assert.equal(result.status,'unreachable');
  assert.equal(await chooseEditorRoot({dataDir,bundledRoot:bundledRoot(),shellVersion:SHELL}),bundledRoot());
});

test('an empty manifest URL turns updates off', async()=>{
  const result=await check({dataDir:await tempData(),shellVersion:SHELL,manifestUrl:'',fetchImpl:async()=>{throw new Error('should not fetch');}});
  assert.equal(result.status,'disabled');
});

test('with the update check switched off, no request is made on launch', async()=>{
  const dataDir=await tempData();
  await fs.writeFile(path.join(dataDir,'update-check.json'),JSON.stringify({enabled:false}));
  const fetchImpl=async()=>{throw new Error('should not fetch');};
  const result=await check({dataDir,shellVersion:SHELL,manifestUrl:URL_BASE+'manifest.json',fetchImpl});
  assert.equal(result.status,'off');
});

test('with the update check switched on, or no saved choice, the manifest is still fetched', async()=>{
  const bytes=await makeTarball({'index.html':'<!doctype html>'});
  for(const saved of [{enabled:true},null]){
    const dataDir=await tempData();
    if(saved)await fs.writeFile(path.join(dataDir,'update-check.json'),JSON.stringify(saved));
    const {fetchImpl,requests}=network({manifest:manifestFor(bytes,COMMIT_NEW,new Date().toISOString())
      ,bytes});
    const result=await check({dataDir,shellVersion:SHELL,manifestUrl:URL_BASE+'manifest.json',fetchImpl});
    assert.equal(result.status,'installed');
    assert.equal(requests[0],URL_BASE+'manifest.json');
  }
});

test('discarding a bundle removes only folders inside the updates folder', async()=>{
  const dataDir=await tempData();
  const inside=path.join(dataDir,'editor-updates',COMMIT_OLD);
  await fs.mkdir(inside,{recursive:true});
  await discardBundle({dataDir,dir:inside});
  await assert.rejects(fs.access(inside));
  await assert.rejects(discardBundle({dataDir,dir:path.join(dataDir,'..')}),/outside/);
});

test('a manifest that is unsigned, altered or signed by another key installs nothing', async()=>{
  const bytes=await makeTarball(fixtureBundle('new'));
  const signed=manifestFor(bytes,COMMIT_NEW,'2026-12-13T10:00:00Z');
  const {signature,...unsigned}=signed;
  const otherKey=signManifest(unsignedManifest(bytes,COMMIT_NEW,'2026-12-13T10:00:00Z'),OTHER_PRIVATE);
  const cases={
    unsigned,
    'altered hash':{...signed,sha256:sha256Hex(await makeTarball(fixtureBundle('swapped')))},
    'altered date':{...signed,version:{...signed.version,built:'2026-12-13T11:00:00Z'}},
    'another key':otherKey,
  };
  for(const [label,manifest] of Object.entries(cases)){
    const dataDir=await tempData();
    const {fetchImpl,requests}=network({manifest,bytes});
    const result=await check({dataDir,shellVersion:SHELL,manifestUrl:URL_BASE+'manifest.json',fetchImpl});
    assert.equal(result.status,'skipped',label);
    assert.match(result.reason,/signed|signature/,label);
    assert.equal(requests.length,1,`${label}: the tarball is never requested`);
    assert.equal(await chooseEditorRoot({dataDir,bundledRoot:bundledRoot(),shellVersion:SHELL}),bundledRoot(),label);
  }
});

test('with no shipped public key, every manifest is refused', async()=>{
  const bytes=await makeTarball(fixtureBundle('new'));
  const manifest=manifestFor(bytes,COMMIT_NEW,'2026-12-13T10:00:00Z');
  assert.match(signatureProblem(manifest,null),/no update signing key/);
  const {fetchImpl,requests}=network({manifest,bytes});
  const result=await checkForEditorUpdate({dataDir:await tempData(),shellVersion:SHELL,manifestUrl:URL_BASE+'manifest.json',fetchImpl});
  assert.equal(result.status,'skipped');
  assert.equal(requests.length,1);
});

test('a correctly signed manifest with a matching tarball installs', async()=>{
  const dataDir=await tempData();
  const bytes=await makeTarball(fixtureBundle('signed'));
  const manifest=manifestFor(bytes,COMMIT_NEW,'2026-12-13T10:00:00Z');
  assert.equal(signatureProblem(manifest,TEST_PUBLIC),null);
  const {fetchImpl}=network({manifest,bytes});
  assert.deepEqual(await check({dataDir,shellVersion:SHELL,manifestUrl:URL_BASE+'manifest.json',fetchImpl}),{status:'installed',commit:COMMIT_NEW});
});

test('a signed manifest over a tampered tarball is rejected', async()=>{
  const dataDir=await tempData();
  const good=await makeTarball(fixtureBundle('signed'));
  const tampered=await makeTarball(fixtureBundle('tampered'));
  const {fetchImpl}=network({manifest:manifestFor(good,COMMIT_NEW,'2026-12-13T10:00:00Z'),bytes:tampered});
  const result=await check({dataDir,shellVersion:SHELL,manifestUrl:URL_BASE+'manifest.json',fetchImpl});
  assert.equal(result.status,'failed');
  assert.deepEqual(await fs.readdir(path.join(dataDir,'editor-updates')),[]);
});

test('a bundle dated more than a day ahead is rejected, and one within a day is accepted', async()=>{
  const dataDir=await tempData();
  const bytes=await makeTarball(fixtureBundle('future'));
  const twoDays=new Date(Date.now()+2*DAY).toISOString();
  const {fetchImpl,requests}=network({manifest:manifestFor(bytes,COMMIT_NEW,twoDays),bytes});
  const result=await check({dataDir,shellVersion:SHELL,manifestUrl:URL_BASE+'manifest.json',fetchImpl});
  assert.equal(result.status,'skipped');
  assert.match(result.reason,/ahead/);
  assert.equal(requests.length,1,'the future-dated bundle is not downloaded');

  const soon=new Date(Date.now()+DAY/2).toISOString();
  const {fetchImpl:fetchSoon}=network({manifest:manifestFor(bytes,COMMIT_NEW,soon),bytes});
  assert.equal((await check({dataDir,shellVersion:SHELL,manifestUrl:URL_BASE+'manifest.json',fetchImpl:fetchSoon})).status,'installed');
});

test('a bundle whose installed date moved into the future is not chosen', async()=>{
  const dataDir=await tempData();
  const bytes=await makeTarball(fixtureBundle('new'));
  const {fetchImpl}=network({manifest:manifestFor(bytes,COMMIT_NEW,new Date(Date.now()-DAY).toISOString()),bytes});
  await check({dataDir,shellVersion:SHELL,manifestUrl:URL_BASE+'manifest.json',fetchImpl});
  const markerPath=path.join(dataDir,'editor-updates',COMMIT_NEW,'bundle.json');
  const marker=JSON.parse(await fs.readFile(markerPath,'utf8'));
  marker.built=new Date(Date.now()+3*DAY).toISOString();
  await fs.writeFile(markerPath,JSON.stringify(marker));
  assert.equal(await chooseEditorRoot({dataDir,bundledRoot:bundledRoot(),shellVersion:SHELL}),bundledRoot());
});

test('the bundle the manifest names is served, even when an older one is dated later', async()=>{
  const dataDir=await tempData();
  const install=async(name,commit,built)=>{
    const bytes=await makeTarball(fixtureBundle(name));
    const {fetchImpl}=network({manifest:manifestFor(bytes,commit,built),bytes});
    return check({dataDir,shellVersion:SHELL,manifestUrl:URL_BASE+'manifest.json',fetchImpl});
  };
  await install('named','bbbbbbb1','2026-12-13T00:00:00Z');
  await install('dated-later','bbbbbbb2','2026-12-01T00:00:00Z');
  assert.equal(path.basename(await chooseEditorRoot({dataDir,bundledRoot:bundledRoot(),shellVersion:SHELL})),'bbbbbbb2');
  // Re-verifying the earlier bundle makes it the one named again, and the newer one is kept as the previous.
  const again=await makeTarball(fixtureBundle('named'));
  const {fetchImpl}=network({manifest:manifestFor(again,'bbbbbbb1','2026-12-13T00:00:00Z'),bytes:again});
  assert.equal((await check({dataDir,shellVersion:SHELL,manifestUrl:URL_BASE+'manifest.json',fetchImpl})).status,'current');
  assert.equal(path.basename(await chooseEditorRoot({dataDir,bundledRoot:bundledRoot(),shellVersion:SHELL})),'bbbbbbb1');
});

test('pruning keeps the named bundle and the one before it, and no other', async()=>{
  const dataDir=await tempData();
  const install=async(commit,built)=>{
    const bytes=await makeTarball(fixtureBundle(commit));
    const {fetchImpl}=network({manifest:manifestFor(bytes,commit,built),bytes});
    return check({dataDir,shellVersion:SHELL,manifestUrl:URL_BASE+'manifest.json',fetchImpl});
  };
  await install('ccccccc1','2026-12-01T00:00:00Z');
  await install('ccccccc2','2026-12-05T00:00:00Z');
  await install('ccccccc3','2026-12-03T00:00:00Z');
  assert.deepEqual((await fs.readdir(path.join(dataDir,'editor-updates'))).sort(),['ccccccc2','ccccccc3']);
  assert.equal(path.basename(await chooseEditorRoot({dataDir,bundledRoot:bundledRoot(),shellVersion:SHELL})),'ccccccc3');
});

test('a named bundle that cannot be read falls back to the previous one', async()=>{
  const dataDir=await tempData();
  const install=async(commit)=>{
    const bytes=await makeTarball(fixtureBundle(commit));
    const {fetchImpl}=network({manifest:manifestFor(bytes,commit,'2026-12-13T00:00:00Z'),bytes});
    return check({dataDir,shellVersion:SHELL,manifestUrl:URL_BASE+'manifest.json',fetchImpl});
  };
  await install('ddddddd1');
  await install('ddddddd2');
  await discardBundle({dataDir,dir:path.join(dataDir,'editor-updates','ddddddd2')});
  assert.equal(path.basename(await chooseEditorRoot({dataDir,bundledRoot:bundledRoot(),shellVersion:SHELL})),'ddddddd1');
});
