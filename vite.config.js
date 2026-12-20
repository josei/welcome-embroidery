import {execFileSync} from 'node:child_process';
import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';

// The commit the editor is built from, shown in Settings. CI sets GITHUB_SHA; a local build asks git.
const buildCommit=()=>{
  const sha=process.env.GITHUB_SHA||(()=>{try{return execFileSync('git',['rev-parse','HEAD'],{stdio:['ignore','pipe','ignore']}).toString().trim();}catch{return '';}})();
  return /^[0-9a-f]{7,40}$/.test(sha)?sha.slice(0,7):'unknown';
};

// The static build bundles the editor with Vite. scripts/build-static.mjs runs it,
// then embeds the stylesheet and copies the fonts and licence notices.
export default defineConfig({
 base:'./',
 plugins:[react()],
 define:{__APP_COMMIT__:JSON.stringify(buildCommit())},
 build:{outDir:'dist',emptyOutDir:true,modulePreload:false}
});
