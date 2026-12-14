import fs from 'node:fs/promises';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {MIN_SHELL,SERVER_API,TARBALL_NAME,sha256Hex,signManifest} from '../server-updates.js';

// Packages the built editor as the desktop app's update bundle: a gzip tarball of dist/ and a manifest.json that
// describes it and carries an Ed25519 signature. Both are written under outDir and published with the web editor
// on every push to main. The signing key is passed in, never stored: the command line reads it from the
// WELCOME_UPDATE_SIGNING_KEY environment variable.
export const buildDesktopBundle=async({dist='dist',outDir='_site/app-update',commit,built=new Date().toISOString(),privateKeyPem})=>{
  if(!privateKeyPem)throw new Error('a signing key is required to publish an editor bundle');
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
  const signed=signManifest(manifest,privateKeyPem);
  await fs.writeFile(path.join(outDir,'manifest.json'),JSON.stringify(signed,null,2)+'\n');
  return signed;
};

const isMain=process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href;
if(isMain){
  const commit=process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD']).toString().trim();
  const privateKeyPem=process.env.WELCOME_UPDATE_SIGNING_KEY;
  if(!privateKeyPem){console.error('Set WELCOME_UPDATE_SIGNING_KEY to the Ed25519 private key PEM.');process.exit(1);}
  const manifest=await buildDesktopBundle({commit,outDir:process.argv[2]||'_site/app-update',privateKeyPem});
  console.log(`Built the desktop editor bundle for ${manifest.version.commit} (${manifest.size} bytes).`);
}
