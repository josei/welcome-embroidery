import fs from 'node:fs/promises';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {MIN_SHELL,SERVER_API,TARBALL_NAME,sha256Hex} from '../server-updates.js';

// Packages the built editor as the desktop app's update bundle: a gzip tarball of dist/ and a manifest.json that
// describes it. Both are written under outDir and published with the web editor on every push to main. The
// manifest is checked by its SHA-256 and length, not by a signature: the desktop app trusts it because it is served
// over HTTPS from the Pages site, so the repository and its deploy workflow are what must be protected.
export const buildDesktopBundle=async({dist='dist',outDir='_site/app-update',commit,built=new Date().toISOString()})=>{
  const tarball=path.join(outDir,TARBALL_NAME);
  await fs.rm(outDir,{recursive:true,force:true});
  await fs.mkdir(outDir,{recursive:true});
  // COPYFILE_DISABLE stops macOS tar from adding extended-attribute entries the unpacker would warn about.
  execFileSync('tar',['-czf',path.resolve(tarball),'-C',path.resolve(dist),'.'],{env:{...process.env,COPYFILE_DISABLE:'1'}});
  const bytes=await fs.readFile(tarball);
  const manifest={
    version:{commit,built},
    url:TARBALL_NAME,
    sha256:sha256Hex(bytes),
    size:bytes.length,
    min_shell:MIN_SHELL,
    server_api:SERVER_API,
  };
  await fs.writeFile(path.join(outDir,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
  return manifest;
};

const isMain=process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href;
if(isMain){
  const commit=process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD']).toString().trim();
  const manifest=await buildDesktopBundle({commit,outDir:process.argv[2]||'_site/app-update'});
  console.log(`Built the desktop editor bundle for ${manifest.version.commit} (${manifest.size} bytes).`);
}
