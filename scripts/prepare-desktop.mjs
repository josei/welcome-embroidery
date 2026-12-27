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
// The desktop app always bundles this Node.js release, whatever Node runs the build. 22 is the newest LTS line
// whose macOS builds still run on macOS 11; 24 and later need macOS 13.5. Line 22 is supported until April 2027.
const NODE_VERSION='v22.24.0';
const runtime=`${stage}/runtime`;
await fs.mkdir(runtime,{recursive:true});
const nodeName=process.platform==='win32'?'node.exe':'node';
const binary=`${runtime}/${nodeName}`;
const universal=process.platform==='darwin'&&process.env.WELCOME_DESKTOP_UNIVERSAL==='1';
let label=`${process.platform}-${process.arch}`;
if(process.platform==='darwin'){
  // macOS: the official builds from nodejs.org, checked against their published SHA-256. A universal app
  // (Apple silicon and Intel) joins the two architectures into one binary.
  const archs=universal?['arm64','x64']:[process.arch];
  const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'welcome-node-'));
  try{
    const parts=[];
    for(const arch of archs)parts.push(await downloadNode(arch,tmp));
    if(parts.length>1)execFileSync('lipo',['-create',...parts,'-output',binary]);
    else await fs.copyFile(parts[0],binary);
  }finally{await fs.rm(tmp,{recursive:true,force:true});}
  if(universal)label='darwin-universal';
}else{
  // Elsewhere the build bundles the Node that runs it, so it must be the pinned release.
  if(process.version!==NODE_VERSION)throw new Error(`The desktop app bundles Node.js ${NODE_VERSION}; run the build with that version (this is ${process.version}).`);
  await fs.copyFile(process.execPath,binary);
}
await fs.chmod(binary,0o755);
await fs.writeFile(`${runtime}/NODE-NOTICE.txt`,`Bundled Node.js ${NODE_VERSION} (${label}).\nNode.js is distributed under the MIT licence; see https://github.com/nodejs/node/blob/main/LICENSE and the notices in the Node.js release for ${NODE_VERSION}.\n`);
console.log(`Staged the local Welcome server with production dependencies and Node.js ${NODE_VERSION} (${label}) in ${stage}/.`);

async function downloadNode(arch,dir){
  const name=`node-${NODE_VERSION}-darwin-${arch}`;
  const base=`https://nodejs.org/dist/${NODE_VERSION}`;
  const sums=await(await fetch(`${base}/SHASUMS256.txt`)).text();
  const expected=sums.split('\n').find(line=>line.endsWith(`  ${name}.tar.gz`))?.split(' ')[0];
  if(!expected)throw new Error(`No published checksum for ${name}.tar.gz`);
  const tarball=Buffer.from(await(await fetch(`${base}/${name}.tar.gz`)).arrayBuffer());
  if(createHash('sha256').update(tarball).digest('hex')!==expected)throw new Error(`${name}.tar.gz does not match its published checksum`);
  await fs.writeFile(path.join(dir,`${name}.tar.gz`),tarball);
  execFileSync('tar',['-xzf',path.join(dir,`${name}.tar.gz`),'-C',dir,`${name}/bin/node`]);
  return path.join(dir,name,'bin','node');
}
