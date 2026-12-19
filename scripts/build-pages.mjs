import fs from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
execFileSync(process.execPath,['scripts/build-static.mjs'],{stdio:'inherit'});
await fs.rm('_site',{recursive:true,force:true});
await fs.cp('site','_site',{recursive:true});
// Favicon, touch icon, manifest and their icons sit at the site root, beside the landing page.
await fs.cp('public','_site',{recursive:true});
await fs.cp('dist','_site/app',{recursive:true});
// The desktop app's update bundle (tarball and manifest) is published beside the web editor.
// Without the signing key nothing is published: an unsigned manifest would be refused by every desktop app anyway.
if(process.env.WELCOME_UPDATE_SIGNING_KEY)execFileSync(process.execPath,['scripts/build-desktop-bundle.mjs','_site/app-update'],{stdio:'inherit'});
else console.warn('WELCOME_UPDATE_SIGNING_KEY is not set: the desktop editor update was not published.');
await fs.mkdir('_site/assets',{recursive:true});
await fs.copyFile('design/progress/public-preview.png','_site/assets/editor.png');
await fs.writeFile('_site/.nojekyll','');
console.log('Built the GitHub Pages site in _site/: landing page at /, editor at /app/.');
