// Builds the desktop app. On macOS the build is universal, so one app runs on Apple silicon and Intel Macs:
// Tauri compiles the shell for both, and prepare-desktop.mjs bundles a Node runtime for both.
import {spawnSync} from 'node:child_process';
const mac=process.platform==='darwin';
const args=['tauri','build',...(mac?['--target','universal-apple-darwin']:[]),...process.argv.slice(2)];
const env={...process.env,...(mac?{WELCOME_DESKTOP_UNIVERSAL:'1'}:{})};
// On Windows npx is npx.cmd, which only runs through a shell; the arguments are fixed, so the shell is safe here.
const result=spawnSync(process.platform==='win32'?'npx.cmd':'npx',args,{stdio:'inherit',env,shell:process.platform==='win32'});
process.exit(result.status??1);
