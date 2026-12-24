// Walks the editor's use cases in both languages at phone and tablet sizes, and saves a screenshot after every step.
// Each walk is a file in scripts/walks/ that exports {name, steps}. A step is {name, run(page)}; the runner screenshots the page
// after it. Run `npm run walk`, or `npm run walk -- edit-object-details` to run one walk. Output goes to walk-screenshots/.
import {spawn, execFileSync} from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {chromium} from '@playwright/test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outRoot = path.join(root, 'walk-screenshots');
const port = Number(process.env.PORT || 18795);
const base = `http://127.0.0.1:${port}`;
const SIZES = [[360, 640], [390, 844], [844, 390], [768, 1024], [1024, 768]];
const LANGS = [['es', '/?lang=es'], ['en', '/']];

const only = process.argv[2];
const walkFiles = (await fs.readdir(path.join(root, 'scripts', 'walks'))).filter(f => f.endsWith('.mjs')).sort();
const walks = [];
for (const f of walkFiles) {
  const walk = (await import(pathToFileURL(path.join(root, 'scripts', 'walks', f)).href)).default;
  if (!only || walk.name === only) walks.push(walk);
}
if (!walks.length) { console.error(`No walk named ${only}`); process.exit(1); }

const sanitise = s => s.replace(/[^a-z0-9-]+/gi, '-').toLowerCase();

// The server serves the built editor from dist/, so the walk always runs the code as it is now.
console.log('Building the editor');
execFileSync('npm', ['run', 'build'], {cwd: root, stdio: 'inherit'});
const server = spawn(process.execPath, [path.join(root, 'scripts', 'serve-dist.mjs')], {cwd: root, env: {...process.env, HOST: '127.0.0.1', PORT: String(port)}, stdio: 'ignore'});
try {
  for (let tries = 0; ; tries++) {
    try { if ((await fetch(`${base}/health`)).ok) break; } catch {}
    if (tries > 100) throw new Error('the editor server did not start');
    await new Promise(r => setTimeout(r, 100));
  }
  const failures = [];
  // Each run gets its own browser. The 3D view holds WebGL contexts, and one browser that ran every size in turn was killed
  // part way through the walk, so the later runs never happened.
  {
    for (const walk of walks) for (const [w, h] of walk.sizes ?? SIZES) for (const [lang, query] of LANGS) {
      const dir = path.join(outRoot, sanitise(walk.name), `${lang}-${w}x${h}`);
      await fs.rm(dir, {recursive: true, force: true});
      await fs.mkdir(dir, {recursive: true});
      // WELCOME_CHROME_PATH, when set, is a Chromium executable to use instead of the one Playwright downloads.
      const browser = await chromium.launch({headless: true, ...(process.env.WELCOME_CHROME_PATH ? {executablePath: process.env.WELCOME_CHROME_PATH} : {})});
      // Touch input, as on a real phone or tablet: phone sizes also emulate a mobile device, so hover-only controls show as they do on a touch screen.
      // Sizes wider than a tablet's landscape are desktops with a mouse, so they get no touch input and show the mouse design.
      const context = await browser.newContext({viewport: {width: w, height: h}, hasTouch: w <= 1024, isMobile: w < 768});
      const page = await context.newPage();
      page.setDefaultTimeout(10000); // a step that cannot find its control fails, rather than waiting for ever
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('dialog', d => d.dismiss());
      await page.addInitScript(() => { delete window.showSaveFilePicker; });
      await page.goto(base + query);
      await page.waitForLoadState('load');
      let index = 0;
      for (const step of walk.steps) {
        index++;
        const file = path.join(dir, `${String(index).padStart(2, '0')}-${sanitise(step.name)}.png`);
        try {
          await step.run(page);
        } catch (err) {
          failures.push(`${walk.name} ${lang} ${w}x${h} step "${step.name}": ${err.message.split('\n')[0]}`);
        }
        await page.waitForTimeout(250);
        await page.screenshot({path: file});
      }
      if (errors.length) failures.push(`${walk.name} ${lang} ${w}x${h}: page errors: ${errors.join('; ')}`);
      await context.close();
      await browser.close();
      console.log(`${walk.name} ${lang} ${w}x${h}: ${walk.steps.length} steps -> ${path.relative(root, dir)}`);
    }
  }
  if (failures.length) {
    console.error('\nWalk failures:\n' + failures.join('\n'));
    process.exitCode = 1;
  }
} finally {
  server.kill();
}
