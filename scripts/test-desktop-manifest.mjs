import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {buildDesktopBundle} from './build-desktop-bundle.mjs';
import {manifestProblem,sha256Hex,signatureProblem,verifyTarball,SERVER_API,MIN_SHELL} from '../server-updates.js';

const {privateKey,publicKey}=generateKeyPairSync('ed25519');
const privateKeyPem=privateKey.export({type:'pkcs8',format:'pem'});
const publicKeyPem=publicKey.export({type:'spki',format:'pem'});

const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'welcome-manifest-'));
const dist=path.join(tmp,'dist'),out=path.join(tmp,'out');
await fs.mkdir(path.join(dist,'assets'),{recursive:true});
await fs.writeFile(path.join(dist,'index.html'),'<!doctype html><title>fixture</title>');
await fs.writeFile(path.join(dist,'assets','app.js'),'console.log("fixture");');
const commit='0123456789abcdef0123456789abcdef01234567',built='2026-12-13T12:00:00.000Z';
const manifest=await buildDesktopBundle({dist,outDir:out,commit,built,privateKeyPem});
await assert.rejects(buildDesktopBundle({dist,outDir:path.join(tmp,'unsigned'),commit,built}),/signing key/,'publishing needs a key');

const onDisk=JSON.parse(await fs.readFile(path.join(out,'manifest.json'),'utf8'));
assert.deepEqual(onDisk,manifest,'manifest.json matches the returned manifest');
assert.equal(manifestProblem(onDisk),null,'manifest passes validation');
assert.equal(signatureProblem(onDisk,publicKeyPem),null,'manifest signature verifies');
assert.ok(signatureProblem({...onDisk,size:onDisk.size+1},publicKeyPem),'an edited manifest does not verify');
assert.deepEqual(onDisk.version,{commit,built});
assert.equal(onDisk.url,'editor.tar.gz');
assert.equal(onDisk.min_shell,MIN_SHELL);
assert.equal(onDisk.server_api,SERVER_API);

const bytes=await fs.readFile(path.join(out,'editor.tar.gz'));
assert.equal(onDisk.size,bytes.length,'size is the tarball length');
assert.equal(onDisk.sha256,sha256Hex(bytes),'sha256 is the tarball hash');
verifyTarball(bytes,onDisk);

const listing=execFileSync('tar',['-tzf',path.join(out,'editor.tar.gz')]).toString().split('\n');
assert.ok(listing.includes('./index.html')||listing.includes('index.html'),'tarball holds index.html at its root');

await fs.rm(tmp,{recursive:true,force:true});
console.log('desktop manifest: fields, hash, size and tarball contents are correct.');
