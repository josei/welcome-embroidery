import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import {execFile,spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import {generateKeyPairSync} from 'node:crypto';
import {signManifest,sha256Hex,MIN_SHELL,SERVER_API,TARBALL_NAME} from '../server-updates.js';

// The desktop shell starts server.js with WELCOME_DESKTOP=1 and its version. At startup the server asks an update host
// for a manifest and, when the manifest names a commit it does not have, for the tarball. These tests run the real
// server against a stand-in host and record every request it makes, so a change that adds a header, a query string,
// a cookie or an extra request fails here.

const run=promisify(execFile);
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const SHELL='0.1.0';
const COMMIT_INSTALLED='1111111aaaaaaa',COMMIT_NEW='2222222bbbbbbb';
// Headers the server's request carries. The client adds host and connection to every request itself; they are not
// part of what the server chooses to send, so they are left out of the comparison.
const EXPECTED_HEADERS=['accept','accept-language','accept-encoding','cache-control','pragma','sec-fetch-mode','user-agent'];
const TRANSPORT_HEADERS=['host','connection'];
const SETTLE_MS=1500;
const WAIT_MS=20000;

const {privateKey,publicKey}=generateKeyPairSync('ed25519');
const privateKeyPem=privateKey.export({type:'pkcs8',format:'pem'});
const publicKeyPem=publicKey.export({type:'spki',format:'pem'});

// A tarball holding an editor with an index.html, so the server can unpack and install it.
const makeTarball=async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'welcome-update-src-'));
  try{
    await fs.writeFile(path.join(dir,'index.html'),'<!doctype html><title>stand-in editor</title>');
    const out=path.join(dir,'..',path.basename(dir)+'.tar.gz');
    await run('tar',['-czf',out,'-C',dir,'.']);
    const bytes=await fs.readFile(out);
    await fs.rm(out,{force:true});
    return bytes;
  }finally{await fs.rm(dir,{recursive:true,force:true});}
};

const signedManifest=(bytes,commit)=>signManifest({
  version:{commit,built:new Date().toISOString()},url:TARBALL_NAME,sha256:sha256Hex(bytes),size:bytes.length,
  min_shell:MIN_SHELL,server_api:SERVER_API,
},privateKeyPem);

// A stand-in update host. It serves the manifest and tarball it was given, answers 404 to anything else, and
// records every request it receives.
const startHost=async({manifest,bytes})=>{
  const requests=[];
  const server=http.createServer((req,res)=>{
    requests.push({method:req.method,url:req.url,headers:req.headers});
    if(req.url==='/app-update/manifest.json'&&manifest){
      res.writeHead(200,{'content-type':'application/json'});
      res.end(JSON.stringify(manifest));
    }else if(req.url===`/app-update/${TARBALL_NAME}`&&bytes){
      res.writeHead(200,{'content-type':'application/gzip'});
      res.end(bytes);
    }else{
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  return {server,requests,port:server.address().port};
};

const freePort=()=>new Promise((resolve,reject)=>{
  const s=net.createServer();
  s.unref();
  s.on('error',reject);
  s.listen(0,'127.0.0.1',()=>{const {port}=s.address();s.close(()=>resolve(port));});
});

const waitFor=async(predicate,ms)=>{
  const end=Date.now()+ms;
  while(Date.now()<end){
    if(predicate())return;
    await new Promise(r=>setTimeout(r,50));
  }
};

// Starts server.js the way the desktop shell does, runs the startup update check against the stand-in host, and
// returns the requests the host recorded once the check has gone quiet.
const runServerAgainstHost=async({host,expectedRequests,installed=[]}) =>{
  const dataDir=await fs.mkdtemp(path.join(os.tmpdir(),'welcome-update-data-'));
  for(const commit of installed){
    const dir=path.join(dataDir,'editor-updates',commit);
    await fs.mkdir(dir,{recursive:true});
    await fs.writeFile(path.join(dir,'index.html'),'<!doctype html>');
    await fs.writeFile(path.join(dir,'bundle.json'),JSON.stringify({
      commit,built:new Date().toISOString(),min_shell:MIN_SHELL,server_api:SERVER_API,
    }));
  }
  const port=await freePort();
  const child=spawn(process.execPath,['server.js'],{
    cwd:root,
    stdio:['pipe','pipe','pipe'],
    env:{
      ...process.env,
      PORT:String(port),
      HOST:'127.0.0.1',
      WELCOME_DESKTOP:'1',
      WELCOME_DATA_DIR:dataDir,
      WELCOME_SHELL_VERSION:SHELL,
      WELCOME_UPDATE_URL:`http://127.0.0.1:${host.port}/app-update/manifest.json`,
      WELCOME_UPDATE_PUBLIC_KEY:publicKeyPem,
    },
  });
  try{
    await waitFor(()=>host.requests.length>=expectedRequests,WAIT_MS);
    await new Promise(r=>setTimeout(r,SETTLE_MS));
    return host.requests.map(r=>({method:r.method,url:r.url,headers:r.headers}));
  }finally{
    child.stdin.end();
    child.kill();
    await new Promise(r=>child.once('exit',r).once('error',r));
    await fs.rm(dataDir,{recursive:true,force:true});
  }
};

const assertRequestShape=(requests,{urls})=>{
  assert.deepEqual(requests.map(r=>r.url),urls,'the requests the server sent, in order');
  for(const r of requests){
    assert.equal(r.method,'GET',`${r.url} method`);
    assert.equal(r.url.includes('?'),false,`${r.url} has a query string`);
    assert.equal(r.headers.cookie,undefined,`${r.url} carries a cookie`);
    const names=Object.keys(r.headers).filter(name=>!TRANSPORT_HEADERS.includes(name)).sort();
    assert.deepEqual(names,[...EXPECTED_HEADERS].sort(),`${r.url} header names`);
  }
};

test('a manifest that names no new commit is the only request the server makes', async()=>{
  const bytes=await makeTarball();
  const host=await startHost({manifest:signedManifest(bytes,COMMIT_INSTALLED),bytes});
  try{
    const requests=await runServerAgainstHost({host,expectedRequests:1,installed:[COMMIT_INSTALLED]});
    assertRequestShape(requests,{urls:['/app-update/manifest.json']});
  }finally{host.server.close();}
});

test('a manifest that names a new commit is followed by one tarball request', async()=>{
  const bytes=await makeTarball();
  const host=await startHost({manifest:signedManifest(bytes,COMMIT_NEW),bytes});
  try{
    const requests=await runServerAgainstHost({host,expectedRequests:2});
    assertRequestShape(requests,{urls:['/app-update/manifest.json',`/app-update/${TARBALL_NAME}`]});
  }finally{host.server.close();}
});
