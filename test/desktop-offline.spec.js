import {test,expect} from '@playwright/test';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

// The desktop app works with no network. This runs the server the installer ships (staged by prepare-desktop.mjs) with
// every request that leaves 127.0.0.1 aborted, then drives the editor the way a user does: pick a font, type, save,
// export, load every font the editor offers, and check that a value saved before a relaunch is still there after it.
// WELCOME_CHROME_PATH, when set, is a Chromium executable to use instead of the one Playwright downloads.
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const staged=path.join(root,'src-tauri','resources','welcome');
const PORT=Number(process.env.DESKTOP_OFFLINE_PORT||18797);
const origin=`http://127.0.0.1:${PORT}`;
const fontsRoot=path.join(root,'fonts');
const fontIds=fs.readdirSync(fontsRoot)
  .filter(group=>fs.existsSync(path.join(fontsRoot,group,'index.json')))
  .flatMap(group=>JSON.parse(fs.readFileSync(path.join(fontsRoot,group,'index.json'),'utf8')).map(f=>`${group}/${f.id}`));

test.use({launchOptions:process.env.WELCOME_CHROME_PATH?{executablePath:process.env.WELCOME_CHROME_PATH}:{}});
test.describe.configure({mode:'serial'});

let server,dataDir;
const staged_ready=fs.existsSync(path.join(staged,'server.js'));
test.skip(!staged_ready,'The desktop shell is not staged: run npm run desktop:prepare first.');

function startServer(){
  return new Promise((resolve,reject)=>{
    server=spawn(process.execPath,['server.js'],{cwd:staged,stdio:['pipe','pipe','pipe'],env:{...process.env,PORT:String(PORT),HOST:'127.0.0.1',WELCOME_DESKTOP:'1',WELCOME_DATA_DIR:dataDir,WELCOME_SHELL_VERSION:'0.1.0',WELCOME_UPDATE_URL:'http://127.0.0.1:9/app-update/manifest.json'}});
    server.stdout.on('data',d=>{if(String(d).includes('listening'))resolve();});
    server.on('exit',c=>reject(new Error('server exited '+c)));
  });
}
function stopServer(){
  return new Promise(resolve=>{if(!server||server.exitCode!==null)return resolve();server.once('exit',()=>resolve());server.kill();});
}

test.beforeAll(async()=>{
  dataDir=fs.mkdtempSync(path.join(os.tmpdir(),'welcome-offline-'));
  await startServer();
});
test.afterAll(async()=>{await stopServer();if(dataDir)fs.rmSync(dataDir,{recursive:true,force:true});});

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

// Aborts every request that leaves the local server and records it, so a test can assert none went out.
function blockOutside(page){
  const outside=[];
  page.route('**/*',route=>{
    const url=route.request().url();
    if(url.startsWith(origin+'/')||url.startsWith('data:')||url.startsWith('blob:'))return route.continue();
    outside.push(url);return route.abort();
  });
  return outside;
}
function collectErrors(page){
  const errors=[];
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('pageerror',e=>errors.push(String(e)));
  return errors;
}

test('the editor opens offline with no request leaving 127.0.0.1 and no console error', async({page})=>{
  const outside=blockOutside(page);
  const errors=collectErrors(page);
  await page.goto(origin+'/');
  await expect(page.locator('.top').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(outside,'requests that left 127.0.0.1').toEqual([]);
  expect(errors,'console errors').toEqual([]);
});

test('a user can choose a font, type, save and export with the network blocked', async({page})=>{
  const outside=blockOutside(page);
  const errors=collectErrors(page);
  await page.goto(origin+'/');
  await expect(page.locator('.top').first()).toBeVisible();

  await page.locator('#letter').click();
  await page.locator('#letteringText').fill('Hola');
  await page.locator('#letteringText').press('Tab');
  await page.locator('.canvas').click({position:{x:20,y:20}}).catch(()=>{});
  await page.locator('.object-row',{hasText:'Hola'}).first().dispatchEvent('click');
  await page.locator('#fontButton').click();
  await expect(page.locator('#fontPanel')).toBeVisible();
  await expect(page.locator('.font-row').first()).toBeVisible();
  // The second row is a font other than the default, so the choice is a real change.
  await page.locator('.font-row').nth(1).click();

  // Short enough to sit inside the 110 mm hoop in the chosen font. A longer line makes the export refuse (correctly).
  await page.locator('#letteringText').fill('Hola');
  await page.locator('#letteringText').press('Tab');

  // Save with no native picker writes the .welcome file as a download; collect it and the export's download alike.
  const downloads=[];
  page.on('download',d=>downloads.push(d));
  await page.locator('#save').click();
  await expect.poll(()=>downloads.length,{message:'the save did not download a project file'}).toBe(1);
  const saved=downloads[0];
  expect(saved.suggestedFilename()).toMatch(/\.welcome$/);
  const savedText=fs.readFileSync(await saved.path(),'utf8');
  expect(JSON.parse(savedText).objects.some(o=>JSON.stringify(o).includes('Hola'))).toBe(true);

  await page.locator('#export').click();
  await expect(page.locator('#exportDialog')).toBeVisible();
  await expect(page.locator('#download'),'the export refused the design').toBeEnabled();
  const downloadPromise=page.waitForEvent('download');
  await page.locator('#download').click();
  const download=await downloadPromise;
  expect(await download.failure(),'download failure').toBeNull();
  expect(download.suggestedFilename(),'exported file name').toMatch(/\.(dst|jef|vp3|exp|pes|svg|txt|dxf)$/i);
  const exported=fs.readFileSync(await download.path());
  expect(exported.length,'exported file bytes').toBeGreaterThan(0);

  await page.waitForLoadState('networkidle');
  expect(outside,'requests that left 127.0.0.1').toEqual([]);
  expect(errors,'console errors').toEqual([]);
});

test('every font the editor offers loads from the installed files with the network blocked', async({page})=>{
  const outside=blockOutside(page);
  await page.goto(origin+'/');
  const failed=await page.evaluate(async ids=>{
    const bad=[];
    for(const id of ids){
      const [group,name]=id.split('/');
      const res=await fetch(`fonts/${group}/${name}.json`);
      if(!res.ok)bad.push(id);
      else{const j=await res.json();if(!j||typeof j!=='object')bad.push(id);}
    }
    return bad;
  },fontIds);
  expect(fontIds.length,'fonts listed in fonts/*/index.json').toBeGreaterThan(0);
  expect(failed,'fonts that did not load').toEqual([]);
  expect(outside).toEqual([]);
});

test('a value saved before a relaunch is still there after it', async({page})=>{
  const key='welcome.offlineRelaunchCheck';
  const token=`kept-${Date.now()}`;
  await page.goto(origin+'/');
  await expect(page.locator('.top').first()).toBeVisible();
  await page.evaluate(([k,v])=>localStorage.setItem(k,v),[key,token]);

  await stopServer();
  await startServer();

  await page.goto(origin+'/');
  await expect(page.locator('.top').first()).toBeVisible();
  expect(await page.evaluate(k=>localStorage.getItem(k),key)).toBe(token);
});
