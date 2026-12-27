import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const stage='src-tauri/resources/welcome';
await fs.rm(stage,{recursive:true,force:true});
await fs.mkdir(stage,{recursive:true});
for(const file of ['index.html','styles.css','server.js','server-relay.js','server-fonts.js','server-render.js','server-updates.js','server-artifacts.js','input-limits.js','package.json','package-lock.json','LICENSE','THIRD_PARTY_NOTICES.md','LICENSE-THIRD-PARTY-pystitch.txt','LICENSE-THIRD-PARTY-polygon-clipping.txt'])await fs.copyFile(file,`${stage}/${file}`);
for(const dir of ['src','fonts','dist'])await fs.cp(dir,`${stage}/${dir}`,{recursive:true});
// On Windows npm is npm.cmd, which only runs through a shell; the arguments are fixed, so the shell is safe here.
execFileSync(process.platform==='win32'?'npm.cmd':'npm',['ci','--omit=dev','--ignore-scripts','--no-audit','--no-fund'],{cwd:stage,stdio:'inherit',shell:process.platform==='win32'});
const runtime=`${stage}/runtime`;
await fs.mkdir(runtime,{recursive:true});
const nodeName=process.platform==='win32'?'node.exe':'node';
await fs.copyFile(process.execPath,`${runtime}/${nodeName}`);
await fs.chmod(`${runtime}/${nodeName}`,0o755);
// A universal macOS app (Apple silicon and Intel) needs a universal Node: this machine's binary joined with the
// official build of the same version for the other architecture, checked against its published SHA-256.
const universal=process.platform==='darwin'&&process.env.WELCOME_DESKTOP_UNIVERSAL==='1';
if(universal)await makeUniversal(`${runtime}/${nodeName}`);
await fs.writeFile(`${runtime}/NODE-NOTICE.txt`,`Bundled Node.js ${process.version} (${process.platform}-${universal?'universal':process.arch}).\nNode.js is distributed under the MIT licence; see https://github.com/nodejs/node/blob/main/LICENSE and the notices in the Node.js release for ${process.version}.\n`);
console.log(`Staged the local Welcome server with production dependencies in ${stage}/.`);

async function makeUniversal(binary){
  const archs=execFileSync('lipo',['-archs',binary]).toString();
  if(archs.includes('arm64')&&archs.includes('x86_64'))return;
  const other=process.arch==='arm64'?'x64':'arm64';
  const name=`node-${process.version}-darwin-${other}`;
  const base=`https://nodejs.org/dist/${process.version}`;
  const sums=await(await fetch(`${base}/SHASUMS256.txt`)).text();
  const expected=sums.split('\n').find(line=>line.endsWith(`  ${name}.tar.gz`))?.split(' ')[0];
  if(!expected)throw new Error(`No published checksum for ${name}.tar.gz`);
  const tarball=Buffer.from(await(await fetch(`${base}/${name}.tar.gz`)).arrayBuffer());
  if(createHash('sha256').update(tarball).digest('hex')!==expected)throw new Error(`${name}.tar.gz does not match its published checksum`);
  const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'welcome-node-'));
  try{
    await fs.writeFile(path.join(tmp,`${name}.tar.gz`),tarball);
    execFileSync('tar',['-xzf',path.join(tmp,`${name}.tar.gz`),'-C',tmp,`${name}/bin/node`]);
    execFileSync('lipo',['-create',binary,path.join(tmp,name,'bin','node'),'-output',`${binary}.universal`]);
    await fs.rename(`${binary}.universal`,binary);
    await fs.chmod(binary,0o755);
  }finally{await fs.rm(tmp,{recursive:true,force:true});}
}
