import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {pinnedMachineFixture,readMachineFixtures} from './fixture-archive.js';
import {decodeEmbroidery} from '../src/readers.js';
import {withPesMetadata} from './pes-with-metadata.js';

// Opens the Export dialog on one machine format with one file per name on; the caller presses Download and reads the files.
async function openPerNameExport(page, format) {
 await page.locator('#export').click();
 await expect(page.locator('#exportDialog')).toBeVisible();
 await pickFormat(page,format);
 await page.locator('#perName').check();
}
import {initialDocument,importStitchLayer,applyOperations,compile,geometry} from '../src/engine.js';
import {ES} from '../src/i18n.js';
import {startServer} from './server-process.js';

// New over a design with unsaved objects opens the in-app discard dialog. Scenarios that start over discard it; the tests that
// check the dialog itself click #new directly.
const EXPORT_FORMAT_COUNT=17;
const pickFormat=async(page,fmt)=>{if(!(await page.locator(`#format option[value="${fmt}"]`).count()))await page.locator('#format').selectOption('__more_formats__');await page.locator('#format').selectOption(fmt);};
// The stitch type and fill pattern are buttons that open a grid of tiles: this opens the grid and picks one tile.
const pickTile=async(page,choice,value,{force=false}={})=>{await page.locator(choice).click();await page.locator(`.form-choice-pop [data-value="${value}"]`).click({force});};
// A fold that is closed by default: opened for a test that reads the rows inside it.
const openFold=(page,id)=>page.evaluate(i=>{document.getElementById(i).open=true;},id);
const openCustom=async page=>{const fold=page.locator('#threadPop .thread-custom');if(!(await fold.evaluate(el=>el.open)))await fold.locator('summary').click();};
const newDesign=async page=>{await page.locator('#new').click();if(await page.locator('#discardDialog[open]').count())await page.locator('#discardDiscard').click();};
// Moves the second object onto the first, so two shapes added with no drag overlap. Adds now land in separate slots.
const stackOnFirst=async page=>{const rows=page.locator('.object-row');await rows.nth(0).click();const x=await page.locator('#posX').inputValue(),y=await page.locator('#posY').inputValue();
 await rows.nth(1).click();await page.locator('#posX').fill(x);await page.locator('#posX').press('Tab');await page.locator('#posY').fill(y);await page.locator('#posY').press('Tab');
 await rows.nth(0).click();await rows.nth(1).click({modifiers:['Shift']});};
// The editor labels shortcuts ⌘ ⌥ ⇧ on Apple platforms and Ctrl+ / Alt+ elsewhere. Chromium runs on the host OS here,
// so the host decides which label each assertion expects.
async function useSmallLettering(page){
 await page.locator('#font').selectOption('welcome-mono/1');
 await page.locator('#letteringHeight').evaluate(el=>{
  const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;
  setter.call(el,'8');
  el.dispatchEvent(new Event('input',{bubbles:true}));
  el.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
 });
 await expect(page.locator('#letteringHeight')).toHaveValue(/8[.,]0/);
}

const APPLE_KEYS=process.platform==='darwin';
// Chromium has the File System Access picker, which a headless test cannot drive. Every test runs the download fallback
// unless it installs its own picker (see the picker test at the end of this file).
test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

test('browser design, settings, history, local project and offline compilation/export',async({page})=>{page.on('dialog',d=>d.accept());
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto('/');expect((await page.request.get('/server.js')).status()).toBe(404);expect((await page.request.get('/fonts/neon_blinking/glyphs.json')).status()).toBe(200);await expect(page.locator('.object-row')).toHaveCount(5);
 await page.route('**/mcp',route=>route.abort()); // editor compilation must stay local even when MCP is unavailable
 await page.locator('#rect').click();await expect(page.locator('.object-row')).toHaveCount(6);
 await page.locator('#type').selectOption('run');await page.locator('#thread').selectOption('#d9897e');
 const shapeId=await page.locator('.object-row.selected').getAttribute('data-id'),shape=page.locator(`#shapes [data-id="${shapeId}"]`);
 await page.locator('#type').selectOption('fill');const before=await shape.getAttribute('x');await page.locator('#posX').fill('-6');await page.locator('#posX').press('Tab');
 const after=await page.locator(`#shapes [data-id="${shapeId}"]`).getAttribute('x');
 await page.locator('#undo').click();const undone=await page.locator(`#shapes [data-id="${shapeId}"]`).getAttribute('x');
 await page.locator('#redo').click();const redone=await page.locator(`#shapes [data-id="${shapeId}"]`).getAttribute('x');
 expect(after).not.toBe(before);expect(undone).toBe(before);expect(redone).toBe(after);
 const box=await shape.boundingBox();await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();await page.mouse.move(box.x+box.width/2+18,box.y+box.height/2+9,{steps:3});await page.mouse.up();
 const draggedX=await shape.getAttribute('x');console.log({shapeId,draggedX,redone,selected:await page.locator('#selected').textContent(),posX:await page.locator('#posX').inputValue()});expect(draggedX).not.toBe(redone);await page.locator('#undo').click();expect(await shape.getAttribute('x')).toBe(redone);await page.locator('#redo').click();expect(await shape.getAttribute('x')).toBe(draggedX);
 await page.locator('#rotation').fill('30');await page.locator('#rotation').press('Tab');
 await expect(page.locator(`#shapes [data-id="${shapeId}"]`)).toHaveAttribute('transform',/rotate\(30 /);
 await page.locator('#letter').click();await useSmallLettering(page);await page.locator('#letteringText').fill('WELCOME');await page.locator('#letteringText').press('Tab');
 await expect(page.locator('#selected')).toContainText('WELCOME');
 {const m0=await ctm(page),empty=toScreen(m0,60,60);await page.mouse.click(empty.x,empty.y);}await page.locator('#spacing').fill('0.35');await page.locator('#spacing').press('Tab');
 await page.locator('#name').fill('Garden badge');await page.locator('#name').press('Tab');
 await page.locator('button[data-view="stitches"]').click();await expect(page.locator('#playbackStitches')).toContainText('Stitch');
 await page.locator('button[data-view=design]').click();await page.screenshot({path:'/tmp/welcome-browser-workspace.png'});
 const projectDownload=page.waitForEvent('download');await page.locator('#save').click();const saved=await projectDownload;const projectPath='/tmp/welcome-browser-project.welcome';await saved.saveAs(projectPath);
 const source=JSON.parse(await (await import('node:fs/promises')).readFile(projectPath,'utf8'));expect(source.schema).toBe('welcome/1');expect(source.name).toBe('Garden badge');expect(source.objects.length).toBe(7);
 const artifactId='123e4567-e89b-42d3-a456-426614174000';const linked=await page.context().newPage();await linked.route(`**/artifacts/${artifactId}.welcome`,route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(source)}));await linked.goto(`/?open=${artifactId}`);await expect(linked.locator('#name')).toHaveValue('Garden badge');await expect(linked.locator('.object-row')).toHaveCount(7);await expect(linked.locator('#toast .toast-item')).toHaveCount(0);await linked.close();
 await newDesign(page);await expect(page.locator('.object-row')).toHaveCount(0);
 await page.locator('#file').setInputFiles({name:'bad.welcome',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...source,objects:[{...source.objects[0],kind:'triangle'}]}))});await expect(page.locator('.object-row')).toHaveCount(0);await expect(page.locator('#toast')).toContainText('unsupported kind');
 await page.locator('#file').setInputFiles({name:'reopened.welcome',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(source))});await expect(page.locator('.object-row')).toHaveCount(7);await expect(page.locator('#name')).toHaveValue('Garden badge');
 await page.locator('#rect').click();await expect(page.locator('#saved')).toHaveCount(0);
 for(const format of ['jef','vp3']){const download=page.waitForEvent('download');await page.locator('#export').click();await pickFormat(page,format);await page.locator('#download').click();const file=await download;await file.saveAs(`/tmp/welcome-browser.${format}`);expect(file.suggestedFilename()).toContain(`.${format}`);await expect(page.locator('#saved')).toHaveCount(0);}
 expect(errors).toEqual([]);
});

test('bundled embroidery font and bounded SVG import are editable',async({page})=>{page.on('dialog',d=>d.accept());await page.goto('/');await newDesign(page);await page.locator('#letter').click();await page.locator('#font').selectOption('neon-blinking/1');await page.locator('#letteringText').fill('WELCOME 123!');await page.locator('#letteringText').press('Tab');await expect(page.locator('#font')).toHaveValue('neon-blinking/1');await expect(page.locator('#letteringHeight')).toHaveAttribute('min','20');await page.locator('#count').click();await expect(page.locator('#count')).toContainText('stitches');await page.locator('#file').setInputFiles({name:'badge.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect x="10" y="10" width="40" height="30" fill="#527461"/><ellipse cx="70" cy="80" rx="5" ry="4" fill="#89a377"/><path d="M20 70 C30 50 40 90 80 60" stroke="#d9897e" fill="none"/></svg>')}); await expect(page.locator('#discardDialog')).toBeVisible();await page.locator('#discardDiscard').click();await expect(page.locator('.object-row')).toHaveCount(3);await page.locator('.object-row').filter({hasText:'Imported path'}).click();await expect(page.locator('.path-node')).toHaveCount(0);await page.keyboard.press('Enter');await expect(page.locator('.path-node').first()).toBeAttached();const node=page.locator('.path-node').last(),nodeBefore=await node.getAttribute('cx'),nodeBox=await node.boundingBox();await page.mouse.move(nodeBox.x+nodeBox.width/2,nodeBox.y+nodeBox.height/2);await page.mouse.down();await page.mouse.move(nodeBox.x+nodeBox.width/2+18,nodeBox.y+nodeBox.height/2+5,{steps:3});await page.mouse.up();const nodeAfter=await page.locator('.path-node').last().getAttribute('cx');expect(nodeAfter).not.toBe(nodeBefore);await page.locator('#undo').click();await expect(page.locator('.path-node').last()).toHaveAttribute('cx',nodeBefore);await page.locator('#redo').click();await expect(page.locator('.path-node').last()).toHaveAttribute('cx',nodeAfter);await page.locator('.object-row').filter({hasText:'Imported ellipse'}).click();await expect(page.locator('#posX')).toHaveValue('16.5');await page.locator('#file').setInputFiles({name:'unsafe.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g transform="translate(10 5)"><rect x="0" y="0" width="20" height="20"/></g></svg>')});await expect(page.locator('.object-row')).toHaveCount(3);await expect(page.locator('#toast')).toContainText('attribute transform is unsupported');});


test('row spacing default is labelled as a default, inherited objects show it, own values stay put',async({page})=>{page.on('dialog',d=>d.accept());await page.goto('/');await newDesign(page);
 await page.locator('#rect').click();await page.keyboard.press('Escape');await expect(page.locator('.object-row.selected')).toHaveCount(0);
 await expect(page.locator('#stitchTitle')).toHaveAttribute('title','For objects without their own value');
 await page.locator('#spacing').fill('0.8');await page.locator('#spacing').press('Tab');
 await page.locator('.object-row').first().click();await expect(page.locator('#spacing')).toHaveAttribute('title',/Inherits 0\.8 mm from document/);
 await page.locator('#spacing').fill('0.5');await page.locator('#spacing').press('Tab');await expect(page.locator('#spacing')).toHaveAttribute('title',/Set on this object/);
 await page.locator('#fillResetBtn').click();await expect(page.locator('#spacing')).toHaveAttribute('title',/Inherits 0\.8 mm from document/);await expect(page.locator('#spacing')).toHaveValue('0.8');
});
test('stitch simulation is visible, scrubbable, replayable, and stops on edits',async({page})=>{
 await page.goto('/');await expect(page.locator('#play')).toBeHidden();await expect(page.locator('#seek')).toBeHidden();await page.locator('button[data-view="stitches"]').click();await expect(page.locator('#play')).toBeVisible();await page.locator('#play').click();await expect(page.locator('button[data-view="stitches"]')).toHaveAttribute('aria-pressed','true');await expect(page.locator('#play')).toHaveAccessibleName('Pause stitch simulation');await expect(page.locator('#play')).toHaveClass(/playing/);
 await expect(page.locator('#stitches path')).not.toHaveCount(0,{timeout:5000});await expect(page.locator('#needleMarker')).toBeVisible();await expect(page.locator('#playbackStitches')).toContainText(' of ');await expect(page.locator('#needlePosition')).toContainText('Needle');
 await page.locator('#play').click();await expect(page.locator('#play')).toHaveAccessibleName('Play stitch simulation');const paused=await page.locator('#count').textContent();await page.waitForTimeout(150);expect(await page.locator('#count').textContent()).toBe(paused);
 await page.locator('#seek').evaluate(el=>{el.value='60';el.dispatchEvent(new Event('input',{bubbles:true}));});await expect(page.locator('#seek')).toHaveValue('60');await expect(page.locator('#needleMarker')).toBeVisible();await expect(page.locator('#needlePosition')).toContainText('Needle');
 await page.locator('#resetPlayback').click();await expect(page.locator('#seek')).toHaveValue('0');await expect(page.locator('#playbackStitches')).toContainText('Stitch 0 of');await expect(page.locator('#needleMarker')).toHaveCount(0);
 const maximum=await page.locator('#seek').getAttribute('max');await page.locator('#seek').evaluate((el,n)=>{el.value=n;el.dispatchEvent(new Event('input',{bubbles:true}));},maximum);await expect(page.locator('#playbackStitches')).toHaveText(/Stitch ([\d.,]+) of \1$/);await page.locator('#play').click();await expect(page.locator('#seek')).toHaveValue('0');await expect(page.locator('#play')).toHaveAccessibleName('Pause stitch simulation');
 await page.locator('#rect').click();await expect(page.locator('#play')).not.toHaveClass(/playing/);await expect(page.locator('#play')).toHaveAccessibleName('Compile and play stitch simulation');await expect(page.locator('#count')).not.toContainText('%');await expect(page.locator('#stitches')).toBeEmpty();await page.waitForTimeout(150);await expect(page.locator('#count')).not.toContainText('%');
});

test('pinned JEF import renders a stitch layer, saves source commands, transforms with history, and preserves failures',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));const fixture=pinnedMachineFixture('jef'),bytes=Buffer.from(fixture.bytes);await page.goto('/');page.on('dialog',dialog=>dialog.accept());await newDesign(page);await expect(page.locator('.object-row')).toHaveCount(0);await page.locator('#importMachine').click();await page.locator('#machineFile').setInputFiles({name:'sample.jef',mimeType:'application/octet-stream',buffer:bytes});
 await expect(page.locator('.object-row')).toHaveCount(1);const layer=page.locator('.object-row').last();await expect(layer).toContainText('stitch layer');await expect(page.locator('#sourceInfo')).toContainText('201 commands');const id=await layer.getAttribute('data-id');
 const unchanged=page.waitForEvent('download');await page.locator('#export').click();await pickFormat(page,'jef');await page.locator('#download').click();const originalExport=await unchanged;const originalPath='/tmp/welcome-import-original.jef';await originalExport.saveAs(originalPath);expect(Buffer.compare(await (await import('node:fs/promises')).readFile(originalPath),bytes)).toBe(0);
 const x=Number(await page.locator('#posX').inputValue());await page.locator('#posX').fill(String(x+2));await page.locator('#posX').press('Tab');await page.locator('#rotation').fill('2');await page.locator('#rotation').press('Tab');await page.locator('#thread').selectOption('#d9897e');await expect(page.locator('#saved')).toHaveCount(0);
 await page.locator('#undo').click();await page.locator('#redo').click();await expect(page.locator('.object-row').last()).toHaveAttribute('data-id',id);const saved=page.waitForEvent('download');await page.locator('#save').click();const projectFile=await saved,projectPath='/tmp/welcome-import-project.welcome';await projectFile.saveAs(projectPath);const fs=await import('node:fs/promises'),projectText=await fs.readFile(projectPath,'utf8'),project=JSON.parse(projectText),savedLayer=project.objects.find(o=>o.id===id);expect(savedLayer.kind).toBe('stitch_layer');expect(savedLayer.stitches).toHaveLength(201);expect(savedLayer.source.originalBytesBase64.length).toBeGreaterThan(0);await page.locator('#file').setInputFiles({name:'reopened.welcome',mimeType:'application/json',buffer:Buffer.from(projectText)});await expect(page.locator('#sourceInfo')).toContainText('201 commands');
 await page.locator('#machineFile').setInputFiles({name:'broken.jef',mimeType:'application/octet-stream',buffer:Buffer.from([1,2,3])});await expect(page.locator('.object-row')).toHaveCount(1);await expect(page.locator('#toast')).toContainText('Invalid embroidery file');expect(errors).toEqual([]);
 const changedDownload=page.waitForEvent('download');await page.locator('#export').click();await page.locator('#download').click();const changed=await changedDownload,changedPath='/tmp/welcome-import-edited.jef';await changed.saveAs(changedPath);const decoded=decodeEmbroidery(new Uint8Array(await fs.readFile(changedPath)),'jef');expect(decoded.stitches.filter(s=>s.cmd==='stitch')).toHaveLength(30);
});


test('inline icon controls are accessible and rotated stitch-layer preview matches the compile plan',async({page})=>{
 const fixture=pinnedMachineFixture('vp3'),doc=initialDocument(),layer=importStitchLayer(fixture.bytes,'vp3');doc.objects=[layer];applyOperations(doc,[{op:'transform',id:layer.id,rotation:17}]);// Plan stitch 0 is a split point on the 12.7 mm limit between the origin jump and the first needle, so the first needle the canvas draws is plan stitch 1.
const firstNeedle=compile(doc).stitches.filter(s=>s.cmd==='stitch')[1];
 await page.goto('/');page.on('dialog',dialog=>dialog.accept());await expect(page.getByRole('button',{name:'New design'})).toHaveAttribute('data-tooltip',/^New design \(/);await expect(page.getByRole('button',{name:'Add ellipse'})).toHaveAttribute('title','Add ellipse (O)');await expect(page.getByRole('button',{name:'Nothing to undo'})).toBeDisabled();
 await newDesign(page);await page.locator('#machineFile').setInputFiles({name:'rotated.vp3',mimeType:'application/octet-stream',buffer:Buffer.from(fixture.bytes)});await expect(page.locator('#sourceInfo')).toContainText('VP3 stitch layer');await expect(page.locator('.object-row')).toHaveCount(1);await page.locator('#rotation').fill('17');await page.locator('#rotation').press('Tab');await expect(page.locator('#rotation')).toHaveValue('17');
 const importedId=await page.locator('.object-row').last().getAttribute('data-id'),group=page.locator(`#shapes [data-id="${importedId}"]`);expect(await group.count()).toBe(1);expect(await group.getAttribute('transform')).toBeNull();const paths=await group.locator('path').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('d'))),coordinates=paths.flatMap(d=>[...d.matchAll(/[ML](-?(?:\d+\.?\d*|\.\d+))\s+(-?(?:\d+\.?\d*|\.\d+))/g)].map(m=>[Number(m[1]),Number(m[2])]));expect(coordinates.some(([x,y])=>Math.abs(x-firstNeedle.x)<=.06&&Math.abs(y-firstNeedle.y)<=.06)).toBe(true);const saved=page.waitForEvent('download');await page.locator('#save').click();const output=await saved,path='/tmp/welcome-rotated-import.welcome';await output.saveAs(path);const project=JSON.parse(await (await import('node:fs/promises')).readFile(path,'utf8'));expect(project.objects[0].rotation).toBe(17);
});

test('browser reopens a maximum-command saved stitch project below the advertised 32 MiB project cap',async({page})=>{page.on('dialog',d=>d.accept());
 const needleCount=249999,offset=124,source=Buffer.alloc(offset+needleCount*2+4);source.writeUInt32LE(offset,0);source.writeUInt32LE(1,24);source.writeUInt32LE(needleCount,28);source.writeUInt32LE(1,116);source[offset+needleCount*2]=0x80;source[offset+needleCount*2+1]=0x10;
 const project=initialDocument();project.name='Maximum supported machine layer';project.objects=[importStitchLayer(new Uint8Array(source),'jef',{fileName:'maximum.jef'})];const savedOutput=Buffer.from(JSON.stringify(project));expect(savedOutput.length).toBeLessThan(33_554_432);await page.goto('/');await page.locator('#file').setInputFiles({name:'maximum.welcome',mimeType:'application/json',buffer:savedOutput});await expect(page.locator('.object-row')).toHaveCount(1,{timeout:15000});await expect(page.locator('#sourceInfo')).toContainText('250,000 commands');await expect(page.locator('#name')).toHaveValue('Maximum supported machine layer');
});

test('browser VP3 import round-trips supported files and names unsupported travel before export',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',dialog=>dialog.accept());const supported=pinnedMachineFixture('vp3');await page.goto('/');await newDesign(page);await page.locator('#importMachine').click();await page.locator('#machineFile').setInputFiles({name:'sample.vp3',mimeType:'application/octet-stream',buffer:Buffer.from(supported.bytes)});await expect(page.locator('#sourceInfo')).toContainText('80 commands');
 const original=page.waitForEvent('download');await page.locator('#export').click();await pickFormat(page,'vp3');await page.locator('#download').click();const rawExport=await original,rawPath='/tmp/welcome-import-original.vp3';await rawExport.saveAs(rawPath);expect(Buffer.compare(await (await import('node:fs/promises')).readFile(rawPath),Buffer.from(supported.bytes))).toBe(0);
 const x=Number(await page.locator('#posX').inputValue());await page.locator('#posX').fill(String(x+1));await page.locator('#posX').press('Tab');const changed=page.waitForEvent('download');await page.locator('#export').click();await page.locator('#download').click();const changedExport=await changed,changedPath='/tmp/welcome-import-edited.vp3';await changedExport.saveAs(changedPath);const edited=decodeEmbroidery(new Uint8Array(await (await import('node:fs/promises')).readFile(changedPath)),'vp3').stitches;
 // VP3 export splits moves longer than 12.7 mm, so the file holds at least the 60 source needles and no move is longer than that.
 const editedNeedles=edited.filter(s=>s.cmd==='stitch');expect(editedNeedles.length).toBeGreaterThanOrEqual(60);
 {let prev=null,worst=0;for(const s of edited){if(s.cmd==='stitch'&&prev)worst=Math.max(worst,Math.hypot(s.x-prev.x,s.y-prev.y));if(s.cmd!=='end')prev=s;}expect(worst).toBeLessThanOrEqual(12.7+1e-6);}
 await newDesign(page);const unsupported=[...readMachineFixtures()].find(([name])=>name.endsWith('/random1.vp3'));await page.locator('#importMachine').click();await page.locator('#machineFile').setInputFiles({name:'travel.vp3',mimeType:'application/octet-stream',buffer:Buffer.from(unsupported[1])});await expect(page.locator('#sourceInfo')).toContainText('51 commands');const moved=Number(await page.locator('#posX').inputValue());await page.locator('#posX').fill(String(moved+1));await page.locator('#posX').press('Tab');let downloaded=false;page.on('download',()=>{downloaded=true;});await page.locator('#export').click();await pickFormat(page,'vp3');await page.locator('#download').click();await expect.poll(()=>downloaded).toBe(true);await expect(page.locator('#exportError')).toBeHidden();expect(errors).toEqual([]);
});

test('opening a project fits the real geometry (rotated stitches, text outlines) in view; later edits never move the view',async({page})=>{page.on('dialog',d=>d.accept());
 const doc=initialDocument();doc.objects.find(o=>o.kind==='text').y=60;doc.objects.find(o=>o.kind==='text').rotation=15;
 for(let i=0;i<4;i++)applyOperations(doc,[{op:'add_shape',id:`badge-${i}`,kind:'rect',name:`Badge ${i}`,x:(i-1.5)*18,y:(i%2?12:-12),width:8,height:6,thread:'#527461'}]);
 const fixture=pinnedMachineFixture('jef'),layer=importStitchLayer(fixture.bytes,'jef');layer.x=-12;layer.y=-10;layer.rotation=29;doc.objects.push(layer);expect(doc.objects).toHaveLength(10);
 let x0=-55,y0=-55,x1=55,y1=55;for(const object of doc.objects)for(const line of geometry(object))for(const [x,y] of line){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
 await page.goto('/');await page.locator('#file').setInputFiles({name:'auto-fit.welcome',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(doc))});await expect(page.locator('.object-row')).toHaveCount(10);
 const view=async()=>(await page.locator('#art').getAttribute('viewBox')).split(' ').map(Number);let [vx,vy,vw,vh]=await view();
 expect(vx).toBeLessThanOrEqual(x0);expect(vy).toBeLessThanOrEqual(y0);expect(vx+vw).toBeGreaterThanOrEqual(x1);expect(vy+vh).toBeGreaterThanOrEqual(y1);
 expect(Math.max((x1-x0)/vw,(y1-y0)/vh)).toBeGreaterThan(.55);
 // moving something far outside the hoop must not change the view
 const before=await view();await page.locator('.object-row').first().click();await page.locator('#posX').fill('300');await page.locator('#posX').press('Tab');expect(await view()).toEqual(before);
});

test('oversized imported bounds stay visible and block machine export with an explicit hoop diagnostic',async({page})=>{page.on('dialog',d=>d.accept());
 const steps=12,offset=124,source=Buffer.alloc(offset+steps*2+4);source.writeUInt32LE(offset,0);source.writeUInt32LE(1,24);source.writeUInt32LE(steps,28);source.writeUInt32LE(1,116);for(let i=0;i<steps;i++)source[offset+i*2]=127;source[offset+steps*2]=0x80;source[offset+steps*2+1]=0x10;await page.goto('/');await newDesign(page);await page.locator('#machineFile').setInputFiles({name:'oversized.jef',mimeType:'application/octet-stream',buffer:source});await expect(page.locator('#objStats')).toContainText('mm outside');expect(await page.locator('#art').getAttribute('viewBox')).not.toBe('-60 -60 120 120');await page.locator('button[data-view="stitches"]').click();await expect(page.locator('#stitches path')).not.toHaveCount(0);let downloaded=false;page.on('download',()=>{downloaded=true;});await page.locator('#export').click();await pickFormat(page,'jef');await expect(page.locator('#download')).toBeDisabled();await expect(page.locator('#exportError')).toContainText('past the hoop');expect(downloaded).toBe(false);
});

test('worker load failure reports a recoverable editor error instead of leaving requests pending',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));let downloaded=false;page.on('download',()=>{downloaded=true;});await page.route('**/assets/worker-*.js',route=>route.fulfill({status:404,contentType:'text/javascript',body:'not found'}));await page.goto('/');await page.locator('#count').click();await expect(page.locator('#toast')).toContainText('Stitch worker failed to load or run');
 await page.locator('button[data-view="stitches"]').click();await page.locator('#play').click({timeout:3000});await expect(page.locator('#toast')).toContainText('Reload the editor and try again');await page.locator('#machineFile').setInputFiles({name:'failed.jef',mimeType:'application/octet-stream',buffer:Buffer.from(pinnedMachineFixture('jef').bytes)});await expect(page.locator('#toast')).toContainText('Reload the editor and try again');await expect(page.locator('#objects .object-row')).toHaveCount(5);
 await page.locator('#export').click();await pickFormat(page,'jef');await page.locator('#download').click();await expect(page.locator('#exportError')).toContainText('Reload the editor and try again');await expect(page.locator('#objects .object-row')).toHaveCount(5);expect(downloaded).toBe(false);expect(errors).toEqual([]);
});

test('single top bar and vector editing: polygon, nodes, snap, align, distribute, border and thread preview',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');await newDesign(page).catch(()=>{});page.on('dialog',d=>d.accept());await newDesign(page);
 await expect(page.locator('nav')).toHaveCount(0);await expect(page.locator('.canvas-views button[data-view="preview"]')).toBeVisible();await expect(page.locator('header.top #undo')).toBeVisible();
 const m=await page.evaluate(()=>{const m=document.querySelector('#art').getScreenCTM();return {a:m.a,d:m.d,e:m.e,f:m.f};}),at=(mx,my)=>({x:m.a*mx+m.e,y:m.d*my+m.f});
 await page.locator('#snap').click();await expect(page.locator('#snap')).toHaveClass(/active-tool/);
 await page.locator('#path').click();for(const [x,y] of [[-20,-20],[20.4,-20.3],[0,20]]){const p=at(x,y);await page.mouse.click(p.x,p.y);}const first=at(-20,-20);await page.mouse.click(first.x,first.y);
 await expect(page.locator('.object-row')).toHaveCount(1);await expect(page.locator('#pathClosed')).toBeChecked();await expect(page.locator('#type')).toHaveValue('fill');
 const polyPoints=await page.locator('#shapes polyline.shape').getAttribute('points');expect(polyPoints.split(' ').length).toBe(4);expect(polyPoints).toContain('20,-20');
 await page.locator('#border').click();await page.locator('#pathSmooth').check();expect((await page.locator('#shapes polyline.shape').getAttribute('points')).split(' ').length).toBeGreaterThan(20);
 await page.locator('#pathSmooth').uncheck();
 const mid=at(0,-20);await page.mouse.dblclick(mid.x,mid.y);
 await expect(page.locator('.path-node')).toHaveCount(4);await page.locator('#nodeDel').click();await expect(page.locator('.path-node')).toHaveCount(3);
 await page.locator('#rect').click();await page.locator('#rect').click();await page.locator('#rect').click();await expect(page.locator('.object-row')).toHaveCount(4);
 const rows=page.locator('.object-row');await rows.nth(1).click();await rows.nth(2).click({modifiers:['Shift']});await rows.nth(3).click({modifiers:['Shift']});
 await page.locator('#posX').fill('-30');await page.locator('#posX').press('Tab');
 await page.locator('[data-align="left"]').click();const xs=await page.locator('#shapes rect.shape').evaluateAll(els=>els.map(e=>e.getAttribute('x')));expect(new Set(xs).size).toBe(1);
 await expect(page.locator('[data-distribute="horizontal"]')).toBeEnabled();
 await page.locator('button[data-view="preview"]').click();await expect.poll(()=>page.evaluate(()=>Boolean(document.querySelector('#preview3d:not([hidden])[data-instances]')||document.querySelector('#stitches .thread-body')&&document.querySelector('#stitches .thread-sheen'))),{timeout:8000}).toBe(true);
 await page.screenshot({path:'/tmp/welcome-vector-editing.png'});expect(errors).toEqual([]);
});

test('Bézier handles: smooth node shows draggable handles that reshape the curve, corner removes them',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 const m=await page.evaluate(()=>{const m=document.querySelector('#art').getScreenCTM();return {a:m.a,d:m.d,e:m.e,f:m.f};}),at=(x,y)=>({x:m.a*x+m.e,y:m.d*y+m.f});
 await page.locator('#path').click();for(const [x,y] of [[-20,0],[0,0],[20,0]]){const p=at(x,y);await page.mouse.click(p.x,p.y);}await page.keyboard.press('Enter');
 await expect(page.locator('.object-row')).toHaveCount(1);const poly=page.locator('#shapes polyline.shape'),before=await poly.getAttribute('points');
 await page.locator('.path-node').nth(1).click({force:true});await expect(page.locator('#nodeSmooth')).toBeEnabled();await page.locator('#nodeSmooth').click();
 await expect(page.locator('.path-handle')).toHaveCount(2);const h=page.locator('.path-handle').nth(1),hb=await h.boundingBox(),from={x:hb.x+hb.width/2,y:hb.y+hb.height/2};
 await page.mouse.move(from.x,from.y);await page.mouse.down();await page.mouse.move(from.x+10,from.y-40,{steps:4});await page.mouse.up();
 const after=await poly.getAttribute('points');expect(after).not.toBe(before);expect(after.split(' ').length).toBeGreaterThan(8);
 await page.locator('#undo').click();await expect(page.locator('#nodeCorner')).toBeEnabled();await page.locator('#nodeCorner').click();await expect(page.locator('.path-handle')).toHaveCount(0);expect(errors).toEqual([]);
});

test('grouping selects and drags members together; ungroup releases them',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#rect').click();await page.locator('#ellipse').click();await page.locator('#rect').click();const rows=page.locator('.object-row');await expect(rows).toHaveCount(3);
 await rows.nth(0).click();await rows.nth(1).click({modifiers:['Shift']});await page.locator('#group').click();
 await rows.nth(2).click();await rows.nth(0).click();await expect(page.locator('.object-row.selected')).toHaveCount(2);
 await page.keyboard.press('Control+Shift+G');await rows.nth(2).click();await rows.nth(0).click();await expect(page.locator('.object-row.selected')).toHaveCount(1);expect(errors).toEqual([]);
});

test('sidebar tools: select, line, polygon, star and pen with curve handles, plus shortcuts',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 const m=await page.evaluate(()=>{const m=document.querySelector('#art').getScreenCTM();return {a:m.a,d:m.d,e:m.e,f:m.f};}),at=(x,y)=>({x:m.a*x+m.e,y:m.d*y+m.f});
 for(const id of ['select','line','polygon','star','pen','rect','ellipse','path','letter'])await expect(page.locator('#'+id)).toBeVisible();await expect(page.locator('#select')).toHaveClass(/active-tool/);
 await page.locator('#line').click();await expect(page.locator('#line')).toHaveClass(/active-tool/);let a=at(-30,-30),b=at(30,-10);await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(b.x,b.y,{steps:4});await page.mouse.up();
 await expect(page.locator('.object-row')).toHaveCount(1);await expect(page.locator('.object-row').first()).toContainText('Line');await expect(page.locator('#select')).toHaveClass(/active-tool/);
 await page.locator('#polygon').click();await page.locator('#sides').fill('6');await page.locator('#sides').evaluate(e=>e.blur());a=at(-20,20);b=at(-8,20);await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(b.x,b.y,{steps:3});await page.mouse.up();
 await expect(page.locator('.object-row').last()).toContainText('Polygon 6');expect((await page.locator('#shapes polyline.shape').last().getAttribute('points')).split(' ').length).toBe(7);
 await page.keyboard.press('s');await expect(page.locator('#star')).toHaveClass(/active-tool/);a=at(20,20);b=at(32,20);await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(b.x,b.y,{steps:3});await page.mouse.up();
 await expect(page.locator('.object-row').last()).toContainText('Star 6');expect((await page.locator('#shapes polyline.shape').last().getAttribute('points')).split(' ').length).toBe(13);
 await page.keyboard.press('p');await expect(page.locator('#pen')).toHaveClass(/active-tool/);a=at(-25,40);const c=at(0,40),d=at(25,40);
 await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.up();await page.mouse.move(c.x,c.y);await page.mouse.down();await page.mouse.move(c.x+25,c.y-30,{steps:4});await page.mouse.up();await page.mouse.click(d.x,d.y);await page.keyboard.press('Enter');
 await expect(page.locator('.object-row').last()).toContainText('Drawn path');const pen=await page.locator('#shapes polyline.shape').last().getAttribute('points');expect(pen.split(' ').length).toBeGreaterThan(10);
 await page.keyboard.press('l');await page.keyboard.press('Escape');await expect(page.locator('#select')).toHaveClass(/active-tool/);expect(errors).toEqual([]);
});

test('hoop is editable: custom size resizes the canvas, flags overflow, keeps undo, and exports within JEF limits',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await expect(page.locator('#hoopW')).toHaveValue('110.0');await expect(page.locator('#hoopH')).toHaveValue('110.0');
 await page.locator('#rect').click();await page.keyboard.press('Escape');await page.locator('#hoopW').fill('80');await page.locator('#hoopW').press('Tab');await page.locator('#hoopH').fill('60');await page.locator('#hoopH').press('Tab');
 await expect(page.locator('#hoopRing')).toHaveAttribute('width','80');await expect(page.locator('#hoopRing')).toHaveAttribute('height','60');
 await page.locator('#hoopW').fill('50');await page.locator('#hoopW').press('Tab');await page.locator('#hoopH').fill('50');await page.locator('#hoopH').press('Tab');await expect(page.locator('#hoopW')).toHaveValue('50.0');await page.locator('.object-row').first().click();await page.locator('#posX').fill('40');await page.locator('#posX').press('Tab');
 await page.locator('button[data-view="stitches"]').click();await expect(page.locator('#issuesBtn')).toHaveAttribute('title',/past the hoop/);
 await page.locator('#undo').click();await page.locator('#undo').click();await page.locator('#undo').click();await page.keyboard.press('Escape');await expect(page.locator('#hoopW')).toHaveValue('80.0');
 await page.locator('#hoopW').fill('140');await page.locator('#hoopW').press('Tab');await page.locator('#hoopH').fill('200');await page.locator('#hoopH').press('Tab');const download=page.waitForEvent('download');await page.locator('#export').click();await pickFormat(page,'vp3');await page.locator('#download').click();await download;
 await page.locator('#hoopW').fill('5');await page.locator('#hoopW').press('Tab');await expect(page.locator('#hoopW')).toHaveValue('10.0');await expect(page.locator('#hoopW').locator('xpath=ancestor::*[contains(@class,"form-row")][1]').locator('.clamp-note')).toContainText('Min 10 mm');expect(errors).toEqual([]);
});

test('the last hoop size is remembered for new documents and reloads',async({page})=>{
 await page.goto('/');page.on('dialog',d=>d.accept());await page.locator('#hoopW').fill('90');await page.locator('#hoopW').press('Tab');await page.locator('#hoopH').fill('70');await page.locator('#hoopH').press('Tab');
 await newDesign(page);await expect(page.locator('#hoopW')).toHaveValue('90.0');await page.reload();await expect(page.locator('#hoopW')).toHaveValue('90.0');await expect(page.locator('#hoopH')).toHaveValue('70.0');
});

test('agent relay: the Agent dialog creates a private link and an MCP client edits the open document live; revoke locks it out',async({page})=>{
 const {Client}=await import('@modelcontextprotocol/sdk/client/index.js'),{StreamableHTTPClientTransport}=await import('@modelcontextprotocol/sdk/client/streamableHttp.js');
 const {child,origin}=await startServer();
 try{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(origin+'/');page.on('dialog',d=>d.accept());await newDesign(page);
  await page.locator('#settingsBtn').click();await page.locator('#copyEndpoint').click();await expect(page.locator('#agentDialog')).toBeVisible();await expect(page.locator('#agentUrl')).toHaveValue(/\/mcp\/[A-Za-z0-9_-]{32,}$/);await expect(page.locator('#agentStatus')).toContainText('Waiting for an agent');
  const link=await page.locator('#agentUrl').inputValue();await page.locator('#agentDialog button:not([type=button])').click();await expect(page.locator('#copyEndpoint')).toHaveClass(/agent-on/);
  const client=new Client({name:'e2e-agent',version:'1'});await client.connect(new StreamableHTTPClientTransport(new URL(link)));
  const call=(name,args)=>client.callTool({name,arguments:args});const inspect=await call('document_inspect',{documentId:'live'});expect(inspect.structuredContent.objects).toHaveLength(0);
  const applied=await call('document_apply',{documentId:'live',expectedRevision:inspect.structuredContent.revision,operations:[{op:'add_shape',id:'agent-rect',kind:'rect',x:-15,y:-10,width:30,height:20,thread:'#d9897e'},{op:'add_text',id:'agent-text',text:'HI',x:-8,y:14,height:8}]});expect(applied.isError).toBeFalsy();
  await expect(page.locator('.object-row')).toHaveCount(2);await expect(page.locator('#shapes [data-id="agent-rect"]')).toBeAttached();await expect(page.locator('#saved')).toHaveCount(0);
  await page.locator('#undo').click();await expect(page.locator('.object-row')).toHaveCount(0);const stale=await call('document_apply',{documentId:'live',expectedRevision:applied.structuredContent.revision,operations:[{op:'delete',id:'agent-rect'}]});expect(stale.isError).toBe(true);
  const plan=await call('embroidery_compile',{documentId:'live',expectedRevision:(await call('document_inspect',{documentId:'live'})).structuredContent.revision});expect(plan.isError).toBe(true);
  await expect(page.locator('#copyEndpoint')).toHaveClass(/agent-active/);
  {const bytes=Buffer.from(pinnedMachineFixture('jef').bytes),rev=(await call('document_inspect',{documentId:'live'})).structuredContent.revision,imported=await call('document_import_embroidery',{documentId:'live',expectedRevision:rev,fileName:'agent.jef',format:'jef',dataBase64:bytes.toString('base64')});expect(imported.isError).toBeFalsy();await expect(page.locator('.object-row').last()).toContainText('stitch layer');await expect(page.locator('#sourceInfo')).toContainText('201 commands');}
  await page.locator('#settingsBtn').click();await page.locator('#copyEndpoint').click();await page.locator('#agentRevoke').click();await expect(page.locator('#agentUrl')).not.toHaveValue(link);await expect(page.locator('#agentUrl')).toHaveValue(/\/mcp\/[A-Za-z0-9_-]{32,}$/);
  const dead=await fetch(link,{method:'POST',headers:{'content-type':'application/json',accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list'})});expect(dead.status).toBe(401);
  expect(errors).toEqual([]);await client.close().catch(()=>{});
 }finally{child.kill('SIGTERM');}
});
test('agent relay: a failed revoke keeps the owner key and the link, and says so; a retry that succeeds clears both',async({page})=>{
 const {child,origin}=await startServer();
 try{
  await page.goto(origin+'/');page.on('dialog',d=>d.accept());await newDesign(page);
  await page.locator('#settingsBtn').click();await page.locator('#copyEndpoint').click();await expect(page.locator('#agentUrl')).toHaveValue(/\/mcp\/[A-Za-z0-9_-]{32,}$/);
  const link=await page.locator('#agentUrl').inputValue();
  const ownerKey=()=>page.evaluate(()=>sessionStorage.getItem('welcome.agentSession'));
  const before=await ownerKey();expect(before).toContain('ownerKey');
  await page.route('**/api/session/revoke',route=>route.fulfill({status:500,contentType:'application/json',body:'{"error":"down"}'}));
  await page.locator('#agentRevoke').click();
  await expect(page.locator('#agentStatus')).toContainText('Could not revoke the link. It is still active');await expect(page.locator('#agentStatus')).not.toContainText('Link revoked');
  expect(await ownerKey()).toBe(before);await expect(page.locator('#agentUrl')).toHaveValue(link);await expect(page.locator('#agentRevoke')).toBeEnabled();
  await page.unroute('**/api/session/revoke');
  await page.locator('#agentRevoke').click();
  await expect(page.locator('#agentStatus')).toContainText('Link revoked');await expect(page.locator('#agentStatus')).not.toContainText('Connected.');await expect(page.locator('#agentUrl')).not.toHaveValue(link);
  expect(await ownerKey()).not.toBe(before);
 }finally{child.kill('SIGTERM');}
});

test('satin column: path stitch type, width control, thick design stroke and compiled zigzag',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#line').click();const m=await page.evaluate(()=>{const m=document.querySelector('#art').getScreenCTM();return {a:m.a,d:m.d,e:m.e,f:m.f};}),at=(x,y)=>({x:m.a*x+m.e,y:m.d*y+m.f}),a=at(-25,0),b=at(25,0);
 await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(b.x,b.y,{steps:4});await page.mouse.up();
 await expect(page.locator('#satinRow')).toBeHidden();await expect(page.locator('#typeChoice')).not.toHaveAttribute('title',/Convert to path first/);expect(await page.locator('#type option[value=satin]').evaluate(o=>o.disabled)).toBe(false);await page.locator('#type').selectOption('satin');await expect(page.locator('#satinRow')).toBeVisible();await page.locator('#satinWidth').fill('6');await page.locator('#satinWidth').press('Tab');
 expect(await page.locator('#shapes polyline.shape').evaluate(el=>getComputedStyle(el).strokeWidth)).toBe('6px');
 await page.locator('button[data-view="stitches"]').click();await expect.poll(async()=>Number(((await page.locator('#playbackStitches').textContent())||'').replace(/,/g,'').match(/ of (\d+)/)?.[1]||0)).toBeGreaterThan(90);
 await page.locator('#rect').click();expect(await page.locator('#type option[value=satin]').evaluate(o=>o.disabled)).toBe(true);await expect(page.locator('#typeChoice')).toHaveAttribute('title',/Convert to path first/);await pickTile(page,'#typeChoice','satin',{force:true});await expect(page.locator('#type')).toHaveValue('fill');await expect(page.locator('#toast')).not.toContainText('Invalid Welcome project');await expect(page.locator('#toast')).not.toContainText(/[0-9a-f]{8}-[0-9a-f]{4}/);expect(errors).toEqual([]);
});

test('satin width reset: shown off default, one click restores 3 mm as one undo step, keyboard reachable',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#line').click();const m=await page.evaluate(()=>{const m=document.querySelector('#art').getScreenCTM();return {a:m.a,d:m.d,e:m.e,f:m.f};}),at=(x,y)=>({x:m.a*x+m.e,y:m.d*y+m.f}),a=at(-25,0),b=at(25,0);
 await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(b.x,b.y,{steps:4});await page.mouse.up();
 await page.locator('#type').selectOption('satin');await expect(page.locator('#satinRow')).toBeVisible();
 const reset=page.locator('#satinWidthReset');await expect(reset).toBeHidden();
 await page.locator('#satinWidth').fill('6');await page.locator('#satinWidth').press('Enter');
 await expect(reset).toBeVisible();await expect(reset).toHaveAccessibleName('Reset to default (3 mm)');await expect(reset).toHaveAttribute('title','Reset to default (3 mm)');
 await reset.focus();await page.keyboard.press('Enter');
 await expect(page.locator('#satinWidth')).toHaveValue('3.0');await expect(reset).toBeHidden();
 expect(await page.locator('#shapes polyline.shape').evaluate(el=>getComputedStyle(el).strokeWidth)).toBe('3px');
 await page.locator('#undo').click();await expect(page.locator('#satinWidth')).toHaveValue('6.0');await expect(reset).toBeVisible();
 expect(errors).toEqual([]);
});

test('subtract makes a hole (even-odd render, fewer stitches) and ties add lock stitches',async({page})=>{
 const n=async()=>Number(((await page.locator('#playbackStitches').textContent())||'').replace(/,/g,'').match(/ of (\d+)/)?.[1]||0);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#rect').click();await page.locator('#posX').fill('-20');await page.locator('#posX').press('Tab');await page.locator('#posY').fill('-20');await page.locator('#posY').press('Tab');await page.locator('#sizeW').fill('40');await page.locator('#sizeW').press('Tab');await page.locator('#sizeH').fill('40');await page.locator('#sizeH').press('Tab');
 await page.locator('#ellipse').click();await page.locator('#posX').fill('-8');await page.locator('#posX').press('Tab');await page.locator('#posY').fill('-8');await page.locator('#posY').press('Tab');await page.locator('#sizeW').fill('16');await page.locator('#sizeW').press('Tab');await page.locator('#sizeH').fill('16');await page.locator('#sizeH').press('Tab');
 await expect(page.locator('#subtract')).toBeHidden();await page.locator('.object-row').first().click();await page.locator('.object-row').last().click({modifiers:['Shift']});await expect(page.locator('#subtract')).toBeEnabled();
 await page.locator('button[data-view="stitches"]').click();await expect.poll(n).toBeGreaterThan(0);const before=await n();
 await page.locator('#subtract').click();await expect(page.locator('.object-row')).toHaveCount(1);await expect(page.locator('#shapes path.shape')).toHaveAttribute('fill-rule','evenodd');
 await page.locator('button[data-view="stitches"]').click();await page.locator('#playbackStitches').click();await expect.poll(async()=>{const v=await n();return v>0&&v<before;}).toBe(true);const holed=await n();
 await page.keyboard.press('Escape');await page.locator('#secDoc summary').click();await page.locator('#ties').check();await page.locator('#playbackStitches').click();await expect.poll(async()=>(await n())>holed).toBe(true);expect(errors).toEqual([]);
});

test('3D orbit and zoom leave the turntable stopped, and Reset returns the camera to its start',async({page})=>{
 await page.goto('/');const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available in this browser');
 await page.locator('button[data-view="preview"]').click();const canvas=page.locator('#preview3d');await expect(canvas).toHaveAttribute('data-instances',/^[1-9]\d+$/,{timeout:8000});
 const turn=page.locator('#previewTurn');await expect(turn).toHaveAttribute('aria-pressed','false');
 const box=await canvas.boundingBox();await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();await page.mouse.move(box.x+box.width/2+60,box.y+box.height/2,{steps:4});await page.mouse.up();
 const orbitedYaw=await canvas.getAttribute('data-yaw');expect(orbitedYaw).not.toBe('0.000');
 await expect(turn).toHaveAttribute('aria-pressed','false');
 await page.locator('button[data-view="design"]').click();await expect(canvas).toBeHidden();await page.locator('button[data-view="preview"]').click();await expect(canvas).toBeVisible();await expect(canvas).toHaveAttribute('data-yaw',orbitedYaw);
 await page.locator('#previewReset').click();await expect(canvas).toHaveAttribute('data-yaw','0.000');await expect(canvas).toHaveAttribute('data-zoom','1.000');await expect(turn).toHaveAttribute('aria-pressed','false');
 const c2=await canvas.boundingBox();await page.mouse.move(c2.x+c2.width/2,c2.y+c2.height/2);await page.mouse.wheel(0,-200);await expect.poll(async()=>Number(await canvas.getAttribute('data-zoom'))).toBeGreaterThan(1);
});

test('WebGL thread preview renders stitches, orbits, zooms and resets; fabric shows in preview only',async({page})=>{
 await page.goto('/');const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available in this browser');
 await expect(page.locator('#preview3d')).toBeHidden();await page.locator('button[data-view="preview"]').click();const canvas=page.locator('#preview3d');await expect(canvas).toBeVisible();await expect(canvas).toHaveAttribute('data-instances',/^[1-9]\d+$/,{timeout:8000});
 const box=await canvas.boundingBox();expect(box.width).toBeGreaterThan(300);
 const dark=await page.evaluate(()=>{const c=document.querySelector('#preview3d'),t=document.createElement('canvas');t.width=c.width;t.height=c.height;const x=t.getContext('2d');x.drawImage(c,0,0);const d=x.getImageData(0,0,t.width,t.height).data;const set=new Set();for(let i=0;i<d.length;i+=4*97)set.add(`${d[i]>>5}${d[i+1]>>5}${d[i+2]>>5}`);return set.size;});expect(dark).toBeGreaterThan(6);
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();await page.mouse.move(box.x+box.width/2+80,box.y+box.height/2+30,{steps:5});await page.mouse.up();
 await expect(canvas).not.toHaveAttribute('data-yaw','0.000');await page.mouse.wheel(0,-300);await expect.poll(async()=>Number(await canvas.getAttribute('data-zoom'))).toBeGreaterThan(1);await canvas.dblclick();await expect(canvas).toHaveAttribute('data-yaw','0.000');await expect(canvas).toHaveAttribute('data-zoom','1.000');
 await page.locator('button[data-view="design"]').click();await expect(canvas).toBeHidden();await expect(page.locator('#art')).toBeVisible();
});

test('union merges overlapping shapes; lettering can be put on a path and detached',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#rect').click();await page.locator('#ellipse').click();await page.locator('#posX').fill('-4');await page.locator('#posX').press('Tab');
 await page.locator('.object-row').first().click();await page.locator('.object-row').last().click({modifiers:['Shift']});await expect(page.locator('#union')).toBeEnabled();await expect(page.locator('#intersect')).toBeEnabled();
 await page.locator('#union').click();await expect(page.locator('.object-row')).toHaveCount(1);await expect(page.locator('#shapes path.shape, #shapes polyline.shape')).toHaveCount(1);
 await newDesign(page);
 await page.locator('#line').click();const m=await page.evaluate(()=>{const m=document.querySelector('#art').getScreenCTM();return {a:m.a,d:m.d,e:m.e,f:m.f};}),at=(x,y)=>({x:m.a*x+m.e,y:m.d*y+m.f}),a=at(-30,10),b=at(30,-10);
 await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(b.x,b.y,{steps:4});await page.mouse.up();
 await page.locator('#letter').click();await expect(page.locator('#textOnPath')).toBeHidden();
 await page.locator('.object-row').first().click();await page.locator('.object-row').last().click({modifiers:['Shift']});await expect(page.locator('#textOnPath')).toBeEnabled();
 const textId=await page.locator('.object-row').last().getAttribute('data-id'),textEl=page.locator(`#shapes [data-id="${textId}"]`);
 const before=await textEl.evaluate(el=>el.innerHTML);await page.locator('#textOnPath').click();await expect(page.locator('#alongOffset')).toBeVisible();
 const after=await textEl.evaluate(el=>el.innerHTML);expect(after).not.toBe(before);
 await page.locator('#alongOffset').fill('8');await page.locator('#alongOffset').press('Tab');expect(await textEl.evaluate(el=>el.innerHTML)).not.toBe(after);
 await page.locator('#textOffPath').click();await expect(page.locator('#alongOffset')).toBeHidden();expect(await textEl.evaluate(el=>el.innerHTML)).toBe(before);expect(errors).toEqual([]);
});

test('export dialog offers the chosen machine\'s formats first',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.locator('#export').click();
 const formats=async()=>page.locator('#format option').evaluateAll(os=>os.map(o=>o.value));
 // Not sure is the default: DST, plus the print and vector outputs.
 await expect(page.locator('#machine')).toHaveValue('unsure');
 await expect(page.locator('#format')).toHaveValue('dst');
 expect(await formats()).toEqual(['dst','svg','print','applique-print','dxf','__more_formats__']);
 // Choosing a brand offers its formats and selects its usual one.
 await page.locator('#machine').selectOption('brother');
 await expect(page.locator('#format')).toHaveValue('pes6');
 expect(await formats()).toEqual(['pec','pes','pes6','svg','print','applique-print','dxf','__more_formats__']);
 await page.locator('#machine').selectOption('janome');
 await expect(page.locator('#format')).toHaveValue('jef');
 expect(await formats()).toEqual(['jef','sew','svg','print','applique-print','dxf','__more_formats__']);
 // Advanced users can still reach every format.
 await page.locator('#format').selectOption('__more_formats__');
 expect((await formats()).length).toBe(EXPORT_FORMAT_COUNT);
 await expect(page.locator('#format option[value="col"]')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('DST can be exported from the dialog',async({page})=>{
 await page.goto('/');const download=page.waitForEvent('download');await page.locator('#export').click();await pickFormat(page,'dst');await page.locator('#download').click();const file=await download;expect(file.suggestedFilename()).toMatch(/\.dst$/);
 const path=await file.path(),bytes=await (await import('node:fs/promises')).readFile(path);expect(bytes.subarray(0,3).toString()).toBe('LA:');expect(bytes[bytes.length-3+2]).toBe(0xF3);
});

test('Inkscape-style tools: offset, array, sewing order, per-object fill, SVG export and node snapping',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 const stitches=async()=>Number(((await page.locator('#count').textContent())||'').replace(/,/g,'').match(/(\d+) stitches/)?.[1]||0);
 await page.locator('#rect').click();const rowId=await page.locator('.object-row.selected').getAttribute('data-id');
 await openFolds(page);await page.locator('#offsetMm').fill('3');await page.locator('#offsetBtn').click();await expect(page.locator('#sizeW')).toHaveValue('30.0');await expect(page.locator('#sizeH')).toHaveValue('22.0');
 await page.locator('#arrMode').selectOption('linear');await page.locator('#arrCount').fill('3');await page.locator('#arrA').fill('0');await page.locator('#arrB').fill('30');await page.locator('#arrBtn').click();await expect(page.locator('.object-row')).toHaveCount(3);
 await page.locator('#arrMode').selectOption('radial');await expect(page.locator('#arrAngleRow')).toBeVisible();await page.locator('#arrMode').selectOption('along');await expect(page.locator('#arrALabel')).toBeHidden();
 await page.locator('.object-row').first().click();await page.locator('#thread').selectOption('#d9897e');await page.locator('.object-row').nth(1).click();await page.locator('#thread').selectOption('#527461');await page.locator('.object-row').nth(2).click();await page.locator('#thread').selectOption('#d9897e');
 await page.locator('#ordSort').click();const colors=await page.locator('.object-row .swatch').evaluateAll(els=>els.map(e=>e.style.background));expect(colors[0]).toBe(colors[1]);expect(colors[1]).not.toBe(colors[2]);
 await page.locator('.object-row').first().click();await page.locator('#ordFront').click();await expect(page.locator('.object-row').last()).toHaveClass(/selected/);
 await page.locator('.object-row').first().click();await page.locator('#spacing').fill('0.25');await page.locator('#spacing').press('Tab');await expect(page.locator('#fillReset')).toBeVisible();await page.locator('#fillResetBtn').click();await expect(page.locator('#fillReset')).toBeHidden();
 await page.locator('#selectSame').click();expect(await page.locator('.object-row.selected').count()).toBeGreaterThanOrEqual(1);
 await page.keyboard.press('Control+a');await expect(page.locator('.object-row.selected')).toHaveCount(3);
 const download=page.waitForEvent('download');await page.locator('#export').click();await pickFormat(page,'svg');await page.locator('#download').click();const file=await download;expect(file.suggestedFilename()).toMatch(/\.svg$/);const svg=await (await import('node:fs/promises')).readFile(await file.path(),'utf8');expect(svg).toMatch(/<svg [^>]*viewBox="-55 -55 110 110"/);expect((svg.match(/<path /g)||[]).length).toBe(3);
 await newDesign(page);await page.locator('#snap').click();await page.locator('#line').click();
 const m=await page.evaluate(()=>{const m=document.querySelector('#art').getScreenCTM();return {a:m.a,d:m.d,e:m.e,f:m.f};}),at=(x,y)=>({x:m.a*x+m.e,y:m.d*y+m.f});
 const a=at(-20,0),b=at(20,0);await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(b.x,b.y,{steps:3});await page.mouse.up();
 await page.locator('#line').click();const c=at(20.9,0.8),d=at(30,25);await page.mouse.move(c.x,c.y);await page.mouse.down();await page.mouse.move(d.x,d.y,{steps:3});await page.mouse.up();
 const second=await page.locator('#shapes polyline.shape').last().getAttribute('points');expect(second.startsWith('20,0')).toBe(true);expect(errors).toEqual([]);
});

test('font picker: searchable list with live previews, categories, keyboard, text options and fonts loaded from a file',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#letter').click();await page.locator('#letteringText').fill('Fox 123');await page.locator('#letteringText').press('Tab');
 await page.locator('#fontButton').click();await expect(page.locator('#fontPanel')).toBeVisible();await expect(page.locator('.font-row').first()).toBeVisible();expect(await page.locator('.font-row').count()).toBeGreaterThan(150);
 await expect(page.locator('.font-row svg path').first()).toBeAttached({timeout:8000});
 await page.locator('#fontSearch').fill('lato');expect(await page.locator('.font-row').count()).toBeGreaterThanOrEqual(2);expect(await page.locator('.font-row').count()).toBeLessThan(8);
 await expect(page.locator('.font-row').first().locator('svg path').first()).toBeAttached({timeout:8000});
 await page.locator('#fontSearch').fill('');await page.locator('#fontFilterChoice').click();await page.locator('.font-show-option[data-cat="satin"]').click();const satinCount=await page.locator('.font-row').count();expect(satinCount).toBeGreaterThan(20);await page.locator('#fontFilterChoice').click();await page.locator('.font-show-option[data-cat="tt"]').click();const ttCount=await page.locator('.font-row').count();expect(ttCount).toBe(78);
 await page.locator('#fontSearch').fill('pacifico');await page.locator('#fontSearch').press('Enter');await expect(page.locator('#fontPanel')).toBeHidden();await expect(page.locator('#font')).toHaveValue('ttf/pacifico');await expect(page.locator('#fontButtonName')).toHaveText('Pacifico');
 await expect(page.locator('#shapes g.shape path[fill-rule="evenodd"]').first()).toBeAttached({timeout:8000});await expect(page.locator('#textStitchRow')).toBeVisible();
 const width=async()=>Number(await page.locator('#sizeW').inputValue());const w0=await width();
 await page.locator('#tracking').fill('4');await page.locator('#tracking').press('Tab');await expect.poll(width).toBeGreaterThan(w0+20);
 await page.locator('#textItalic').click();await expect(page.locator('#textItalic')).toHaveAttribute('aria-pressed','true');await page.locator('#textBold').click();await expect(page.locator('#textBold')).toHaveAttribute('aria-pressed','true');
 const bh=async()=>(await page.locator('#shapes g.shape').first().boundingBox()).height,h0=await bh();await page.locator('#letteringText').fill('Fox\nJump');await page.locator('#letteringText').press('Tab');await expect.poll(bh).toBeGreaterThan(h0*1.5);
 await page.locator('#alignCenter').click();await expect(page.locator('#alignCenter')).toHaveAttribute('aria-pressed','true');await page.locator('#lineHeight').fill('1.4');await page.locator('#lineHeight').press('Tab');
 await page.locator('button[data-view="stitches"]').click();await expect.poll(async()=>Number(((await page.locator('#playbackStitches').textContent())||'').replace(/,/g,'').match(/ of (\d+)/)?.[1]||0),{timeout:15000}).toBeGreaterThan(300);
 await page.locator('#textStitch').selectOption('run');await expect(page.locator('#textStitch')).toHaveValue('run');
 // a Ink/Stitch satin font, switched through the picker with the keyboard
 await page.locator('#fontButton').click();await page.locator('#fontSearch').fill('emilio');await page.locator('#fontSearch').press('ArrowDown');await page.locator('#fontSearch').press('ArrowUp');await page.locator('#fontSearch').press('Enter');await expect(page.locator('#font')).toHaveValue(/inkstitch\/emilio_20/);
 await expect.poll(async()=>await page.locator('#letteringHeight').getAttribute('max')).toBe('67.9');
 // saved projects keep the font and reopen it
 const saved=page.waitForEvent('download');await page.locator('#save').click();const file=await saved,fs=await import('node:fs/promises'),project=JSON.parse(await fs.readFile(await file.path(),'utf8'));expect(project.objects.at(-1).font).toBe('inkstitch/emilio_20');expect(project.objects.at(-1).align).toBe('center');
 // a font from a local file travels inside the project
 await page.locator('#fontButton').click();await page.locator('#fontFile').setInputFiles('test/fixtures/BebasNeue-Regular.ttf');await expect(page.locator('#toast')).toContainText('Loaded');await expect(page.locator('#font')).toHaveValue(/custom\/BebasNeue-Regular/);
 await expect(page.locator('#fontButtonName')).toHaveText('BebasNeue-Regular');const saved2=page.waitForEvent('download');await page.locator('#save').click();const project2=JSON.parse(await fs.readFile(await (await saved2).path(),'utf8'));expect(Object.keys(project2.customFonts)).toHaveLength(1);expect(project2.objects.at(-1).font).toMatch(/^custom\//);
 await newDesign(page);await page.locator('#file').setInputFiles({name:'font.welcome',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project2))});await expect(page.locator('.object-row')).toHaveCount(1);await expect(page.locator('#shapes g.shape path').first()).toBeAttached({timeout:8000});expect(errors).toEqual([]);
});

const openFolds=page=>page.evaluate(()=>document.querySelectorAll('details.sec-fold').forEach(d=>{d.open=true;}));
const ctm=async page=>page.evaluate(()=>{const m=document.querySelector('#art').getScreenCTM();return {a:m.a,d:m.d,e:m.e,f:m.f};});
const toScreen=(m,x,y)=>({x:m.a*x+m.e,y:m.d*y+m.f});
const viewBox=async page=>(await page.locator('#art').getAttribute('viewBox')).split(' ').map(Number);

test('viewport: wheel zooms at the cursor, space-drag and middle-drag pan, fit buttons, and edits never move the view',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 const v0=await viewBox(page);expect(v0[2]/v0[3]).toBeGreaterThan(1.1);const box=await page.locator('.canvas').boundingBox(),cx=box.x+box.width/2,cy=box.y+box.height/2;
 await page.mouse.move(cx,cy);await page.mouse.wheel(0,-300);await expect.poll(async()=>(await viewBox(page))[2]).toBeLessThan(v0[2]*.8);const v1=await viewBox(page);await expect(page.locator('#zoomPct')).not.toHaveText('100%');
 await page.locator('#zoomOut').click();await page.locator('#zoomOut').click();expect((await viewBox(page))[2]).toBeGreaterThan(v1[2]);
 await page.keyboard.down('Space');await page.mouse.move(cx,cy);await page.mouse.down();await page.mouse.move(cx+120,cy+60,{steps:4});await page.mouse.up();await page.keyboard.up('Space');const v2=await viewBox(page);expect(v2[0]).toBeLessThan(v1[0]-5);
 await page.mouse.move(cx,cy);await page.mouse.down({button:'middle'});await page.mouse.move(cx-100,cy,{steps:3});await page.mouse.up({button:'middle'});expect((await viewBox(page))[0]).toBeGreaterThan(v2[0]+5);
 await page.locator('#zoomFit').click();const fit=await viewBox(page);expect(Math.abs((fit[0]+fit[2]/2))).toBeLessThan(3);expect(fit[2]).toBeGreaterThan(110);
 await page.locator('#rect').click();await page.locator('#posX').fill('500');await page.locator('#posX').press('Tab');expect(await viewBox(page)).toEqual(fit);
 await page.locator('#zoomAll').click();expect((await viewBox(page))[2]).toBeGreaterThan(fit[2]*2);await page.keyboard.press('Shift+Digit0');await expect(page.locator('#zoomPct')).toHaveText('100%');expect(errors).toEqual([]);
});

test('selection handles: resize with corner and edge handles, proportional resize, rotate, move, marquee select, nudge',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#rect').click();await expect(page.locator('.sel-handle')).toHaveCount(9);const dim=async()=>({w:Number(await page.locator('#sizeW').inputValue()),h:Number(await page.locator('#sizeH').inputValue()),x:Number(await page.locator('#posX').inputValue()),y:Number(await page.locator('#posY').inputValue())});
 const d0=await dim();let m=await ctm(page);
 const drag=async(handle,dx,dy,mods=[])=>{const h=page.locator(`.sel-handle[data-handle="${handle}"]`),b=await h.boundingBox(),sx=b.x+b.width/2,sy=b.y+b.height/2;for(const k of mods)await page.keyboard.down(k);await page.mouse.move(sx,sy);await page.mouse.down();await page.mouse.move(sx+dx,sy+dy,{steps:5});await page.mouse.up();for(const k of mods)await page.keyboard.up(k);};
 await drag('se',m.a*6,m.d*4);let d1=await dim();expect(Math.abs(d1.w-(d0.w+6))).toBeLessThan(.3);expect(Math.abs(d1.h-(d0.h+4))).toBeLessThan(.3);expect(d1.x).toBe(d0.x);
 await drag('e',m.a*-4,0);let d2=await dim();expect(Math.abs(d2.w-(d1.w-4))).toBeLessThan(.3);expect(Math.abs(d2.h-d1.h)).toBeLessThan(.05);
 await drag('nw',m.a*-5,m.d*-1,['Shift']);let d3=await dim();expect(Math.abs(d3.w/d3.h-d2.w/d2.h)).toBeLessThan(.02);expect(d3.w).toBeGreaterThan(d2.w+2);
 await page.locator('#undo').click();await page.locator('#undo').click();await page.locator('#undo').click();expect(await dim()).toEqual(d0);
 const rot=page.locator('.sel-handle[data-handle="rot"]'),rb=await rot.boundingBox(),box=await page.locator('#shapes rect.shape').boundingBox(),c={x:box.x+box.width/2,y:box.y+box.height/2};
 await page.mouse.move(rb.x+rb.width/2,rb.y+rb.height/2);await page.mouse.down();await page.mouse.move(c.x+120,c.y,{steps:6});await page.keyboard.down('Shift');await page.mouse.move(c.x+121,c.y+1);await page.keyboard.up('Shift');await page.mouse.up();expect(Number(await page.locator('#rotation').inputValue())).toBe(90);
 await page.locator('#undo').click();expect(Number(await page.locator('#rotation').inputValue())).toBe(0);
 // move by dragging the body, nudge with the keyboard
 const b2=await page.locator('#shapes rect.shape').boundingBox();await page.mouse.move(b2.x+b2.width/2,b2.y+b2.height/2);await page.mouse.down();await page.mouse.move(b2.x+b2.width/2+m.a*10,b2.y+b2.height/2,{steps:4});await page.mouse.up();expect(Math.abs((await dim()).x-(d0.x+10))).toBeLessThan(.3);
 await page.keyboard.press('ArrowRight');await page.keyboard.press('Shift+ArrowDown');const d4=await dim();expect(Math.abs(d4.x-(d0.x+11))).toBeLessThan(.3);expect(Math.abs(d4.y-(d0.y+5))).toBeLessThan(.3);
 // marquee: drag around two ellipses but not the rectangle
 await page.locator('#ellipse').click();await page.locator('#posX').fill('-40');await page.locator('#posX').press('Tab');await page.locator('#posY').fill('-40');await page.locator('#posY').press('Tab');
 await page.locator('#ellipse').click();await page.locator('#posX').fill('-40');await page.locator('#posX').press('Tab');await page.locator('#posY').fill('20');await page.locator('#posY').press('Tab');m=await ctm(page);const empty=toScreen(m,62,62);await page.mouse.click(empty.x,empty.y);await expect(page.locator('.object-row.selected')).toHaveCount(0);
 m=await ctm(page);const a=toScreen(m,-48,-50),z=toScreen(m,-10,45);await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(z.x,z.y,{steps:5});await expect(page.locator('.marquee')).toBeAttached();await page.mouse.up();await expect(page.locator('.object-row.selected')).toHaveCount(2);
 const e0=toScreen(m,60,60);await page.mouse.click(e0.x,e0.y);await expect(page.locator('.object-row.selected')).toHaveCount(0);expect(errors).toEqual([]);
});

test('vertex editing works on any shape: Enter converts a rectangle and an ellipse to paths, nodes drag, insert, delete, and lettering becomes outlines',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#rect').click();await expect(page.locator('.path-node')).toHaveCount(0);await page.keyboard.press('Enter');await expect(page.locator('.path-node')).toHaveCount(4);await expect(page.locator('.object-row').first()).toContainText('fill');
 const node=page.locator('.path-node').nth(2),nb=await node.boundingBox(),before=await node.getAttribute('cx');await page.mouse.move(nb.x+nb.width/2,nb.y+nb.height/2);await page.mouse.down();await page.mouse.move(nb.x+nb.width/2+25,nb.y+nb.height/2+14,{steps:4});await page.mouse.up();expect(await page.locator('.path-node').nth(2).getAttribute('cx')).not.toBe(before);
 await page.keyboard.press('ArrowLeft');await page.keyboard.press('Delete');await expect(page.locator('.path-node')).toHaveCount(3);
 await page.keyboard.press('Escape');await expect(page.locator('.path-node')).toHaveCount(0);await expect(page.locator('.sel-handle').first()).toBeAttached();
 await page.locator('#ellipse').click();await page.keyboard.press('Enter');await expect(page.locator('.path-node')).toHaveCount(4);await page.locator('.path-node').first().click();await page.locator('#nodeCorner').isDisabled();await expect(page.locator('.path-handle')).toHaveCount(2);
 await page.locator('#letter').click();await expect(page.locator('#secText')).toBeVisible();await page.keyboard.type('Hi');await page.keyboard.press('Enter');await page.keyboard.press('Control+Shift+C');await expect(page.locator('#secText')).toBeHidden();expect(await page.locator('.object-row').count()).toBeGreaterThan(3);expect(errors).toEqual([]);
});

test('the sidebar only shows what applies to the selection',async({page})=>{
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);await expect(page.locator('#secDocument')).toBeVisible();for(const id of ['secTransform','secText','secPath','secArray','secOrder'])await expect(page.locator('#'+id)).toBeHidden();
 await page.locator('#rect').click();await expect(page.locator('#secTransform')).toBeVisible();await expect(page.locator('#secText')).toBeHidden();await expect(page.locator('#secPath')).toBeVisible();await expect(page.locator('#secDocument')).toBeHidden();
 await page.locator('#letter').click();await expect(page.locator('#secText')).toBeVisible();await expect(page.locator('#secPath')).toBeHidden();await expect(page.locator('#type')).toBeHidden();
 await page.locator('.object-row').first().click();await expect(page.locator('#secText')).toBeHidden();await page.keyboard.press('Control+a');await expect(page.locator('#selected')).toHaveText('2 objects selected');await expect(page.locator('#secText')).toBeHidden();
});

test('element tree: groups appear as collapsible parents, visibility and lock toggles, rename, drag to reorder, context menu, copy and paste',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 for(let i=0;i<3;i++){await page.locator('#rect').click();await page.locator('#posX').fill(String(-40+i*30));await page.locator('#posX').press('Tab');await page.locator('#posY').fill('-10');await page.locator('#posY').press('Tab');}
 await expect(page.locator('.object-row')).toHaveCount(3);await page.locator('.object-row').nth(0).click();await page.locator('.object-row').nth(1).click({modifiers:['Shift']});await page.keyboard.press('Control+g');
 await expect(page.locator('.group-row')).toHaveCount(1);await expect(page.locator('.group-row')).toContainText('2 objects');await expect(page.locator('.group-row.selected')).toHaveCount(1);
 await page.locator('.group-caret').click();await expect(page.locator('.object-row')).toHaveCount(1);await page.locator('.group-caret').click();await expect(page.locator('.object-row')).toHaveCount(3);
 const row=page.locator('.object-line:has(> .object-row)').nth(2);await row.hover();await row.locator('.row-eye').click();await expect(page.locator('.object-row.is-hidden')).toHaveCount(1);await row.locator('.row-eye').click();await expect(page.locator('.object-row.is-hidden')).toHaveCount(0);
 await page.locator('.object-line:has(> .object-row)').nth(2).hover();await page.locator('.object-line:has(> .object-row)').nth(2).locator('.row-lock').click();await expect(page.locator('.object-row.is-locked')).toHaveCount(1);
 let m=await ctm(page),lockedAt=toScreen(m,-40+60+12,-2);await page.mouse.click(lockedAt.x,lockedAt.y);await expect(page.locator('.object-row.selected')).toHaveCount(0);await page.locator('.object-line:has(> .object-row)').nth(2).locator('.row-lock').click();
 await page.locator('.object-row').nth(2).locator('.row-name').dblclick();await page.locator('.row-rename').fill('Tail piece');await page.locator('.row-rename').press('Enter');await expect(page.locator('.object-row').nth(2)).toContainText('Tail piece');
 const from=page.locator('.object-row').nth(2),to=page.locator('.object-row').nth(0);const ids=await page.locator('.object-row').evaluateAll(els=>els.map(e=>e.dataset.id));await from.dragTo(to,{targetPosition:{x:20,y:2}});const after=await page.locator('.object-row').evaluateAll(els=>els.map(e=>e.dataset.id));expect(after[0]).toBe(ids[2]);
 // context menu
 m=await ctm(page);const at=toScreen(m,-40+15,-2);await page.mouse.click(at.x,at.y,{button:'right'});await expect(page.locator('#ctxMenu')).toBeVisible();await expect(page.locator('#ctxMenu button',{hasText:'Group'}).first()).toBeVisible();await page.locator('#ctxMenu button',{hasText:APPLE_KEYS?/^Copy\s*⌘C/:/^Copy\s*Ctrl\+C/}).click();await page.keyboard.press('Control+v');expect(await page.locator('.object-row').count()).toBeGreaterThan(3);
 await page.mouse.click(toScreen(m,70,60).x,toScreen(m,70,60).y,{button:'right'});await expect(page.locator('#ctxMenu button',{hasText:'Select all'})).toBeVisible();await page.keyboard.press('Escape');await expect(page.locator('#ctxMenu')).toHaveCount(0);expect(errors).toEqual([]);
});

test('compiling is automatic: stitches reappear after edits, issues are listed and clickable, errors stay visible',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());
 await page.locator('button[data-view="stitches"]').click();await expect(page.locator('#stitches path').first()).toBeAttached({timeout:8000});const n0=await page.locator('#count').textContent();
 await page.locator('.object-row').first().click();await page.locator('#sizeW').fill('40');await page.locator('#sizeW').press('Tab');
 await expect(page.locator('#count')).not.toHaveText(n0,{timeout:8000});await expect(page.locator('#stitches path').first()).toBeAttached();
 await page.locator('#posX').fill('300');await page.locator('#posX').press('Tab');await expect(page.locator('#issuesBtn')).toBeVisible({timeout:8000});await expect(page.locator('#count')).toHaveClass(/error/);
 await page.locator('.object-row').nth(1).click();await page.locator('#issuesBtn').click();await expect(page.locator('.object-row.selected')).toHaveCount(1);await expect(page.locator('#posX')).toHaveValue('300.0');
 await page.locator('#editNodes').click();await expect(page.locator('.path-node').first()).toBeAttached();await page.locator('#flipH').click();
 await page.locator('#remove').click();await expect(page.locator('#issuesBtn')).toBeHidden({timeout:8000});expect(errors).toEqual([]);
});

test('a quick press-and-drag after a click moves the object (no edit mode), and X follows the drag live',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#rect').click();const m=await ctm(page);const c=toScreen(m,0,0);await page.mouse.click(c.x,c.y);
 const x0=Number(await page.locator('#posX').inputValue());
 await page.mouse.move(c.x,c.y);await page.mouse.down();await page.mouse.move(c.x+60,c.y,{steps:4});
 await expect.poll(async()=>Number(await page.locator('#posX').inputValue())).toBeGreaterThan(x0);
 await page.mouse.up();
 await expect(page.locator('.path-node')).toHaveCount(0);
 expect(Number(await page.locator('#posX').inputValue())).toBeGreaterThan(x0);
 expect(errors).toEqual([]);
});

test('double-click edits: nodes on a rectangle, text focus on lettering, node insert on a path',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#rect').click();let m=await ctm(page);const c=toScreen(m,0,0);await page.mouse.dblclick(c.x,c.y);await expect(page.locator('.path-node')).toHaveCount(4);
 const top=toScreen(m,0,-8);await page.mouse.dblclick(top.x,top.y);await expect(page.locator('.path-node')).toHaveCount(5);await page.keyboard.press('Escape');await page.keyboard.press('Escape');
 await page.locator('#letter').click();const t=page.locator('#shapes g.shape').first(),tb=await t.boundingBox();await page.mouse.dblclick(tb.x+tb.width/2,tb.y+tb.height/2);await expect(page.locator('#canvasText')).toBeFocused();expect(errors).toEqual([]);
});

test('several nodes at once: box-select, shift-click, drag together, nudge, delete',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#star').click();let m=await ctm(page);const c=toScreen(m,0,0),r=toScreen(m,22,0);await page.mouse.move(c.x,c.y);await page.mouse.down();await page.mouse.move(r.x,r.y,{steps:4});await page.mouse.up();
 await page.keyboard.press('Enter');const count=await page.locator('.path-node').count();expect(count).toBe(10);
 const a=toScreen(m,-30,-30),z=toScreen(m,30,-3);await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(z.x,z.y,{steps:5});await expect(page.locator('.marquee')).toBeAttached();await page.mouse.up();
 const picked=await page.locator('.path-node.selected-node').count();expect(picked).toBeGreaterThan(2);expect(picked).toBeLessThan(10);
 const first=page.locator('.path-node.selected-node').first(),fb=await first.boundingBox(),xs=await page.locator('.path-node').evaluateAll(els=>els.map(e=>e.getAttribute('cx')));
 await page.mouse.move(fb.x+fb.width/2,fb.y+fb.height/2);await page.mouse.down();await page.mouse.move(fb.x+fb.width/2+m.a*6,fb.y+fb.height/2,{steps:4});await page.mouse.up();
 const xs2=await page.locator('.path-node').evaluateAll(els=>els.map(e=>e.getAttribute('cx')));const movedCount=xs.filter((v,i)=>Math.abs(Number(v)-Number(xs2[i]))>3).length;expect(movedCount).toBe(picked);
 await page.keyboard.press('ArrowDown');await page.keyboard.press('Delete');await expect(page.locator('.path-node')).toHaveCount(10-picked);await page.keyboard.press('Control+z');await expect(page.locator('.path-node')).toHaveCount(10);
 await page.mouse.click(toScreen(m,58,58).x,toScreen(m,58,58).y);await expect(page.locator('.path-node')).toHaveCount(0);expect(errors).toEqual([]);
});

test('a rotated rectangle keeps an oriented selection frame and resizes along its own axes',async({page})=>{
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);await page.locator('#rect').click();await page.locator('#rotation').fill('90');await page.locator('#rotation').press('Tab');
 const w0=Number(await page.locator('#sizeW').inputValue()),h0=Number(await page.locator('#sizeH').inputValue());
 // with 90° rotation the local "east" handle sits at the bottom of the screen box
 const handle=page.locator('.sel-handle[data-handle="e"]'),hb=await handle.boundingBox(),m=await ctm(page);
 await page.mouse.move(hb.x+hb.width/2,hb.y+hb.height/2);await page.mouse.down();await page.mouse.move(hb.x+hb.width/2,hb.y+hb.height/2+m.d*6,{steps:5});await page.mouse.up();
 const w1=Number(await page.locator('#sizeW').inputValue()),h1=Number(await page.locator('#sizeH').inputValue());expect(Math.abs(w1-(w0+6))).toBeLessThan(.4);expect(Math.abs(h1-h0)).toBeLessThan(.05);expect(Number(await page.locator('#rotation').inputValue())).toBe(90);
 await expect(page.locator('.object-row').first()).toContainText('fill');expect(await page.locator('#shapes rect.shape').count()).toBe(1);
});

test('rulers and guides: drag from a ruler, move and delete a guide, smart snapping to guides and objects, undoable',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await expect(page.locator('#rulerTop')).toBeVisible();await expect(page.locator('#rulerLeft')).toBeVisible();let m=await ctm(page);
 const rl=await page.locator('#rulerLeft').boundingBox();const gx=toScreen(m,-20,0);await page.mouse.move(rl.x+9,gx.y);await page.mouse.down();await page.mouse.move(gx.x,gx.y,{steps:5});await expect(page.locator('.guide-preview')).toBeAttached();await page.mouse.up();
 await expect(page.locator('#guides .guide')).toHaveCount(1);expect(Number(await page.locator('#guides .guide').getAttribute('x1'))).toBeCloseTo(-20,0);
 await page.locator('#rect').click();const b=await page.locator('#shapes rect.shape').boundingBox(),start={x:b.x+b.width/2,y:b.y+b.height/2};
 // drag so the rectangle's left edge ends within a few pixels of the guide: it snaps exactly
 const target=toScreen(m,-20,0),dxPx=(target.x-b.x)+2;await page.mouse.move(start.x,start.y);await page.mouse.down();await page.mouse.move(start.x+dxPx,start.y,{steps:6});await expect(page.locator('.smart').first()).toBeAttached();await page.mouse.up();
 expect(Number(await page.locator('#posX').inputValue())).toBeCloseTo(-20,1);
 // Ctrl bypasses snapping
 await page.keyboard.down('Control');await page.mouse.move(start.x+dxPx,start.y);await page.mouse.down();await page.mouse.move(start.x+dxPx+m.a*3.3,start.y,{steps:4});await page.mouse.up();await page.keyboard.up('Control');expect(Number(await page.locator('#posX').inputValue())).toBeGreaterThan(-19.5);
 // move the guide, then drag it back onto the ruler to delete it
 m=await ctm(page);const gl=page.locator('#guides .guide-hit').first(),mid=toScreen(m,-20,30);await page.mouse.move(mid.x,mid.y);await page.mouse.down();await page.mouse.move(mid.x+m.a*8,mid.y,{steps:4});await page.mouse.up();expect(Number(await page.locator('#guides .guide').getAttribute('x1'))).toBeCloseTo(-12,0);
 const mid2=toScreen(m,-12,30);await page.mouse.move(mid2.x,mid2.y);await page.mouse.down();await page.mouse.move(rl.x+8,mid2.y,{steps:4});await page.mouse.up();await expect(page.locator('#guides .guide')).toHaveCount(0);
 await page.keyboard.press('Control+z');await expect(page.locator('#guides .guide')).toHaveCount(1);expect(errors).toEqual([]);
});

test('lettering is edited on the canvas: live outlines while typing, Enter commits as one undo step, Escape cancels',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#letter').click();const text=page.locator('#shapes g.shape').first();let before=await text.boundingBox();const b=before;
 await page.mouse.dblclick(b.x+b.width/2,b.y+b.height/2);await expect(page.locator('#canvasText')).toBeFocused();await page.keyboard.type('ROSES AND MORE');await expect.poll(async()=>(await text.boundingBox()).width).toBeGreaterThan(before.width*1.6);
 await expect(page.locator('#saved')).toHaveCount(0);await page.keyboard.press('Enter');await expect(page.locator('#canvasText')).toHaveCount(0);await expect(page.locator('.object-row').first()).toContainText('ROSES AND MORE');
 await page.keyboard.press('Control+z');await expect(page.locator('.object-row'),'one undo removes the lettering, with no placeholder left').toHaveCount(0);await page.locator('#redo').click();await expect(page.locator('.object-row').first()).toContainText('ROSES AND MORE');expect((await text.boundingBox()).width).toBeGreaterThan(before.width*1.6);
 await page.locator('.object-row').first().click();await page.keyboard.press('Enter');await page.keyboard.type('X');await page.keyboard.press('Escape');await expect(page.locator('.object-row').first()).toContainText('ROSES AND MORE');await expect(page.locator('#canvasText')).toHaveCount(0);expect(errors).toEqual([]);
});

test('keyboard resize and rotate: Ctrl+Arrows change size, Ctrl+Alt+Left/Right rotate',async({page})=>{
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);await page.locator('#rect').click();await page.locator('.object-row').first().click();
 const w0=Number(await page.locator('#sizeW').inputValue()),h0=Number(await page.locator('#sizeH').inputValue());
 await page.keyboard.press('Control+ArrowRight');expect(Math.abs(Number(await page.locator('#sizeW').inputValue())-(w0+1))).toBeLessThan(.15);await page.keyboard.press('Control+Shift+ArrowDown');expect(Math.abs(Number(await page.locator('#sizeH').inputValue())-(h0+5))).toBeLessThan(.15);
 await page.keyboard.press('Control+Alt+ArrowRight');expect(Number(await page.locator('#rotation').inputValue())).toBe(1);await page.keyboard.press('Control+Alt+Shift+ArrowLeft');expect(Number(await page.locator('#rotation').inputValue())).toBe(-14);
});

test('rotation pivot: Set pivot then click the canvas, and the rotation field turns the rectangle about that point',async({page})=>{
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);await page.locator('#rect').click();await page.locator('.object-row').first().click();
 await page.locator('#posX').fill('20');await page.locator('#posX').press('Enter');await page.locator('#posY').fill('5');await page.locator('#posY').press('Enter');
 await page.locator('#pivotPick').click();await expect(page.locator('#pivotPick')).toHaveAttribute('aria-pressed','true');await expect(page.locator('#pivotPick').locator('xpath=..')).toHaveAttribute('title',/Click the canvas/);
 const box=await page.locator('#art').boundingBox();await page.mouse.click(box.x+box.width*.3,box.y+box.height*.3);
 await expect(page.locator('#pivotPick')).toHaveAttribute('aria-pressed','false');await expect(page.locator('#overlay .pivot-mark')).toHaveCount(1);
 const [, px, py]=(await page.locator('#pivotPick').locator('xpath=..').getAttribute('title')).match(/Pivot at (-?[\d.]+), (-?[\d.]+) mm/),P=[Number(px),Number(py)];
 const read=async()=>{const x=Number(await page.locator('#posX').inputValue()),y=Number(await page.locator('#posY').inputValue()),w=Number(await page.locator('#sizeW').inputValue()),h=Number(await page.locator('#sizeH').inputValue());return [x+w/2,y+h/2];};
 const c0=await read();await page.locator('#rotation').fill('90');await page.locator('#rotation').press('Enter');
 const c1=await read(),want=[P[0]-(c0[1]-P[1]),P[1]+(c0[0]-P[0])];
 expect(Math.abs(c1[0]-want[0])).toBeLessThan(.15);expect(Math.abs(c1[1]-want[1])).toBeLessThan(.15);expect(Number(await page.locator('#rotation').inputValue())).toBe(90);
 await page.locator('#pivotReset').click();await expect(page.locator('#pivotPick').locator('xpath=..')).not.toHaveAttribute('title');await expect(page.locator('#overlay .pivot-mark')).toHaveCount(0);
});

test('sewing tips to show: unticking a category hides its tips from the panel and the count, and the choice is saved in this browser',async({page})=>{
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);await page.locator('#rect').click();await page.locator('#rect').click();
 await stackOnFirst(page);
 await expect(page.locator('#sewTips')).toContainText('is a duplicate');await expect(page.locator('#issuesBtn')).toContainText('1 sewing tip');
 await page.locator('#settingsBtn').click();const dup=page.locator('#tipsList .form-row',{hasText:'Duplicate objects'}).locator('input');await expect(dup).toBeChecked();
 await dup.uncheck();
 await expect(page.locator('#sewTips')).toBeHidden();await expect(page.locator('#issuesBtn')).toBeHidden();
 expect(await page.evaluate(()=>localStorage.getItem('welcome.hiddenTips'))).toBe('["duplicate"]');
 await dup.check();await expect(page.locator('#sewTips')).toContainText('is a duplicate');await expect(page.locator('#issuesBtn')).toContainText('1 sewing tip');
 expect(await page.evaluate(()=>localStorage.getItem('welcome.hiddenTips'))).toBe('[]');
});

test('inspector with nothing selected has no sewing tips settings and starts with the document settings',async({page})=>{
 await page.goto('/');page.on('dialog',d=>d.accept());await page.locator('#new').click();
 await expect(page.locator('#secDocument')).toBeVisible();await expect(page.locator('#tipsSettings')).toHaveCount(0);
expect(await page.locator('#inspector').evaluate(panel=>{const first=[...panel.querySelectorAll('section,details')].find(el=>!el.closest('[hidden]')&&el.getClientRects().length);
  return first?.className;})).toBe('scope-document');
});

test('a PES file with header metadata names its layer after the file and shows the author in the info panel',async({page})=>{
 const sample=new Uint8Array(readFileSync(new URL('./fixtures/spiralbox-brother-v6.pes',import.meta.url)));
 const bytes=withPesMetadata(sample,{name:'Spiral box',author:'Jose Ignacio',comments:'Test note'});
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#machineFile').setInputFiles({name:'spiral-box.pes',mimeType:'application/octet-stream',buffer:Buffer.from(bytes)});
 await expect(page.locator('.object-row').first()).toContainText('Spiral box');
 await page.locator('.object-row').first().click();
 await expect(page.locator('#sourceInfo')).toContainText('Spiral box · by Jose Ignacio');
});

test('remove small holes drops the holes under 1 mm² from a closed shape and keeps the larger one',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('/');await newDesign(page);
 const setRect=async(x,y,w,h)=>{await page.locator('#rect').click();await page.locator('#posX').fill(String(x));await page.locator('#posX').press('Enter');await page.locator('#posY').fill(String(y));await page.locator('#posY').press('Enter');await page.locator('#sizeW').fill(String(w));await page.locator('#sizeW').press('Enter');await page.locator('#sizeH').fill(String(h));await page.locator('#sizeH').press('Enter');await page.evaluate(()=>document.activeElement?.blur());};
 await setRect(-20,-15,40,30);await setRect(-10,-3,0.6,0.6);await setRect(5,-2,4,4);
 await page.keyboard.press('Control+a');await page.locator('#subtract').click();
 await expect(page.locator('.object-row')).toHaveCount(1);
 await page.locator('.object-row').first().click();await page.locator('#secPath summary').click();
 await page.locator('#removeSmallHoles').click();
 await expect(page.locator('#toast')).toContainText('Removed small holes: 1.');
 await page.locator('#removeSmallHoles').click();
 await expect(page.locator('#toast')).toContainText('No holes under 1 mm²');
 expect(errors).toEqual([]);
});

test('remove small islands: the button deletes the selected closed shapes under the island limit, and reports when there are none',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('/');await newDesign(page);
 const setRect=async(x,y,w,h)=>{await page.locator('#rect').click();await page.locator('#posX').fill(String(x));await page.locator('#posX').press('Enter');await page.locator('#posY').fill(String(y));await page.locator('#posY').press('Enter');await page.locator('#sizeW').fill(String(w));await page.locator('#sizeW').press('Enter');await page.locator('#sizeH').fill(String(h));await page.locator('#sizeH').press('Enter');await page.evaluate(()=>document.activeElement?.blur());};
 await setRect(-20,-15,40,30);await setRect(-40,-15,0.6,0.6);
 await expect(page.locator('.object-row')).toHaveCount(2);
 await page.keyboard.press('Control+a');await page.locator('#secPath summary').click();
 await page.locator('#removeSmallIslands').click();
 await expect(page.locator('#toast')).toContainText('Removed small islands: 1.');
 await expect(page.locator('.object-row')).toHaveCount(1);
 await page.locator('#removeSmallIslands').click();
 await expect(page.locator('#toast')).toContainText('No islands under 1 mm²');
 expect(errors).toEqual([]);
});

test('hole limit: with the limit at 20 mm², one press removes both holes of a shape',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('/');await newDesign(page);
 const setRect=async(x,y,w,h)=>{await page.locator('#rect').click();await page.locator('#posX').fill(String(x));await page.locator('#posX').press('Enter');await page.locator('#posY').fill(String(y));await page.locator('#posY').press('Enter');await page.locator('#sizeW').fill(String(w));await page.locator('#sizeW').press('Enter');await page.locator('#sizeH').fill(String(h));await page.locator('#sizeH').press('Enter');await page.evaluate(()=>document.activeElement?.blur());};
 await setRect(-20,-15,40,30);await setRect(-10,-3,0.6,0.6);await setRect(5,-2,4,4);
 await page.keyboard.press('Control+a');await page.locator('#subtract').click();
 await page.locator('.object-row').first().click();await page.locator('#secPath summary').click();
 await page.locator('#smallHoleArea').fill('20');await page.locator('#smallHoleArea').press('Enter');
 await page.locator('#removeSmallHoles').click();
 await expect(page.locator('#toast')).toContainText('Removed small holes: 2.');
 expect(errors).toEqual([]);
});

test('measure tool snaps to a nearby corner of an object, so a click a few pixels off still measures the corner',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#rect').click();
 await page.locator('#posX').fill('10');await page.locator('#posX').press('Enter');await page.locator('#posY').fill('5');await page.locator('#posY').press('Enter');
 await page.locator('#sizeW').fill('30');await page.locator('#sizeW').press('Enter');await page.locator('#sizeH').fill('20');await page.locator('#sizeH').press('Enter');
 await page.evaluate(()=>document.activeElement?.blur());await page.keyboard.press('Escape');
 const m=await ctm(page);const corner=toScreen(m,10,5),far=toScreen(m,40,45);
 await page.keyboard.press('m');await expect(page.locator('#measure')).toHaveClass(/active-tool/);
 await page.mouse.click(corner.x+6,corner.y+4);await expect(page.locator('#overlay .measure-point')).toHaveCount(1);
 await page.mouse.click(far.x,far.y);await expect(page.locator('#overlay .measure-line')).toHaveCount(1);
 const text=await page.locator('#measureReadout').textContent();const nums=[...text.matchAll(/-?\d+\.\d/g)].map(x=>Number(x[0]));
 expect(Math.abs(nums[0]-50)).toBeLessThan(.2,'the first point snapped to the corner (10,5), so the distance to (40,45) is 50 ('+text+')');expect(Math.abs(nums[1]-30)).toBeLessThan(.2);expect(Math.abs(nums[2]-40)).toBeLessThan(.2);
 expect(errors).toEqual([]);
});

test('measure tool: M, then two clicks on the canvas, reads the distance and its parts in mm; Esc clears it',async({page})=>{
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.keyboard.press('m');await expect(page.locator('#measure')).toHaveClass(/active-tool/);await expect(page.locator('#measureReadout')).toContainText('click the first point');
 const m=await ctm(page);const a=toScreen(m,0,0),b=toScreen(m,30,40);
 await page.mouse.click(a.x,a.y);await expect(page.locator('#overlay .measure-point')).toHaveCount(1);await expect(page.locator('#measureReadout')).toContainText('click the second point');
 await page.mouse.click(b.x,b.y);await expect(page.locator('#overlay .measure-line')).toHaveCount(1);
 const text=await page.locator('#measureReadout').textContent();const nums=[...text.matchAll(/-?\d+\.\d/g)].map(x=>Number(x[0]));
 expect(Math.abs(nums[0]-50)).toBeLessThan(.4);expect(Math.abs(nums[1]-30)).toBeLessThan(.4);expect(Math.abs(nums[2]-40)).toBeLessThan(.4);
 await page.keyboard.press('Escape');await expect(page.locator('#measureReadout')).toBeHidden();await expect(page.locator('#overlay .measure-line')).toHaveCount(0);
});

test.describe('settings dialog',()=>{
 test('the header has one settings button, and it opens the language and agent choices',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/');
  await expect(page.locator('#settingsBtn')).toBeVisible();await expect(page.locator('.lang-flags')).toHaveCount(0);
  await expect(page.locator('#settingsDialog')).toBeHidden();
  await page.locator('#settingsBtn').click();await expect(page.locator('#settingsDialog')).toBeVisible();
  await expect(page.locator('#langEn')).toHaveAttribute('aria-pressed','true');await expect(page.locator('#langEs')).toHaveText('Español');
  await page.keyboard.press('Escape');await expect(page.locator('#settingsDialog')).toBeHidden();
  expect(errors).toEqual([]);
 });
});
test.describe('language detection',()=>{
 test.use({locale:'es-ES'});
 test('Spanish browser gets Spanish UI, including dynamic text, and can switch to English',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/');
  await expect(page.locator('#export')).toHaveText('Exportar');
  await expect(page.locator('html')).toHaveAttribute('lang','es');
  await expect(page.locator('#undo')).toHaveAttribute('aria-label','No hay nada que deshacer');
  await page.locator('#rect').click();
  await expect(page.locator('#secStitch h4')).toContainText(/PUNTADAS/);
  await expect(page.locator('#objStats')).toContainText(/puntadas/i);
  await page.locator('#settingsBtn').click();await expect(page.locator('#settingsDialog')).toBeVisible();await expect(page.locator('#langEs')).toHaveAttribute('aria-pressed','true');await expect(page.locator('#langEn')).toHaveAttribute('aria-pressed','false');
  await page.locator('#langEn').click();
  await expect(page.locator('#export')).toHaveText('Export');
  expect(errors).toEqual([]);
 });
});
test('Spanish UI shows no untranslated English in the start, selection, export and compile-error states',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 // English words that would mean a string skipped the translation table. "underlay" is left out on purpose: it stays English with a gloss.
 const english=/\b(the|and|with|from|your|stitch|stitches|fill|satin|run|untitled|design|select|selected|object|objects|compile|compiling|group|hoop|thread|length|width|angle|pull|trim|fabric|add|drag|click|show|hide|document|off|resize|rotate|copies|colour|can't)\b/i;
 // Visible text, attributes and option labels as a reader sees them, with the element they sit on.
 const shown=()=>page.evaluate(()=>{
  const vis=el=>{const s=getComputedStyle(el),b=el.getBoundingClientRect();return s.display!=='none'&&s.visibility!=='hidden'&&(b.width>0||b.height>0)&&!el.closest('[hidden]');};
  const out=[];const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;
  while(n=w.nextNode()){const v=n.nodeValue.trim(),p=n.parentElement;if(v&&p&&!['SCRIPT','STYLE','TEXTAREA','CODE','OPTION'].includes(p.nodeName)&&vis(p))out.push(v);}
  for(const el of document.querySelectorAll('[title],[aria-label],[placeholder],[data-tooltip]'))if(vis(el))for(const a of ['title','aria-label','placeholder','data-tooltip'])if(el.getAttribute(a))out.push(el.getAttribute(a));
  for(const o of document.querySelectorAll('select:not([id*="font" i]) option'))if(vis(o.closest('select')))out.push(o.textContent.trim());
  return out;});
 // Kept English terms: each one shown on screen must carry its plain-language gloss as the tooltip (title).
 const kept=/tatami|redwork|underlay/i;
 const keptTitles=()=>page.evaluate(()=>{
  const vis=el=>{const s=getComputedStyle(el),b=el.getBoundingClientRect();return s.display!=='none'&&s.visibility!=='hidden'&&(b.width>0||b.height>0)&&!el.closest('[hidden]');};
  const out=[];const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;
  while(n=w.nextNode()){const v=n.nodeValue.trim(),p=n.parentElement;if(v&&p&&!['SCRIPT','STYLE','TEXTAREA','CODE','OPTION'].includes(p.nodeName)&&vis(p))out.push({text:v,title:p.closest('[title]')?.getAttribute('title')||''});}
  return out;});
 // Every attribute and option in the DOM, hidden rows and collapsed panels included: a tooltip the reader can open still has to be Spanish.
 const allAttrs=()=>page.evaluate(()=>{const out=[];
  for(const el of document.querySelectorAll('*'))for(const a of ['title','aria-label','data-tooltip','placeholder'])if(el.getAttribute(a))out.push(el.getAttribute(a));
  for(const o of document.querySelectorAll('select:not([id*="font" i]) option'))out.push(o.textContent.trim());
  return out;});
 // Native options for the kept terms carry their gloss too (the select's own label is not enough for a hidden choice).
 const keptOptions=()=>page.evaluate(()=>[...document.querySelectorAll('option')].filter(o=>/tatami|redwork|underlay/i.test(o.textContent)).map(o=>({text:o.textContent.trim(),title:o.title})));
 const check=async state=>{const hits=(await shown()).filter(v=>english.test(v));expect(hits,state).toEqual([]);
  const attrHits=(await allAttrs()).filter(v=>english.test(v));expect(attrHits,state+': untranslated attribute or option').toEqual([]);
  for(const o of await keptOptions())expect(o.title,state+': gloss for option "'+o.text+'"').toMatch(/^(Tatami|Redwork|Base \(underlay\)):/);
  for(const {text,title} of (await keptTitles()).filter(k=>kept.test(k.text)))expect(title,state+': gloss for "'+text+'"').toMatch(/^(Tatami|Redwork|Base \(underlay\)):/);};
 await page.goto('/?lang=es');await expect(page.locator('html')).toHaveAttribute('lang','es');
 await check('blank start');
 await page.locator('#new').click();await expect(page.locator('#name')).toHaveValue('Diseño sin título');
 await check('new design');
 // A blank design is neutral: Export stays disabled and says why, in Spanish.
 await expect(page.locator('#exportReason')).toHaveText('Añade un objeto para exportar');
 // A lettering the bundled alphabet cannot sew is the real compile-error state.
 await page.locator('#letter').click();await page.locator('#font').selectOption('welcome-mono/1');await page.locator('#letteringText').fill('WELCOME-');await page.locator('#letteringText').press('Tab');
 await expect(page.locator('#objects .list-warning')).toContainText('No se puede compilar: El alfabeto de trazo simple incluido no admite: -');
 await check('compile error');
 await page.locator('#letteringText').fill('WELCOME');await page.locator('#letteringText').press('Tab');
 await expect(page.locator('#objects .list-warning')).toHaveCount(0);
 await check('selected object');
 await page.locator('#export').click();await expect(page.locator('#exportDialog, dialog[open]').first()).toBeVisible();
 await check('export dialog');
 await page.keyboard.press('Escape');
 expect(errors).toEqual([]);
});

test.describe('English default',()=>{
 test.use({locale:'fr-FR'});
 test('unsupported locales fall back to English',async({page})=>{await page.goto('/');await expect(page.locator('#export')).toHaveText('Export');});
});

test('hovering a selected object shows the guides it already lines up with, and they clear when the pointer leaves',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#rect').click();const b=await page.locator('#shapes rect.shape').boundingBox();
 await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await expect(page.locator('.smart').first()).toBeAttached();
 await page.mouse.move(5,5);await expect(page.locator('.smart')).toHaveCount(0);expect(errors).toEqual([]);
});
test.describe('placing a start point clears the smart guides',()=>{
 test.use({hasTouch:true});
 for(const [name,place] of [
  ['a mouse click',async(page,x,y)=>page.mouse.click(x,y)],
  ['a touch tap',async(page,x,y)=>page.touchscreen.tap(x,y)],
 ]){
  test(`${name} on the object clears the guides it showed`,async({page})=>{
   const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
   await page.locator('#rect').click();const b=await page.locator('#shapes rect.shape').boundingBox();
   await page.locator('#pinStart').click();
   const x=b.x+b.width/2,y=b.y+b.height/2;
   await page.mouse.move(x,y);await expect(page.locator('.smart').first()).toBeAttached();
   await place(page,x,y);
   await expect(page.locator('#controls .pin.start')).toHaveCount(1);
   await expect(page.locator('.smart')).toHaveCount(0);expect(errors).toEqual([]);
  });
 }
});
test('dragging a clipping mask moves its cut in the clipped objects while dragging',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#rect').click();await page.locator('#ellipse').click();await page.keyboard.press('Control+a');await expect(page.locator('#clipBtn')).toBeEnabled();await page.locator('#clipBtn').click();
 await expect(page.locator('#shapes .mask-shape')).toHaveCount(1);const maskId=await page.locator('#shapes .mask-shape').getAttribute('data-id');
 await page.keyboard.press('Escape');const mb=await page.locator('#shapes .mask-shape').boundingBox(),start={x:mb.x+mb.width/2,y:mb.y+mb.height/2};
 const clipMove=()=>page.evaluate(id=>document.querySelector(`#clip-${id} > *`)?.getAttribute('transform')??'',maskId);
 await page.mouse.move(start.x,start.y);await page.mouse.down();await page.mouse.move(start.x+40,start.y,{steps:6});
 await expect.poll(clipMove).toContain('translate');await page.mouse.up();
 await expect.poll(clipMove).toBe('');expect(errors).toEqual([]);
});
test('resizing and rotating a clipping mask previews its cut while dragging',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#rect').click();await page.locator('#ellipse').click();await page.keyboard.press('Control+a');await expect(page.locator('#clipBtn')).toBeEnabled();await page.locator('#clipBtn').click();
 await expect(page.locator('#shapes .mask-shape')).toHaveCount(1);const maskId=await page.locator('#shapes .mask-shape').getAttribute('data-id');
 await page.keyboard.press('Escape');const mb=await page.locator('#shapes .mask-shape').boundingBox();await page.mouse.click(mb.x+mb.width/2,mb.y+mb.height/2);
 const clipMove=()=>page.evaluate(id=>document.querySelector(`#clip-${id} > *`)?.getAttribute('transform')??'',maskId);
 const se=await page.locator('[data-handle="se"]').boundingBox();await page.mouse.move(se.x+se.width/2,se.y+se.height/2);await page.mouse.down();await page.mouse.move(se.x+se.width/2+30,se.y+se.height/2+30,{steps:6});
 await expect.poll(clipMove).toContain('scale');await page.mouse.up();await expect.poll(clipMove).toBe('');
 const rot=await page.locator('[data-handle="rot"]').boundingBox();await page.mouse.move(rot.x+rot.width/2,rot.y+rot.height/2);await page.mouse.down();await page.mouse.move(rot.x+rot.width/2+60,rot.y+rot.height/2,{steps:6});
 await expect.poll(clipMove).toContain('rotate');await page.mouse.up();await expect.poll(clipMove).toBe('');expect(errors).toEqual([]);
});
test('dragging a node of a clipping mask redraws its cut while dragging',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#rect').click();await page.locator('#rect').click();await stackOnFirst(page);await page.keyboard.press('Control+a');await expect(page.locator('#clipBtn')).toBeEnabled();await page.locator('#clipBtn').click();
 await expect(page.locator('#shapes .mask-shape')).toHaveCount(1);const maskId=await page.locator('#shapes .mask-shape').getAttribute('data-id');
 await page.keyboard.press('Escape');const mb=await page.locator('#shapes .mask-shape').boundingBox();await page.mouse.dblclick(mb.x+mb.width/2,mb.y+mb.height/2);await expect(page.locator('.path-node')).toHaveCount(4);
 const cutD=()=>page.evaluate(id=>document.getElementById('clip-'+id)?.firstElementChild?.getAttribute('d')??'',maskId);
 const before=await cutD(),nb=await page.locator('.path-node').first().boundingBox();
 await page.mouse.move(nb.x+nb.width/2,nb.y+nb.height/2);await page.mouse.down();await page.mouse.move(nb.x+nb.width/2+25,nb.y+nb.height/2+25,{steps:6});
 await expect.poll(cutD).not.toBe(before);await page.mouse.up();await expect(page.locator('#count')).toContainText('stitches');expect(errors).toEqual([]);
});
test('dragging a Bézier handle of a clipping mask redraws its cut while dragging',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#rect').click();await page.locator('#rect').click();await page.keyboard.press('Control+a');await expect(page.locator('#clipBtn')).toBeEnabled();await page.locator('#clipBtn').click();
 await expect(page.locator('#shapes .mask-shape')).toHaveCount(1);const maskId=await page.locator('#shapes .mask-shape').getAttribute('data-id');
 await page.keyboard.press('Escape');const mb=await page.locator('#shapes .mask-shape').boundingBox();await page.mouse.dblclick(mb.x+mb.width/2,mb.y+mb.height/2);await expect(page.locator('.path-node')).toHaveCount(4);
 await page.locator('.path-node').nth(1).click({force:true});await page.locator('#nodeSmooth').click();await expect(page.locator('.path-handle')).toHaveCount(2);
 const cutD=()=>page.evaluate(id=>document.getElementById('clip-'+id)?.firstElementChild?.getAttribute('d')??'',maskId);
 const before=await cutD(),hb=await page.locator('.path-handle').nth(1).boundingBox();
 await page.mouse.move(hb.x+hb.width/2,hb.y+hb.height/2);await page.mouse.down();await page.mouse.move(hb.x+hb.width/2+30,hb.y+hb.height/2-30,{steps:6});
 await expect.poll(cutD).not.toBe(before);const live=await cutD();await page.mouse.up();await expect(page.locator('#count')).toContainText('stitches');
 expect(await cutD()).toBe(live);expect(errors).toEqual([]);
});
test('start and end points: arm, click the canvas, markers appear, they follow the object and clear',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);await page.locator('#rect').click();
 await expect(page.locator('#pinRow')).toBeVisible();
 const w=await page.locator('#sizeW').inputValue(),h=await page.locator('#sizeH').inputValue(),x=Number(await page.locator('#posX').inputValue()),y=Number(await page.locator('#posY').inputValue());
 const m=await ctm(page);
 await page.locator('#pinStart').click();const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);
 await expect(page.locator('#controls .pin.start')).toHaveCount(1);
 await page.locator('#pinEnd').click();const e=toScreen(m,x+Number(w),y+Number(h));await page.mouse.click(e.x,e.y);
 await expect(page.locator('#controls .pin.end')).toHaveCount(1);
 await expect(page.locator('#count')).toContainText('stitches');
 await page.locator('#posX').fill(String(x+10));await page.locator('#posX').press('Tab');
 const cx=Number(await page.locator('#controls .pin.start').getAttribute('cx'));expect(Math.abs(cx-(x+10))).toBeLessThan(.5);
 await page.locator('#pinClear').click();await expect(page.locator('#controls .pin')).toHaveCount(0);
 await page.locator('#letter').click();await expect(page.locator('#pinRow')).toBeHidden();
 expect(errors).toEqual([]);
});

test('a fresh page compiles by itself, the 3D preview renders, and the sides field only shows for polygon and star tools',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await expect(page.locator('#count')).toContainText('stitches · Ready to sew');
 await expect(page.locator('.sides-row')).toBeHidden();
 await page.locator('#star').click();await expect(page.locator('.sides-row')).toBeVisible();
 await page.locator('#polygon').click();await expect(page.locator('.sides-row')).toBeVisible();
 await page.locator('#select').click();await expect(page.locator('.sides-row')).toBeHidden();
 await page.locator('[data-view=preview]').click();await expect(page.locator('#preview3d')).toBeVisible();
 await page.waitForTimeout(800);
 const lit=await page.locator('#preview3d').evaluate(c=>{const t=document.createElement('canvas');t.width=c.width;t.height=c.height;const x=t.getContext('2d');x.drawImage(c,0,0);const d=x.getImageData(0,0,t.width,t.height).data;const seen=new Set();for(let i=0;i<d.length;i+=4*97)seen.add(d[i]+','+d[i+1]+','+d[i+2]);return seen.size;});
 expect(lit).toBeGreaterThan(20);
 expect(errors).toEqual([]);
});

test('batch angle: a mixed fill selection keeps Angle visible and disabled, with the count as the reason',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#rect').click();await page.locator('#rect').click();await page.locator('#rect').click();
 const rows=page.locator('.object-row');await expect(rows).toHaveCount(3);
 await rows.nth(2).click();await page.locator('#fillMethod').selectOption('contour');
 await rows.nth(0).click();await rows.nth(1).click({modifiers:['Shift']});
 await expect(page.locator('#angle')).toBeVisible();await expect(page.locator('#angle')).toBeEnabled();await expect(page.locator('#angle')).not.toHaveAttribute('title',/Angle applies/);
 await rows.nth(0).click();await rows.nth(2).click({modifiers:['Shift']});
 await expect(page.locator('#angle')).toBeVisible();await expect(page.locator('#angle')).toBeDisabled();
 await expect(page.locator('#angle')).toHaveAttribute('title','Angle applies to row-fill objects; 1 of 3 uses contours');
 expect(errors).toEqual([]);
});

test('mixed selection: type and thread say Mixed when objects differ, and a type click changes only the last-clicked object',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#file').setInputFiles({name:'mixed.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect x="10" y="10" width="40" height="30" fill="#527461"/><path d="M20 70 C30 50 40 90 80 60" stroke="#d9897e" fill="none"/></svg>')});
 const rows=page.locator('.object-row'),rect=rows.filter({hasText:'Imported rect'}),path=rows.filter({hasText:'Imported path'});
 // Click the swatch rather than the row's centre: a long name fills the middle of a row, and two clicks there in quick succession
 // open the rename field instead of selecting. This test is about selection, so it aims at the row's colour chip.
 const at=row=>row.locator('.swatch');
 await expect(rows).toHaveCount(2);
  // A fill and a satin column with different threads: no type button is active, and both controls say Mixed.
 await at(rect).click();await at(path).click({modifiers:['Shift']});
 await expect(page.locator('#typeChoice')).toHaveAttribute('title',/Mixed/);
 await expect(page.locator('[role="radiogroup"][aria-label="Stitch type"] button[aria-checked="true"]')).toHaveCount(0);
 await expect(page.locator('#thread')).toHaveValue('');
 await expect(page.locator('#thread option[value=""]')).toHaveAttribute('disabled');
 await expect(page.locator('#thread').locator('xpath=following-sibling::button[contains(@class,"thread-btn")]').locator('.nm')).toHaveText('Mixed');
 // A type click on the mixed selection changes only the last-clicked object (the path), not the fill.
 await pickTile(page,'#typeChoice','run');
 await at(rect).click();await expect(page.locator('#type')).toHaveValue('fill');await expect(page.locator('#typeChoice')).not.toHaveAttribute('title',/Mixed/);
 await at(path).click();await expect(page.locator('#type')).toHaveValue('run');
 // Same thread on both: the thread shows that colour, and the type stays Mixed while the types differ.
 await at(rect).click();await page.locator('#thread').selectOption('#d9897e');
 await at(path).click();await page.locator('#thread').selectOption('#d9897e');
 await at(rect).click();await at(path).click({modifiers:['Shift']});
 await expect(page.locator('#thread')).toHaveValue('#d9897e');
 await expect(page.locator('#thread').locator('xpath=following-sibling::button[contains(@class,"thread-btn")]').locator('.nm')).toHaveText('Coral');
 await expect(page.locator('#typeChoice')).toHaveAttribute('title',/Mixed/);
 expect(errors).toEqual([]);
});

test('fill patterns: spiral, meander and guided recompile, and the guide is drawn on the canvas',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);await page.locator('#rect').click();
 await expect(page.locator('#count')).toContainText('Ready to sew');
 for(const m of ['spiral','meander','contour']){await page.locator('#fillMethod').selectOption(m);await expect(page.locator('#count')).toContainText('Ready to sew');await expect(page.locator('#angle')).toBeHidden();}
 await page.locator('#fillMethod').selectOption('guided');await expect(page.locator('#guideRow')).toBeVisible();
 const x=Number(await page.locator('#posX').inputValue()),y=Number(await page.locator('#posY').inputValue()),w=Number(await page.locator('#sizeW').inputValue()),h=Number(await page.locator('#sizeH').inputValue()),m=await ctm(page);
 await page.locator('#guideDraw').click();for(const [u,v] of [[0,.7],[.5,.3],[1,.7]]){const s=toScreen(m,x+u*w,y+v*h);await page.mouse.click(s.x,s.y);}
 await expect(page.locator('#controls .guide-line')).toHaveCount(1);await page.locator('#guideDraw').click();
 await expect(page.locator('#guideClear')).toBeEnabled();await expect(page.locator('#count')).toContainText('Ready to sew');
 await page.locator('#guideClear').click();await expect(page.locator('#guideClear')).toBeDisabled();
 await page.locator('#fillMethod').selectOption('rows');await expect(page.locator('#guideRow')).toBeHidden();
 expect(errors).toEqual([]);
});

test('playing the simulation keeps the 3D preview visible and draws it progressively',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await expect(page.locator('#count')).toContainText('Ready to sew');
 await page.locator('[data-view=preview]').click();await expect(page.locator('#preview3d')).toBeVisible();
 await page.locator('#seek').evaluate(e=>{e.value=String(Math.floor(Number(e.max)/3));e.dispatchEvent(new Event('input',{bubbles:true}));});
 await expect(page.locator('#preview3d')).toBeVisible();await expect(page.locator('[data-view=preview]')).toHaveClass(/active/);
 await expect(page.locator('#playbackStitches')).toContainText(' of ');
 await page.locator('#play').click();await page.waitForTimeout(600);
 await expect(page.locator('#preview3d')).toBeVisible();await expect(page.locator('[data-view=preview]')).toHaveClass(/active/);
 await page.locator('#play').click();
 expect(errors).toEqual([]);
});

test('lettering density: stitch spacing is available for lettering and a lower value sews more stitches; the logo is a vector wordmark',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await expect(page.locator('.logo-mark')).toBeVisible();
 await newDesign(page);await page.locator('#letter').click();
 await page.locator('#fontButton').click();await page.locator('#fontSearch').fill('emilio 20');await page.locator('.font-row').first().click();
 await expect(page.locator('#spacing')).toBeVisible();await expect(page.locator('#count')).toContainText('stitches');
 const n=async()=>Number(((await page.locator('#count').textContent()).match(/^([\d,]+) stitches/)||[,'0'])[1].replace(/,/g,''));
 await page.locator('#spacing').fill('0.7');await page.locator('#spacing').press('Tab');await expect(page.locator('#count')).toContainText('stitches');const sparse=await n();
 await page.locator('#spacing').fill('0.3');await page.locator('#spacing').press('Tab');await expect.poll(n).toBeGreaterThan(sparse);
 expect(errors).toEqual([]);
});

test('vector basics in the sidebar: corner radius, round corners, border width, satin taper, lettering that follows a path',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#rect').click();await expect(page.locator('#radiusRow')).toBeVisible();
 await page.locator('#radius').fill('4');await page.locator('#radius').press('Tab');
 const id=await page.locator('.object-row.selected').getAttribute('data-id');await expect(page.locator(`#shapes [data-id="${id}"]`)).toHaveAttribute('rx','4');
 await page.locator('#border').click();await expect(page.locator('#borderWidthRow')).toBeVisible();await expect(page.locator('#count')).toContainText('stitches');
 const n=async()=>Number(((await page.locator('#count').textContent()).match(/^([\d,]+) stitches/)||[,'0'])[1].replace(/,/g,''));
 await expect.poll(n).toBeGreaterThan(0);const plain=await n();
 await page.locator('#borderWidth').fill('2');await page.locator('#borderWidth').press('Tab');await expect.poll(n).toBeGreaterThan(plain+100);
 await openFolds(page);await page.locator('#roundMm').fill('3');await page.locator('#roundBtn').click();await expect(page.locator(`#shapes [data-id="${id}"]`)).toHaveAttribute('rx','3');
 // a satin path tapers
 await page.locator('#path').click();const m=await ctm(page);for(const [x,y] of [[-30,30],[0,25],[30,30]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}await page.keyboard.press('Enter');
 await expect(page.locator('.object-row')).toHaveCount(2);await page.locator('#type').selectOption('satin');await expect(page.locator('#satinEndRow')).toBeVisible();
 await page.locator('#satinWidthEnd').fill('1');await page.locator('#satinWidthEnd').press('Tab');await expect(page.locator('#count')).toContainText('stitches');
 await page.locator('#roundBtn').click();
 // lettering follows the path
 await page.locator('#letter').click();await expect(page.locator('#followPath')).toBeVisible();
 await page.locator('#followPath').selectOption({index:1});await expect(page.locator('#alongOffset')).toBeVisible();
 await page.locator('#followPath').selectOption('');await expect(page.locator('#alongOffset')).toBeHidden();
 expect(errors).toEqual([]);
});

test('editing tools: object snapping, clipping masks, caps/joins/node widths and color blend',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 const n=async()=>Number(((await page.locator('#count').textContent()).match(/^([\d,]+) stitches/)||[,'0'])[1].replace(/,/g,''));
 // colour blend
 await page.locator('#rect').click();await expect.poll(n).toBeGreaterThan(0);await openFold(page,'blendRow');await expect(page.locator('#blendRow')).toBeVisible();await expect(page.locator('#blendRange')).toBeHidden();
 await page.locator('#blendThread').selectOption('#d9897e');await expect(page.locator('#blendRange')).toBeVisible();await expect(page.locator('#count')).toContainText('stitches');
 const id=await page.locator('.object-row.selected').getAttribute('data-id');await expect(page.locator(`#shapes [data-id="${id}"]`)).toHaveAttribute('fill',new RegExp('^url\\(#blend-'));
 await page.locator('#blendThread').selectOption('');await expect(page.locator('#blendRange')).toBeHidden();
 // colour palette: threads chosen in order, a lone colour is refused
 await page.locator('#blendThread').selectOption('#d9897e');
 await page.locator('#blendPalette0').selectOption('#527461');await page.locator('#blendPalette1').selectOption('#d9897e');await expect(page.locator('#blendRange')).toBeVisible();await expect(page.locator('#blendThread')).toHaveValue('');
 const pid=await page.locator('.object-row.selected').getAttribute('data-id');await expect(page.locator(`#shapes [data-id="${pid}"]`)).toHaveAttribute('fill',new RegExp('^url\\(#blend-'));
 await page.locator('#blendPalette1').selectOption('');await expect(page.locator('#toast')).toContainText('color');await expect(page.locator('#blendPalette0')).toHaveValue('#527461');
 await page.locator('#blendThread').selectOption('#d3ad61');await expect(page.locator('#blendPalette0')).toHaveValue('');await expect(page.locator('#blendRange')).toBeVisible();
 await page.locator('#blendThread').selectOption('');await expect(page.locator('#blendRange')).toBeHidden();
 // snapping: a path point near the rectangle's corner lands exactly on it
 const rx=Number(await page.locator('#posX').inputValue()),ry=Number(await page.locator('#posY').inputValue()),m=await ctm(page);
 await page.locator('#path').click();const c=toScreen(m,rx,ry);await page.mouse.click(c.x+3,c.y+2);const far=toScreen(m,rx-20,ry-20);await page.mouse.click(far.x,far.y);await page.keyboard.press('Enter');
 await expect(page.locator('.object-row')).toHaveCount(2);expect(Number(await page.locator('#posX').inputValue())).toBeCloseTo(rx-20,0);
 const pathPts=await page.evaluate(()=>[...document.querySelectorAll('#shapes polyline.shape')].map(e=>e.getAttribute('points')));expect(pathPts.some(p=>p.startsWith(`${rx},${ry}`))).toBeTruthy();
 // satin path with caps, joins and node widths
 await page.locator('#type').selectOption('satin');await expect(page.locator('#capRow')).toBeVisible();await expect(page.locator('#joinRow')).toBeVisible();const before=await n();
 await page.locator('#cap').selectOption('round');await expect.poll(n).not.toBe(before);await page.locator('#join').selectOption('bevel');await expect(page.locator('#count')).toContainText('stitches');
 await page.keyboard.press('Enter');const nodes=page.locator('.path-node');await expect(nodes).toHaveCount(2);await nodes.first().click();await expect(page.locator('#nodeWidthRow')).toBeVisible();
 await page.locator('#nodeWidth').fill('8');await page.locator('#nodeWidth').press('Tab');await expect(page.locator('#widthClearRow')).toBeVisible();await page.locator('#widthClear').click();await expect(page.locator('#widthClearRow')).toBeHidden();
 // clipping mask
 await page.keyboard.press('Escape');await page.locator('#ellipse').click();await page.keyboard.press('Control+a');await expect(page.locator('#count')).toContainText('Ready to sew');const full=await n();
 await expect(page.locator('#clipBtn')).toBeEnabled();await page.locator('#clipBtn').click();await expect(page.locator('#shapes .mask-shape')).toHaveCount(1);await expect.poll(n).toBeLessThan(full);
 await page.locator('#unclipBtn').click();await expect(page.locator('#shapes .mask-shape')).toHaveCount(0);
 expect(errors).toEqual([]);
});

test('satin path: the width at a selected node is set from the sidebar, and undo puts it back',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 const n=async()=>Number(((await page.locator('#count').textContent()).match(/^([\d,]+) stitches/)||[,'0'])[1].replace(/,/g,''));
 const m=await page.evaluate(()=>{const m=document.querySelector('#art').getScreenCTM();return {a:m.a,d:m.d,e:m.e,f:m.f};}),at=(x,y)=>({x:m.a*x+m.e,y:m.d*y+m.f});
 await page.locator('#line').click();const a=at(-25,0),b=at(25,0);
 await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(b.x,b.y,{steps:4});await page.mouse.up();
 await page.locator('#type').selectOption('satin');await expect(page.locator('#satinRow')).toBeVisible();
 await page.keyboard.press('Enter');await expect(page.locator('.path-node')).toHaveCount(2);
 await page.locator('.path-node').nth(1).click({force:true});await expect(page.locator('#nodeWidthRow')).toBeVisible();
 await expect(page.locator('#count')).toContainText('stitches');const before=await n();
 await page.locator('#nodeWidth').fill('6');await page.locator('#nodeWidth').press('Tab');
 await expect.poll(n).not.toBe(before);
 await page.locator('#undo').click();await expect.poll(n).toBe(before);
 expect(errors).toEqual([]);
});
test('embroidery options in the sidebar: cross stitch, appliqué, bean run, length variation, per-object compensation',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 const n=async()=>Number(((await page.locator('#count').textContent()).match(/^([\d,]+) stitches/)||[,'0'])[1].replace(/,/g,''));
 await page.locator('#rect').click();await expect.poll(n).toBeGreaterThan(0);await expect(page.locator('#varianceRow')).toBeVisible();await expect(page.locator('#compRow')).toBeVisible();const rows=await n();
 await page.locator('#lengthVariance').fill('30');await page.locator('#lengthVariance').press('Tab');await expect(page.locator('#count')).toContainText('stitches');
 await page.locator('#compensation').fill('0.8');await page.locator('#compensation').press('Tab');await expect(page.locator('#count')).toContainText('stitches');
 await pickTile(page,'#fillMethodChoice','cross');await expect(page.locator('#crossRow')).toBeVisible();await expect.poll(n).toBeLessThan(rows);await expect(page.locator('#varianceRow')).toBeHidden();
 await pickTile(page,'#fillMethodChoice','rows');
 await page.locator('#applique').check();await expect(page.locator('#appliqueWidthRow')).toBeVisible();await expect(page.locator('#count')).toContainText('stitches');
 await page.locator('#applique').uncheck();await expect(page.locator('#appliqueWidthRow')).toBeHidden();
 await page.locator('#type').selectOption('run');await expect(page.locator('#runStyleRow')).toBeVisible();await expect(page.locator('#stitchLenRow')).toBeVisible();await expect.poll(n).toBeGreaterThan(0);const single=await n();
 await pickTile(page,'#runStyleChoice','bean');await expect.poll(n).toBeGreaterThan(single*2);
 expect(errors).toEqual([]);
});

import zlib from 'node:zlib';
const pngBytes=(w,h,fn)=>{const raw=Buffer.alloc((w*3+1)*h);for(let y=0;y<h;y++){raw[y*(w*3+1)]=0;for(let x=0;x<w;x++){const c=fn(x,y),[r,g,b]=Array.isArray(c)?c:[c,c,c],o=y*(w*3+1)+1+x*3;raw[o]=r;raw[o+1]=g;raw[o+2]=b;}}
 const crcTable=[...Array(256)].map((_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;}),crc=b=>{let c=0xffffffff;for(const x of b)c=crcTable[(c^x)&255]^(c>>>8);return (c^0xffffffff)>>>0;};
 const chunk=(t,d)=>{const len=Buffer.alloc(4);len.writeUInt32BE(d.length);const td=Buffer.concat([Buffer.from(t),d]),c=Buffer.alloc(4);c.writeUInt32BE(crc(td));return Buffer.concat([len,td,c]);};
 const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(w,0);ihdr.writeUInt32BE(h,4);ihdr[8]=8;ihdr[9]=2;return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',zlib.deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);};
test('photo stitch from a picture, ripple center, blend direction, underpath and select mask',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 const n=async()=>Number(((await page.locator('#count').textContent()).match(/^([\d,]+) stitches/)||[,'0'])[1].replace(/,/g,''));
 await page.locator('#photoFile').setInputFiles({name:'ramp.png',mimeType:'image/png',buffer:pngBytes(60,40,(x,y)=>Math.round(255*x/59))});
 await expect(page.locator('.object-row').first()).toContainText('Photo');await expect(page.locator('#photoBox')).toBeVisible();await expect.poll(n).toBeGreaterThan(1500);const dense=await n();
 await page.locator('#photoSpacing').fill('1.4');await page.locator('#photoSpacing').press('Tab');await expect.poll(n).toBeLessThan(dense*.7);
 await page.locator('#photoInvert').check();await expect(page.locator('#count')).toContainText('stitches');
 // ripple + centre marker, blend direction
 await newDesign(page);await page.locator('#ellipse').click();await expect.poll(n).toBeGreaterThan(0);
 await pickTile(page,'#fillMethodChoice','ripple');await expect(page.locator('#pinCenter')).toBeVisible();await expect(page.locator('#count')).toContainText('stitches');
 const x=Number(await page.locator('#posX').inputValue()),y=Number(await page.locator('#posY').inputValue()),m=await ctm(page);await page.locator('#pinCenter').click();const sp=toScreen(m,x+4,y+4);await page.mouse.click(sp.x,sp.y);await expect(page.locator('#controls .pin.center')).toHaveCount(1);
 await openFold(page,'blendRow');await page.locator('#blendThread').selectOption('#d9897e');await expect(page.locator('#blendAngle')).toBeVisible();await page.locator('#blendAngle').fill('0');await page.locator('#blendAngle').press('Tab');await expect(page.locator('#count')).toContainText('stitches');
 await pickTile(page,'#fillMethodChoice','rows');await expect(page.locator('#underpathRow')).toBeVisible();await page.locator('#underpath').uncheck();await expect(page.locator('#count')).toContainText('stitches');
 // select mask
 await page.locator('#rect').click();await page.locator('.object-row').first().click();await page.locator('.object-row').nth(1).click({modifiers:['Shift']});await expect(page.locator('#clipBtn')).toBeEnabled();await page.locator('#clipBtn').click();
 await page.locator('.object-row').first().click();await expect(page.locator('#maskRow')).toBeVisible();await page.locator('#selectMask').click();await expect(page.locator('.object-row.selected')).toHaveCount(1);
 expect(errors).toEqual([]);
});

test('trace a picture into filled shapes with holes, grouped, one thread color per region',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#traceBtn').click();await expect(page.locator('#traceDialog')).toBeVisible();await page.locator('#traceGo').click();await expect(page.locator('#traceInfo')).toContainText('Choose a picture');
 const png=pngBytes(80,60,(x,y)=>{if(Math.hypot(x-62,y-20)<9)return [20,40,200];const d=Math.hypot(x-30,y-30);return d<8?[255,255,255]:d<20?[200,30,30]:[255,255,255];});
 await page.locator('#traceFile').setInputFiles({name:'logo.png',mimeType:'image/png',buffer:png});await page.locator('#traceColors').fill('4');await page.locator('#traceGo').click();
 await expect(page.locator('#traceDialog')).toBeHidden();await expect(page.locator('.object-row')).toHaveCount(2);await expect(page.locator('#toast')).toContainText('Traced 2 shapes');
 await expect(page.locator('#count')).toContainText('stitches');
 const fills=await page.evaluate(()=>[...document.querySelectorAll('#shapes .shape')].map(e=>({tag:e.tagName,fill:e.getAttribute('fill')})));expect(new Set(fills.map(f=>f.fill)).size).toBe(2);expect(fills.some(f=>f.tag==='path')).toBeTruthy();   // the ring has a hole, so it is drawn as a path
 expect(errors).toEqual([]);
});

test('fine grid steps: 0.1 and 0.25 mm are offered, and snapping and arrow nudges use the chosen step',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 expect(await page.locator('#grid option').evaluateAll(os=>os.map(o=>o.value))).toEqual(['0.1','0.25','0.5','1','2','5']);
 await page.locator('#rect').click();await page.locator('#posX').fill('0');await page.locator('#posX').press('Tab');
 await page.locator('#grid').selectOption('0.25');await page.locator('#snap').click();await expect(page.locator('#toast')).toContainText('Snap to 0.25 mm grid on.');
 await page.evaluate(()=>document.activeElement?.blur());
 const x0=Number(await page.locator('#posX').inputValue());
 for(let i=0;i<4;i++)await page.keyboard.press('ArrowRight');
 expect(Math.abs(Number(await page.locator('#posX').inputValue())-(x0+1))).toBeLessThan(.06,'four 0.25 mm nudges move 1 mm');
 expect(errors).toEqual([]);
});

test('held arrow run: ten nudges are one undo step named "nudge", Ctrl+Z reverts the run, and a pause starts a new step',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#rect').click();await page.locator('#posX').fill('10');await page.locator('#posX').press('Tab');
 await page.evaluate(()=>document.activeElement?.blur());
 const x0=Number(await page.locator('#posX').inputValue());
 for(let i=0;i<10;i++)await page.keyboard.press('ArrowRight');
 expect(Math.abs(Number(await page.locator('#posX').inputValue())-(x0+10))).toBeLessThan(.01,'ten 1 mm nudges move 10 mm');
 await expect(page.locator('#undo')).toHaveAttribute('aria-label','Undo nudge');
 await page.keyboard.press(APPLE_KEYS?'Meta+z':'Control+z');
 expect(Math.abs(Number(await page.locator('#posX').inputValue())-x0)).toBeLessThan(.01,'one undo reverts the whole run');
 await expect(page.locator('#undo')).not.toHaveAttribute('aria-label','Undo nudge');
 await expect(page.locator('#redo')).toHaveAttribute('aria-label','Redo nudge');
 await page.keyboard.press(APPLE_KEYS?'Meta+Shift+z':'Control+Shift+z');
 // Redo brings back the ten nudges (x0+10); one more press, a pause, another press: undo drops only the last press.
 await page.keyboard.press('ArrowRight');await page.waitForTimeout(1100);await page.keyboard.press('ArrowRight');
 await page.keyboard.press(APPLE_KEYS?'Meta+z':'Control+z');
 expect(Math.abs(Number(await page.locator('#posX').inputValue())-(x0+11))).toBeLessThan(.01,'a pause of over a second starts a new step');
 expect(errors).toEqual([]);
});

test('sewing-order reorder, document row spacing and hoop width name their undo step',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#rect').click();await page.locator('#rect').click();await expect(page.locator('.object-row')).toHaveCount(2);
 await openFolds(page);await page.locator('.object-row').first().click();await page.locator('#ordFront').click();
 await expect(page.locator('#undo')).toHaveAttribute('aria-label','Undo reorder');
 await page.evaluate(()=>document.activeElement?.blur());
 await page.keyboard.press('Escape');await page.locator('#hoopW').fill('80');await page.locator('#hoopW').press('Tab');
 await expect(page.locator('#undo')).toHaveAttribute('aria-label','Undo hoop width');
 await page.evaluate(()=>document.activeElement?.blur());
 await page.keyboard.press('Escape');
 await page.locator('#spacing').fill('0.5');await page.locator('#spacing').press('Tab');
 await expect(page.locator('#undo')).toHaveAttribute('aria-label','Undo row spacing');
 expect(errors).toEqual([]);
});

test('dragging a selection is one undo step named "move"',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#rect').click();const shape=page.locator('#shapes [data-id]').first();
 const id=await page.locator('.object-row').first().getAttribute('data-id');
 const x0=await shape.getAttribute('x');
 const box=await shape.boundingBox();await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();await page.mouse.move(box.x+box.width/2+30,box.y+box.height/2+10,{steps:4});await page.mouse.up();
 expect(await page.locator(`#shapes [data-id="${id}"]`).getAttribute('x')).not.toBe(x0);
 await expect(page.locator('#undo')).toHaveAttribute('aria-label','Undo move');
 await page.locator('#undo').click();expect(await page.locator(`#shapes [data-id="${id}"]`).getAttribute('x')).toBe(x0);
 expect(errors).toEqual([]);
});

test('trace a thin band of color: it is sewn as a running outline, and the toast says so',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#traceBtn').click();
 const png=pngBytes(200,60,(x,y)=>{if(y>=28&&y<32&&x>=20&&x<180)return [20,40,200];if(Math.hypot(x-40,y-15)<10)return [200,30,30];return [255,255,255];});
 await page.locator('#traceFile').setInputFiles({name:'band.png',mimeType:'image/png',buffer:png});await page.locator('#traceColors').fill('3');await page.locator('#traceGo').click();
 await expect(page.locator('#traceDialog')).toBeHidden();await expect(page.locator('#toast')).toContainText('Thin regions sewn as running outline: 1');await expect(page.locator('#count')).toContainText('stitches');expect(await page.evaluate(()=>document.querySelectorAll('#shapes .shape').length)).toBeGreaterThanOrEqual(1);
 expect(errors).toEqual([]);
});

test('trace line art: strokes become satin and running paths',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#traceBtn').click();await page.locator('#traceMode').selectOption('lines');await expect(page.locator('#traceColorsRow')).toBeHidden();
 const png=pngBytes(100,80,(x,y)=>{const d=Math.hypot(x-30,y-40);return (d>18&&d<22)||(x>=62&&x<=65&&y>=15&&y<=65)||(y>=38&&y<=41&&x>=58&&x<=90)?[10,10,10]:[255,255,255];});
 await page.locator('#traceFile').setInputFiles({name:'lines.png',mimeType:'image/png',buffer:png});await page.locator('#traceGo').click();
 await expect(page.locator('#traceDialog')).toBeHidden();await expect(page.locator('.object-row').first()).toContainText('Traced line');expect(await page.locator('.object-row').count()).toBeGreaterThanOrEqual(3);await expect(page.locator('#toast')).toContainText('strokes');
 await expect(page.locator('#count')).toContainText('stitches');
 expect(errors).toEqual([]);
});

test('reference image: load a picture, draw on top of it, adjust, move, hide, remove; it is never sewn',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await expect(page.locator('#refLayer image')).toHaveCount(0);
 await page.locator('#secRef summary').click();await expect(page.locator('#refLoad')).toHaveAttribute('title',/Load a picture to draw over/);
 await page.locator('#refFile').setInputFiles({name:'sketch.png',mimeType:'image/png',buffer:pngBytes(120,80,(x,y)=>(x+y)%20<3?[30,30,30]:[240,230,210])});
 await expect(page.locator('#refLayer image')).toHaveCount(1);await expect(page.locator('#refControls')).toBeVisible();
 const w0=Number(await page.locator('#refW').inputValue());expect(w0).toBeGreaterThan(80);
 await page.locator('#refOpacity').fill('80');await expect(page.locator('#refLayer image')).toHaveAttribute('opacity','0.8');
 // drawing on top works and the picture adds no stitches
 await page.locator('#rect').click();await expect(page.locator('.object-row')).toHaveCount(1);await expect.poll(async()=>Number(((await page.locator('#count').textContent()).match(/^([\d,]+) stitches/)||[,'0'])[1].replace(/,/g,''))).toBeGreaterThan(0);
 // move on canvas; the picture's controls live in the document section, so the rectangle is deselected first
 await page.keyboard.press('Escape');
 const x0=Number(await page.locator('#refX').inputValue());await page.locator('#refMove').click();const m=await ctm(page),a=toScreen(m,0,-50);await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(a.x+60,a.y+20,{steps:5});await page.mouse.up();
 await expect.poll(async()=>Number(await page.locator('#refX').inputValue())).toBeGreaterThan(x0+3);await page.locator('#refMove').click();
 await page.locator('#refW').fill('50');await page.locator('#refW').press('Tab');await expect(page.locator('#refLayer image')).toHaveAttribute('width','50');
 await page.locator('#refLocked').check();await expect(page.locator('#refMove')).toBeDisabled();
 await page.locator('#refVisible').uncheck();await expect(page.locator('#refLayer image')).toHaveCount(0);await page.locator('#refVisible').check();await expect(page.locator('#refLayer image')).toHaveCount(1);
 await page.locator('[data-view=preview]').click();await expect(page.locator('#refLayer image')).toHaveCount(0);await page.locator('[data-view=design]').click();await expect(page.locator('#refLayer image')).toHaveCount(1);
 await page.locator('#refRemove').click();await expect(page.locator('#refLayer image')).toHaveCount(0);await expect(page.locator('#refLoad')).toHaveAttribute('title',/Load a picture to draw over/);
 expect(errors).toEqual([]);
});

test('agents can see the reference picture: annotated view with grid, hoop and shapes, raw view, and its placement',async({page})=>{
 const {Client}=await import('@modelcontextprotocol/sdk/client/index.js'),{StreamableHTTPClientTransport}=await import('@modelcontextprotocol/sdk/client/streamableHttp.js');
 const {child,origin}=await startServer();
 try{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(origin+'/');page.on('dialog',d=>d.accept());await newDesign(page);
  await page.locator('#settingsBtn').click();await page.locator('#copyEndpoint').click();await expect(page.locator('#agentUrl')).toHaveValue(/\/mcp\/[A-Za-z0-9_-]{32,}$/);const link=await page.locator('#agentUrl').inputValue();await page.locator('#agentDialog button:not([type=button])').click();
  await expect(page.locator('#agentState')).toHaveText('Waiting for agent');await expect(page.locator('#settingsBtn')).toHaveClass(/agent-on/);
  const client=new Client({name:'ref-agent',version:'1'});await client.connect(new StreamableHTTPClientTransport(new URL(link)));const call=(name,args)=>client.callTool({name,arguments:args});
  const none=await call('reference_image',{documentId:'live'});expect(none.content[0].text).toContain('no reference picture');
  await page.keyboard.press('Escape');await page.locator('#secRef summary').click();await page.locator('#refFile').setInputFiles({name:'sketch.png',mimeType:'image/png',buffer:pngBytes(120,80,(x,y)=>(x+y)%20<3?[30,30,30]:[240,230,210])});await expect(page.locator('#refLayer image')).toHaveCount(1);
  const inspect=await call('document_inspect',{documentId:'live'});expect(inspect.structuredContent.reference.w).toBeGreaterThan(80);expect(JSON.stringify(inspect.structuredContent)).not.toContain('data:image');
  const doc=await call('document_apply',{documentId:'live',expectedRevision:inspect.structuredContent.revision,operations:[{op:'add_shape',id:'ref-rect',kind:'rect',x:-10,y:-10,width:20,height:20,thread:'#d9897e'}]});expect(doc.isError,JSON.stringify(doc.content)).toBeFalsy();
  const ann=await call('reference_image',{documentId:'live'});const meta=JSON.parse(ann.content[0].text);expect(meta.imageBox.pixelsPerMm).toBeGreaterThan(3);expect(meta.placement.w).toBeGreaterThan(80);expect(ann.content[1].type).toBe('image');expect(ann.content[1].mimeType).toBe('image/png');
  const bytes=Buffer.from(ann.content[1].data,'base64');expect(bytes.subarray(1,4).toString()).toBe('PNG');expect(bytes.readUInt32BE(16)).toBeGreaterThan(300);
  // the coloured shape outline is part of the annotated picture only when asked for
  const without=await call('reference_image',{documentId:'live',includeShapes:false});expect(Buffer.from(without.content[1].data,'base64').equals(bytes)).toBe(false);
  const raw=await call('reference_image',{documentId:'live',view:'raw'});expect(raw.content[1].mimeType).toBe('image/jpeg');expect(JSON.parse(raw.content[0].text).placement.x).toBeCloseTo(meta.placement.x,1);
  expect(errors).toEqual([]);await client.close().catch(()=>{});
 }finally{child.kill('SIGTERM');}
});

test('DST files import as stitch layers (a DST written by Welcome comes back)',async({page})=>{
 const {encode,compile:compileDoc,initialDocument:initDoc}=await import('../src/engine.js'),{registerFont}=await import('../src/fonts.js'),fs=await import('node:fs/promises');
 registerFont('ttf/greatvibes',JSON.parse(await fs.readFile(new URL('../fonts/ttf/greatvibes.json',import.meta.url),'utf8')));
 const d=initDoc(),bytes=Buffer.from(encode(compileDoc(d),'dst',undefined,d.hoop,d));
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d2=>d2.accept());await newDesign(page);
 await page.locator('#machineFile').setInputFiles({name:'badge.dst',mimeType:'application/octet-stream',buffer:bytes});
 await expect(page.locator('.object-row')).toHaveCount(1);await expect(page.locator('#sourceInfo')).toContainText(/DST/i);await expect(page.locator('#count')).toContainText('stitches');
 expect(errors).toEqual([]);
});

test('agent experience on the live document: summaries, render, clear, snapshot and restore, push a headless design to the browser (undoable)',async({page})=>{
 const {Client}=await import('@modelcontextprotocol/sdk/client/index.js'),{StreamableHTTPClientTransport}=await import('@modelcontextprotocol/sdk/client/streamableHttp.js');
 const {child,origin}=await startServer();
 try{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(origin+'/');page.on('dialog',d=>d.accept());await newDesign(page);
  await page.locator('#settingsBtn').click();await page.locator('#copyEndpoint').click();await expect(page.locator('#agentUrl')).toHaveValue(/\/mcp\/[A-Za-z0-9_-]{32,}$/);const link=await page.locator('#agentUrl').inputValue();await page.locator('#agentDialog button:not([type=button])').click();
  const client=new Client({name:'ux-agent',version:'1'});await client.connect(new StreamableHTTPClientTransport(new URL(link)));const call=(name,args)=>client.callTool({name,arguments:args});
  const list=await call('document_list',{});expect(list.structuredContent.live.documentId).toBe('live');
  let rev=(await call('document_inspect',{documentId:'live'})).structuredContent.revision;
  const ap=await call('document_apply',{documentId:'live',expectedRevision:rev,operations:[{op:'add_shape',id:'x1',kind:'rect',x:-20,y:-10,width:30,height:20,thread:'#d9897e'},{op:'add_shape',id:'x2',kind:'ellipse',x:5,y:5,width:3,height:3}]});
  expect(ap.structuredContent.created.map(o=>o.id)).toEqual(['x1','x2']);expect(ap.structuredContent.warnings.some(w=>w.id==='x2')).toBe(true);await expect(page.locator('.object-row')).toHaveCount(2);
  const view=await call('document_render',{documentId:'live',view:'design',size:500});expect(view.content[1].mimeType).toBe('image/png');
  const snap=await call('document_snapshot',{documentId:'live',label:'two'});rev=(await call('document_inspect',{documentId:'live'})).structuredContent.revision;
  await call('document_apply',{documentId:'live',expectedRevision:rev,operations:[{op:'clear'}]});await expect(page.locator('.object-row')).toHaveCount(0);
  const back=await call('document_restore',{documentId:'live',snapshotId:snap.structuredContent.snapshotId});expect(back.isError).toBeFalsy();await expect(page.locator('.object-row')).toHaveCount(2);
  // a headless design pushed into the browser replaces it, and Undo brings the previous one back
  const made=await call('document_create',{name:'Pushed',hoop:110});const hid=made.structuredContent.documentId;
  await call('document_apply',{documentId:hid,expectedRevision:0,operations:[{op:'add_shape',id:'p1',kind:'rect',x:-10,y:-10,width:20,height:20},{op:'add_shape',id:'p2',kind:'rect',x:15,y:-10,width:10,height:10},{op:'add_shape',id:'p3',kind:'rect',x:-30,y:15,width:10,height:10}]});
  const pushed=await call('document_push_live',{documentId:hid});expect(pushed.isError,JSON.stringify(pushed.content)).toBeFalsy();await expect(page.locator('.object-row')).toHaveCount(3);await expect(page.locator('#name')).toHaveValue('Pushed');
  await page.locator('#undo').click();await expect(page.locator('.object-row')).toHaveCount(2);
  expect(errors).toEqual([]);await client.close().catch(()=>{});
 }finally{child.kill('SIGTERM');}
});

test('tooltips are drawn on top of the panels, inside the window, above the control when there is room and below at the top edge',async({page})=>{
 await page.goto('/');await expect(page.locator('#tooltip')).toHaveCount(1);
 await page.locator('#rect').hover();await expect(page.locator('#tooltip')).toHaveClass(/show/);await expect(page.locator('#tooltip')).toHaveText('Add rectangle (R)');
 const box=async()=>page.evaluate(()=>{const t=document.querySelector('#tooltip').getBoundingClientRect(),vw=document.documentElement.clientWidth,z=getComputedStyle(document.querySelector('#tooltip')),b=document.querySelector('#rect').getBoundingClientRect();return {l:t.left,r:t.right,t:t.top,b:t.bottom,vw,pos:z.position,zi:Number(z.zIndex),above:t.bottom<=b.top+1,below:t.top>=b.bottom-1};});
 let m=await box();expect(m.pos).toBe('fixed');expect(m.zi).toBeGreaterThan(1000);expect(m.l).toBeGreaterThanOrEqual(0);expect(m.r).toBeLessThanOrEqual(m.vw);
 await page.locator('#select').hover();await expect(page.locator('#tooltip')).toContainText('Select');m=await page.evaluate(()=>{const t=document.querySelector('#tooltip').getBoundingClientRect();return {l:t.left,r:t.right,vw:document.documentElement.clientWidth};});expect(m.l).toBeGreaterThanOrEqual(0);
 await page.locator('#export').hover({force:true});await page.locator('#undo').hover({force:true});await expect(page.locator('#tooltip')).toHaveText(/^Nothing to undo \(/);const top=await page.evaluate(()=>{const t=document.querySelector('#tooltip').getBoundingClientRect(),b=document.querySelector('#undo').getBoundingClientRect();return t.top>=b.bottom-1&&t.top>=0;});expect(top).toBe(true);
 await page.mouse.move(700,500);await expect(page.locator('#tooltip')).not.toHaveClass(/show/);
});

test('3D preview pull view: the estimate is on the fabric, and it changes with the fabric',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());
 const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available in this browser');
 await newDesign(page);await page.locator('#path').click();const m=await ctm(page);for(const [x,y] of [[-20,-15],[20,-15],[20,15],[-20,15],[-20,-15]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}await page.keyboard.press('Enter');
 await page.locator('#type').selectOption('fill');await page.locator("#type").evaluate(e=>e.blur());await page.keyboard.press("Escape");await page.keyboard.press("Escape");await page.locator("#secDoc").evaluate(d=>{d.open=true;});
 const peak=async()=>Number(((await page.locator('#showPull').getAttribute('title')||'').match(/(\d+)%/)||[,'0'])[1]);
 await page.locator('button[data-view="preview"]').click();const canvas=page.locator('#preview3d');await expect(canvas).toBeVisible();
 await expect(page.locator('#showPull')).toBeVisible();await expect(page.locator('#showPull')).not.toHaveAttribute('title',/\d+%/);await expect(canvas).toHaveAttribute('data-pull','off');
 await page.locator('#showPull').click();await expect(canvas).toHaveAttribute('data-pull','on');await expect(page.locator('#showPull')).toHaveAttribute('title',/Woven/);const woven=await peak();
 await page.locator('button[data-view="design"]').click();await page.locator('#fabric').selectOption('knit');
 await page.locator('button[data-view="preview"]').click();await expect(page.locator('#showPull')).toHaveAttribute('title',/Stretchy knit/);
 expect(await peak()).toBeGreaterThan(woven);
 expect(errors).toEqual([]);
});
test('3D preview drag direction: dragging right turns the fabric right, dragging down looks more from above',async({page})=>{
 await page.goto('/');await expect(page.locator('#count')).toContainText('Ready to sew');await page.locator('[data-view=preview]').click();const canvas=page.locator('#preview3d');await expect(canvas).toBeVisible();await expect(canvas).toHaveAttribute('data-instances',/\d+/);
 const box=await canvas.boundingBox(),cx=box.x+box.width/2,cy=box.y+box.height/2,num=async n=>Number(await canvas.getAttribute(n));
 const tilt0=await num('data-tilt');await page.mouse.move(cx,cy);await page.mouse.down();await page.mouse.move(cx+100,cy,{steps:5});await page.mouse.up();await expect.poll(()=>num('data-yaw')).toBeLessThan(-.5);
 await page.mouse.move(cx,cy);await page.mouse.down();await page.mouse.move(cx,cy+60,{steps:5});await page.mouse.up();await expect.poll(()=>num('data-tilt')).toBeLessThan(tilt0-.2);
});

test('3D preview views: the turntable spins the camera, the loupe magnifies under the pointer, and the fabric sets the background',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());
 const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available in this browser');
 await expect(page.locator('#count')).toContainText('Ready to sew');await page.locator('[data-view=preview]').click();const canvas=page.locator('#preview3d');await expect(canvas).toBeVisible();await expect(canvas).toHaveAttribute('data-instances',/\d+/);
 const turn=page.locator('#previewTurn');const loupeTile=page.locator('#showLoupe'),loupePressed=()=>loupeTile.getAttribute('aria-pressed');
 await expect(turn).toHaveAttribute('aria-pressed','false');await expect(canvas).toHaveAttribute('data-turn','off');
  await turn.click();await expect(canvas).toHaveAttribute('data-turn','on');
 const yaw0=Number(await canvas.getAttribute('data-yaw'));await expect.poll(async()=>Number(await canvas.getAttribute('data-yaw')),{timeout:30000}).toBeGreaterThan(yaw0+.05);
 await page.locator('#previewReset').click();await expect(canvas).toHaveAttribute('data-turn','off');const still=await canvas.getAttribute('data-yaw');await page.waitForTimeout(200);expect(await canvas.getAttribute('data-yaw')).toBe(still);
 const avgBR=()=>canvas.evaluate(c=>{const t=document.createElement('canvas');t.width=c.width;t.height=c.height;const x=t.getContext('2d');x.drawImage(c,0,0);const d=x.getImageData(0,0,t.width,t.height).data;let diff=0,n=0;for(let i=0;i<d.length;i+=4*16){diff+=d[i+2]-d[i];n++;}return diff/n;});
 const woven=await avgBR();
 await page.locator('button[data-view="design"]').click();await page.keyboard.press('Escape');await page.locator('#secDoc').evaluate(d=>{d.open=true;});await page.locator('#fabric').selectOption('denim');await page.locator('button[data-view="preview"]').click();await expect(canvas).toHaveAttribute('data-fabric','denim');
 expect(await avgBR()).toBeGreaterThan(woven+20);
 await loupeTile.click();expect(await loupePressed()).toBe('true');
 const box=await canvas.boundingBox();await page.mouse.move(box.x+box.width/2,box.y+box.height/2,{steps:3});
 const loupe=page.locator('#preview3dLoupe');await expect(loupe).toBeVisible();
 const colours=await loupe.evaluate(c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;const seen=new Set();for(let i=0;i<d.length;i+=4*97)seen.add(d[i]+','+d[i+1]+','+d[i+2]);return seen.size;});
 expect(colours).toBeGreaterThan(1);
 await loupeTile.click();await expect(loupe).toBeHidden();expect(await loupePressed()).toBe('false');
 expect(errors).toEqual([]);
});

test('thread colors: swatch palette, custom color, recent colors, None for blends',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);await page.locator('#rect').click();
 const btn=page.locator('#thread + .thread-btn');await expect(btn).toContainText('Forest');await btn.click();await expect(page.locator('#threadPop')).toBeVisible();expect(await page.locator('#threadPop .thread-grid button').count()).toBeGreaterThanOrEqual(48);
 await page.locator('#threadPop .thread-grid button[title="Red"]').click();await expect(page.locator('#threadPop')).toBeHidden();await expect(page.locator('#thread')).toHaveValue('#c8281e');await expect(btn).toContainText('Red');
 const id=await page.locator('.object-row.selected').getAttribute('data-id');await expect(page.locator(`#shapes [data-id="${id}"]`)).toHaveAttribute('fill','#c8281e');
 await btn.click();await openCustom(page);await page.locator('#threadPop input[type=text]').fill('#123abc');await openCustom(page);await page.locator('#threadPop input[type=text]').press('Enter');await expect(page.locator('#thread')).toHaveValue('#123abc');await expect(page.locator(`#shapes [data-id="${id}"]`)).toHaveAttribute('fill','#123abc');
 await btn.click();await expect(page.locator('#threadPop .thread-name')).toBeVisible();await page.keyboard.press('Escape');await expect(page.locator('#threadPop')).toBeHidden();
 // None for the blend colour
 await openFold(page,'blendRow');const blend=page.locator('#blendThread + .thread-btn');await expect(blend).toContainText('None');await blend.click();await page.locator('#threadPop .thread-grid button[title="Gold"]').click();await expect(page.locator('#blendThread')).toHaveValue('#c9962b');await blend.click();await page.locator('#threadPop .none-btn').click();await expect(page.locator('#blendThread')).toHaveValue('');
 await page.keyboard.press('Escape');// Sewing time is a document figure: the object is deselected first.
 await expect(page.locator('#stats')).toContainText('Sewing time');
 expect(errors).toEqual([]);
});

test('unsaved work: Open asks first and cancel keeps the design, undo and recovery copy; Start fresh asks before forgetting it',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const dialogs=[];page.on('dialog',d=>{if(d.type()==='beforeunload'){d.accept();return;}dialogs.push(d.message());d.dismiss();}); // the reload below asks to leave a dirty design
 await page.goto('/');await newDesign(page);await page.locator('#rect').click();await page.locator('#ellipse').click();await expect(page.locator('.object-row')).toHaveCount(2);
 await page.waitForTimeout(1200);const recovery=await page.evaluate(()=>localStorage.getItem('welcome.autosave:'+sessionStorage.getItem('welcome.tabId')));expect(recovery).toBeTruthy();
 const replacement={...initialDocument(),name:'Replacement',objects:[]};
 await page.locator('#file').setInputFiles({name:'replacement.welcome',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(replacement))});
 await expect(page.locator('#discardDialog')).toBeVisible();await expect(page.locator('#discardInfo')).toContainText('Discard 2 objects from');
 await page.locator('#discardDialog [data-close-control]').click();await expect(page.locator('#discardDialog')).toBeHidden();await expect(page.locator('#toast')).toContainText('Open canceled.');
 await expect(page.locator('.object-row')).toHaveCount(2);await expect(page.locator('#name')).not.toHaveValue('Replacement');
 expect(await page.evaluate(()=>localStorage.getItem('welcome.autosave:'+sessionStorage.getItem('welcome.tabId')))).toBe(recovery);
 await page.reload();await expect(page.locator('#restoreDialog')).toBeVisible();
 // Start fresh asks in the same dialog; Cancel brings the restore prompt back and keeps the copy.
 await page.locator('#restoreNo').click();await expect(page.locator('#restoreDialog')).toBeHidden();await expect(page.locator('#discardDialog')).toBeVisible();await expect(page.locator('#discardInfo')).toContainText('Discard 2 objects from');
 await page.locator('#discardDialog [data-close-control]').click();await expect(page.locator('#restoreDialog')).toBeVisible();
 const kept=JSON.parse(await page.evaluate(()=>localStorage.getItem('welcome.autosave:'+sessionStorage.getItem('welcome.tabId'))));expect(kept.clean).toBe(false);expect(kept.doc).toEqual(JSON.parse(recovery).doc);
 expect(dialogs).toEqual([]);expect(errors).toEqual([]);
});

test('autosave: an edited design is offered back after a reload; starting fresh forgets it',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);await page.locator('#rect').click();await page.locator('#ellipse').click();await expect(page.locator('.object-row')).toHaveCount(2);
 await page.locator('#name').fill('Autosaved badge');await page.locator('#name').press('Enter');await page.waitForTimeout(1200);
 await page.reload();await expect(page.locator('#restoreDialog')).toBeVisible();await expect(page.locator('#restoreInfo')).toContainText('Autosaved badge');await expect(page.locator('#restoreInfo')).toContainText('2 objects');
 await page.locator('#restoreYes').click();await expect(page.locator('#restoreDialog')).toBeHidden();await expect(page.locator('.object-row')).toHaveCount(2);await expect(page.locator('#name')).toHaveValue('Autosaved badge');await expect(page.locator('#saved')).toHaveCount(0);
 await page.reload();await expect(page.locator('#restoreDialog')).toBeVisible();await page.locator('#restoreNo').click();await expect(page.locator('#discardDialog')).toBeVisible();await page.locator('#discardDiscard').click();await expect(page.locator('#restoreDialog')).toBeHidden();await expect(page.locator('.object-row')).toHaveCount(5);
 await page.reload();await expect(page.locator('#restoreDialog')).toBeHidden();
 expect(errors).toEqual([]);
});

test('a hovered tool, the active tool and hover on the active tool look three different ways',async({page})=>{
 await page.goto('/');await expect(page.locator('#count')).toContainText('Ready to sew');
 const look=async loc=>loc.evaluate(el=>{const s=getComputedStyle(el);return {bg:s.backgroundColor,shadow:s.boxShadow,color:s.color};});
 await page.locator('#select').click();await expect(page.locator('#select')).toHaveClass(/active-tool/);
 await page.locator('#rect').hover();const hovered=await look(page.locator('#rect'));
 await page.mouse.move(0,0);const active=await look(page.locator('#select'));
 await page.locator('#select').hover();const hoveredActive=await look(page.locator('#select'));
 expect(new Set([hovered.bg,active.bg,hoveredActive.bg]).size).toBe(3);
 expect(active.shadow).not.toBe('none');expect(hovered.shadow).toBe('none');expect(hoveredActive.shadow).not.toBe('none');
});

test('keyboard shortcut list opens with ? and the listed tool keys really work; the thread plan lists colors in sewing order',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await expect(page.locator('#count')).toContainText('Ready to sew');
 await page.keyboard.press('?');await expect(page.locator('#keysDialog')).toBeVisible();await expect(page.locator('#keysList')).toContainText(APPLE_KEYS?/⌘G/:/Ctrl\+G/);await expect(page.locator('#keysList')).toContainText(APPLE_KEYS?/⇧⌘G/:/Ctrl\+Shift\+G/);await page.keyboard.press('Escape');await expect(page.locator('#keysDialog')).toBeHidden();
 await page.locator('#helpBtn').click();await expect(page.locator('#keysDialog')).toBeVisible();await page.keyboard.press('Escape');
 for(const [key,id] of [['n','path'],['p','pen'],['l','line'],['g','polygon'],['s','star'],['v','select']]){await page.locator('#art').hover();await page.keyboard.press(key);await expect(page.locator('#'+id)).toHaveClass(/active-tool/);}
 await page.keyboard.press('Escape');await page.locator('#secPlan summary').click();await expect(page.locator('#planList .plan-row')).toHaveCount(10);await expect(page.locator('#planList .plan-row').first()).toContainText('Color 1');await expect(page.locator('#planEmpty')).toBeHidden();
 expect(errors).toEqual([]);
});

test('the thread plan downloads a sewing worksheet as text or SVG',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#rect').click();await page.locator('#thread').selectOption('#d9897e');
 await page.locator('#ellipse').click();await page.locator('#thread').selectOption('#527461');
 await page.keyboard.press('Escape');await page.locator('#secPlan summary').click();await expect(page.locator('#planList .plan-row')).toHaveCount(2);
 const [txt]=await Promise.all([page.waitForEvent('download'),page.locator('#worksheetDownload').click()]);
 expect(txt.suggestedFilename()).toMatch(/-worksheet\.txt$/);
 const text=readFileSync(await txt.path(),'utf8');
 expect(text).toMatch(/^Sewing worksheet: /);expect(text).toContain('Threads: 2');expect(text.indexOf('#d9897e')).toBeLessThan(text.indexOf('#527461'));expect(text).toContain('Estimate: about');
 await page.locator('#worksheetFormat').selectOption('svg');
 const [svg]=await Promise.all([page.waitForEvent('download'),page.locator('#worksheetDownload').click()]);
 expect(svg.suggestedFilename()).toMatch(/-worksheet\.svg$/);
 const sheet=readFileSync(await svg.path(),'utf8');
 expect(sheet.startsWith('<?xml')).toBe(true);expect(sheet).toContain('fill="#527461"');expect(sheet).toContain('Threads: 2');
 expect(errors).toEqual([]);
});

test('copy and paste style between objects',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#rect').click();const a=await page.locator('.object-row.selected').getAttribute('data-id');
 await page.locator('#thread').selectOption('#d9897e');await page.locator('#border').click();await page.locator('#spacing').fill('0.6');await page.locator('#spacing').press('Tab');await page.locator('#angle').fill('10');await page.locator('#angle').press('Tab');
 await page.locator('#ellipse').click();const b=await page.locator('.object-row.selected').getAttribute('data-id');await page.locator('#thread').selectOption('#527461');if(await page.locator('#border').isChecked())await page.locator('#border').click();await page.locator('#spacing').fill('0.4');await page.locator('#spacing').press('Tab');await page.locator('#angle').fill('32');await page.locator('#angle').press('Tab');await expect(page.locator('#thread')).toHaveValue('#527461');
 await page.keyboard.press('Control+Alt+V');await expect(page.locator('#toast')).toContainText('Copy a style first');
 await page.locator(`.object-row[data-id="${a}"]`).click();await page.keyboard.press('Control+Alt+C');await expect(page.locator('#toast')).toContainText('Style copied');
 await page.locator(`.object-row[data-id="${b}"]`).click();await page.keyboard.press('Control+Alt+V');
 await expect(page.locator('#thread')).toHaveValue('#d9897e');await expect(page.locator('#border')).toBeChecked();await expect(page.locator('#spacing')).toHaveValue('0.6');await expect(page.locator('#angle')).toHaveValue('10');await expect(page.locator(`#shapes [data-id="${b}"]`)).toHaveAttribute('fill','#d9897e');
 // via the context menu
 const box=await page.locator(`#shapes [data-id="${a}"]`).boundingBox();await page.mouse.click(box.x+box.width/2,box.y+box.height/2,{button:'right'});await expect(page.locator('#ctxMenu')).toContainText('Copy style');await expect(page.locator('#ctxMenu')).toContainText('Paste style');await page.keyboard.press('Escape');
 expect(errors).toEqual([]);
});

test('sewing tips appear in the editor: the issues button counts them, the selected object explains its tip',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await expect(page.locator('#issuesBtn')).toBeHidden();
 await page.locator('#ellipse').click();await page.locator('#sizeW').fill('3');await page.locator('#sizeW').press('Tab');await page.locator('#sizeH').fill('3');await page.locator('#sizeH').press('Tab');
 await expect(page.locator('#issuesBtn')).toBeVisible();await expect(page.locator('#issuesBtn')).toContainText('1 sewing tip');
 await expect(page.locator('#sewTips')).toBeVisible();await expect(page.locator('#sewTips')).toContainText(/too small for a clean fill|small fill/);
 await page.locator('#rect').click();await expect(page.locator('#sewTips')).toBeHidden();await expect(page.locator('#issuesBtn')).toContainText('1 sewing tip');
 await page.locator('#issuesBtn').click();await expect(page.locator('#sewTips')).toBeVisible();
 await page.locator('#sizeW').fill('12');await page.locator('#sizeW').press('Tab');await page.locator('#sizeH').fill('12');await page.locator('#sizeH').press('Tab');
 await page.locator('.object-row').first().click();await page.locator('#sizeW').fill('14');await page.locator('#sizeW').press('Tab');await page.locator('#sizeH').fill('14');await page.locator('#sizeH').press('Tab');
 await expect(page.locator('#issuesBtn')).toBeHidden();
 expect(errors).toEqual([]);
});

test('no business logic needs the server: design, compile, export JEF/VP3/DST/SVG, save/open, trace, photo and reference all work with every API call blocked',async({page})=>{
 const {decodeEmbroidery}=await import('../src/readers.js');
 const requests=[];page.on('request',r=>{const u=new URL(r.url());requests.push(u.pathname);});
 await page.route(u=>{const p=new URL(u).pathname;return p.startsWith('/api/')||p.startsWith('/mcp')||p.startsWith('/artifacts/');},route=>route.abort());
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#rect').click();await page.locator('#ellipse').click();await page.locator('#letter').click();await expect(page.locator('#count')).toContainText('stitches');
 // every export format is generated in the browser and downloaded
 const got={};
 for(const fmt of ['jef','vp3','dst','svg']){await page.locator('#export').click();await pickFormat(page,fmt);const [dl]=await Promise.all([page.waitForEvent('download'),page.locator('#download').click()]);const stream=await dl.createReadStream();const chunks=[];for await(const c of stream)chunks.push(c);got[fmt]=Buffer.concat(chunks);expect(dl.suggestedFilename()).toMatch(new RegExp('\\.'+fmt+'$'));}
 for(const fmt of ['jef','vp3']){const d=decodeEmbroidery(new Uint8Array(got[fmt]),fmt);expect(d.stitches.filter(s=>s.cmd==='stitch').length).toBeGreaterThan(300);}
 expect(decodeEmbroidery(new Uint8Array(got.dst),'dst').stitches.length).toBeGreaterThan(300);expect(got.svg.toString()).toContain('<svg');
 // save a project, open it again
 const [save]=await Promise.all([page.waitForEvent('download'),page.locator('#save').click()]);const saved=Buffer.concat(await (async()=>{const out=[];for await(const c of await save.createReadStream())out.push(c);return out;})());expect(JSON.parse(saved.toString()).schema).toBe('welcome/1');
 await newDesign(page);await expect(page.locator('.object-row')).toHaveCount(0);await page.locator('#file').setInputFiles({name:'again.welcome',mimeType:'application/json',buffer:saved});await expect(page.locator('.object-row')).toHaveCount(3);
 // tracing, photo stitch, reference picture, import of a machine file
 const png=pngBytes(80,60,(x,y)=>Math.hypot(x-40,y-30)<20?[200,30,30]:[255,255,255]);
 await page.locator('#traceBtn').click();await page.locator('#traceFile').setInputFiles({name:'a.png',mimeType:'image/png',buffer:png});await page.locator('#traceGo').click();await expect(page.locator('#traceDialog')).toBeHidden();
 await page.locator('#photoFile').setInputFiles({name:'p.png',mimeType:'image/png',buffer:png});await expect(page.locator('.object-row').first()).toBeVisible();
 await page.keyboard.press('Escape');await page.locator('#secRef summary').click();await page.locator('#refFile').setInputFiles({name:'r.png',mimeType:'image/png',buffer:png});await expect(page.locator('#refLayer image')).toHaveCount(1);
 await page.locator('#machineFile').setInputFiles({name:'x.jef',mimeType:'application/octet-stream',buffer:got.jef});await expect(page.locator('#sourceInfo')).toBeAttached();
 // nothing but static files was ever requested
 const apiCalls=requests.filter(p=>p.startsWith('/api/')||p.startsWith('/mcp')||p.startsWith('/artifacts/'));expect(apiCalls).toEqual([]);
 expect(errors).toEqual([]);
});

test('sewing tips are translated in the Spanish interface',async({page})=>{
 await page.goto('/?lang=es');page.on('dialog',d=>d.accept());await newDesign(page);await page.locator('#rect').click();await page.locator('#sizeW').fill('1.5');await page.locator('#sizeW').press('Tab');await page.locator('#sizeH').fill('30');await page.locator('#sizeH').press('Tab');
 await expect(page.locator('#sewTips')).toContainText('demasiado pequeño para un relleno limpio');await expect(page.locator('#issuesBtn')).toContainText('1 consejo');
});

test('hand tool drags the view and the select tool does not',async({page})=>{
 await page.goto('/');const art=await page.locator('#art').boundingBox();const x=art.x+art.width/2,y=art.y+art.height/2;
 const m0=await ctm(page);await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+50,y+20,{steps:3});await page.mouse.up();
 expect(await ctm(page)).toEqual(m0);
 await page.locator('#handTool').click();await expect(page.locator('#handTool')).toHaveAttribute('aria-pressed','true');
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+90,y+30,{steps:4});await page.mouse.up();
 const m1=await ctm(page);expect(m1.e-m0.e).toBeCloseTo(90,0);expect(m1.f-m0.f).toBeCloseTo(30,0);
 await page.locator('#handTool').click();await expect(page.locator('#handTool')).toHaveAttribute('aria-pressed','false');
});

test('hand mode keeps its cursor across a grid and view change',async({page})=>{
 await page.goto('/');await page.locator('#handTool').click();await expect(page.locator('#handTool')).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('#art')).toHaveCSS('cursor','grab');
 await page.locator('#snap').click();await expect(page.locator('.canvas')).toHaveClass(/\bhand\b/);await expect(page.locator('#art')).toHaveCSS('cursor','grab');
 await page.locator('#snap').click();await page.locator('button[data-view="preview"]').click();await expect(page.locator('.canvas')).toHaveClass(/\bhand\b/);
 await page.locator('button[data-view="design"]').click();await expect(page.locator('#art')).toHaveCSS('cursor','grab');
 await page.locator('#handTool').click();await expect(page.locator('#handTool')).toHaveAttribute('aria-pressed','false');await expect(page.locator('.canvas')).not.toHaveClass(/\bhand\b/);
});

test.describe('touch gestures',()=>{
 test.use({hasTouch:true});
 test('two fingers pinch to zoom the view',async({page,browserName})=>{
  test.skip(browserName!=='chromium','touch points are dispatched through a Chromium CDP session');
  await page.goto('/');const art=await page.locator('#art').boundingBox();const mx=art.x+art.width/2,my=art.y+art.height*0.3;
  const cdp=await page.context().newCDPSession(page),m0=await ctm(page);
  const pts=d=>[{id:1,x:mx-d,y:my},{id:2,x:mx+d,y:my}];
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:pts(40)});
  for(const d of [50,60,70,80])await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:pts(d)});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  const ratio=(await ctm(page)).a/m0.a;expect(ratio).toBeGreaterThan(1.8);expect(ratio).toBeLessThan(2.2);
 });
});

test('selection handles resize and rotate from the keyboard',async({page})=>{
 await page.goto('/');page.on('dialog',d=>d.accept());await page.locator('#rect').click();
 const w0=Number(await page.locator('#sizeW').inputValue());
 await page.locator('[data-handle="e"]').focus();
 await page.keyboard.press('ArrowRight');await page.keyboard.press('ArrowRight');await page.keyboard.press('Shift+ArrowRight');
 await expect(page.locator('[data-handle="e"]')).toBeFocused();
 await expect.poll(async()=>Number(await page.locator('#sizeW').inputValue())).toBeCloseTo(w0+12,0);
 await page.locator('[data-handle="rot"]').focus();
 await page.keyboard.press('ArrowRight');await page.keyboard.press('Shift+ArrowRight');
 await expect(page.locator('[data-handle="rot"]')).toBeFocused();
 await expect.poll(async()=>Number(await page.locator('#rotation').inputValue())).toBeCloseTo(16,0);
});

test('continue digitizing adds points to the same path instead of starting a new object',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#path').click();const m=await ctm(page);for(const [x,y] of [[-30,30],[0,25],[30,30]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}
 const first=toScreen(m,-30,30);await page.mouse.click(first.x,first.y);
 const rows=page.locator('.object-row');const before=await rows.count();await expect(page.locator('.object-row.selected')).toContainText('fill');
 await page.locator('#secPath summary').click();await page.locator('#continueDig').click();const mid=toScreen(m,0,0);await page.mouse.click(mid.x,mid.y);await page.keyboard.press('Enter');
 await expect(rows).toHaveCount(before);await expect(page.locator('.object-row.selected')).toContainText('run');expect(errors).toEqual([]);
});

test('raised satin adds an underlay under a satin column',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#path').click();const m=await ctm(page);for(const [x,y] of [[-20,0],[0,0],[20,0]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}await page.keyboard.press('Enter');
 await page.locator('#type').selectOption('satin');await expect(page.locator('#satinRaisedRow')).toBeVisible();
 const count=async()=>Number(((await page.locator('#count').textContent()).match(/^([\d,]+) stitches/)||[,'0'])[1].replace(/,/g,''));
 const flat=await count();await page.locator('#satinRaised').check();
 await expect.poll(count).toBeGreaterThan(flat);expect(errors).toEqual([]);
});

test('redwork run sews the path out and back',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#path').click();const m=await ctm(page);for(const [x,y] of [[-20,0],[0,0],[20,0]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}await page.keyboard.press('Enter');
 await expect(page.locator('#runStyleRow')).toBeVisible();
 const count=async()=>Number(((await page.locator('#count').textContent()).match(/^([\d,]+) stitches/)||[,'0'])[1].replace(/,/g,''));
 const single=await count();await page.locator('#runStyle').selectOption('redwork');
 await expect.poll(count).toBeGreaterThan(single*1.8);expect(errors).toEqual([]);
});

test('buttonhole satin adds bar tacks at both ends',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#path').click();const m=await ctm(page);for(const [x,y] of [[-15,0],[15,0]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}await page.keyboard.press('Enter');
 await page.locator('#type').selectOption('satin');await expect(page.locator('#satinButtonholeRow')).toBeVisible();
 const count=async()=>Number(((await page.locator('#count').textContent()).match(/^([\d,]+) stitches/)||[,'0'])[1].replace(/,/g,''));
 const plain=await count();await page.locator('#satinButtonhole').check();
 await expect.poll(count).toBeGreaterThan(plain+8);expect(errors).toEqual([]);
});

test('motif loops are a stitch type that loops along the path',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#path').click();const m=await ctm(page);for(const [x,y] of [[-20,0],[20,0]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}await page.keyboard.press('Enter');
 const count=async()=>Number(((await page.locator('#count').textContent()).match(/^([\d,]+) stitches/)||[,'0'])[1].replace(/,/g,''));
 const run=await count();await page.locator('#type').selectOption('motif');
 await expect.poll(count).toBeGreaterThan(run*3);expect(errors).toEqual([]);
});

test('paired motif loops follow the width of the path',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#path').click();const m=await ctm(page);for(const [x,y] of [[-20,0],[20,0]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}await page.keyboard.press('Enter');
 await page.locator('#type').selectOption('motif');await expect(page.locator('#motifPairRow')).toBeVisible();
 const count=async()=>Number(((await page.locator('#count').textContent()).match(/^([\d,]+) stitches/)||[,'0'])[1].replace(/,/g,''));
 const single=await count();await page.locator('#motifPair').check();
 await expect.poll(count).toBeGreaterThan(single*1.8);expect(errors).toEqual([]);
});

test('motif fill fills a closed shape with loops',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#path').click();const m=await ctm(page);for(const [x,y] of [[-20,-20],[20,-20],[20,20]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}
 const first=toScreen(m,-20,-20);await page.mouse.click(first.x,first.y);
 const count=async()=>Number(((await page.locator('#count').textContent()).match(/^([\d,]+) stitches/)||[,'0'])[1].replace(/,/g,''));
 const rows=await count();await page.locator('#fillMethod').selectOption('motif');
 await expect.poll(count).toBeGreaterThan(rows*2);expect(errors).toEqual([]);
});

test('fill pattern buttons include motif loops inside the panel',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#path').click();const m=await ctm(page);for(const [x,y] of [[-20,-20],[20,-20],[20,20]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}
 const first=toScreen(m,-20,-20);await page.mouse.click(first.x,first.y);
 await page.locator('#fillMethodChoice').click();const motif=page.locator('.form-choice-pop [data-value=motif]');await expect(motif).toBeVisible();
 const box=await motif.boundingBox();const panel=await page.locator('.layout > aside.panel').last().boundingBox();
 expect(box.x+box.width).toBeLessThanOrEqual(panel.x+panel.width);
 await motif.click();await expect(page.locator('#fillMethod')).toHaveValue('motif');expect(errors).toEqual([]);
});

test('motif spacing can be changed in the panel and sews more loops when smaller',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#path').click();const m=await ctm(page);for(const [x,y] of [[-20,0],[20,0]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}await page.keyboard.press('Enter');
 await page.locator('#type').selectOption('motif');await expect(page.locator('#motifSpacingRow')).toBeVisible();
 const count=async()=>Number(((await page.locator('#count').textContent()).match(/^([\d,]+) stitches/)||[,'0'])[1].replace(/,/g,''));
 const wide=await count();await page.locator('#motifSpacing').fill('2');await page.locator('#motifSpacing').press('Tab');
 await expect.poll(count).toBeGreaterThan(wide*1.6);expect(errors).toEqual([]);
});

test('motif fill loops can shrink across the fill in the panel',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#path').click();const m=await ctm(page);for(const [x,y] of [[-20,-20],[20,-20],[20,20]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}
 const first=toScreen(m,-20,-20);await page.mouse.click(first.x,first.y);
 await page.locator('#fillMethod').selectOption('motif');await expect(page.locator('#motifWarpRow')).toBeVisible();
 await page.locator('#motifWarp').selectOption('x');await expect(page.locator('#motifWarp')).toHaveValue('x');
 await page.locator('#motifWarp').selectOption('none');await expect(page.locator('#motifWarp')).toHaveValue('none');expect(errors).toEqual([]);
});

test('sequins are a stitch type that sews fixing loops along the path',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#path').click();const m=await ctm(page);for(const [x,y] of [[-20,0],[20,0]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}await page.keyboard.press('Enter');
 const count=async()=>Number(((await page.locator('#count').textContent()).match(/^([\d,]+) stitches/)||[,'0'])[1].replace(/,/g,''));
 const run=await count();await page.locator('#type').selectOption('sequin');
 await expect(page.locator('#motifSpacingRow')).toBeVisible();await expect.poll(count).toBeGreaterThan(run*2);
 await expect(page.locator('#sequinTwinRow')).toBeVisible();const single=await count();await page.locator('#sequinTwin').check();await expect.poll(count).toBeGreaterThan(single*1.8);expect(errors).toEqual([]);
});

test('beads are a stitch type that sews passes across the path',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#path').click();const m=await ctm(page);for(const [x,y] of [[-20,0],[20,0]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}await page.keyboard.press('Enter');
 const count=async()=>Number(((await page.locator('#count').textContent()).match(/^([\d,]+) stitches/)||[,'0'])[1].replace(/,/g,''));
 const run=await count();await page.locator('#type').selectOption('bead');
 await expect(page.locator('#motifSpacingRow')).toBeVisible();await expect.poll(count).toBeGreaterThan(run);expect(errors).toEqual([]);
});

test('bling is a stitch type that sews stones along the path',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#path').click();const m=await ctm(page);for(const [x,y] of [[-20,0],[20,0]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}await page.keyboard.press('Enter');
 const count=async()=>Number(((await page.locator('#count').textContent()).match(/^([\d,]+) stitches/)||[,'0'])[1].replace(/,/g,''));
 const run=await count();await page.locator('#type').selectOption('bling');
 await expect(page.locator('#motifSpacingRow')).toBeVisible();await expect.poll(count).toBeGreaterThan(run*2);expect(errors).toEqual([]);
});

test('bling stone shape switches between round and square stones',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#path').click();const m=await ctm(page);for(const [x,y] of [[-20,0],[20,0]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}await page.keyboard.press('Enter');
 const count=async()=>Number(((await page.locator('#count').textContent()).match(/^([\d,]+) stitches/)||[,'0'])[1].replace(/,/g,''));
 const run=await count();await page.locator('#type').selectOption('bling');
 await expect.poll(count).toBeGreaterThan(run);
 await expect(page.locator('#blingShapeRow')).toBeVisible();await expect(page.locator('#blingShape')).toHaveValue('round');
 const round=await count();
 await page.locator('#blingShape').selectOption('square');await expect(page.locator('#blingShape')).toHaveValue('square');
 await expect.poll(count).not.toBe(round);await page.locator('#blingShape').selectOption('oval');await expect(page.locator('#blingShape')).toHaveValue('oval');
 await page.locator('#blingShape').selectOption('hexagon');await expect(page.locator('#blingShape')).toHaveValue('hexagon');await expect.poll(count).not.toBe(round);
 await page.locator('#blingShape').selectOption('star');await expect(page.locator('#blingShape')).toHaveValue('star');
 await page.locator('#blingShape').selectOption('heart');await expect(page.locator('#blingShape')).toHaveValue('heart');await expect(page.locator('#stoneTurnRow')).toBeVisible();expect(errors).toEqual([]);
});

test('teardrop and baguette stones are offered in the stone shape list, and both have the turn setting',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#path').click();const m=await ctm(page);for(const [x,y] of [[-20,0],[20,0]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}await page.keyboard.press('Enter');
 const count=async()=>Number(((await page.locator('#count').textContent()).match(/^([\d,]+) stitches/)||[,'0'])[1].replace(/,/g,''));
 await page.locator('#type').selectOption('bling');await expect(page.locator('#blingShapeRow')).toBeVisible();
 await page.locator('#blingShape').selectOption('teardrop');await expect(page.locator('#blingShape')).toHaveValue('teardrop');await expect(page.locator('#stoneTurnRow')).toBeVisible();
 await expect.poll(count).toBeGreaterThan(40);
 await page.locator('#blingShape').selectOption('baguette');await expect(page.locator('#blingShape')).toHaveValue('baguette');await expect(page.locator('#stoneTurnRow')).toBeVisible();
 await expect(page.locator('#count')).toContainText('stitches');expect(errors).toEqual([]);
});

test('marquise stones are in the stone shape list, and turn with the path like the baguette',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#path').click();const m=await ctm(page);for(const [x,y] of [[-20,0],[20,0]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}await page.keyboard.press('Enter');
 await page.locator('#type').selectOption('bling');await expect(page.locator('#blingShapeRow')).toBeVisible();
 await page.locator('#blingShape').selectOption('marquise');await expect(page.locator('#blingShape')).toHaveValue('marquise');await expect(page.locator('#stoneTurnRow')).toBeVisible();
 expect(errors).toEqual([]);
});

test('pear stones are in the stone shape list and turn with the path',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#path').click();const m=await ctm(page);for(const [x,y] of [[-20,0],[20,0]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}await page.keyboard.press('Enter');
 await page.locator('#type').selectOption('bling');await expect(page.locator('#blingShapeRow')).toBeVisible();
 await page.locator('#blingShape').selectOption('pear');await expect(page.locator('#blingShape')).toHaveValue('pear');await expect(page.locator('#stoneTurnRow')).toBeVisible();
 expect(errors).toEqual([]);
});

test('cushion stones are in the stone shape list and turn with the path',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#path').click();const m=await ctm(page);for(const [x,y] of [[-20,0],[20,0]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}await page.keyboard.press('Enter');
 await page.locator('#type').selectOption('bling');await expect(page.locator('#blingShapeRow')).toBeVisible();
 await page.locator('#blingShape').selectOption('cushion');await expect(page.locator('#blingShape')).toHaveValue('cushion');await expect(page.locator('#stoneTurnRow')).toBeVisible();
 expect(errors).toEqual([]);
});

test('twin beads add a second bead either side of the center line',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#path').click();const m=await ctm(page);for(const [x,y] of [[-20,0],[20,0]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}await page.keyboard.press('Enter');
 const count=async()=>Number(((await page.locator('#count').textContent()).match(/^([\d,]+) stitches/)||[,'0'])[1].replace(/,/g,''));
 await page.locator('#type').selectOption('bead');await expect(page.locator('#beadTwinRow')).toBeVisible();await expect(page.locator('#beadTwin')).not.toBeChecked();
 await expect.poll(count).toBeGreaterThan(0);const single=await count();
 await page.locator('#beadTwin').check();await expect.poll(count).toBeGreaterThan(single*1.5);
 await page.locator('#type').selectOption('sequin');await expect(page.locator('#beadTwinRow')).toBeHidden();
 expect(errors).toEqual([]);
});

test('laydown underlay is offered for fills and adds a light fill under them',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#path').click();const m=await ctm(page);for(const [x,y] of [[-20,-15],[20,-15],[20,15],[-20,15],[-20,-15]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}await page.keyboard.press('Enter');
 const count=async()=>Number(((await page.locator('#count').textContent()).match(/^([\d,]+) stitches/)||[,'0'])[1].replace(/,/g,''));
 await page.locator('#type').selectOption('fill');await expect(page.locator('#underlayType option[value="laydown"]')).toHaveCount(1);
 await page.locator('#underlayType').selectOption('none');await expect.poll(count).toBeGreaterThan(0);const none=await count();
 await page.locator('#underlayType').selectOption('laydown');await expect.poll(count).toBeGreaterThan(none);
 expect(errors).toEqual([]);
});

test('print template export downloads a 1:1 millimeter placement sheet',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);await page.locator('#rect').click();
 const download=page.waitForEvent('download');await page.locator('#export').click();await pickFormat(page,'print');await page.locator('#download').click();
 const file=await download;expect(file.suggestedFilename()).toMatch(/-template\.svg$/);await file.saveAs('/tmp/welcome-print-template.svg');
 const svg=readFileSync('/tmp/welcome-print-template.svg','utf8');
 expect(svg).toContain('width="110mm" height="110mm" viewBox="-55 -55 110 110"');expect(svg).toContain('10 mm');
 expect(svg).toContain('100 mm check: measure this line');
 expect(errors).toEqual([]);
});

test('fabric select sets the document stitch settings and changes the stitch plan',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#path').click();const m=await ctm(page);for(const [x,y] of [[-20,-15],[20,-15],[20,15],[-20,15],[-20,-15]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}await page.keyboard.press('Enter');
 const count=async()=>Number(((await page.locator('#count').textContent()).match(/^([\d,]+) stitches/)||[,'0'])[1].replace(/,/g,''));
 await page.locator('#type').selectOption('fill');await page.locator('#type').evaluate(e=>e.blur());await page.keyboard.press('Escape');await expect.poll(count).toBeGreaterThan(0);const woven=await count();
 await page.keyboard.press('Escape');await page.locator('#secDoc').evaluate(d=>{d.open=true;});
 await expect(page.locator('#fabric')).toHaveValue('woven');
 await page.locator('#fabric').selectOption('towel');await expect(page.locator('#comp')).toHaveValue('0.4');await expect(page.locator('#spacing')).toHaveValue('0.5');
 await expect.poll(count).not.toBe(woven);
 await page.locator('#undo').click();await expect(page.locator('#fabric')).toHaveValue('woven');await expect(page.locator('#comp')).toHaveValue('0.2');
 await page.locator('#fabric').selectOption('denim');await expect(page.locator('#comp')).toHaveValue('0.25');await expect(page.locator('#fabric option')).toHaveCount(4);
 expect(errors).toEqual([]);
});

test('redwork outline adds a redwork run that follows a closed shape',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#path').click();const m=await ctm(page);for(const [x,y] of [[-20,-15],[20,-15],[20,15],[-20,15],[-20,-15]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}await page.keyboard.press('Enter');
 const rows=async()=>page.locator('.object-row').count();const before=await rows();
 await page.locator('details:has(#redworkOutline)').evaluate(d=>{d.open=true;});
 await page.locator('#redworkOutline').click();await expect.poll(rows).toBe(before+1);
 await expect(page.locator('.object-row',{hasText:'redwork'})).toHaveCount(1);
 expect(errors).toEqual([]);
});

test('satin end inset field shows for satin paths and a typed value is kept',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#path').click();const m=await ctm(page);for(const [x,y] of [[-20,0],[20,0]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}await page.keyboard.press('Enter');
 await page.locator('#type').selectOption('satin');await expect(page.locator('#endInsetStartRow')).toBeVisible();await expect(page.locator('#endInsetEndRow')).toBeVisible();
 await page.locator('#endInsetStart').fill('1');await page.locator('#endInsetStart').press('Tab');await expect(page.locator('#endInsetStart')).toHaveValue('1.0');
 await page.locator('#endInsetEnd').fill('0.5');await page.locator('#endInsetEnd').press('Tab');await expect(page.locator('#endInsetEnd')).toHaveValue('0.5');
 await page.locator('#type').selectOption('run');await expect(page.locator('#endInsetStartRow')).toBeHidden();
 expect(errors).toEqual([]);
});

test('sequin fill is a fill pattern that lays sequins inside a closed shape',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#path').click();const m=await ctm(page);for(const [x,y] of [[-20,-15],[20,-15],[20,15],[-20,15],[-20,-15]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}await page.keyboard.press('Enter');
 const count=async()=>Number(((await page.locator('#count').textContent()).match(/^([\d,]+) stitches/)||[,'0'])[1].replace(/,/g,''));
 await page.locator('#type').selectOption('fill');await expect(page.locator('#fillMethod option[value="sequin"]')).toHaveCount(1);
 await expect.poll(count).toBeGreaterThan(0);const rows=await count();
 await page.locator('#fillMethod').selectOption('sequin');await expect(page.locator('#fillMethod')).toHaveValue('sequin');
 await expect.poll(count).toBeLessThan(rows);
 expect(errors).toEqual([]);
});

test('hoop preset select sets the hoop, and a typed size moves it to custom',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#hoopPreset').selectOption('5x7in');await expect(page.locator('#hoopPreset option:checked')).toHaveText('5×7 in');
 await expect(page.locator('#hoopW')).toHaveValue('177.8');await expect(page.locator('#hoopH')).toHaveValue('127.0');
 await page.locator('#hoopW').fill('120');await page.locator('#hoopW').press('Tab');
 await expect(page.locator('#hoopPreset')).toHaveValue('custom');
 expect(errors).toEqual([]);
});

test('raised fill checkbox shows for fills and adds an underlay',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#path').click();const m=await ctm(page);for(const [x,y] of [[-20,-15],[20,-15],[20,15],[-20,15],[-20,-15]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}await page.keyboard.press('Enter');
 const count=async()=>Number(((await page.locator('#count').textContent()).match(/^([\d,]+) stitches/)||[,'0'])[1].replace(/,/g,''));
 await page.locator('#type').selectOption('fill');await expect(page.locator('#fillRaisedRow')).toBeVisible();await expect(page.locator('#satinRaisedRow')).toBeHidden();
 await page.locator('#underlayType').selectOption('none');await expect.poll(count).toBeGreaterThan(0);const flat=await count();
 await page.locator('#fillRaised').click();await expect.poll(count).toBeGreaterThan(flat);
 await expect(page.locator('#raisedSpacingRow')).toBeVisible();const raised2=await count();await page.locator('#raisedSpacing').fill('4');await page.locator('#raisedSpacing').press('Tab');await expect.poll(count).toBeLessThan(raised2);
 expect(errors).toEqual([]);
});

test('accordion spacing fields show for rows fills and a start value gives the end the same value',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#path').click();const m=await ctm(page);for(const [x,y] of [[-20,-15],[20,-15],[20,15],[-20,15],[-20,-15]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}await page.keyboard.press('Enter');
 const count=async()=>Number(((await page.locator('#count').textContent()).match(/^([\d,]+) stitches/)||[,'0'])[1].replace(/,/g,''));
 await page.locator('#type').selectOption('fill');await expect(page.locator('#accordionStartRow')).toBeVisible();await expect(page.locator('#accordionEndRow')).toBeVisible();
 await expect.poll(count).toBeGreaterThan(0);const even=await count();
 await page.locator('#accordionStart').fill('1');await page.locator('#accordionStart').press('Tab');
 await expect(page.locator('#accordionEnd')).toHaveValue('1.0');
 await page.locator('#accordionEnd').fill('0.4');await page.locator('#accordionEnd').press('Tab');
 await expect(page.locator('#accordionStart')).toHaveValue('1.0');await expect.poll(count).toBeLessThan(even);
 await page.locator('#fillMethod').selectOption('spiral');await expect(page.locator('#accordionStartRow')).toBeHidden();
 expect(errors).toEqual([]);
});

test('bling fill is a fill pattern that lays stones inside a closed shape, and the stone shape changes it',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#path').click();const m=await ctm(page);for(const [x,y] of [[-20,-15],[20,-15],[20,15],[-20,15],[-20,-15]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}await page.keyboard.press('Enter');
 const count=async()=>Number(((await page.locator('#count').textContent()).match(/^([\d,]+) stitches/)||[,'0'])[1].replace(/,/g,''));
 await page.locator('#type').selectOption('fill');await expect(page.locator('#fillMethod option[value="bling"]')).toHaveCount(1);
 await expect.poll(count).toBeGreaterThan(0);const rows=await count();
 await page.locator('#fillMethod').selectOption('bling');await expect(page.locator('#fillMethod')).toHaveValue('bling');
 await expect(page.locator('#blingShapeRow')).toBeVisible();await expect(page.locator('#motifSpacing')).toHaveValue('8.0');await expect(page.locator('#motifSize')).toHaveValue('4.0');await expect.poll(count).not.toBe(rows);const round=await count();
 await page.locator('#blingShape').selectOption('hexagon');await expect.poll(count).not.toBe(round);
 expect(errors).toEqual([]);
});

test('a DXF file opens through the file picker and imports its lines and shapes',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());
 await page.locator('#file').setInputFiles('fixtures/dxf/simple.dxf');
 await expect(page.locator('.object-row')).toHaveCount(3);
 await expect(page.locator('#toast, .toast, [role="status"]').filter({hasText:'DXF imported: 3 paths'}).first()).toBeVisible();
 expect(errors).toEqual([]);
});

test('organize fonts lists the bundled font a lettering uses, marked as not removable',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('/');await newDesign(page);
 await page.locator('#letter').click();await page.locator('#font').selectOption('inkstitch/allegria20');await page.locator('#letteringText').fill('ANA');await page.locator('#letteringText').press('Tab');
 await page.locator('#fontButton').click();await page.locator('#organizeFonts').click();
 await expect(page.locator('#fontsList')).toContainText('Allegria 20 (bundled, not removed): used by 1 text object');
 await expect(page.locator('#fontsEmpty')).toBeHidden();
 await page.keyboard.press('Escape');
 expect(errors).toEqual([]);
});

test('organize fonts lists a loaded font with its lettering, and removes it only once no lettering uses it',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#letter').click();await page.waitForTimeout(300);
 await page.locator('#fontButton').click();await page.locator('#fontFile').setInputFiles('test/fixtures/BebasNeue-Regular.ttf');await expect(page.locator('#toast')).toContainText('Loaded');
 await page.locator('#fontButton').click();await page.locator('#organizeFonts').click();await expect(page.locator('#fontsList')).toContainText('BebasNeue-Regular: used by 1 text object');
 await expect(page.locator('#removeUnusedFonts')).toBeDisabled();
 await page.keyboard.press('Escape');
 // Organize fonts sits in the font picker, so reselect the lettering object and open the picker again before reopening it.
 await page.locator('.object-row').last().click();
 await page.locator('#font').selectOption('inkstitch/allegria20');
 await page.locator('#fontButton').click();await page.locator('#organizeFonts').click();await expect(page.locator('#fontsList')).toContainText('used by 0 text objects');
 await page.locator('#removeUnusedFonts').click();await expect(page.locator('#toast')).toContainText('Removed 1 unused font');
 await expect(page.locator('#fontsList')).not.toContainText('BebasNeue-Regular');
 expect(errors).toEqual([]);
});

test('a PES machine file opens through the machine picker as a stitch layer',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);await expect(page.locator('.object-row')).toHaveCount(0);
 await page.locator('#importMachine').click();await page.locator('#machineFile').setInputFiles('test/fixtures/spiralbox-brother-v6.pes');
 await expect(page.locator('.object-row')).toHaveCount(1);const layer=page.locator('.object-row').last();await expect(layer).toContainText('stitch layer');
 await expect(page.locator('#sourceInfo')).toContainText('PES');await expect(page.locator('#sourceInfo')).toContainText('96 commands');
 expect(errors).toEqual([]);
});

test('name drop checkbox marks a lettering object for the names, and the mark survives reselecting it',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());
 await page.locator('.object-row').filter({hasText:'Text'}).first().click();
 await expect(page.locator('#textNameDrop')).not.toBeChecked();
 await page.locator('#textNameDrop').check();await expect(page.locator('#textNameDrop')).toBeChecked();
 await page.locator('.object-row').filter({hasText:'Text'}).first().click();await page.locator('.object-row').first().click();
 await page.locator('.object-row').filter({hasText:'Text'}).first().click();
 await expect(page.locator('#textNameDrop')).toBeChecked();
 expect(errors).toEqual([]);
});

test('each lettering style control toggles and shows its state: B, I, Vertical and Name drop',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());
 await page.locator('.object-row').filter({hasText:'Text'}).first().click();
 const pressed=async id=>(await page.locator(id).getAttribute('aria-pressed'))==='true';
 // B and I are on/off buttons: each click flips the setting and aria-pressed follows it.
 const b0=await pressed('#textBold');await page.locator('#textBold').click();await expect.poll(()=>pressed('#textBold')).toBe(!b0);
 await page.locator('#textBold').click();await expect.poll(()=>pressed('#textBold')).toBe(b0);
 const i0=await pressed('#textItalic');await page.locator('#textItalic').click();await expect.poll(()=>pressed('#textItalic')).toBe(!i0);
 await page.locator('#textItalic').click();await expect.poll(()=>pressed('#textItalic')).toBe(i0);
 // Vertical and Name drop are switches: the checked state and the visible On/Off label both follow the click.
 await expect(page.locator('#textNameDrop')).toHaveAttribute('role','switch');
 await page.locator('#textNameDrop').check();await expect(page.locator('#textNameDrop')).toBeChecked();
 await page.locator('#textNameDrop').uncheck();await expect(page.locator('#textNameDrop')).not.toBeChecked();
 await expect(page.locator('#textVertical')).toHaveAttribute('role','switch');
 await expect(page.locator('#textVertical')).toBeEnabled();
 await page.locator('#textVertical').check();await expect(page.locator('#textVertical')).toBeChecked();
 await page.locator('#textVertical').uncheck();await expect(page.locator('#textVertical')).not.toBeChecked();
 expect(errors).toEqual([]);
});

test('vertical lettering on the single-line font: the box is disabled and stays unticked',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#letter').click();await page.locator('#font').selectOption('welcome-mono/1');await page.locator('#letteringText').fill('ANA');await page.locator('#letteringText').press('Tab');
 await page.locator('.object-row').filter({hasText:'Text'}).first().click();
 await expect(page.locator('#textVertical')).toBeDisabled();
 await expect(page.locator('#textVertical')).not.toBeChecked();
 expect(errors).toEqual([]);
});

test('vertical lettering that is taller than the hoop is scaled down to fit when the box is ticked',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());
 await page.locator('.object-row').filter({hasText:'Text'}).first().click();
 await page.locator('#letteringHeight').fill('30');await page.locator('#letteringHeight').press('Enter');
 await page.locator('#textVertical').check();
 await expect(page.locator('#toast')).toContainText('Vertical text fitted to the hoop');
 const letters=Number(await page.locator('#letteringHeight').inputValue());expect(letters).toBeLessThan(30);expect(letters).toBeGreaterThan(5);await expect(page.locator('#toast')).toContainText('Vertical text fitted to the hoop at');
 await expect(page.locator('body')).not.toContainText('past the hoop');
 expect(errors).toEqual([]);
});

test('vertical lettering checkbox stacks the letters of a lettering object and changes its stitches',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());
 const count=async()=>Number(((await page.locator('#count').textContent()).match(/^([\d,]+) stitches/)||[,'0'])[1].replace(/,/g,''));
 await page.locator('.object-row').filter({hasText:'Text'}).first().click();
 await expect(page.locator('#textVertical')).not.toBeChecked();await expect.poll(count).toBeGreaterThan(0);const across=await count();
 await page.locator('#textVertical').check();
 await expect(page.locator('#textVertical')).toBeChecked();await expect.poll(count).not.toBe(across);
 expect(errors).toEqual([]);
});

test('an SVG stroke at least 0.3 mm wide imports as a satin column, and a thinner or unset stroke stays a running stitch',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#file').setInputFiles('test/fixtures/strokes.svg');
 await expect(page.locator('.object-row')).toHaveCount(3);
 await expect(page.locator('.object-row').filter({hasText:'satin'})).toHaveCount(1);
 await expect(page.locator('.object-row').filter({hasText:'run'})).toHaveCount(2);
 expect(errors).toEqual([]);
});

test('a filled SVG square imports as a fill; a counter becomes a hole; two islands keep the outline and say why',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#file').setInputFiles('test/fixtures/filled.svg');
 await expect(page.locator('.object-row')).toHaveCount(1);await expect(page.locator('.object-row').filter({hasText:'fill'})).toHaveCount(1);
 await page.locator('#file').setInputFiles('test/fixtures/counter.svg');
 await expect(page.locator('#discardDialog')).toBeVisible();await page.locator('#discardDiscard').click(); // an unsaved import asks before the next one replaces it
 await expect(page.locator('.object-row')).toHaveCount(1);await expect(page.locator('.object-row').filter({hasText:'fill'})).toHaveCount(1);
 await page.locator('#file').setInputFiles('test/fixtures/nested.svg');
 await expect(page.locator('#discardDialog')).toBeVisible();await page.locator('#discardDiscard').click(); // an unsaved import asks before the next one replaces it
 await expect(page.locator('.object-row')).toHaveCount(2);await expect(page.locator('.object-row').filter({hasText:'fill'})).toHaveCount(2);
 await page.locator('#file').setInputFiles('test/fixtures/two-islands.svg');
 await expect(page.locator('#discardDialog')).toBeVisible();await page.locator('#discardDiscard').click(); // an unsaved import asks before the next one replaces it
 await expect(page.locator('#toast')).toContainText('several outer shapes');
 await expect(page.locator('#toast .toast-item')).toHaveCount(1);
 await expect(page.locator('.object-row').filter({hasText:'run'})).toHaveCount(2);
 expect(errors).toEqual([]);
});

test('Delete in the header has a gap from Duplicate and no danger colour at rest',async({page})=>{
 await page.goto('/');await newDesign(page);await page.locator('#file').setInputFiles('test/fixtures/filled.svg');await expect(page.locator('.object-row')).toHaveCount(1);
 const remove=page.locator('#remove'),duplicate=page.locator('#duplicate');
 const gap=(await remove.boundingBox()).x-((await duplicate.boundingBox()).x+(await duplicate.boundingBox()).width);
 expect(gap).toBeGreaterThanOrEqual(8);
 expect(await remove.evaluate(el=>getComputedStyle(el).color)).not.toBe('rgb(155, 44, 31)');
 await remove.hover();expect(await remove.evaluate(el=>getComputedStyle(el).color)).toBe('rgb(155, 44, 31)');
});

test('DXF export downloads the design outlines as a DXF file',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());
 const download=page.waitForEvent('download');await page.locator('#export').click();await pickFormat(page,'dxf');await page.locator('#download').click();
 const file=await download;expect(file.suggestedFilename()).toMatch(/\.dxf$/);await file.saveAs('/tmp/welcome-export.dxf');
 const text=(await import('node:fs')).readFileSync('/tmp/welcome-export.dxf','utf8');
 expect(text).toContain('LWPOLYLINE');expect(text.trimEnd().endsWith('EOF')).toBe(true);
 await expect(page.locator('#toast')).toContainText('DXF file downloaded');
 expect(errors).toEqual([]);
});

test('PES v6 export names the file PES in the toast, as the button does',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());
 await page.locator('#export').click();await pickFormat(page,'pes6');
 await expect(page.locator('#download')).toHaveText('Download PES file');
 const download=page.waitForEvent('download');await page.locator('#download').click();await download;
 await expect(page.locator('#toast')).toContainText('PES file downloaded');
 await expect(page.locator('#toast')).not.toContainText('PES6');
 expect(errors).toEqual([]);
});

test('satin pull fields show for satin paths only, and a typed value is kept',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#path').click();const m=await ctm(page);for(const [x,y] of [[-20,0],[20,0]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}await page.keyboard.press('Enter');
 await page.locator('#type').selectOption('satin');await expect(page.locator('#pullRightRow')).toBeVisible();await expect(page.locator('#pullLeftRow')).toBeVisible();
 await page.locator('#pullRight').fill('1.5');await page.locator('#pullRight').press('Tab');await expect(page.locator('#pullRight')).toHaveValue('1.5');
 await page.locator('#type').selectOption('run');await expect(page.locator('#pullRightRow')).toBeHidden();
 expect(errors).toEqual([]);
});

test('bead shape: dash by default, dot sews a small round bead at each point',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#path').click();const m=await ctm(page);for(const [x,y] of [[-20,0],[20,0]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}await page.keyboard.press('Enter');
 const count=async()=>Number(((await page.locator('#count').textContent()).match(/^([\d,]+) stitches/)||[,'0'])[1].replace(/,/g,''));
 await page.locator('#type').selectOption('bead');await expect(page.locator('#beadShapeRow')).toBeVisible();await expect(page.locator('#beadShape')).toHaveValue('dash');
 await expect.poll(count).toBeGreaterThan(0);const dash=await count();
 await page.locator('#beadShape').selectOption('dot');await expect.poll(count).toBeGreaterThan(dash*2);
 await page.locator('#type').selectOption('sequin');await expect(page.locator('#beadShapeRow')).toBeHidden();
 expect(errors).toEqual([]);
});

test('bling fixing rings: one ring halves the stitches of a stone, two is the default',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#path').click();const m=await ctm(page);for(const [x,y] of [[-20,0],[20,0]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}await page.keyboard.press('Enter');
 const count=async()=>Number(((await page.locator('#count').textContent()).match(/^([\d,]+) stitches/)||[,'0'])[1].replace(/,/g,''));
 await page.locator('#type').selectOption('bling');await expect(page.locator('#blingRingsRow')).toBeVisible();await expect(page.locator('#blingRings')).toHaveValue('2');
 await expect.poll(count).toBeGreaterThan(0);const two=await count();await page.locator('#blingRings').selectOption('1');await expect.poll(count).toBeLessThan(two);
 expect(errors).toEqual([]);
});

test('stone turn checkbox shows for turning stone shapes and is on by default',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#path').click();const m=await ctm(page);for(const [x,y] of [[-20,0],[20,0]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}await page.keyboard.press('Enter');
 await page.locator('#type').selectOption('bling');await page.locator('#blingShape').selectOption('hexagon');
 await expect(page.locator('#stoneTurnRow')).toBeVisible();await expect(page.locator('#stoneTurn')).toBeChecked();
 await page.locator('#stoneTurn').uncheck();await expect(page.locator('#stoneTurn')).not.toBeChecked();
 await page.locator('#blingShape').selectOption('round');await expect(page.locator('#stoneTurnRow')).toBeHidden();
 expect(errors).toEqual([]);
});

test('one file per name exports every machine format, each named by its format',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());
 await page.locator('.object-row').first().click();await page.locator('#secArray summary').click();
 const downloads=[];page.on('download',d=>downloads.push(d.suggestedFilename()));
 await openPerNameExport(page,'u01');await page.locator('#download').click();
 await expect.poll(()=>downloads.some(n=>/-1\.u01$/.test(n))).toBe(true);
 downloads.length=0;await openPerNameExport(page,'pes6');await page.locator('#download').click();
 await expect.poll(()=>downloads.some(n=>/-1\.pes$/.test(n))).toBe(true);
 expect(errors).toEqual([]);
});

test('name drop batch exports one file per name, and refuses a design with no lettering',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());
 await page.locator('.object-row').first().click();await page.locator('#secArray summary').click();
 await page.locator('#batchNames').fill('Ana\nBen\nCarla');await expect(page.locator('#batchInfo')).toContainText('Copies per hoop');
 const names=[];page.on('download',d=>names.push(d.suggestedFilename()));
 await openPerNameExport(page,'jef');await page.locator('#download').click();
 await expect.poll(()=>names.length).toBe(3);
 expect(names.map(n=>n.replace(/\.jef$/,''))).toEqual(['Ana','Ben','Carla']);
 await expect(page.locator('#toast, .toast, [role="status"]').filter({hasText:'files exported'}).first()).toBeVisible();
 await newDesign(page);await page.locator('#rect').click();
 await page.locator('#batchNames').fill('Ana');
 await openPerNameExport(page,'jef');await page.locator('#download').click();
 await expect(page.locator('#exportError')).toContainText('text object');
 expect(errors).toEqual([]);
});

test('batch plan in the Array section says how many copies fit one hoop',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#rect').click();await page.locator('#secArray summary').click();
 await expect(page.locator('#batchInfo')).toContainText('Copies per hoop');
 await page.locator('#arrCount').fill('61');await page.locator('#arrCount').press('Tab');
 await expect(page.locator('#arrCount')).toHaveValue('60');await expect(page.locator('#arrCount').locator('xpath=..')).toContainText('Max 60');
 await expect(page.locator('#batchInfo')).toContainText('Hoops');
 expect(errors).toEqual([]);
});

test('one file per name downloads one JEF file per copy',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#rect').click();await page.locator('#secArray summary').click();await page.locator('#arrCount').fill('3');await page.locator('#arrCount').press('Tab');
 const download=page.waitForEvent('download');await openPerNameExport(page,'jef');await page.locator('#download').click();
 const file=await download;expect(file.suggestedFilename()).toMatch(/-1\.jef$/);expect(errors).toEqual([]);
});

test('a SEW file imports from the machine picker as a stitch layer',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 const fixture=pinnedMachineFixture('sew');await page.goto('/');await newDesign(page);
 await page.locator('#machineFile').setInputFiles({name:'sample.sew',mimeType:'application/octet-stream',buffer:Buffer.from(fixture.bytes)});
 await expect(page.locator('#sourceInfo')).toContainText('SEW stitch layer');await expect(page.locator('.object-row')).toHaveCount(1);
 await expect(page.locator('#sourceInfo')).toContainText('commands');expect(errors).toEqual([]);
});

test('a PEC file imports from the machine picker as a stitch layer',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 const fixture=pinnedMachineFixture('pec');await page.goto('/');await newDesign(page);
 await page.locator('#machineFile').setInputFiles({name:'sample.pec',mimeType:'application/octet-stream',buffer:Buffer.from(fixture.bytes)});
 await expect(page.locator('#sourceInfo')).toContainText('PEC stitch layer');await expect(page.locator('.object-row')).toHaveCount(1);
 await expect(page.locator('#sourceInfo')).toContainText('commands');expect(errors).toEqual([]);
});

test('an EXP file imports from the machine picker as a stitch layer with placeholder colors',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 const fixture=pinnedMachineFixture('exp');await page.goto('/');await newDesign(page);
 await page.locator('#machineFile').setInputFiles({name:'sample.exp',mimeType:'application/octet-stream',buffer:Buffer.from(fixture.bytes)});
 await expect(page.locator('#sourceInfo')).toContainText('EXP stitch layer');await expect(page.locator('.object-row')).toHaveCount(1);
 await expect(page.locator('#sourceInfo')).toContainText('commands');expect(errors).toEqual([]);
});

test('a HUS file imports from the machine picker as a stitch layer with its own thread colors',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 const fixture=pinnedMachineFixture('hus');await page.goto('/');await newDesign(page);
 await page.locator('#machineFile').setInputFiles({name:'sample.hus',mimeType:'application/octet-stream',buffer:Buffer.from(fixture.bytes)});
 await expect(page.locator('#sourceInfo')).toContainText('HUS stitch layer');await expect(page.locator('.object-row')).toHaveCount(1);
 await expect(page.locator('#sourceInfo')).toContainText('source threads');expect(errors).toEqual([]);
});

test('an XXX file imports from the machine picker as a stitch layer',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 const fixture=pinnedMachineFixture('xxx');await page.goto('/');await newDesign(page);
 await page.locator('#machineFile').setInputFiles({name:'sample.xxx',mimeType:'application/octet-stream',buffer:Buffer.from(fixture.bytes)});
 await expect(page.locator('#sourceInfo')).toContainText('XXX stitch layer');await expect(page.locator('.object-row')).toHaveCount(1);
 await expect(page.locator('#sourceInfo')).toContainText('source threads');expect(errors).toEqual([]);
});

test('a DSB file imports from the machine picker as a stitch layer',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 const fixture=pinnedMachineFixture('dsb');await page.goto('/');await newDesign(page);
 await page.locator('#machineFile').setInputFiles({name:'sample.dsb',mimeType:'application/octet-stream',buffer:Buffer.from(fixture.bytes)});
 await expect(page.locator('#sourceInfo')).toContainText('DSB stitch layer');await expect(page.locator('.object-row')).toHaveCount(1);
 await expect(page.locator('#sourceInfo')).toContainText('source threads');expect(errors).toEqual([]);
});

test('a DSZ file imports from the machine picker as a stitch layer',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 const fixture=pinnedMachineFixture('dsz');await page.goto('/');await newDesign(page);
 await page.locator('#machineFile').setInputFiles({name:'sample.dsz',mimeType:'application/octet-stream',buffer:Buffer.from(fixture.bytes)});
 await expect(page.locator('#sourceInfo')).toContainText('DSZ stitch layer');await expect(page.locator('.object-row')).toHaveCount(1);
 await expect(page.locator('#sourceInfo')).toContainText('source threads');expect(errors).toEqual([]);
});

test('a TAP file imports from the machine picker as a stitch layer',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 const fixture=pinnedMachineFixture('tap');await page.goto('/');await newDesign(page);
 await page.locator('#machineFile').setInputFiles({name:'sample.tap',mimeType:'application/octet-stream',buffer:Buffer.from(fixture.bytes)});
 await expect(page.locator('#sourceInfo')).toContainText('TAP stitch layer');await expect(page.locator('.object-row')).toHaveCount(1);
 await expect(page.locator('#sourceInfo')).toContainText('source threads');expect(errors).toEqual([]);
});

test('a TBF file imports from the machine picker as a stitch layer',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 const fixture=pinnedMachineFixture('tbf');await page.goto('/');await newDesign(page);
 await page.locator('#machineFile').setInputFiles({name:'sample.tbf',mimeType:'application/octet-stream',buffer:Buffer.from(fixture.bytes)});
 await expect(page.locator('#sourceInfo')).toContainText('TBF stitch layer');await expect(page.locator('.object-row')).toHaveCount(1);
 await expect(page.locator('#sourceInfo')).toContainText('source threads');expect(errors).toEqual([]);
});

test('a PCS file imports from the machine picker as a stitch layer',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 const fixture=pinnedMachineFixture('pcs');await page.goto('/');await newDesign(page);
 await page.locator('#machineFile').setInputFiles({name:'sample.pcs',mimeType:'application/octet-stream',buffer:Buffer.from(fixture.bytes)});
 await expect(page.locator('#sourceInfo')).toContainText('PCS stitch layer');await expect(page.locator('.object-row')).toHaveCount(1);
 await expect(page.locator('#sourceInfo')).toContainText('source threads');expect(errors).toEqual([]);
});

test('an SHV file imports from the machine picker as a stitch layer',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 const fixture=pinnedMachineFixture('shv');await page.goto('/');await newDesign(page);
 await page.locator('#machineFile').setInputFiles({name:'sample.shv',mimeType:'application/octet-stream',buffer:Buffer.from(fixture.bytes)});
 await expect(page.locator('#sourceInfo')).toContainText('SHV stitch layer');await expect(page.locator('.object-row')).toHaveCount(1);
 await expect(page.locator('#sourceInfo')).toContainText('source threads');expect(errors).toEqual([]);
});

test('export with the worksheet box ticked can download the worksheet as SVG instead of text',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('/');await newDesign(page);await page.locator('#rect').click();
 await page.locator('#export').click();await pickFormat(page,'dst');
 await page.locator('#withWorksheet').check();await page.locator('#withWorksheetFormat').selectOption('svg');
 const downloads=[];page.on('download',d=>downloads.push(d));
 await page.locator('#download').click();
 await expect.poll(()=>downloads.length).toBe(2);
 const names=downloads.map(d=>d.suggestedFilename());expect(names.filter(n=>/\.dst$/.test(n))).toHaveLength(1);expect(names.filter(n=>/-worksheet\.svg$/.test(n))).toHaveLength(1);
 const fs=await import('node:fs/promises');const sheet=downloads.find(d=>/-worksheet\.svg$/.test(d.suggestedFilename()));
 const svg=await fs.readFile(await sheet.path(),'utf8');expect(svg.startsWith('<?xml')).toBeTruthy();expect(svg).toContain('Sewing worksheet');
 expect(errors).toEqual([]);
});

test('export with the worksheet box ticked downloads the machine file and its sewing worksheet, and the box is hidden for SVG',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('/');await newDesign(page);await page.locator('#rect').click();
 await page.locator('#export').click();await pickFormat(page,'dst');await expect(page.locator('#worksheetRow')).toBeVisible();
 await page.locator('#withWorksheet').check();
 const downloads=[];page.on('download',d=>downloads.push(d));
 await page.locator('#download').click();
 await expect.poll(()=>downloads.length).toBe(2);
 const names=downloads.map(d=>d.suggestedFilename());expect(names.filter(n=>/\.dst$/.test(n))).toHaveLength(1);expect(names.filter(n=>/-worksheet\.txt$/.test(n))).toHaveLength(1);
 const fs=await import('node:fs/promises');const sheet=downloads.find(d=>/-worksheet\.txt$/.test(d.suggestedFilename()));
 const text=await fs.readFile(await sheet.path(),'utf8');expect(text).toContain('Sewing worksheet');expect(text).toContain('Threads:');
 await expect(page.locator('#toast')).toContainText('sewing worksheet is downloaded');
 await page.locator('#export').click();await pickFormat(page,'svg');await expect(page.locator('#worksheetRow')).toBeHidden();
 expect(errors).toEqual([]);
});

test('an STX file imports from the machine picker as a stitch layer',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 const fixture=pinnedMachineFixture('stx');await page.goto('/');await newDesign(page);
 await page.locator('#machineFile').setInputFiles({name:'sample.stx',mimeType:'application/octet-stream',buffer:Buffer.from(fixture.bytes)});
 await expect(page.locator('#sourceInfo')).toContainText('STX stitch layer');await expect(page.locator('.object-row')).toHaveCount(1);
 await expect(page.locator('#sourceInfo')).toContainText('commands');expect(errors).toEqual([]);
});

test('a BRO file imports from the machine picker as a stitch layer',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 const fixture=pinnedMachineFixture('bro');await page.goto('/');await newDesign(page);
 await page.locator('#machineFile').setInputFiles({name:'sample.bro',mimeType:'application/octet-stream',buffer:Buffer.from(fixture.bytes)});
 await expect(page.locator('#sourceInfo')).toContainText('BRO stitch layer');await expect(page.locator('.object-row')).toHaveCount(1);
 await expect(page.locator('#sourceInfo')).toContainText('commands');expect(errors).toEqual([]);
});

test('an EMD file imports from the machine picker as a stitch layer',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 const fixture=pinnedMachineFixture('emd');await page.goto('/');await newDesign(page);
 await page.locator('#machineFile').setInputFiles({name:'sample.emd',mimeType:'application/octet-stream',buffer:Buffer.from(fixture.bytes)});
 await expect(page.locator('#sourceInfo')).toContainText('EMD stitch layer');await expect(page.locator('.object-row')).toHaveCount(1);
 await expect(page.locator('#sourceInfo')).toContainText('commands');expect(errors).toEqual([]);
});

test('a KSM file imports from the machine picker as a stitch layer',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 const fixture=pinnedMachineFixture('ksm');await page.goto('/');await newDesign(page);
 await page.locator('#machineFile').setInputFiles({name:'sample.ksm',mimeType:'application/octet-stream',buffer:Buffer.from(fixture.bytes)});
 await expect(page.locator('#sourceInfo')).toContainText('KSM stitch layer');await expect(page.locator('.object-row')).toHaveCount(1);
 await expect(page.locator('#sourceInfo')).toContainText('commands');expect(errors).toEqual([]);
});

test('a 10O file imports from the machine picker as a stitch layer',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 const fixture=pinnedMachineFixture('10o');await page.goto('/');await newDesign(page);
 await page.locator('#machineFile').setInputFiles({name:'sample.10o',mimeType:'application/octet-stream',buffer:Buffer.from(fixture.bytes)});
 await expect(page.locator('#sourceInfo')).toContainText('10O stitch layer');await expect(page.locator('.object-row')).toHaveCount(1);
 await expect(page.locator('#sourceInfo')).toContainText('commands');expect(errors).toEqual([]);
});

test('redwork by color: three selected paths become redwork runs and the stitch count grows',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('/');await newDesign(page);const m=await ctm(page);
 for(const [thread,y] of [['#d9897e',-20],['#527461',0],['#d9897e',20]]){
  await page.keyboard.press('Escape');await page.locator('#path').click();
  for(const x of [-30,30]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}await page.keyboard.press('Enter');
  await page.evaluate(v=>{const el=document.querySelector('#thread');el.value=v;el.dispatchEvent(new Event('change',{bubbles:true}));},thread);
 }
 await expect(page.locator('.object-row')).toHaveCount(3);
 const count=async()=>Number(((await page.locator('#count').textContent()).match(/^([\d,]+) stitches/)||[,'0'])[1].replace(/,/g,''));
 await expect.poll(count).toBeGreaterThan(0);const before=await count();
 await page.keyboard.press('Control+a');await page.locator('#secPath summary').click();await page.locator('#redworkGroup').click();
 await expect.poll(count).toBeGreaterThan(before);
 expect(errors).toEqual([]);
});

test('copy worksheet puts the text worksheet on the clipboard after compiling',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('/');await newDesign(page);await page.locator('#rect').click();
 await page.context().grantPermissions(['clipboard-read','clipboard-write'],{origin:new URL(page.url()).origin});
 await page.keyboard.press('Escape');await page.locator('#secPlan summary').click();await page.locator('#worksheetCopy').click();
 await expect(page.locator('#toast')).toContainText('copied to the clipboard');
 const text=await page.evaluate(()=>navigator.clipboard.readText());expect(text).toContain('Sewing worksheet');expect(text).toContain('Threads:');
 expect(errors).toEqual([]);
});

test('my threads: a stock list saved in this browser gives each color block its closest thread in the thread plan',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.addInitScript(()=>localStorage.setItem('welcome.threadStock','#ff0000\n#00ff00\nnot-a-colour'));
 await page.goto('/');await newDesign(page);await page.locator('#rect').click();
 await page.keyboard.press('Escape');await page.locator('#secPlan summary').click();
 await expect(page.locator('#threadStock')).toHaveCount(0);
 await expect(page.locator('#planList .plan-row').first()).toContainText('Closest of your threads');
 await expect(page.locator('#planList .stock-match .sw').first()).toHaveCSS('background-color',/rgb\((255, 0, 0|0, 255, 0)\)/);
 expect(errors).toEqual([]);
});

test('knife: two clicks across a selected rectangle cut it into two objects',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('/');await newDesign(page);await page.locator('#rect').click();await page.locator('.object-row').first().click();
 await page.locator('#secPath summary').click();await page.locator('#knife').click();
 const m=await ctm(page);const a=toScreen(m,-20,0),b=toScreen(m,20,0);
 await page.mouse.click(a.x,a.y);await expect(page.locator('#overlay .measure-point')).toHaveCount(1);
 await page.mouse.click(b.x,b.y);await expect(page.locator('#overlay .measure-point')).toHaveCount(2);
 await page.keyboard.press('Enter');
 await expect(page.locator('.object-row')).toHaveCount(2);
 expect(errors).toEqual([]);
});

test('stem width: the field appears for a stem run, takes 2 mm and keeps it when the object is reselected',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('/');await newDesign(page);await page.locator('#path').click();
 const m=await ctm(page);for(const [x,y] of [[-20,0],[20,0]]){const q=toScreen(m,x,y);await page.mouse.click(q.x,q.y);}await page.keyboard.press('Enter');
 await page.locator('#type').selectOption('run');await page.locator('#runStyle').selectOption('stem');
 await expect(page.locator('#stemWidthRow')).toBeVisible();
 await page.locator('#stemWidth').fill('2');await page.locator('#stemWidth').press('Enter');
 await page.locator('.object-row').first().click();
 await expect(page.locator('#stemWidth')).toHaveValue('2.0');
 expect(errors).toEqual([]);
});

test('laydown rows: the field appears for a laydown underlay, takes 6 mm and keeps it when the object is reselected',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('/');await newDesign(page);await page.locator('#rect').click();
 await page.locator('#underlayType').selectOption('laydown');
 await expect(page.locator('#laydownSpacingRow')).toBeVisible();
 await page.locator('#laydownSpacing').fill('6');await page.locator('#laydownSpacing').press('Enter');
 await page.locator('.object-row').first().click();
 await expect(page.locator('#laydownSpacing')).toHaveValue('6.0');
 expect(errors).toEqual([]);
});

test('raised underlay turn: the field appears on a raised fill, takes 0 and keeps it when the object is reselected',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('/');await newDesign(page);await page.locator('#rect').click();
 await page.locator('#fillRaised').click();
 await expect(page.locator('#raisedAngleRow')).toBeVisible();
 await page.locator('#raisedAngle').fill('0');await page.locator('#raisedAngle').press('Enter');
 await page.locator('.object-row').first().click();
 await expect(page.locator('#raisedAngle')).toHaveValue('0');
 expect(errors).toEqual([]);
});

test('trim jumps from: the length field takes 10 mm and keeps it after reloading the panel',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('/');await newDesign(page);
 await page.locator('#trims').evaluate(el=>{el.closest('details').open=true;});
 await page.locator('#trims').check();
 await page.locator('#trimMm').fill('10');await page.locator('#trimMm').press('Enter');
 await expect(page.locator('#trimMm')).toHaveValue('10.0');
 await page.locator('#rect').click();await page.locator('.object-row').first().click();
 // Trim is a document setting: it shows with nothing selected, so the object is deselected first.
 await page.keyboard.press('Escape');
 await expect(page.locator('#trimMm')).toHaveValue('10.0');
 expect(errors).toEqual([]);
});

test('sewing time per thread: the Thread plan row shows each color block as m:ss',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('/');await newDesign(page);await page.locator('#rect').click();
 await page.keyboard.press('Escape');await page.locator('#secPlan summary').click();
 await expect(page.locator('.plan-row .plan-caption').first()).toContainText(/\d+:\d{2}$/);
 expect(errors).toEqual([]);
});

test('oval stones have a turn setting, and an upright oval keeps it when the object is reselected',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('/');await newDesign(page);await page.locator('#path').click();
 const m=await ctm(page);for(const [x,y] of [[0,-20],[0,20]]){const q=toScreen(m,x,y);await page.mouse.click(q.x,q.y);}await page.keyboard.press('Enter');
 await page.locator('#type').selectOption('bling');await page.locator('#blingShape').selectOption('oval');
 await expect(page.locator('#stoneTurnRow')).toBeVisible();
 await expect(page.locator('#stoneTurn')).toBeChecked();
 await page.locator('#stoneTurn').uncheck();
 await page.locator('.object-row').first().click();
 await expect(page.locator('#stoneTurn')).not.toBeChecked();
 expect(errors).toEqual([]);
});

test('COL thread list export downloads a .col text file with the color count first',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('/');await newDesign(page);await page.locator('#rect').click();
 const download=page.waitForEvent('download');await page.locator('#export').click();await pickFormat(page,'col');await page.locator('#download').click();
 const file=await download;expect(file.suggestedFilename()).toMatch(/\.col$/);
 const path='/tmp/welcome-thread-list.col';await file.saveAs(path);const text=readFileSync(path,'utf8');
 expect(text.startsWith('1\r\n0,')).toBeTruthy();
 expect(errors).toEqual([]);
});

test('EDR thread list export downloads a binary .edr file with four bytes per color',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('/');await newDesign(page);await page.locator('#rect').click();
 const download=page.waitForEvent('download');await page.locator('#export').click();await pickFormat(page,'edr');await page.locator('#download').click();
 const file=await download;expect(file.suggestedFilename()).toMatch(/\.edr$/);
 const path='/tmp/welcome-thread-list.edr';await file.saveAs(path);const bytes=readFileSync(path);
 expect(bytes.length%4).toBe(0);expect(bytes.length).toBeGreaterThan(0);
 expect(errors).toEqual([]);
});

test('accordion profiles: the curve select offers ease in and ease out, and keeps the chosen one when the object is reselected',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('/');await newDesign(page);await page.locator('#rect').click();
 await page.locator('#accordionStart').fill('0.5');await page.locator('#accordionStart').press('Enter');
 await page.locator('#accordionEnd').fill('1.2');await page.locator('#accordionEnd').press('Enter');
 await expect(page.locator('#accordionEase option')).toHaveCount(4);
 await page.locator('#accordionEase').selectOption('easeOut');
 await page.locator('.object-row').first().click();
 await expect(page.locator('#accordionEase')).toHaveValue('easeOut');
 expect(errors).toEqual([]);
});

test('accordion curve: with accordion spacing set, the curve select appears, takes ease and keeps it when the object is reselected',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('/');await newDesign(page);await page.locator('#rect').click();
 await page.locator('#accordionStart').fill('0.5');await page.locator('#accordionStart').press('Enter');
 await page.locator('#accordionEnd').fill('1.2');await page.locator('#accordionEnd').press('Enter');
 await expect(page.locator('#accordionEaseRow')).toBeVisible();
 await page.locator('#accordionEase').selectOption('ease');
 await page.locator('.object-row').first().click();
 await expect(page.locator('#accordionEase')).toHaveValue('ease');
 expect(errors).toEqual([]);
});

test('knife along a polyline: four clicks and Enter cut the shape along the bent line',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('/');await newDesign(page);await page.locator('#rect').click();
 await page.locator('#posX').fill('-20');await page.locator('#posX').press('Enter');await page.locator('#posY').fill('-15');await page.locator('#posY').press('Enter');
 await page.locator('#sizeW').fill('40');await page.locator('#sizeW').press('Enter');await page.locator('#sizeH').fill('30');await page.locator('#sizeH').press('Enter');
 await page.evaluate(()=>document.activeElement?.blur());
 await page.locator('#secPath summary').click();await page.locator('#knife').click();
 const m=await ctm(page);
 for(const [x,y] of [[-30,0],[10,0],[10,5],[30,5]]){const p=toScreen(m,x,y);await page.mouse.click(p.x,p.y);}
 await expect(page.locator('#overlay .measure-point')).toHaveCount(4);
 await page.keyboard.press('Enter');
 await expect(page.locator('.object-row')).toHaveCount(2);
 expect(errors).toEqual([]);
});

test('corner radii: a rectangle takes four corner radii in its panel, and a changed corner rounds only that corner',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('/');await newDesign(page);await page.locator('#rect').click();await page.locator('.object-row').first().click();
 await page.locator('#radiusTR').fill('5');await page.locator('#radiusTR').press('Enter');
 await expect(page.locator('#radiusTR')).toHaveValue('5.0');await expect(page.locator('#radiusTL')).toHaveValue('0.0');await expect(page.locator('#radiusBL')).toHaveValue('0.0');
 await expect(page.locator('.object-row')).toHaveCount(1);
 expect(errors).toEqual([]);
});

test('appliqué from selection skips an open path and says how many it left alone',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('/');await newDesign(page);await page.locator('#rect').click();await page.locator('#rect').click();
 await page.locator('#path').click();const m=await ctm(page);for(const [x,y] of [[-20,0],[20,0]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}await page.keyboard.press('Enter');
 await expect(page.locator('.object-row')).toHaveCount(3);
 await page.locator('.object-row').first().click();await page.evaluate(()=>document.activeElement?.blur());await page.keyboard.press('Control+a');await page.locator('#secPath summary').click();await page.locator('#appliqueGroup').click();
 await expect(page.locator('#toast')).toContainText('1 open objects left as they are');
 await expect(page.locator('.object-row')).toHaveCount(3);
 expect(errors).toEqual([]);
});

test('U01 (Barudan) export downloads a .u01 file with the 256-byte header and the F8 00 00 end',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);await page.locator('#rect').click();
 const download=page.waitForEvent('download');await page.locator('#export').click();await pickFormat(page,'u01');await page.locator('#download').click();
 const file=await download;expect(file.suggestedFilename()).toMatch(/\.u01$/);
 const path='/tmp/welcome-u01.u01';await file.saveAs(path);const bytes=readFileSync(path);
 expect(bytes.subarray(0,128).every(b=>b===0x30)).toBeTruthy();expect([...bytes.subarray(-3)]).toEqual([0xF8,0,0]);
 expect(errors).toEqual([]);
});

test('replace thread: a Thread plan row picks a color, and every object in that thread changes',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('/');await newDesign(page);await page.locator('#rect').click();await page.locator('#rect').click();
 await page.keyboard.press('Escape');await page.locator('#secPlan summary').click();await expect(page.locator('.plan-row')).toHaveCount(1);
 await page.locator('.plan-thread-btn').first().click();await page.locator('#threadPop .thread-grid').first().locator('button').nth(2).click();
 await expect(page.locator('#toast')).toContainText('Replaced Forest in 2 objects.');
 await expect(page.locator('.plan-row')).toHaveCount(1);
 expect(errors).toEqual([]);
});

test('rotate hoop swaps the hoop width and height in the panel',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('/');await newDesign(page);
 await page.locator('#hoopW').fill('100');await page.locator('#hoopW').press('Enter');
 await page.locator('#hoopH').fill('160');await page.locator('#hoopH').press('Enter');
 await page.locator('#hoopRotate').click();
 await expect(page.locator('#hoopW')).toHaveValue('160.0');await expect(page.locator('#hoopH')).toHaveValue('100.0');
 expect(errors).toEqual([]);
});

test('TBF (Tajima) export downloads a .tbf file with the ASCII version and the 1A terminal',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);await page.locator('#rect').click();
 const download=page.waitForEvent('download');await page.locator('#export').click();await pickFormat(page,'tbf');await page.locator('#download').click();
 const file=await download;expect(file.suggestedFilename()).toMatch(/\.tbf$/);
 const path='/tmp/welcome-tbf.tbf';await file.saveAs(path);const bytes=readFileSync(path);
 expect(bytes.subarray(0,4).toString('latin1')).toBe('3.00');expect(bytes[bytes.length-1]).toBe(0x1A);
 expect(errors).toEqual([]);
});

test('XXX (Singer) export downloads a .xxx file whose stored end offset points at the end marker',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);await page.locator('#rect').click();
 const download=page.waitForEvent('download');await page.locator('#export').click();await pickFormat(page,'xxx');await page.locator('#download').click();
 const file=await download;expect(file.suggestedFilename()).toMatch(/\.xxx$/);
 const path='/tmp/welcome-xxx.xxx';await file.saveAs(path);const bytes=readFileSync(path);
 const endAt=bytes.readInt32LE(0xFC);expect(endAt).toBeGreaterThan(0x100);expect([...bytes.subarray(endAt,endAt+4)]).toEqual([0x7F,0x7F,0x02,0x14]);
 expect(errors).toEqual([]);
});

test('appliqué templates: with no appliqué the export says so; after an appliqué it downloads a 1:1 SVG with the piece',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('/');await newDesign(page);await page.locator('#rect').click();
 await page.locator('#export').click();await pickFormat(page,'applique-print');await page.locator('#download').click();
 await expect(page.locator('#exportError')).toContainText('No appliqué pieces to print');
 await page.keyboard.press('Escape');await page.locator('#rect').click();await page.locator('.object-row').first().click();await page.evaluate(()=>document.activeElement?.blur());await page.keyboard.press('Control+a');await page.locator('#secPath summary').click();await page.locator('#appliqueGroup').click();
 await expect(page.locator('.object-row')).toHaveCount(2);
 const download=page.waitForEvent('download');await page.locator('#export').click();await pickFormat(page,'applique-print');await page.locator('#download').click();
 const file=await download;expect(file.suggestedFilename()).toMatch(/-applique-templates\.svg$/);
 const path='/tmp/welcome-applique-templates.svg';await file.saveAs(path);
 const svg=readFileSync(path,'utf8');expect(svg).toContain('mm</text>');expect((svg.match(/stroke-linejoin="round"/g)||[]).length).toBe(1);
 expect(errors).toEqual([]);
});

test('appliqué from selection: two selected rectangles make the upper one an appliqué',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('/');await newDesign(page);await page.locator('#rect').click();await page.locator('#rect').click();
 await page.locator('.object-row').first().click();await page.locator('#posX').fill('6');await page.locator('#posX').press('Enter');
 await page.evaluate(()=>document.activeElement?.blur());await page.keyboard.press('Control+a');await page.locator('#secPath summary').click();await page.locator('#appliqueGroup').click();
 await expect(page.locator('.object-row')).toHaveCount(2);
 const saved=page.waitForEvent('download');await page.locator('#save').click();const file=await saved;
 const fs=await import('node:fs/promises');const project=JSON.parse(await fs.readFile(await file.path(),'utf8'));
 const flags=project.objects.map(o=>[o.stitch,o.applique===true]);
 expect(flags.filter(([,a])=>a)).toHaveLength(1,'one shape is an appliqué');expect(flags.every(([st])=>st==='fill')).toBe(true);
 expect(project.objects[0].applique).toBeUndefined();
 expect(errors).toEqual([]);
});

test('stem stitch run style is in the run list and can be set on a drawn path',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('/');await newDesign(page);const m=await ctm(page);
 await page.locator('#path').click();for(const [x,y] of [[-30,0],[30,0]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}await page.keyboard.press('Enter');
 await page.evaluate(()=>{const el=document.querySelector('#runStyle');el.value='stem';el.dispatchEvent(new Event('change',{bubbles:true}));});
 await expect(page.locator('#runStyle')).toHaveValue('stem');await expect(page.locator('#runStyle option[value=stem]')).toHaveCount(1);
 expect(errors).toEqual([]);
});

test('batch export can write VP3 and DST files instead of JEF',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#rect').click();await page.locator('#secArray summary').click();await page.locator('#arrCount').fill('3');await page.locator('#arrCount').press('Tab');
 await openPerNameExport(page,'vp3');
 const vp3=page.waitForEvent('download');await page.locator('#download').click();
 expect((await vp3).suggestedFilename()).toMatch(/-1\.vp3$/);
 await openPerNameExport(page,'dst');
 const dst=page.waitForEvent('download');await page.locator('#download').click();
 expect((await dst).suggestedFilename()).toMatch(/-1\.dst$/);expect(errors).toEqual([]);
});

test('batch export can write SEW files',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#rect').click();await page.locator('#secArray summary').click();await page.locator('#arrCount').fill('3');await page.locator('#arrCount').press('Tab');
 await openPerNameExport(page,'sew');
 const sew=page.waitForEvent('download');await page.locator('#download').click();
 expect((await sew).suggestedFilename()).toMatch(/-1\.sew$/);expect(errors).toEqual([]);
});

test('an imported JEF file exports one JEF per copy, one file per name',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 const fixture=pinnedMachineFixture('jef');await page.goto('/');await newDesign(page);
 await page.locator('#machineFile').setInputFiles({name:'sample.jef',mimeType:'application/octet-stream',buffer:Buffer.from(fixture.bytes)});
 await expect(page.locator('#sourceInfo')).toContainText('JEF stitch layer');
 await page.locator('#secArray summary').click();await page.locator('#arrCount').fill('3');await page.locator('#arrCount').press('Tab');
 const names=[];page.on('download',d=>names.push(d.suggestedFilename()));
 await openPerNameExport(page,'jef');await page.locator('#download').click();
 await expect.poll(()=>names.length).toBe(3);
 expect(names.map(n=>n.match(/-(\d)\.jef$/)?.[1])).toEqual(['1','2','3']);expect(errors).toEqual([]);
});

test('EXP is an export format and downloads as an .exp file',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#rect').click();await page.locator('#export').click();await pickFormat(page,'exp');
 const download=page.waitForEvent('download');await page.locator('#download').click();
 expect((await download).suggestedFilename()).toMatch(/\.exp$/);expect(errors).toEqual([]);
});

test('PEC is an export format and downloads as a .pec file',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#rect').click();await page.locator('#export').click();await pickFormat(page,'pec');
 const download=page.waitForEvent('download');await page.locator('#download').click();
 expect((await download).suggestedFilename()).toMatch(/\.pec$/);expect(errors).toEqual([]);
});

test('PES is an export format and downloads as a .pes file',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#rect').click();await page.locator('#export').click();await pickFormat(page,'pes');
 const download=page.waitForEvent('download');await page.locator('#download').click();
 expect((await download).suggestedFilename()).toMatch(/\.pes$/);expect(errors).toEqual([]);
});

test('paired motif loops can taper with the end width in the panel',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#path').click();const m=await ctm(page);for(const [x,y] of [[-20,0],[20,0]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}await page.keyboard.press('Enter');
 await page.locator('#type').selectOption('motif');await page.locator('#motifPair').check();
 await expect(page.locator('#satinEndRow')).toBeVisible();await page.locator('#satinWidthEnd').fill('8');await page.locator('#satinWidthEnd').press('Tab');
 await expect(page.locator('#satinWidthEnd')).toHaveValue('8.0');expect(errors).toEqual([]);
});

test('PES v6 is an export format and downloads as a .pes file',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#rect').click();await page.locator('#export').click();await pickFormat(page,'pes6');
 const download=page.waitForEvent('download');await page.locator('#download').click();
 expect((await download).suggestedFilename()).toMatch(/\.pes$/);expect(errors).toEqual([]);
});

test('SEW is an export format and downloads as a .sew file',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#rect').click();await page.locator('#export').click();await pickFormat(page,'sew');
 const download=page.waitForEvent('download');await page.locator('#download').click();
 expect((await download).suggestedFilename()).toMatch(/\.sew$/);expect(errors).toEqual([]);
});

test('motif loops on a path can shrink along the path in the panel',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#path').click();const m=await ctm(page);for(const [x,y] of [[-30,-10],[0,10],[30,-10]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}await page.keyboard.press('Enter');
 await page.locator('#type').selectOption('motif');await expect(page.locator('#motifWarpRow')).toBeVisible();
 await expect(page.locator('#motifWarp option[value="x"]')).toHaveAttribute('disabled');await expect(page.locator('#motifWarp option[value="along"]')).not.toHaveAttribute('disabled');
 await page.locator('#motifWarp').selectOption('along');await expect(page.locator('#motifWarp')).toHaveValue('along');
 await page.locator('#motifWarp').selectOption('none');await expect(page.locator('#motifWarp')).toHaveValue('none');expect(errors).toEqual([]);
});

test('motif loop shape can be set to leaf in the panel',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#path').click();const m=await ctm(page);for(const [x,y] of [[-20,0],[20,0]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}await page.keyboard.press('Enter');
 await page.locator('#type').selectOption('motif');await expect(page.locator('#motifShapeRow')).toBeVisible();
 await page.locator('#motifShape').selectOption('leaf');await expect(page.locator('#motifShape')).toHaveValue('leaf');expect(errors).toEqual([]);
});

test('edge closing can be turned on for a clipped run in the panel',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#path').click();const m=await ctm(page);for(const [x,y] of [[-30,0],[30,0]]){const s=toScreen(m,x,y);await page.mouse.click(s.x,s.y);}await page.keyboard.press('Enter');
 await page.locator('#type').selectOption('run');
 await page.locator('#ellipse').click();await page.keyboard.press('Control+a');await expect(page.locator('#clipBtn')).toBeEnabled();await page.locator('#clipBtn').click();
 await page.locator('.object-row').first().click();await expect(page.locator('#edgeCloseRow')).toBeVisible();
 await page.locator('#edgeClose').check();await expect(page.locator('#edgeClose')).toBeChecked();expect(errors).toEqual([]);
});

test('the stitch worker compiles the benchmark fixture to the same stitch count as the engine',async({page})=>{
 const {initialDocument,applyOperations}=await import('../src/engine.js');
 const doc=initialDocument();doc.objects=[];doc.hoop=400;const cols=10,step=16,ops=[];
 for(let i=0;i<100;i++){const c=i%cols,r=Math.floor(i/cols);ops.push({op:'add_shape',id:`s${i}`,kind:'rect',x:-(cols*step)/2+c*step,y:-(cols*step)/2+r*step,width:12,height:12,thread:'#527461',stitch:'fill'});}
 applyOperations(doc,ops);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));const workerRequest=page.waitForRequest(/\/assets\/worker-[^/]*\.js$/);await page.goto('/');
 const workerUrl=(await workerRequest).url();
 const result=await page.evaluate(async({doc,workerUrl})=>{
  const worker=new Worker(workerUrl,{type:'module'});
  const reply=await new Promise((resolve,reject)=>{worker.onmessage=e=>e.data.ok?resolve(e.data):reject(Error(e.data.error));worker.onerror=reject;worker.postMessage({id:1,generation:1,type:'compile',document:doc});});
  worker.terminate();return {stitches:reply.plan.count};
 },{doc,workerUrl});
 expect(result.stitches).toBe(26463);expect(errors).toEqual([]);
});

test('the measure tool shows its hint, and only the chosen tool button is active',async({page})=>{
 await page.goto('/');await page.locator('#measure').click();
 await expect(page.locator('#toast')).toContainText('Esc leaves the tool.');
 await expect(page.locator('#measure')).toHaveClass(/active-tool/);
 await expect(page.locator('#select')).not.toHaveClass(/active-tool/);
});

test('snap to other objects is on by default, toggles from the toolbar and is remembered',async({page})=>{
 await page.goto('/');
 await expect(page.locator('#snapObj')).toHaveClass(/active-tool/);
 await page.locator('#snapObj').click();
 await expect(page.locator('#snapObj')).not.toHaveClass(/active-tool/);
 await expect(page.locator('#toast')).toContainText('Snapping to other objects off.');
 expect(await page.evaluate(()=>localStorage.getItem('welcome.snapObj'))).toBe('0');
});

test('stitch type is a grid of seven tiles, and the row spacing slider sets the same value as its field, one undo step',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await expect(page.locator('#count')).toContainText('Ready to sew');
 await newDesign(page);await page.locator('#rect').click();
 await expect(page.locator('#typeChoice')).toContainText('Fill');
 await page.locator('#typeChoice').click();await expect(page.locator('.form-choice-pop .tile')).toHaveCount(7);await expect(page.locator('.form-choice-pop [data-value=fill]')).toHaveAttribute('aria-checked','true');
 await page.locator('#selected').click();await expect(page.locator('.form-choice-pop')).toHaveCount(0);
 await expect(page.locator('#spacing')).toHaveValue('0.4');
 await expect(page.locator('#spacingSlider')).toHaveCount(0);
 await page.locator('#spacing').fill('0.45');await page.locator('#spacing').press('Tab');
 await expect(page.locator('#spacing')).toHaveValue('0.45');
 await page.locator('#undo').click();await expect(page.locator('#spacing')).toHaveValue('0.4');
 expect(errors).toEqual([]);
});

test('sewing order: the heading counts objects and threads, and each row shows its stitch icon',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await expect(page.locator('#count')).toContainText('Ready to sew');
 await newDesign(page);await page.locator('#rect').click();await page.locator('#ellipse').click();
 await expect(page.locator('.layers-head')).toContainText('2 objects');
 await expect(page.locator('.layers-head')).toContainText('1 color used');
 const rows=page.locator('.object-row');await expect(rows).toHaveCount(2);
 for(const row of await rows.all()) await expect(row.locator('.row-icon use')).toHaveAttribute('href','#i-fill');
 await rows.first().click();await page.locator('#thread').selectOption('#d9897e');
 await expect(page.locator('.layers-head')).toContainText('2 colors used');
 expect(errors).toEqual([]);
});

test('simulation bar: the time, stitch count, thread track and summary follow the playback position',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await expect(page.locator('#count')).toContainText('Ready to sew');
 await newDesign(page);await page.locator('#rect').click();await page.locator('#ellipse').click();
 await page.locator('.object-row').first().click();await page.locator('#thread').selectOption('#d9897e');
 await page.locator('button[data-view="stitches"]').click();
 await expect(page.locator('#playbackSummary')).toContainText('1 color change');
 await expect(page.locator('#playbackSummary')).toContainText('m thread');
 await expect(page.locator('.playback-spans span')).toHaveCount(2);
 const total=await page.locator('#playbackTime').textContent();
 expect(total).toMatch(/^\d+:\d\d \/ \d+:\d\d$/);
 await page.locator('#seek').evaluate(el=>{el.value='0';el.dispatchEvent(new Event('input',{bubbles:true}));});
 await expect(page.locator('#playbackTime')).toHaveText(/^0:00 \/ /);
 await expect(page.locator('#playbackStitches')).toContainText('Stitch 0 of');
 await page.locator('#seek').evaluate(el=>{el.value=el.max;el.dispatchEvent(new Event('input',{bubbles:true}));});
 await expect(page.locator('#playbackTime')).toHaveText(total);
 expect(errors).toEqual([]);
});

test('header export: one Export button opens the dialog, which is the only format control, and the agent button opens the agent dialog',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await expect(page.locator('#count')).toContainText('Ready to sew');
 await expect(page.locator('header.top select')).toHaveCount(0);
 await page.locator('#export').click();await expect(page.locator('#exportDialog')).toBeVisible();
 await expect(page.locator('#format')).toHaveValue('dst');
 await pickFormat(page,'dst');await expect(page.locator('#exportDialog h2')).toHaveText('Export');
 await expect(page.locator('#export')).toHaveText('Export');
 await page.keyboard.press('Escape');await expect(page.locator('#exportDialog')).toBeHidden();
 await expect(page.locator('#agentPill')).toHaveCount(0);
 await page.locator('#settingsBtn').click();await expect(page.locator('#settingsDialog')).toBeVisible();
 await expect(page.locator('#copyEndpoint')).toBeHidden();
 expect(errors).toEqual([]);
});

test('blend color rows: each color label and its thread button stay in their own cell, with no overlap',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await expect(page.locator('#count')).toContainText('Ready to sew');
 await newDesign(page);await page.locator('#rect').click();await page.locator('.object-row').first().click();
 await openFold(page,'blendRow');
 await page.locator('#blendThread').selectOption('#d9897e');
 await expect(page.locator('#blendPaletteRow')).toBeVisible();
 const boxes=await page.locator('#blendPaletteRow > .form-row').evaluateAll(rows=>rows.map(r=>{const lb=r.querySelector('.form-label').getBoundingClientRect(),cb=r.querySelector('.form-control').getBoundingClientRect();return {l:lb.left,r:lb.right,t:lb.top,b:lb.bottom,bl:cb.left,br:cb.right,bt:cb.top,bb:cb.bottom};}));
 expect(boxes.length).toBe(4);
 for(const c of boxes) {
  expect(c.bl).toBeGreaterThanOrEqual(c.r-0.5);expect(c.br).toBeGreaterThan(c.bl);
 }
 for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){
  const a=boxes[i],b=boxes[j];
  const overlap=a.l<b.r&&b.l<a.r&&a.t<b.b&&b.t<a.b;
  expect(overlap,`color cells ${i+1} and ${j+1} overlap`).toBe(false);
 }
 expect(errors).toEqual([]);
});

test('canvas views: 2D, Stitches and 3D sit on the canvas, and the 3D pull panel sits below them',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await expect(page.locator('#count')).toContainText('Ready to sew');
 const webgl=await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2')));test.skip(!webgl,'WebGL2 is not available in this browser');
 await expect(page.locator('.canvas-views button')).toHaveText(['2D','Stitches','3D']);
 await expect(page.locator('.canvas-views button[data-view="design"]')).toHaveAttribute('aria-pressed','true');
 await page.locator('.canvas-views button[data-view="preview"]').click();await expect(page.locator('#preview3d')).toBeVisible();
 await expect(page.locator('#showPull')).toBeVisible();
 const views=await page.locator('.canvas-views').boundingBox(),pull=await page.locator('#showPull').boundingBox();
 expect(pull.y).toBeGreaterThanOrEqual(views.y+views.height);
 expect(errors).toEqual([]);
});

test('contextual toolbar: only the actions that apply to the selection show; align needs one object, distribute three',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await expect(page.locator('#count')).toContainText('Ready to sew');
 await newDesign(page);
 const align=page.locator('[data-align="left"]'),distribute=page.locator('[data-distribute="horizontal"]'),flip=page.locator('#flipH'),union=page.locator('#union'),group=page.locator('#group'),rows=page.locator('.object-row');
 await expect(page.locator('#snap')).toBeVisible();
 await expect(align).toBeHidden();await expect(flip).toBeHidden();await expect(union).toBeHidden();await expect(group).toBeHidden();
 await page.locator('#rect').click();await page.locator('#rect').click();await page.locator('#rect').click();await expect(rows).toHaveCount(3);
 await rows.nth(0).click();await expect(align).toBeVisible();await expect(distribute).toBeHidden();await expect(flip).toBeVisible();await expect(union).toBeHidden();await expect(group).toBeHidden();
 await rows.nth(1).click({modifiers:['Shift']});await expect(align).toBeVisible();await expect(distribute).toBeHidden();await expect(union).toBeVisible();await expect(group).toBeVisible();
 await rows.nth(2).click({modifiers:['Shift']});await expect(distribute).toBeVisible();
 expect(errors).toEqual([]);
});

test('the interface uses the bundled Inter font, and the page loads no font from another site',async({page})=>{
 const errors=[],requests=[],fontStatuses=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>requests.push(r.url()));
 page.on('response',r=>{if(/\.woff2(\?|$)/.test(r.url()))fontStatuses.push(r.status());});
 await page.goto('/');await expect(page.locator('#count')).toContainText('Ready to sew');
 const origin=new URL(page.url()).origin;
 const loaded=await page.evaluate(async()=>{await document.fonts.load('600 13px Inter');return [...document.fonts].some(f=>f.family.replace(/"/g,'')==='Inter'&&f.status==='loaded');});
 expect(loaded).toBe(true);
 expect(fontStatuses).toContain(200);
 expect(requests.filter(u=>!u.startsWith(origin)&&!u.startsWith('data:')&&!u.startsWith('blob:'))).toEqual([]);
 expect(errors).toEqual([]);
});

test('tool rail: the tools sit on the canvas beside the rulers, keep working, and hide in 3D',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await expect(page.locator('#count')).toContainText('Ready to sew');
 const rail=page.locator('.canvas .tool-rail');await expect(rail).toBeVisible();
 for(const id of ['select','rect','ellipse','path','pen','letter','line','measure','polygon','star','traceBtn','photo']) await expect(rail.locator('#'+id)).toBeVisible();
 await expect(page.locator('.layout > aside.panel .tool-row')).toHaveCount(0);
 const box=await rail.boundingBox(),ruler=await page.locator('#rulerLeft').boundingBox(),top=await page.locator('#rulerTop').boundingBox();
 expect(box.x).toBeGreaterThanOrEqual(ruler.x+ruler.width);expect(box.y).toBeGreaterThanOrEqual(top.y+top.height);
 await newDesign(page);await page.locator('#rect').click();await expect(page.locator('.object-row')).toHaveCount(1);
 await page.locator('.canvas-views button[data-view="preview"]').click();await expect(rail).toBeHidden();
 await page.locator('.canvas-views button[data-view="design"]').click();await expect(rail).toBeVisible();
 expect(errors).toEqual([]);
});

test('sewing-order list: each row shows its stitch count, the counts add up to the design, and each row has a thread spool',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await expect(page.locator('#count')).toContainText('Ready to sew');
 await newDesign(page);await page.locator('#rect').click();await page.locator('#ellipse').click();
 const rowCounts=async()=>(await page.locator('.object-row .row-tag').allTextContents()).map(t=>Number((t.match(/([\d,]+) stitch/)||[,'NaN'])[1].replace(/,/g,'')));
 const total=async()=>Number((await page.locator('#count').textContent()).match(/([\d,]+) stitches/)[1].replace(/,/g,''));
 await expect.poll(async()=>{const rows=await rowCounts();return rows.length===2&&rows.every(Number.isFinite)&&rows.reduce((a,b)=>a+b,0)===await total();}).toBe(true);
 await expect(page.locator('.object-row .swatch')).toHaveCount(2);
 expect(errors).toEqual([]);
});

test('row spacing is a number field with no slider or density swatch',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await expect(page.locator('#count')).toContainText('Ready to sew');
 await newDesign(page);await page.locator('#rect').click();
 await expect(page.locator('.density-swatch')).toHaveCount(0);await expect(page.locator('#spacingSlider')).toHaveCount(0);
 await page.locator('#spacing').fill('0.45');await page.locator('#spacing').press('Tab');
 await expect(page.locator('#spacing')).toHaveValue('0.45');
 expect(errors).toEqual([]);
});

test('stitch type tiles show a picture of each stitch',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await expect(page.locator('#count')).toContainText('Ready to sew');
 await newDesign(page);await page.locator('#rect').click();
 await page.locator('#typeChoice').click();
 await expect(page.locator('.form-choice-pop .tile')).toHaveCount(7);
 await expect(page.locator('.form-choice-pop .tile svg.icon')).toHaveCount(7);
 expect(errors).toEqual([]);
});

test('fill angle handle: dragging it turns the rows as one undo step, the Angle field follows, and the arrow keys nudge it',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await expect(page.locator('#count')).toContainText('Ready to sew');
 await newDesign(page);await page.locator('#rect').click();
 const handle=page.locator('[data-handle="angle"]');await expect(handle).toBeVisible();
 await expect(page.locator('#angle')).toHaveValue('32');
 const shape=await page.locator('#shapes [data-id]').first().boundingBox(),hb=await handle.boundingBox();
 const cx=shape.x+shape.width/2,cy=shape.y+shape.height/2,hx=hb.x+hb.width/2,hy=hb.y+hb.height/2,R=Math.hypot(hx-cx,hy-cy);
 await page.mouse.move(hx,hy);await page.mouse.down();await page.mouse.move(cx,cy+R,{steps:6});await page.mouse.up();
 await expect(page.locator('#angle')).toHaveValue('90');
 await page.locator('#undo').click();await expect(page.locator('#angle')).toHaveValue('32');
 await page.locator('[data-handle="angle"]').focus();await page.keyboard.press('ArrowRight');
 await expect(page.locator('#angle')).toHaveValue('33');
 await page.keyboard.press('Shift+ArrowRight');
 await expect(page.locator('#angle')).toHaveValue('48');
 expect(errors).toEqual([]);
});

test('pull compensation is a slider that shows the document value until the object gets its own, and the fabric choice sits in the document settings',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await expect(page.locator('#count')).toContainText('Ready to sew');
 await newDesign(page);await page.locator('#rect').click();
 const field=page.locator('#compensation'),reset=page.locator('#compUseDoc');
 await expect(page.locator('#compensationSlider')).toHaveCount(0);await expect(reset).toBeHidden();
 await field.fill('0.25');await field.press('Tab');
 await expect(field).toHaveValue('0.25');await expect(reset).toBeVisible();
 await reset.click();
 await expect(field).toHaveValue('');await expect(reset).toBeHidden();
 // The fabric choice is a document setting, so it shows once the object is deselected.
 await page.keyboard.press('Escape');
 await expect(page.locator('#fabric')).toBeVisible();await expect(page.locator('#fabric')).toHaveAttribute('title',/Sets density/);
 expect(errors).toEqual([]);
});

test('underlay select: choosing one sets the underlay as one undo step',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await expect(page.locator('#count')).toContainText('Ready to sew');
 await newDesign(page);await page.locator('#rect').click();
 const underlay=page.locator('#underlayType');
 await expect(underlay).toHaveValue('auto');
 await expect(underlay.locator('option[value="none"]')).toHaveCount(1);
 await underlay.selectOption('none');
 await expect(underlay).toHaveValue('none');
 await page.locator('#undo').click();
 await expect(underlay).toHaveValue('auto');
 expect(errors).toEqual([]);
});

test('sewing tips: Fix tip makes one undo step and clears the tip, and Ignore hides it until the object changes',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await expect(page.locator('#count')).toContainText('Ready to sew');
 await newDesign(page);await page.locator('#rect').click();
 await page.locator('#sizeW').fill('1');await page.locator('#sizeW').press('Tab');await page.locator('#sizeH').fill('1');await page.locator('#sizeH').press('Tab');
 const card=page.locator('#sewTips');
 await expect(card).toBeVisible();await expect(card).toContainText('too small for a clean fill');
 await page.locator('.tip-fix').click();
 await expect(page.locator('#type')).toHaveValue('run');await expect(card).toBeHidden();
 await page.locator('#undo').click();
 await expect(page.locator('#type')).toHaveValue('fill');await expect(card).toBeVisible();
 await page.locator('.tip-ignore').click();await expect(card).toBeHidden();
 await page.locator('#sizeW').fill('1.2');await page.locator('#sizeW').press('Tab');
 await expect(card).toBeVisible();await expect(card).toContainText('1.2');
 expect(errors).toEqual([]);
});

test('timeline: a marker sits at each color change, in the new thread color, and clicking one seeks to that change',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await expect(page.locator('#count')).toContainText('Ready to sew');
 await newDesign(page);await page.locator('#rect').click();await page.locator('#ellipse').click();await page.locator('#rect').click();
 await page.locator('.object-row').nth(1).click();await page.locator('#thread').selectOption('#d9897e');
 await page.locator('.object-row').nth(2).click();await page.locator('#thread').selectOption('#d3ad61');
 await expect(page.locator('#count')).toContainText('Ready to sew');
 await page.locator('button[data-view="stitches"]').click();
 const blocks=page.locator('.playback-spans span'),markers=page.locator('.timeline-marker');
 await expect(blocks).toHaveCount(3);
 await expect(markers).toHaveCount(2);
 await expect(page.locator('#playbackSummary')).toContainText('2 color changes');
 await expect(markers.nth(1)).toHaveAttribute('title',/Color change to .* at \d+:\d\d/);
 const second=await markers.nth(1).getAttribute('data-index');
 await markers.nth(1).click();
 await expect(page.locator('#seek')).toHaveValue(String(second));
 await expect(page.locator('#playbackStitches')).toContainText('Stitch');
 expect(errors).toEqual([]);
});

test('grid chip: it is no wider than the toolbar buttons, shows the spacing, and cycles through it',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await expect(page.locator('#count')).toContainText('Ready to sew');
 const chip=page.locator('#gridCycle'),snap=page.locator('#snap');
 await expect(chip).toBeVisible();await expect(chip).toContainText('1 mm');await expect(chip).toHaveAttribute('aria-label','Grid spacing: 1 mm');await expect(chip).toHaveAttribute('title','Grid spacing: 1 mm. Click to change.');
 const cw=(await chip.boundingBox()).width,sw=(await snap.boundingBox()).width;
 expect(cw).toBeLessThanOrEqual(sw+0.5);
 await chip.click();await expect(page.locator('#grid')).toHaveValue('2');
 await expect(chip).toContainText('2 mm');await expect(chip).toHaveAttribute('aria-label','Grid spacing: 2 mm');await expect(chip).toHaveAttribute('title','Grid spacing: 2 mm. Click to change.');
 await chip.click();await expect(page.locator('#grid')).toHaveValue('5');
 await chip.click();await expect(page.locator('#grid')).toHaveValue('0.1');
 await page.locator('#grid').selectOption('0.25');await expect(chip).toContainText('0.25 mm');await expect(chip).toHaveAttribute('aria-label','Grid spacing: 0.25 mm');await expect(chip).toHaveAttribute('title','Grid spacing: 0.25 mm. Click to change.');
 expect(errors).toEqual([]);
});

test('sidebars: the desktop left sidebar is 256 px and the right inspector is 380 px',async({page})=>{
 await page.goto('/');await expect(page.locator('#count')).toContainText('Ready to sew');
 for (const width of [1600,1280]) {
  await page.setViewportSize({width,height:1000});
  const left=await page.locator('.layout > aside.panel').first().boundingBox(),right=await page.locator('.layout > aside.panel').last().boundingBox();
  expect(Math.round(left.width)).toBe(256);
  expect(Math.round(right.width)).toBe(380);
 }
});

// The status bar: each item stays on one line at 1440px and 1280px in English and Spanish, and the colour-change ticks do not overlap.
test('status bar: every item stays on one line at 1440px and 1280px, in English and Spanish',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 for (const lang of ['en','es']) for (const width of [1440,1280]) {
  await page.setViewportSize({width,height:900});
  await page.goto(`/?lang=${lang}`);await expect(page.locator('#count')).toContainText(lang==='es'?ES['Ready to sew']:'Ready to sew');
  await page.locator('button[data-view="stitches"]').click();await expect(page.locator('#play')).toBeVisible();
  await expect.poll(async()=>Number(await page.locator('#seek').getAttribute('max'))).toBeGreaterThan(100);
  await expect.poll(()=>page.locator('.timeline-marker').count()).toBeGreaterThan(0);
  const lines=await page.evaluate(()=>{
   const ids=['cursorPosition','playbackTime','playbackStitches','playbackSummary','playbackProgress','needlePosition','count','issuesBtn'];
   return ids.map(id=>{const el=document.getElementById(id);if(!el||el.hidden||getComputedStyle(el).display==='none')return [id,'hidden',1];
    const r=document.createRange();r.selectNodeContents(el);const tops=new Set([...r.getClientRects()].filter(q=>q.height>0).map(q=>Math.round(q.top)));return [id,'shown',tops.size];});
  });
  // An empty item (the needle readout outside Design) has no line box to check.
  for (const [id,state,n] of lines) if (state==='shown' && n) expect(n,`${id} at ${width}px ${lang}`).toBe(1);
  // The visible dot is the marker less its transparent tap border, so the dots are compared, not the 24 px tap areas.
  const ticks=await page.evaluate(()=>{const m=[...document.querySelectorAll('.timeline-marker')].map(e=>{const r=e.getBoundingClientRect(),b=parseFloat(getComputedStyle(e).borderLeftWidth)||0;return {left:r.left+b,right:r.right-b};});
   let overlap=0;for(let i=1;i<m.length;i++)if(m[i].left<m[i-1].right-0.5)overlap++;return overlap;});
  expect(ticks,`colour-change ticks overlap at ${width}px ${lang}`).toBe(0);
 }
 expect(errors).toEqual([]);
});

test('header: export and settings gear sit together at the right edge, the same height',async({page})=>{await page.goto('/');const gear=await page.locator('#settingsBtn').boundingBox(),split=await page.locator('.export-split').boundingBox(),header=await page.locator('header.top').boundingBox();expect(Math.abs(gear.height-split.height)).toBeLessThan(1);expect(split.x+split.width).toBeLessThan(gear.x);expect(Math.abs(gear.x+gear.width-(header.x+header.width-14))).toBeLessThan(2);});

test('autosave: each tab keeps its own recovery copy, and a reload restores only that tab\'s design',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('/');await newDesign(page);await page.locator('#name').fill('Alpha');await page.locator('#name').press('Enter');
 await page.locator('#rect').click();await page.locator('#ellipse').click();await expect(page.locator('.object-row')).toHaveCount(2);
 const other=await page.context().newPage();const otherErrors=[];other.on('pageerror',e=>otherErrors.push(e.message));other.on('dialog',d=>d.accept());
 await other.goto('/');await other.locator('#new').click();await other.locator('#name').fill('Beta');await other.locator('#name').press('Enter');
 await other.locator('#rect').click();await expect(other.locator('.object-row')).toHaveCount(1);
 await page.waitForTimeout(1200);await other.waitForTimeout(1200);
 await page.reload();await expect(page.locator('#restoreDialog')).toBeVisible();await expect(page.locator('#restoreInfo')).toContainText('Alpha');
 await page.locator('#restoreYes').click();await expect(page.locator('#restoreDialog')).toBeHidden();
 await expect(page.locator('#name')).toHaveValue('Alpha');await expect(page.locator('.object-row')).toHaveCount(2);
 await other.reload();await expect(other.locator('#restoreDialog')).toBeVisible();await expect(other.locator('#restoreInfo')).toContainText('Beta');
 await other.locator('#restoreYes').click();await expect(other.locator('#restoreDialog')).toBeHidden();
 await expect(other.locator('#name')).toHaveValue('Beta');await expect(other.locator('.object-row')).toHaveCount(1);
 expect(errors).toEqual([]);expect(otherErrors).toEqual([]);
});

test('open elsewhere: a second tab on the same document shows a notice in both, and it clears when that tab closes',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('/');const docId=await page.evaluate(()=>sessionStorage.getItem('welcome.docId'));
 const shared=Buffer.from(JSON.stringify({...initialDocument(),name:'Shared badge',objects:[],docId}));
 await page.locator('#file').setInputFiles({name:'shared.welcome',mimeType:'application/json',buffer:shared});
 await expect(page.locator('#name')).toHaveValue('Shared badge');await expect(page.locator('#openElsewhere')).toBeHidden();
 const other=await page.context().newPage();const otherErrors=[];other.on('pageerror',e=>otherErrors.push(e.message));other.on('dialog',d=>d.accept());
 await other.goto('/');await other.locator('#file').setInputFiles({name:'shared.welcome',mimeType:'application/json',buffer:shared});
 await expect(other.locator('#name')).toHaveValue('Shared badge');
 await expect(other.locator('#openElsewhere')).toBeVisible();await expect(page.locator('#openElsewhere')).toBeVisible();
 await other.close();await expect(page.locator('#openElsewhere')).toBeHidden();
 expect(errors).toEqual([]);expect(otherErrors).toEqual([]);
});

test('Ctrl+S saves and is prevented; Ctrl+O and Ctrl+N run Open and New outside fields; Save also works in a field; the ? list shows them',async({page})=>{
 const errors=[],dialogs=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>{dialogs.push(d.message());d.dismiss();});
 await page.goto('/');await expect(page.locator('#count')).toContainText('Ready to sew');
 const saved=page.waitForEvent('download');const prevented=await page.evaluate(()=>{const e=new KeyboardEvent('keydown',{key:'s',ctrlKey:true,bubbles:true,cancelable:true});document.body.dispatchEvent(e);return e.defaultPrevented;});
 expect(prevented).toBe(true);expect((await saved).suggestedFilename()).toMatch(/\.welcome$/);
 await page.locator('#rect').click();await expect(page.locator('.object-row')).toHaveCount(6);
 const chooser=page.waitForEvent('filechooser');await page.keyboard.press('Control+o');await chooser;
 await page.keyboard.press('Control+n');await expect(page.locator('#discardDialog')).toBeVisible();await expect(page.locator('.object-row')).toHaveCount(6);
 await page.locator('#discardDialog [data-close-control]').click();await expect(page.locator('#discardDialog')).toBeHidden();
 await page.evaluate(()=>document.body.insertAdjacentHTML('beforeend','<input id="probe">'));await page.locator('#probe').focus();
 const chooserInField=page.waitForEvent('filechooser',{timeout:800}).then(()=>true,()=>false);await page.keyboard.press('Control+o');expect(await chooserInField).toBe(false);
 await page.keyboard.press('Control+n');await expect(page.locator('#discardDialog')).toBeHidden();await expect(page.locator('.object-row')).toHaveCount(6);expect(dialogs).toEqual([]);
 const savedInField=page.waitForEvent('download');await page.keyboard.press('Control+s');await savedInField;
 await page.evaluate(()=>document.getElementById('probe').remove());await page.locator('#art').hover();
 await page.keyboard.press('?');await expect(page.locator('#keysList')).toContainText(APPLE_KEYS?/⌘S/:/Ctrl\+S/);await expect(page.locator('#keysList')).toContainText(APPLE_KEYS?/⌘O/:/Ctrl\+O/);await expect(page.locator('#keysList')).toContainText(APPLE_KEYS?/⌘N/:/Ctrl\+N/);await page.keyboard.press('Escape');
 await page.keyboard.press('Control+n');expect(dialogs).toEqual([]);await expect(page.locator('#discardDialog')).toBeHidden();await expect(page.locator('.object-row')).toHaveCount(0);// Save marked the design clean, so New asks nothing
 expect(errors).toEqual([]);
});

test('Save downloads the project each time without a file picker, and Save As names the download',async({page})=>{
 await page.goto('/');
 await page.locator('#rect').click();await expect(page.locator('#unsavedMark')).toHaveAttribute('aria-label','Autosaved in this browser');
 const first=page.waitForEvent('download');await page.locator('#save').click();const a=await first;
 await expect(page.locator('#unsavedMark')).toHaveCount(0);await expect(page.locator('#savedStatus')).toHaveAttribute('aria-label',/Saved/);
 expect(a.suggestedFilename()).toMatch(/\.welcome$/);
 // Chromium adds its own (1) suffix on disk to a second download with the same name; Playwright only exposes the requested name.
 const second=page.waitForEvent('download');await page.locator('#save').click();const b=await second;
 expect(b.suggestedFilename()).toBe(a.suggestedFilename());await expect(page.locator('#savedStatus')).toHaveAttribute('aria-label',/Saved/);
 await page.locator('#fileMenu').click();await expect(page.locator('#menuSaveAs')).toContainText('Download under a name you type');
 await page.locator('#menuSaveAs').click();await page.locator('#saveAsName').fill('My logo');
 const third=page.waitForEvent('download');await page.locator('#saveAsConfirm').click();expect((await third).suggestedFilename()).toBe('My logo.welcome');
 await expect(page.locator('#saveAsDialog')).toBeHidden();
});

// Without a project file, edits are autosaved in this browser and say so; "Unsaved" needs a file that is out of date.
test('save mark: autosaved with no file, Unsaved once a file exists and the design moves past it, and the first-run sample stays',async({page})=>{
 await page.addInitScript(()=>{
  window.showSaveFilePicker=async()=>({name:'badge.welcome',createWritable:async()=>({write:async()=>{},close:async()=>{}})});
 });
 await page.goto('/');
 // First run: the sample is shown with no prompt, no mark, and nothing replaced it.
 await expect(page.locator('.object-row')).toHaveCount(5);await expect(page.locator('#name')).toHaveValue('Untitled design');
 await expect(page.locator('#restoreDialog')).toBeHidden();await expect(page.locator('#discardDialog')).toBeHidden();await expect(page.locator('#unsavedMark')).toHaveCount(0);
 await page.locator('#rect').click();await expect(page.locator('#unsavedMark')).toHaveAttribute('aria-label','Autosaved in this browser');
 await expect(page.locator('#unsavedMark')).not.toHaveClass(/\bunsaved\b/);
 await expect(page.locator('#unsavedMark')).toHaveAttribute('aria-label',/Autosaved/);
 await page.locator('#save').click();await expect(page.locator('#unsavedMark')).toHaveCount(0);await expect(page.locator('#savedStatus')).toHaveAttribute('aria-label',/badge.welcome/);
 await page.locator('#rect').click();await expect(page.locator('#unsavedMark')).toHaveAttribute('aria-label','Unsaved');await expect(page.locator('#unsavedMark')).toHaveClass(/\bunsaved\b/);
 // The file name survives a reload through the autosave copy, so the restored edits still read as Unsaved.
 await page.waitForTimeout(1200);await page.reload();await expect(page.locator('#restoreDialog')).toBeVisible();
 await page.locator('#restoreYes').click();await expect(page.locator('#restoreDialog')).toBeHidden();
 await expect(page.locator('#unsavedMark')).toHaveAttribute('aria-label','Unsaved');
});

test('Save writes the chosen file and later Saves overwrite it, while Save As always asks',async({page})=>{
 await page.addInitScript(()=>{
  window.__pickerCalls=[];window.__written=[];
  window.showSaveFilePicker=async opts=>{window.__pickerCalls.push(opts.suggestedName);return {name:'chosen.welcome',createWritable:async()=>({write:async text=>{window.__written.push(text);},close:async()=>{}})};};
 });
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.locator('#save').click();await expect(page.locator('#savedStatus')).toHaveAttribute('aria-label',/Saved/);
 expect(await page.evaluate(()=>window.__pickerCalls.length)).toBe(1);
 await page.locator('#rect').click();await expect(page.locator('#unsavedMark')).toBeVisible();
 await page.locator('#save').click();await expect(page.locator('#unsavedMark')).toHaveCount(0);
 expect(await page.evaluate(()=>window.__pickerCalls.length)).toBe(1);
 expect(await page.evaluate(()=>window.__written.length)).toBe(2);
 expect(JSON.parse(await page.evaluate(()=>window.__written[1])).schema).toBe('welcome/1');
 await page.keyboard.press('Control+Shift+S');await expect.poll(()=>page.evaluate(()=>window.__pickerCalls.length)).toBe(2);
 await page.locator('#fileMenu').click();await page.locator('#menuSave').click();
 await expect.poll(()=>page.evaluate(()=>window.__written.length)).toBe(4);expect(await page.evaluate(()=>window.__pickerCalls.length)).toBe(2);
 expect(errors).toEqual([]);
});

// Opening a design with an unbundled font or an unreadable reference picture: the design opens, the affected part is
// repaired or left out, and a toast says what changed.
test('a design with an unbundled font opens in Welcome Mono and the toast names the font',async({page})=>{page.on('dialog',d=>d.accept());
 await page.goto('/');await newDesign(page);
 const project=initialDocument();project.name='Unknown font';project.objects=[];applyOperations(project,[{op:'add_text',id:'t',text:'Hello',x:0,y:0,font:'welcome-mono/1',height:8,thread:'#527461'}]);
 project.objects[0].font='Lobster';project.objects[0].h=30;
 await page.locator('#file').setInputFiles({name:'unknown-font.welcome',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
 await expect(page.locator('.object-row')).toHaveCount(1);await expect(page.locator('#name')).toHaveValue('Unknown font');
 await expect(page.locator('#toast')).toContainText('Lobster');await expect(page.locator('#toast')).toContainText('Welcome Mono');
});

test('a reference picture that is not an image is left out and the design opens',async({page})=>{page.on('dialog',d=>d.accept());
 await page.goto('/');await newDesign(page);
 const project=initialDocument();project.name='Junk picture';project.objects=[];applyOperations(project,[{op:'add_text',id:'t',text:'Hello',x:0,y:0,font:'welcome-mono/1',height:8,thread:'#527461'}]);
 project.reference={data:'data:image/png;base64,'+Buffer.from('this is not a picture').toString('base64'),x:0,y:0,w:50,h:50};
 await page.locator('#file').setInputFiles({name:'junk-picture.welcome',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
 await expect(page.locator('.object-row')).toHaveCount(1);await expect(page.locator('#name')).toHaveValue('Junk picture');
 await expect(page.locator('#toast')).toContainText('could not be read');
});
test('header controls have accessible names: New design and Import are labelled, and the agent status lives in Settings',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await expect(page.locator('#count')).toContainText('Ready to sew');
 await expect(page.getByRole('button',{name:'New design',exact:true})).toHaveAttribute('title',/^New design \(/);
 await expect(page.getByRole('button',{name:'Import JEF / VP3…'})).toHaveAttribute('title','Import JEF / VP3…');
 await expect(page.getByRole('button',{name:'Settings',exact:true})).toBeVisible();
 await expect(page.locator('header.top #agentPill')).toHaveCount(0);
 await page.getByRole('button',{name:'Settings',exact:true}).click();
 await expect(page.locator('#settingsDialog')).toBeVisible();
 await expect(page.locator('#copyEndpoint')).toBeHidden();
 expect(errors).toEqual([]);
});
test('the export file name is editable in the export dialog and is used for the download',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.locator('#export').click();
 await expect(page.locator('#exportDialog')).toBeVisible();
 await expect(page.locator('#exportFileStem')).toHaveValue('');
 await expect(page.locator('#exportFileStem')).toHaveAttribute('placeholder','Bloom');
 await pickFormat(page,'jef');
 await page.locator('#exportFileStem').fill('Dad birthday');
 await expect(page.locator('#exportFileStem')).toHaveValue('Dad birthday');
 await expect(page.locator('#exportDialog .form-suffix')).toHaveText('.jef');
 const download=page.waitForEvent('download');await page.locator('#download').click();
 expect((await download).suggestedFilename()).toBe('Dad birthday.jef');
 expect(errors).toEqual([]);
});
test('export is labelled as a machine file, shows its file name, says it does not save, and import differs from save',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await expect(page.locator('#export')).toHaveText('Export');
 await expect(page.locator('#importMachine')).toHaveAttribute('aria-label','Import JEF / VP3…');
 await expect(page.locator('#importMachine')).toHaveAttribute('title','Import JEF / VP3…');
 await expect(page.locator('#importMachine')).toHaveAttribute('data-tooltip','Import JEF / VP3…');
  await expect(page.locator('#export')).toHaveAttribute('data-tooltip',/^Export \((Ctrl\+Shift\+E|Cmd\+Shift\+E|⇧⌘E)\)$/);
 expect(await page.locator('#importMachine use').getAttribute('href')).not.toBe(await page.locator('#save use').getAttribute('href'));
 await page.locator('#export').click();
 await expect(page.locator('#exportDialog h2')).toHaveText('Export');
 await expect(page.locator('#exportDialog label[for="format"]')).toHaveText('Format');
 await expect(page.locator('#exportDialog .form-row .form-caption')).toHaveCount(0);
 await expect(page.locator('#exportDialog .export-foot #download')).toHaveText('Download DST file');
 await pickFormat(page,'vp3');
 await expect(page.locator('#exportDialog h2')).toHaveText('Export');
 await expect(page.locator('#download')).toHaveText('Download VP3 file');
 await expect(page.locator('#exportDialog .form-suffix')).toHaveText('.vp3');
 await expect(page.locator('#exportDialog .export-status')).toHaveText('Not yet sewn on a real machine. Exporting does not save the project.');
 expect(errors).toEqual([]);
});

test('export has one name: the header button and dialog heading read Export, and the format is named only by the dialog format control',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await expect(page.locator('#export')).toHaveAccessibleName('Export');
 await page.locator('#export').click();
 await expect(page.locator('#exportDialog')).toBeVisible();
 await expect(page.locator('#exportDialog h2')).toHaveAccessibleName('Export');
 const format=page.locator('#format');
 await expect(format).toHaveValue('dst');
 await page.locator('#format').selectOption('__more_formats__');
 await format.selectOption('vp3');
 await expect(format).toHaveValue('vp3');
 await expect(page.locator('#exportDialog h2')).toHaveAccessibleName('Export');
 await page.keyboard.press('Escape');await expect(page.locator('#exportDialog')).toBeHidden();
 await expect(page.locator('#export')).toHaveAccessibleName('Export');
 expect(errors).toEqual([]);
});

test('the first-visit sample is a template: New skips the discard prompt until it is edited',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await expect(page.locator('.object-row')).toHaveCount(5);await expect(page.locator('#unsavedMark')).toHaveCount(0);
 await page.locator('#new').click();await expect(page.locator('.object-row')).toHaveCount(0);await expect(page.locator('#discardDialog')).toBeHidden();
 await page.locator('#rect').click();await expect(page.locator('.object-row')).toHaveCount(1);
 await page.locator('#new').click();await expect(page.locator('#discardDialog')).toBeVisible();await expect(page.locator('.object-row')).toHaveCount(1);
 expect(errors).toEqual([]);
});

// New asks in the app, never with the browser's confirm. Cancel and Escape keep the design; Discard starts a new one; Save
// saves it (a download here, as the browser has no file picker) and then starts one. The copy names the design and counts
// its objects.
test('New asks in the app: Cancel and Escape keep the design, Discard and Save start a new one',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));const dialogs=[];page.on('dialog',d=>{dialogs.push(d.message());d.dismiss();});
 await page.addInitScript(()=>{window.showSaveFilePicker=undefined;});
 await page.goto('/');await page.locator('#new').click();await page.locator('#rect').click();await page.locator('#rect').click();await expect(page.locator('.object-row')).toHaveCount(2);
 const dlg=page.locator('#discardDialog');
 await page.locator('#new').click();await expect(dlg).toBeVisible();
 await expect(page.locator('#discardTitle')).toHaveText('Unsaved changes');
 await expect(page.locator('#discardInfo')).toHaveText(/^Discard 2 objects from «.+», edited \d+ min ago\?$/);
 await page.locator('#discardDialog [data-close-control]').click();await expect(dlg).toBeHidden();await expect(page.locator('.object-row')).toHaveCount(2);
 await page.locator('#new').click();await expect(dlg).toBeVisible();await page.keyboard.press('Escape');await expect(dlg).toBeHidden();await expect(page.locator('.object-row')).toHaveCount(2);
 await page.locator('#new').click();await expect(dlg).toBeVisible();await page.locator('#discardDiscard').click();await expect(dlg).toBeHidden();await expect(page.locator('.object-row')).toHaveCount(0);
 await page.locator('#rect').click();await expect(page.locator('.object-row')).toHaveCount(1);
 await page.locator('#new').click();await expect(dlg).toBeVisible();
 const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#discardSave').click()]);
 expect(download.suggestedFilename()).toMatch(/\.welcome$/);
 await expect(dlg).toBeHidden();await expect(page.locator('.object-row')).toHaveCount(0);await expect(page.locator('#unsavedMark')).toHaveCount(0);
 expect(dialogs).toEqual([]);expect(errors).toEqual([]);
});

// The discard dialog opens with Save focused, Tab cycles inside it, and Discard is an outline so it is never the default.
test('the discard dialog focuses Save, traps Tab and styles Discard as destructive',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.locator('#new').click();await page.locator('#rect').click();await expect(page.locator('.object-row')).toHaveCount(1);
 await page.locator('#new').click();const dlg=page.locator('#discardDialog');await expect(dlg).toBeVisible();
 await expect(page.locator('#discardSave')).toBeFocused();
 await expect(page.locator('#discardDiscard')).toHaveCSS('color','rgb(180, 35, 24)');
 await expect(page.locator('#discardDiscard')).not.toHaveCSS('background-color','rgb(180, 35, 24)');
 await page.keyboard.press('Tab');await expect(page.locator('#discardDialog [data-close-control]')).toBeFocused();
 await page.keyboard.press('Shift+Tab');await expect(page.locator('#discardSave')).toBeFocused();
 await page.keyboard.press('Escape');await expect(dlg).toBeHidden();await expect(page.locator('.object-row')).toHaveCount(1);
 expect(errors).toEqual([]);
});

// Open and Import ask in the same dialog when unsaved objects would be replaced. Cancelling leaves a notice; an empty or
// untouched design is replaced without asking.
test('canceling Open or Import leaves a notice; a blank design is replaced without asking',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));const dialogs=[];page.on('dialog',d=>{dialogs.push(d.message());d.dismiss();});
 const svg={name:'shape.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect x="5" y="5" width="20" height="20"/></svg>')};
 const machine={name:'sample.jef',mimeType:'application/octet-stream',buffer:Buffer.from(pinnedMachineFixture('jef').bytes)};
 await page.goto('/');await page.locator('#new').click();
 await page.locator('#file').setInputFiles(svg);await expect(page.locator('#discardDialog')).toBeHidden();await expect(page.locator('.object-row')).toHaveCount(1);
 await page.locator('#rect').click();await expect(page.locator('.object-row')).toHaveCount(2);
 await page.locator('#file').setInputFiles(svg);await expect(page.locator('#discardDialog')).toBeVisible();
 await page.locator('#discardDialog [data-close-control]').click();await expect(page.locator('#toast')).toContainText('Open canceled.');await expect(page.locator('.object-row')).toHaveCount(2);
 await page.locator('#importMachine').click();await page.locator('#machineFile').setInputFiles(machine);await expect(page.locator('#discardDialog')).toBeVisible();
 await page.locator('#discardDialog [data-close-control]').click();await expect(page.locator('#toast')).toContainText('Import canceled.');await expect(page.locator('.object-row')).toHaveCount(2);
 await page.locator('#new').click();await page.locator('#discardDiscard').click();await expect(page.locator('.object-row')).toHaveCount(0);
 await page.locator('#importMachine').click();await page.locator('#machineFile').setInputFiles(machine);await expect(page.locator('.object-row')).toHaveCount(1);
 await page.locator('#new').click();await expect(page.locator('#discardDialog')).toBeVisible();await page.locator('#discardDiscard').click();await expect(page.locator('.object-row')).toHaveCount(0);
 await page.locator('#file').setInputFiles(svg);await expect(page.locator('.object-row')).toHaveCount(1);
 expect(dialogs).toEqual([]);expect(errors).toEqual([]);
});

test('lettering text applies while typing, without Tab, and survives a canvas click',async({page})=>{page.on('dialog',d=>d.accept());const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');await newDesign(page);await page.locator('#letter').click();await expect(page.locator('#canvasText')).toBeFocused();await page.keyboard.type('HI');await expect(page.locator('#canvasText')).toHaveValue('HI');const width=async()=>(await page.locator('#shapes g.shape').first().boundingBox()).width;const w0=await width();await page.keyboard.type(' WORLD');await expect(page.locator('#canvasText')).toHaveValue('HI WORLD');await expect.poll(width).toBeGreaterThan(w0);const a=await page.locator('#art').boundingBox();await page.mouse.click(a.x+a.width-20,a.y+a.height-20);await expect(page.locator('#canvasText')).toHaveCount(0);await expect(page.locator('.object-row').first()).toContainText('Text "HI WORLD"');await expect.poll(width).toBeGreaterThan(w0);expect(await width()).toBeGreaterThan(w0);expect(errors).toEqual([]);});
test('new lettering lands at the hoop centre, and a second one steps down rather than stacking',async({page})=>{page.on('dialog',d=>d.accept());const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setViewportSize({width:1600,height:1000});await page.goto('/');await newDesign(page);
 await page.locator('#letter').click();await page.keyboard.type('Text');await page.keyboard.press('Enter');
 await expect(page.locator('.object-row').filter({hasText:'Text'}).first()).toBeAttached();
 // The hoop ring is the hoop's size in mm; its on-screen box gives the scale to check the lettering box within 1 mm.
 await page.keyboard.press('Escape');const ring=await page.locator('#hoopRing').boundingBox();const mmPerPx=(Number(await page.inputValue('#hoopW')))/ring.width;
 const hc={x:ring.x+ring.width/2,y:ring.y+ring.height/2};
 const box=async(i)=>page.evaluate((i)=>{const o=document.querySelectorAll('#art [data-id]')[i];return o?o.getBoundingClientRect().toJSON():null;},i);
 const first=await box(0);
 expect(first).not.toBeNull();
 expect(Math.abs((first.x+first.width/2-hc.x)*mmPerPx)).toBeLessThan(1);
 expect(Math.abs((first.y+first.height/2-hc.y)*mmPerPx)).toBeLessThan(1);
 await page.locator('#letter').click();await page.keyboard.type('Text');await page.keyboard.press('Enter');
 await expect(page.locator('.object-row').filter({hasText:'Text'})).toHaveCount(2);
 const bboxes=await page.evaluate(()=>[...document.querySelectorAll('#art [data-id]')].map(o=>o.getBoundingClientRect().toJSON()));
 const second=bboxes[bboxes.length-1];
 expect(Math.abs(second.y-first.y)).toBeGreaterThan(1);
 expect(errors).toEqual([]);});

test('new lettering opens in place with its Text placeholder selected; typed letters never reach tool shortcuts',async({page})=>{page.on('dialog',d=>d.accept());const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');await newDesign(page);const before=await page.locator('.object-row').count();await page.locator('#letter').click();await expect(page.locator('#canvasText')).toBeFocused();await expect(page.locator('#canvasText')).toHaveValue('Text');await expect(page.locator('.object-row').first()).not.toContainText('BLOOM');await page.keyboard.type('Hello');await expect(page.locator('#canvasText')).toHaveValue('Hello');await expect(page.locator('.object-row')).toHaveCount(before+1);await page.keyboard.press('Enter');await expect(page.locator('#canvasText')).toHaveCount(0);await expect(page.locator('.object-row').first()).toContainText('Text "Hello"');await expect(page.locator('#selected')).toContainText('Hello');await expect(page.locator('.object-row')).toHaveCount(before+1);expect(errors).toEqual([]);});
test('new lettering starts with a neutral Text placeholder, not BLOOM, and Follow path is hidden with no path',async({page})=>{page.on('dialog',d=>d.accept());const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');await newDesign(page);await page.locator('#letter').click();await expect(page.locator('#canvasText')).toBeFocused();await expect(page.locator('#canvasText')).toHaveValue('Text');await expect(page.locator('#letteringText')).toHaveValue('Text');await expect(page.locator('.object-row').first()).toContainText('Text');await expect(page.locator('.object-row').first()).not.toContainText('Text "Text"');await expect(page.locator('.object-row').filter({hasText:'BLOOM'})).toHaveCount(0);await expect(page.locator('#followRow')).toBeHidden();await page.keyboard.press('Escape');await expect(page.locator('#canvasText')).toHaveCount(0);expect(errors).toEqual([]);});
test('placing lettering selects it and focuses its text; empty double-click adds nothing',async({page})=>{page.on('dialog',d=>d.accept());const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');await newDesign(page);await page.locator('#letter').click();await expect(page.locator('#canvasText')).toBeFocused();await expect(page.locator('#letteringText')).toBeEnabled();await page.keyboard.type('HELLO');await page.keyboard.press('Tab');await expect(page.locator('.object-row').first()).toContainText('Text "HELLO"');await expect(page.locator('.object-row')).toHaveCount(1);const a=await page.locator('#art').boundingBox();await page.mouse.dblclick(a.x+30,a.y+30);await expect(page.locator('.object-row')).toHaveCount(1);const t=page.locator('#shapes g.shape').first(),tb=await t.boundingBox();await page.mouse.dblclick(tb.x+tb.width/2,tb.y+tb.height/2);await expect(page.locator('#canvasText')).toBeFocused();await page.keyboard.type('X');await page.keyboard.press('Escape');await expect(page.locator('#canvasText')).toHaveCount(0);await expect(page.locator('.object-row').first()).toContainText('HELLO');expect(errors).toEqual([]);});

// Tool buttons expose their state: the armed tool is aria-pressed="true" and the rest are "false". Each drawing tool
// returns to Select after one placement, and Add lettering leaves an armed draw tool for Select.
test('drawing tools report aria-pressed and return to Select after one placement',async({page})=>{page.on('dialog',d=>d.accept());
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await newDesign(page);
 const pressed=async id=>(await page.locator(`#${id}`).getAttribute('aria-pressed'));
 const expectOnly=async active=>{for(const id of ['select','line','polygon','star','path','pen','measure']){expect(await pressed(id),id).toBe(id===active?'true':'false');}};
 await expectOnly('select');
 const m=await page.evaluate(()=>{const m=document.querySelector('#art').getScreenCTM();return {a:m.a,d:m.d,e:m.e,f:m.f};}),at=(x,y)=>({x:m.a*x+m.e,y:m.d*y+m.f});
 // Every tool that places an object on one drag or path finish: armed, then Select after the placement.
 for(const id of ['line','polygon','star']){
  await page.locator(`#${id}`).click();await expectOnly(id);
  const a=at(-10,-10),b=at(10,10);await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(b.x,b.y,{steps:4});await page.mouse.up();
  await expectOnly('select');
 }
 await page.locator('#path').click();await expectOnly('path');
 for(const [x,y] of [[-20,-20],[20,-20],[0,20]]){const p=at(x,y);await page.mouse.click(p.x,p.y);}
 await page.keyboard.press('Enter');await expectOnly('select');
 await page.locator('#pen').click();await expectOnly('pen');
 for(const [x,y] of [[-20,0],[0,-10],[20,0]]){const p=at(x,y);await page.mouse.click(p.x,p.y);}
 await page.keyboard.press('Enter');await expectOnly('select');
 // Measure stays armed until Esc: it places no object.
 await page.locator('#measure').click();await expectOnly('measure');
 await page.keyboard.press('Escape');await expectOnly('select');
 // Add lettering from an armed draw tool: the line tool is dropped and the Text tile is pressed while its box is open.
 await page.locator('#line').click();await expectOnly('line');
 await page.locator('#letter').click();
 await expect(page.locator('#letter')).toHaveAttribute('aria-pressed','true');
 expect(await pressed('select')).toBe('false');
 await expect(page.locator('.object-row.selected')).toHaveCount(1);
 await expect(page.locator('.object-row.selected')).toContainText('Text');
 await page.keyboard.press('Escape');
 // Add rectangle and Add ellipse are one-shot: never pressed, and Select is pressed after each placement.
 for(const id of ['rect','ellipse']){
  await page.locator('#line').click();await expectOnly('line');
  await page.locator(`#${id}`).click();await expectOnly('select');
  expect(await pressed(id),id).toBe('false');
 }
 expect(errors).toEqual([]);
});
test('Edit and Arrange menus run the same commands as their shortcuts and disable what does not apply',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());await page.goto('/');await newDesign(page);
 const rows=page.locator('.object-row');
 const run=async(menu,item)=>{await page.locator(`#${menu}`).click();await page.locator(`#${item}`).click();};
 await page.locator('#rect').click();await page.locator('#ellipse').click();await expect(rows).toHaveCount(2);
 // Nothing selected: every selection command is disabled, and Paste waits for something copied.
 await page.keyboard.press('Escape');
 await page.locator('#editMenu').click();
 for(const id of ['menuCut','menuCopy','menuDuplicate','menuDelete','menuPaste'])await expect(page.locator(`#${id}`)).toBeDisabled();
 // Each disabled row says why, as visible text. Enabled rows show no reason (Undo is on: two shapes were drawn).
 // The reasons show in one line under the menu, for whichever disabled row the pointer or focus is on.
 await page.locator('#menuCut').hover();await expect(page.locator('.menu-reason')).toHaveText('Select an object first');
 await page.locator('#menuPaste').hover();await expect(page.locator('.menu-reason')).toHaveText('Copy something first');
 await expect(page.locator('#menuUndo')).not.toHaveAttribute('aria-disabled','true');
 await page.locator('#editMenu').click();
 await page.locator('#arrangeMenu').click();
 for(const id of ['menuAlignLeft','menuDistributeH','menuFlipH','menuToFront','menuToBack','menuSubtract'])await expect(page.locator(`#${id}`)).toBeDisabled();
 await page.locator('#arrangeMenu').click();
 // Select All is listed under Edit with its shortcut and selects everything, as Cmd+A does.
 await page.keyboard.press('Escape');await page.locator('#editMenu').click();
 await expect(page.locator('#menuSelectAll')).toBeEnabled();await expect(page.locator('#menuSelectAll')).toContainText('Select all');
 await page.locator('#menuSelectAll').click();await expect(page.locator('.object-row.selected')).toHaveCount(2);
 await page.locator('#editMenu').click();await expect(page.locator('#menuCut')).not.toContainText('Select an object first');
 await page.keyboard.press('Escape');
 // One object: align and flip apply (align to the hoop), boolean and distribute do not.
 await rows.nth(0).click();
 await page.locator('#arrangeMenu').click();
 await expect(page.locator('#menuAlignLeft')).toBeEnabled();await expect(page.locator('#menuFlipH')).toBeEnabled();
 await expect(page.locator('#menuSubtract')).toBeDisabled();await expect(page.locator('#menuDistributeH')).toBeDisabled();
 await page.locator('#arrangeMenu').click();
 // Duplicate from the menu gives the same copy as Ctrl+D; Undo from the menu is Ctrl+Z.
 await run('editMenu','menuDuplicate');await expect(rows).toHaveCount(3);
 const copyFromMenu=await page.locator('#posX').inputValue();
 await run('editMenu','menuUndo');await expect(rows).toHaveCount(2);
 await rows.nth(0).click();await page.keyboard.press('Control+d');await expect(rows).toHaveCount(3);
 expect(await page.locator('#posX').inputValue()).toBe(copyFromMenu);
 await page.keyboard.press('Control+z');await expect(rows).toHaveCount(2);
 // Bring to front from the menu gives the same object order as End.
 const before=await rows.allTextContents();
 await rows.nth(0).click();await run('arrangeMenu','menuToFront');
 const frontFromMenu=await rows.allTextContents();
 await page.keyboard.press('Control+z');await expect(rows).toHaveText(before);
 await rows.nth(0).click();await page.keyboard.press('End');
 expect(await rows.allTextContents()).toEqual(frontFromMenu);
 await page.keyboard.press('Control+z');await expect(rows).toHaveText(before);
 // Union from the menu matches the toolbar's union button; both leave one object.
 // Two shapes added with no drag are apart; stack them so the union has something to merge.
 await stackOnFirst(page);await rows.nth(0).click();await rows.nth(1).click({modifiers:['Shift']});
 await run('arrangeMenu','menuUnion');await expect(rows).toHaveCount(1);
 const unionFromMenu=await rows.allTextContents();
 await run('editMenu','menuUndo');await expect(rows).toHaveText(before);
 await rows.nth(0).click();await rows.nth(1).click({modifiers:['Shift']});await page.locator('#union').click();
 await expect(rows).toHaveCount(1);expect(await rows.allTextContents()).toEqual(unionFromMenu);
 await page.keyboard.press('Control+z');await expect(rows).toHaveText(before);
 // Copy and Paste from the menu add a copy, as Ctrl+V does.
 await rows.nth(0).click();await run('editMenu','menuCopy');await run('editMenu','menuPaste');await expect(rows).toHaveCount(3);
 await page.keyboard.press('Control+v');await expect(rows).toHaveCount(4);
 // Flip from the menu matches the toolbar's flip button. Lettering cannot be flipped, so it is converted to a path first.
 await page.locator('#letter').click();await page.keyboard.press('Tab');await expect(rows).toHaveCount(5);
 await rows.filter({hasText:'Text'}).click();await page.keyboard.press('Control+Shift+c');
 const selectedRow=()=>page.locator('.object-row').evaluateAll(els=>els.findIndex(e=>e.classList.contains('selected')));
 const at=await selectedRow();await rows.nth(at).click();const shapesBefore=await page.locator('#shapes').innerHTML();
 await run('arrangeMenu','menuFlipH');const flippedFromMenu=await page.locator('#shapes').innerHTML();
 expect(flippedFromMenu).not.toBe(shapesBefore);
 await run('editMenu','menuUndo');await rows.nth(at).click();await page.locator('#flipH').click();
 expect(await page.locator('#shapes').innerHTML()).toBe(flippedFromMenu);
 expect(errors).toEqual([]);
});

test('Duplicate at the 100-object cap changes nothing and shows one clear message',async({page})=>{page.on('dialog',d=>d.accept());
 await page.goto('/');await expect(page.locator('#objects .object-row')).toHaveCount(5);
 // Five objects selected; each Ctrl+D copies all five, so 5 + 19 x 5 reaches the 100-object cap.
 await page.locator('#objects .object-row').first().click();await page.keyboard.press('Control+a');
 for(let i=0;i<19;i++)await page.keyboard.press('Control+d');
 await expect(page.locator('#objects .object-row')).toHaveCount(100);
 const rows=page.locator('#objects .object-row');
 await page.keyboard.press('Control+d');
 await expect(page.locator('#toast')).toContainText('This would go over the 100-object limit.');
 await expect(page.locator('#toast')).not.toContainText('Invalid Welcome project');
 // Repeated presses leave the count alone and never stack identical toasts.
 for(let i=0;i<3;i++)await page.keyboard.press('Control+d');
 await expect(rows).toHaveCount(100);
 await expect(page.locator('#toast')).toHaveCount(1);
 await expect(page.locator('#toast')).not.toContainText('Invalid Welcome project');
});

test('with 30 objects every sewing-order row scrolls fully into view',async({page})=>{page.on('dialog',d=>d.accept());
 await page.goto('/');await expect(page.locator('#objects .object-row')).toHaveCount(5);
 await page.locator('#objects .object-row').first().click();for(let i=0;i<26;i++)await page.keyboard.press('Control+d');
 const rows=page.locator('#objects .object-row');await expect(rows).toHaveCount(31);
 const list=page.locator('#objects');
 // Every row can be scrolled fully into view, and at that point the topmost element at its centre is the row itself.
 // Layout is synchronous once the fonts are in, so the wait is for document.fonts (the only async load that moves the rows) and
 // each row is scrolled with an instant scroll and read once. No timed poll: a row that stays covered or clipped fails the check.
 await page.evaluate(()=>document.fonts.ready);
 for(let i=0;i<31;i++){
  const row=rows.nth(i);
  await row.evaluate(el=>el.scrollIntoView({block:'nearest',behavior:'instant'}));
  expect(await row.evaluate(el=>{const r=el.getBoundingClientRect(),list=document.getElementById('objects').getBoundingClientRect();
    const top=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
    return {fully:r.top>=list.top-0.5&&r.bottom<=list.bottom+0.5,ownsPoint:Boolean(top&&el.contains(top)),covered:Boolean(top&&top.closest('.footer.hoop-edit'))};})).toEqual({fully:true,ownsPoint:true,covered:false});
 }
});

test('a compile failure keeps sewing-order counts and marks the rows it blocks',async({page})=>{
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#letter').click();await page.locator('#font').selectOption('welcome-mono/1');await page.locator('#letteringText').fill('WELCOME');await page.locator('#letteringText').press('Tab');
 const row=page.locator('.object-row');await expect(row).toHaveCount(1);await expect(row.locator('.row-tag')).toContainText('stitches');
 const counted=await row.locator('.row-tag').textContent();
 await page.locator('#letteringText').fill('WELCOME-');await page.locator('#letteringText').press('Tab');
 await expect(page.locator('#objects .list-warning')).toContainText("Can't compile: The bundled single-line alphabet does not support: -");
 await expect(row.locator('.row-warn')).toHaveCount(1);
 await expect(row.locator('.row-tag')).toHaveText(counted);
 await page.locator('#letteringText').fill('WELCOME');await page.locator('#letteringText').press('Tab');
 await expect(page.locator('#objects .list-warning')).toHaveCount(0);
 await expect(row.locator('.row-warn')).toHaveCount(0);
 await expect(row.locator('.row-tag')).toHaveText(counted);
});

test('a first compile failure marks the row as not compiled, not a bare type name',async({page})=>{
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#letter').click();await page.locator('#font').selectOption('welcome-mono/1');await page.locator('#letteringText').fill('WELC-OME');await page.locator('#letteringText').press('Tab');
 const row=page.locator('.object-row');await expect(row).toHaveCount(1);
 await expect(page.locator('#objects .list-warning')).toContainText("Can't compile: The bundled single-line alphabet does not support: -");
 await expect(row.locator('.row-warn')).toHaveCount(1);
 await expect(row.locator('.row-tag')).toContainText('not compiled');
 await page.locator('#letteringText').fill('WELCOME');await page.locator('#letteringText').press('Tab');
 await expect(page.locator('#objects .list-warning')).toHaveCount(0);
 await expect(row.locator('.row-warn')).toHaveCount(0);
 await expect(row.locator('.row-tag')).toContainText('stitches');
});

// Starts from New design (a blank document), not the first-load sample: the empty name and empty-state text show first.
test('design canvas name counts objects and stitches, and reads empty on a new design',async({page})=>{page.on('dialog',d=>d.accept());const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await newDesign(page);
 await expect(page.locator('#art')).toHaveAttribute('aria-label','Design canvas, empty');
 await expect(page.locator('#objects .empty-hint')).toContainText('No objects yet. Draw a shape or import an image to start.');
 await page.locator('#rect').click();await expect(page.locator('.object-row')).toHaveCount(1);
 await expect(page.locator('#art')).toHaveAttribute('aria-label',/^Design canvas, 1 object, [\d,]+ stitches$/);
 expect(errors).toEqual([]);
});

test('a blank design shows the start hint in the sewing order and on the canvas, and both go once an object exists',async({page})=>{page.on('dialog',d=>d.accept());
 await page.goto('/');await newDesign(page);await expect(page.locator('.object-row')).toHaveCount(0);
 const listHint=page.locator('#objects .empty-hint'),canvasHint=page.locator('#canvasHint');
 await expect(listHint).toContainText('Draw a shape or import an image');await expect(listHint).toBeVisible();
 await expect(canvasHint).toContainText('pick a tool on the left');await expect(canvasHint).toBeVisible();
 await page.locator('#rect').click();await expect(page.locator('.object-row')).toHaveCount(1);
 await expect(listHint).toHaveCount(0);await expect(canvasHint).toHaveCount(0);
});

test('a blank design is neutral: no error, no Unsaved mark, export disabled with its reason; one object enables export',async({page})=>{
 page.on('dialog',d=>d.accept());const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await newDesign(page);
 await expect(page.locator('#unsavedMark')).toHaveCount(0);
 await expect(page.locator('#objects .list-warning')).toHaveCount(0);
 await expect(page.locator('#count')).not.toHaveClass(/error/);
 await expect(page.locator('#count')).not.toContainText("Can't compile");
 await expect(page.locator('#objects .empty-hint')).toContainText('Draw a shape or import an image to start.');
 await expect(page.locator('#export')).toHaveAttribute('aria-disabled','true');
 await expect(page.locator('#exportReason')).toHaveText('Add an object to export');
 await page.locator('#rect').click();
 await expect(page.locator('#export')).toBeEnabled();
 await expect(page.locator('#exportReason')).toHaveCount(0);
 await expect(page.locator('#objects .empty-hint')).toHaveCount(0);
 expect(errors).toEqual([]);
});

test('a design past the hoop cannot be exported: the dialog names the object and the overrun for JEF, DST and VP3, and it exports once moved in',async({page})=>{
 page.on('dialog',d=>d.accept());let downloaded=false;page.on('download',()=>{downloaded=true;});
 await page.goto('/');await newDesign(page);await page.locator('#rect').click();
 await page.locator('#sizeW').fill('100');await page.locator('#sizeW').press('Tab');await page.locator('#sizeH').fill('100');await page.locator('#sizeH').press('Tab');
 await page.locator('#posX').fill('-12');await page.locator('#posX').press('Tab');await page.locator('#posY').fill('-8');await page.locator('#posY').press('Tab');
 await page.locator('#export').click();
 for(const format of ['jef','dst','vp3']){
  await pickFormat(page,format);
  await expect(page.locator('#download')).toBeDisabled();
  await expect(page.locator('#exportError')).toContainText(/Rectangle extends \d+(\.\d)? mm past the hoop\. Move it or choose a larger hoop\./);
  await expect(page.locator('#exportDialog')).toBeVisible();
 }
 expect(downloaded).toBe(false);
 await page.locator('#exportDialog').getByRole('button',{name:'Close'}).click();
 await page.locator('#posX').fill('-50');await page.locator('#posX').press('Tab');await page.locator('#posY').fill('-50');await page.locator('#posY').press('Tab');
 await page.locator('#export').click();await pickFormat(page,'dst');
 await expect(page.locator('#download')).toBeEnabled();await expect(page.locator('#exportError')).toBeHidden();
 const download=page.waitForEvent('download');await page.locator('#download').click();await download;
 expect(downloaded).toBe(true);
});

/** Types an out-of-range value into a fill field: it is marked inline, then reverts on the commit key, and the toast says what was kept. */
async function openRectangle(page){
 page.on('dialog',d=>d.accept());
 await page.goto('/');await page.locator('#rect').click();await page.locator('.object-row').filter({hasText:'Rectangle'}).click();
}
async function expectOutOfRangeClamp(page,{field,bad,keep,range,note,commitKey}){
 const input=page.locator(field);
 await input.fill(bad);
 await expect(input).toHaveAttribute('aria-invalid','true');
 await input.press(commitKey);
 await expect(input).toHaveValue(keep);
 await expect(input).not.toHaveAttribute('aria-invalid','true');
 const row=input.locator('xpath=ancestor::*[contains(concat(" ",normalize-space(@class)," ")," form-row ")][1]');
 await expect(row.locator('.clamp-note')).toHaveText(note);
 await expect(input).toHaveAttribute('title',new RegExp(range.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
 await expect(page.locator('#toast')).not.toContainText('Invalid Welcome project');
}
test('an out-of-range fill stitch length is clamped to the nearest bound and noted, on blur',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await openRectangle(page);await expect(page.locator('#stitchLength')).toBeVisible();
 await expectOutOfRangeClamp(page,{field:'#stitchLength',bad:'0.1',keep:'0.5',range:'0.5–7 mm',note:'Min 0.5 mm',commitKey:'Tab'});
 expect(errors).toEqual([]);
});

test('an out-of-range fill row spacing is clamped and noted, on Enter',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await openRectangle(page);await expect(page.locator('#spacing')).toBeVisible();
 await expectOutOfRangeClamp(page,{field:'#spacing',bad:'5',keep:'1.2',range:'0.25–1.2 mm',note:'Max 1.2 mm',commitKey:'Enter'});
 expect(errors).toEqual([]);
});

test('an out-of-range fill border width is clamped and noted, on Enter',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await openRectangle(page);await page.locator('#border').click();await expect(page.locator('#borderWidth')).toBeVisible();
 await expectOutOfRangeClamp(page,{field:'#borderWidth',bad:'-5',keep:'0.0',range:'0–12 mm',note:'Min 0 mm',commitKey:'Enter'});
 expect(errors).toEqual([]);
});

// Toasts: an error stays on screen until it is dismissed, a confirmation has a timer, and the Messages log keeps what was shown.
test('an error toast stays after five seconds, the Messages log keeps both of two messages, and the stack clears the status bar at 1100 by 700',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setViewportSize({width:1100,height:700});await page.goto('/');
 await page.locator('#machineFile').setInputFiles({name:'broken.jef',mimeType:'application/octet-stream',buffer:Buffer.from([1,2,3])});
 await page.keyboard.press('Control+Alt+V');
 const alert=page.locator('#toast [role="alert"]');
 await expect(alert).toContainText('Invalid embroidery file');
 await expect(page.locator('#toast [role="status"]')).toContainText('Copy a style first');
 const footer=await page.locator('main > footer').boundingBox(),stack=await alert.boundingBox();
 expect(stack.y+stack.height).toBeLessThanOrEqual(footer.y);
  // Hovering the confirmation holds its timer: it is still up after five seconds, and leaves once the pointer moves away.
 const status=page.locator('#toast [role="status"]'),statusBox=await status.boundingBox();await page.mouse.move(statusBox.x+statusBox.width/2,statusBox.y+statusBox.height/2);
 await page.waitForTimeout(5000);
 await expect(alert).toBeVisible();await expect(alert).toContainText('Invalid embroidery file');await expect(status).toBeVisible();
 await page.mouse.move(5,5);await expect(status).toHaveCount(0,{timeout:9000});
 if(await page.locator('#messagesBtn').isVisible())await page.locator('#messagesBtn').click();
 else{await page.locator('#phoneMenu').click();await (await (await import('./menu-reveal.js')).revealMenuRow(page.locator('#phoneMenuList'),'menuMessages')).click();}
 await expect(page.locator('#messagesDialog')).toBeVisible();
 await expect(page.locator('#messagesList')).toContainText('Invalid embroidery file');await expect(page.locator('#messagesList')).toContainText('Copy a style first');
 await expect(page.locator('#messagesList time')).toHaveCount(2);
 await page.locator('#messagesDialog button').last().click();await expect(page.locator('#messagesDialog')).toBeHidden();
 await alert.locator('[data-close-control]').click();await expect(alert).toHaveCount(0);
 expect(errors).toEqual([]);
});

test('Spanish: export, DXF and photo stitch toasts are translated and name the file, with no English toast text',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/?lang=es');page.on('dialog',d=>d.accept());await newDesign(page);await page.locator('#rect').click();
 const toast=page.locator('#toast');
 await page.locator('#export').click();await pickFormat(page,'jef');
 const jef=page.waitForEvent('download');await page.locator('#download').click();await jef;
 await expect(toast).toContainText(/Archivo JEF descargado \(.+\.jef\)\./);
 await page.locator('#export').click();await pickFormat(page,'dxf');
 const dxf=page.waitForEvent('download');await page.locator('#download').click();await dxf;
 await expect(toast).toContainText(/Archivo DXF descargado \(.+\.dxf\)\./);
 await page.locator('#photoFile').setInputFiles({name:'ramp.png',mimeType:'image/png',buffer:pngBytes(60,40,(x,y)=>Math.round(255*x/59))});
 await expect(toast).toContainText('Punto foto añadido. Ajusta la separación y el contraste en la barra lateral.');
 const shown=await toast.textContent();
 expect(shown).not.toMatch(/\b(exported|downloaded|added|revision|could not|Click|Select|Copied)\b/);
 expect(errors).toEqual([]);
});

test('deleting an object confirms with a toast whose Undo restores it; the Undo tooltip names the deletion',async({page})=>{
 page.on('dialog',d=>d.accept());await page.goto('/');await newDesign(page);
 await expect(page.locator('#undo')).toHaveAttribute('aria-label','Undo new design');
 await page.locator('#rect').click();await expect(page.locator('.object-row')).toHaveCount(1);
 const id=await page.locator('.object-row').first().getAttribute('data-id');
 await page.locator('#remove').click();await expect(page.locator('.object-row')).toHaveCount(0);
 await expect(page.locator('#toast')).toContainText('Deleted Rectangle.');
 await expect(page.locator('#undo')).toHaveAttribute('aria-label','Undo delete Rectangle');
 await page.locator('#undo').hover({force:true});await expect(page.locator('#tooltip')).toHaveText(/^Undo delete Rectangle \(/);
 await page.locator('#toast .toast-action').filter({hasText:'Undo'}).click();
 await expect(page.locator('.object-row')).toHaveCount(1);await expect(page.locator('.object-row').first()).toHaveAttribute('data-id',id);
 await expect(page.locator('#toast .toast-action')).toHaveCount(0);
 await expect(page.locator('#undo')).toHaveAttribute('aria-label','Undo add Rectangle');
 await expect(page.locator('#redo')).toHaveAttribute('aria-label','Redo delete Rectangle');
});
test('Menus, the shortcut sheet and the export dialog work from the keyboard alone',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());await page.goto('/');await newDesign(page);
 const rows=page.locator('.object-row');
 await page.locator('#rect').click();await page.locator('#ellipse').click();await expect(rows).toHaveCount(2);
 // Edit: Enter opens it and focuses its first enabled item; Enter on Undo runs it, closes the menu, and focus goes back to Edit.
 await page.locator('#editMenu').focus();await page.keyboard.press('Enter');
 await expect(page.locator('#menuUndo')).toBeFocused();
 await page.keyboard.press('Enter');
 await expect(rows).toHaveCount(1);await expect(page.locator('#editMenu')).toBeFocused();await expect(page.locator('#editMenuList')).toBeHidden();
 await rows.nth(0).click();
 // Escape closes an open menu and returns focus to its header; ArrowRight moves to Arrange and ArrowLeft back.
 await page.locator('#editMenu').focus();await page.keyboard.press('Enter');await expect(page.locator('#editMenuList')).toBeVisible();
 await page.keyboard.press('Escape');await expect(page.locator('#editMenuList')).toBeHidden();await expect(page.locator('#editMenu')).toBeFocused();
 await page.keyboard.press('ArrowRight');await expect(page.locator('#arrangeMenu')).toBeFocused();
 await page.keyboard.press('ArrowDown');await expect(page.locator('#arrangeMenuList')).toBeVisible();
 await expect(page.locator('#menuAlignLeft')).toBeFocused();
 await page.keyboard.press('ArrowLeft');await expect(page.locator('#editMenuList')).toBeVisible();await expect(page.locator('#menuUndo')).toBeFocused();
 // Disabled items take focus too, so their reasons can be read: nothing has been copied, so ArrowDown from Copy lands on Paste (disabled).
 await page.keyboard.press('Escape');
 await page.locator('#editMenu').focus();await page.keyboard.press('ArrowDown');
 await expect(page.locator('#menuUndo')).toBeFocused();
 await page.keyboard.press('ArrowDown');await expect(page.locator('#menuRedo')).toBeFocused(); // Redo is on after the undo above
 await page.keyboard.press('ArrowDown');await expect(page.locator('#menuCut')).toBeFocused();
 await page.keyboard.press('ArrowDown');await expect(page.locator('#menuCopy')).toBeFocused();
 await page.keyboard.press('ArrowDown');await expect(page.locator('#menuPaste')).toBeFocused();await expect(page.locator('.menu-reason')).toHaveText('Copy something first');await page.keyboard.press('ArrowDown');await expect(page.locator('#menuDuplicate')).toBeFocused();
 await page.keyboard.press('End');await expect(page.locator('#menuDelete')).toBeFocused();
 await page.keyboard.press('ArrowDown');await expect(page.locator('#menuUndo')).toBeFocused();
 await page.keyboard.press('ArrowUp');await expect(page.locator('#menuDelete')).toBeFocused();
 await page.keyboard.press('Home');await expect(page.locator('#menuUndo')).toBeFocused();
 await page.keyboard.press('Tab');await expect(page.locator('#editMenuList')).toBeHidden();
 await expect(page.locator('#arrangeMenu')).toBeFocused();
 // Shortcut sheet: Tab stays inside the dialog, Escape closes it and focus returns to the ? button.
 await page.keyboard.press('Escape');await page.locator('#helpBtn').focus();await page.keyboard.press('Enter');
 await expect(page.locator('#keysDialog')).toBeVisible();
 for(let i=0;i<4;i++){await page.keyboard.press('Tab');expect(await page.evaluate(()=>document.getElementById('keysDialog').contains(document.activeElement))).toBe(true);}
 await page.keyboard.press('Shift+Tab');expect(await page.evaluate(()=>document.getElementById('keysDialog').contains(document.activeElement))).toBe(true);
 await page.keyboard.press('Escape');await expect(page.locator('#keysDialog')).toBeHidden();await expect(page.locator('#helpBtn')).toBeFocused();
 // Export dialog: same rules.
 await page.locator('#export').focus();await page.keyboard.press('Enter');await expect(page.locator('#exportDialog')).toBeVisible();
 for(let i=0;i<4;i++){await page.keyboard.press('Tab');expect(await page.evaluate(()=>document.getElementById('exportDialog').contains(document.activeElement))).toBe(true);}
 await page.keyboard.press('Escape');await expect(page.locator('#exportDialog')).toBeHidden();await expect(page.locator('#export')).toBeFocused();
 expect(errors).toEqual([]);
});

// Reload and accept the restore without any edit: the status compiles on its own and Export is enabled and downloads JEF.
test('restore: a reloaded design compiles without an edit, and Export works straight after restore',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#rect').click();await expect(page.locator('.object-row')).toHaveCount(1);
 await page.waitForTimeout(1200);
 await page.reload();await expect(page.locator('#restoreDialog')).toBeVisible();
 await page.locator('#restoreYes').click();await expect(page.locator('#restoreDialog')).toBeHidden();
 await expect(page.locator('.object-row')).toHaveCount(1);
 await expect(page.locator('#count')).toContainText('stitches');
 await expect(page.locator('#count')).not.toContainText('Compiling…');
 await expect(page.locator('#export')).not.toHaveAttribute('aria-disabled','true');
 const download=page.waitForEvent('download');await page.locator('#export').click();await pickFormat(page,'jef');await page.locator('#download').click();
 expect((await download).suggestedFilename()).toContain('.jef');
 expect(errors).toEqual([]);
});

// While the restore prompt is open the canvas behind it is blank, not the starter design; the starter loads only on Start fresh.
// The object count uses singular and plural forms.
test('restore prompt: blank canvas behind it, starter after Start fresh, and plural object counts',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#rect').click();await expect(page.locator('.object-row')).toHaveCount(1);
 await page.locator('#name').fill('Single badge');await page.locator('#name').press('Enter');await page.waitForTimeout(1200);
 await page.reload();await expect(page.locator('#restoreDialog')).toBeVisible();await expect(page.locator('#restoreYes')).toBeFocused();
 await expect(page.locator('#restoreInfo')).toContainText('1 object. Autosaved in this browser');await expect(page.locator('#restoreInfo')).not.toContainText('Unsaved changes');await expect(page.locator('#restoreInfo')).not.toContainText('1 objects');
 await expect(page.locator('.object-row')).toHaveCount(0);await expect(page.locator('#name')).not.toHaveValue('Botanical badge');
 await page.locator('#restoreNo').click();await page.locator('#discardDiscard').click();await expect(page.locator('#restoreDialog')).toBeHidden();
 await expect(page.locator('.object-row')).toHaveCount(5);await expect(page.locator('#name')).toHaveValue('Untitled design');
 await newDesign(page);await page.locator('#rect').click();await page.locator('#ellipse').click();await page.locator('#rect').click();await expect(page.locator('.object-row')).toHaveCount(3);
 await page.locator('#name').fill('Trio badge');await page.locator('#name').press('Enter');await page.waitForTimeout(1200);
 await page.reload();await expect(page.locator('#restoreDialog')).toBeVisible();await expect(page.locator('#restoreInfo')).toContainText('3 objects. Autosaved in this browser');
 await page.locator('#restoreYes').click();await expect(page.locator('#restoreDialog')).toBeHidden();await expect(page.locator('.object-row')).toHaveCount(3);await expect(page.locator('#name')).toHaveValue('Trio badge');
 expect(errors).toEqual([]);
});

// A discarded design is one undo step: Ctrl+Z brings back what New, Ctrl+N or Open replaced, objects and unsaved marker
// included. The starter design is clean, so New on it wipes it without a prompt and Undo still restores it.
test('discarded work comes back on Undo: clean New, New, Ctrl+N and Open',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await expect(page.locator('.object-row')).toHaveCount(5);await expect(page.locator('#unsavedMark')).toHaveCount(0);
 await page.locator('#new').click();await expect(page.locator('#discardDialog')).toBeHidden();await expect(page.locator('.object-row')).toHaveCount(0);
 await expect(page.locator('#undo')).toHaveAttribute('aria-label','Undo new design');
 await page.locator('#undo').click();await expect(page.locator('.object-row')).toHaveCount(5);await expect(page.locator('#unsavedMark')).toHaveCount(0);
 await expect(page.locator('#undo')).toHaveAttribute('aria-label','Nothing to undo');
 await page.locator('#redo').click();await expect(page.locator('.object-row')).toHaveCount(0);await expect(page.locator('#unsavedMark')).toHaveCount(0);
 await page.locator('#undo').click();await expect(page.locator('.object-row')).toHaveCount(5);
 await page.locator('#rect').click();await expect(page.locator('.object-row')).toHaveCount(6);await expect(page.locator('#unsavedMark')).toHaveCount(1);
 await page.keyboard.press('Control+n');await expect(page.locator('#discardDialog')).toBeVisible();await page.locator('#discardDiscard').click();
 await expect(page.locator('.object-row')).toHaveCount(0);await expect(page.locator('#unsavedMark')).toHaveCount(0);
 await expect(page.locator('#undo')).toHaveAttribute('aria-label','Undo new design');
 await page.keyboard.press('Control+z');await expect(page.locator('.object-row')).toHaveCount(6);await expect(page.locator('#unsavedMark')).toHaveCount(1);
 await page.locator('#file').setInputFiles({name:'badge.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect x="10" y="10" width="40" height="30" fill="#527461"/></svg>')});
 await expect(page.locator('#discardDialog')).toBeVisible();await page.locator('#discardDiscard').click();await expect(page.locator('#discardDialog')).toBeHidden();
 await expect(page.locator('.object-row')).toHaveCount(1);
 await expect(page.locator('#undo')).toHaveAttribute('aria-label','Undo open file');
 await page.locator('#undo').click();await expect(page.locator('.object-row')).toHaveCount(6);await expect(page.locator('#unsavedMark')).toHaveCount(1);
 expect(errors).toEqual([]);
});

// The discarded design stays in the autosave slot until the next edit, so a reload still offers it back.
test('after a discard, a reload offers the discarded design until the next edit',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.locator('#rect').click();await page.locator('#ellipse').click();await expect(page.locator('.object-row')).toHaveCount(7);
 await page.locator('#name').fill('Kept badge');await page.locator('#name').press('Enter');await page.waitForTimeout(1000);
 await page.locator('#new').click();await expect(page.locator('#discardDialog')).toBeVisible();await page.locator('#discardDiscard').click();await expect(page.locator('.object-row')).toHaveCount(0);
 await page.waitForTimeout(1000);
 await page.reload();await expect(page.locator('#restoreDialog')).toBeVisible();await expect(page.locator('#restoreInfo')).toContainText('Kept badge');await expect(page.locator('#restoreInfo')).toContainText('7 objects');
 await page.locator('#restoreNo').click();await page.locator('#discardDiscard').click();await expect(page.locator('#restoreDialog')).toBeHidden();
 await page.locator('#rect').click();await expect(page.locator('.object-row')).toHaveCount(6);await page.waitForTimeout(1000);
 await page.reload();await expect(page.locator('#restoreDialog')).toBeVisible();await expect(page.locator('#restoreInfo')).toContainText('6 objects');
 expect(errors).toEqual([]);
});

// The leave-page prompt is the browser's own dialog, so the test records its type and accepts it.
test('autosave: a dirty design asks before the page closes; a clean one leaves without a prompt',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const dialogs=[];page.on('dialog',d=>{dialogs.push(d.type());d.accept();});
 await page.goto('/');await expect(page.locator('.object-row')).toHaveCount(5);
 await page.waitForTimeout(1200); // the start-up autosave write has run, so the design is clean and nothing is pending
 await page.reload();await expect(page.locator('.object-row')).toHaveCount(5);
 expect(dialogs).toEqual([]);
 await page.locator('#rect').click();await expect(page.locator('.object-row')).toHaveCount(6);
 await page.reload();
 expect(dialogs).toEqual(['beforeunload']);
 expect(errors).toEqual([]);
});

// The starter design has no edits, so clicking the logo right after load must not raise the leave-page prompt.
test('autosave: the starter design leaves at once with no prompt; an edited design still asks',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const dialogs=[];page.on('dialog',d=>{dialogs.push(d.type());d.accept();});
 for(let run=0;run<5;run++){
  await page.goto('/');await expect(page.locator('.object-row')).toHaveCount(5);
  await page.locator('.logo').click();await page.waitForURL(url=>new URL(url).pathname==='/');
 }
 expect(dialogs).toEqual([]);
 await page.goto('/');await expect(page.locator('.object-row')).toHaveCount(5);
 await page.locator('#rect').click();await expect(page.locator('.object-row')).toHaveCount(6);
 await page.locator('.logo').click();await page.waitForURL(url=>new URL(url).pathname==='/');
 expect(dialogs).toEqual(['beforeunload']);
 expect(errors).toEqual([]);
});

test('autosave: a design too large to autosave shows one warning, not one per edit',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 const skipped=page.locator('#toast .toast-item',{hasText:'too large to autosave'});
 await page.goto('/');await newDesign(page);
 const big={...initialDocument(),name:'Big',objects:[],padding:'x'.repeat(4_600_000)};
 await page.locator('#file').setInputFiles({name:'big.welcome',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(big))});
 await expect(page.locator('#name')).toHaveValue('Big');
 await expect(skipped).toHaveCount(0);
 await page.locator('#rect').click();await expect(skipped).toHaveCount(1);
 await expect(skipped).toHaveAttribute('role','alert');
 await page.locator('#ellipse').click();await page.waitForTimeout(1200);
 await expect(skipped).toHaveCount(1);
 expect(await page.evaluate(()=>localStorage.getItem('welcome.autosave:'+sessionStorage.getItem('welcome.tabId')))).toBeNull();
 expect(errors).toEqual([]);
});

test('Escape cancels an object or node drag without recording an undo entry',async({page})=>{page.on('dialog',d=>d.accept());
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await newDesign(page);
 // Object drag: Escape mid-drag puts the rectangle back, keeps the selection, and the release commits nothing.
 await page.locator('#rect').click();await expect(page.locator('.object-row')).toHaveCount(1);
 const id=await page.locator('.object-row.selected').getAttribute('data-id'),shape=page.locator(`#shapes [data-id="${id}"]`);
 const x0=await shape.getAttribute('x'),b=await shape.boundingBox(),sx=b.x+b.width/2,sy=b.y+b.height/2;
 await page.mouse.move(sx,sy);await page.mouse.down();await page.mouse.move(sx+60,sy+30,{steps:4});
 await expect(page.locator('#shapes [data-id="'+id+'"]')).toHaveAttribute('transform',/translate/);
 await page.keyboard.press('Escape');
 await expect(page.locator('.object-row.selected')).toHaveCount(1);
 await page.mouse.up();
 await expect(page.locator(`#shapes [data-id="${id}"]`)).toHaveAttribute('x',x0);
 await expect(page.locator(`#shapes [data-id="${id}"]`)).not.toHaveAttribute('transform',/translate/);
 // With no drag in progress, Escape clears the selection as before.
 await page.keyboard.press('Escape');await expect(page.locator('.object-row.selected')).toHaveCount(0);
 // The last undo entry is still the rectangle's creation, not the cancelled drag.
 await page.locator('#undo').click();await expect(page.locator('.object-row')).toHaveCount(0);
 await page.locator('#redo').click();await expect(page.locator('.object-row')).toHaveCount(1);
 await page.locator('#undo').click();await expect(page.locator('.object-row')).toHaveCount(0);

 // Node drag: an imported path, edited with Enter, is dragged by one node and cancelled with Escape.
 await page.locator('#file').setInputFiles({name:'escape.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M20 20 L80 20 L50 70 Z" fill="#527461"/></svg>')});
 if(await page.locator('#discardDialog[open]').count())await page.locator('#discardDiscard').click();
 await expect(page.locator('.object-row')).toHaveCount(1);await page.locator('.object-row').first().click();await expect(page.locator('.path-node')).toHaveCount(0);
 await page.keyboard.press('Enter');await expect(page.locator('.path-node').first()).toBeAttached();
 const rowsBeforeNodeDrag=await page.locator('.object-row').count();
 const node=page.locator('.path-node').last(),cx0=await node.getAttribute('cx'),cy0=await node.getAttribute('cy'),nb=await node.boundingBox();
 const nx=nb.x+nb.width/2,ny=nb.y+nb.height/2;
 await page.mouse.move(nx,ny);await page.mouse.down();await page.mouse.move(nx+30,ny+15,{steps:4});
 await page.keyboard.press('Escape');
 await page.mouse.up();
 await expect(page.locator('.path-node').last()).toHaveAttribute('cx',cx0);
 await expect(page.locator('.path-node').last()).toHaveAttribute('cy',cy0);
 // The Escape only cancelled the drag, so the node stays selected; the undo entry is the import, not a move.
 await expect(page.locator('.path-node.selected-node')).toHaveCount(1);
 await page.locator('#undo').click();await expect(page.locator('.object-row')).toHaveCount(rowsBeforeNodeDrag-1);
 expect(errors).toEqual([]);
});

// Every visible or hidden label in the editor, read as its own text: the direct text nodes of one element, joined.
// A label that React splits into several text nodes (for example "Stitch length (" and "mm)") is one label here, so a
// fragment that never matches its glossary key is caught as the English key it should have been.
test('Spanish editor shows no English label from the EN table',async({page})=>{
 await page.goto('/?lang=es');await expect(page.locator('#rect')).toBeVisible();
 const english=Object.keys(ES).filter(k=>!k.includes('{')&&ES[k]!==k);
 const leftovers=await page.evaluate(keys=>{
  const set=new Set(keys),found=new Set(),norm=s=>s.replace(/\s+/g,' ').trim();
  for(const el of document.body.querySelectorAll('*')){
   if(['SCRIPT','STYLE','TEXTAREA','CODE'].includes(el.nodeName))continue;
   const own=norm([...el.childNodes].filter(n=>n.nodeType===3).map(n=>n.nodeValue).join(''));
   if(set.has(own))found.add(own);
   for(const a of ['title','aria-label','data-tooltip','placeholder']){const v=norm(el.getAttribute(a)||'');if(set.has(v))found.add(v);}
  }
  return [...found].sort();
 },english);
 expect(leftovers).toEqual([]);
});

test('save: one Save and one Save As, with the same names on the toolbar, File menu and shortcut sheet, and the status names the file',async({page})=>{page.on('dialog',d=>d.accept());
 await page.goto('/');
 // Toolbar: the tooltip names the action and its shortcut (Cmd+S on macOS, Ctrl+S elsewhere).
 await expect(page.locator('#save')).toHaveAttribute('title',/^Save \((Ctrl\+S|Cmd\+S|⌘S)\)$/);
 await expect(page.locator('#save')).toHaveAttribute('data-tooltip',/^Save \((Ctrl\+S|Cmd\+S|⌘S)\)$/);
 await expect(page.locator('#save')).not.toHaveAttribute('title',/project/i);
 // File menu: the same two names.
 await page.locator('#fileMenu').click();
 await expect(page.locator('#menuSave > span')).toHaveText('Save');
 await expect(page.locator('#menuSaveAs > span')).toHaveText('Save As');
 await page.locator('#fileMenu').click();
 // Shortcut sheet: the same two names, bound to Save and Save As (Ctrl or ⌘, depending on the platform).
 await page.locator('#helpBtn').click();
 await expect(page.locator('#keysList kbd').filter({hasText: /^(Ctrl\+S|⌘S)$/}).locator('xpath=following-sibling::span[1]')).toHaveText('Save');
 await expect(page.locator('#keysList kbd').filter({hasText: /^(Ctrl\+Shift\+S|⇧⌘S)$/}).locator('xpath=following-sibling::span[1]')).toHaveText('Save As');
 await page.keyboard.press('Escape');
 // Saving names the file it wrote to in the status text.
 const download=page.waitForEvent('download');await page.locator('#fileMenu').click();await page.locator('#menuSave').click();const file=await download;
 expect(file.suggestedFilename()).toMatch(/\.welcome$/);
 await expect(page.locator('#savedStatus')).toHaveAttribute('aria-label',new RegExp(file.suggestedFilename().replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
});

// Clicking the centre of outline lettering selects it, including the open counter of an O or A (the click is inside the
// glyph, not on its stroke). Each glyph is placed alone so the centre of the object is the centre of that glyph.
test('clicking the center of an outline glyph selects the lettering, counter included',async({page})=>{page.on('dialog',d=>d.accept());const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await newDesign(page);
 for(const glyph of ['O','A']){
  await page.locator('#letter').click();await page.locator('#font').selectOption('ttf/anton');await page.keyboard.type(glyph);await page.keyboard.press('Tab');
  await expect(page.locator('.object-row').first()).toContainText(`Text "${glyph}"`);
  await page.keyboard.press('Escape');await page.mouse.click(5,5);await expect(page.locator('#selected')).toContainText('Select an object');
  const g=await page.locator('#shapes > g.shape').first().boundingBox();
  await page.mouse.click(g.x+g.width/2,g.y+g.height/2);
  await expect(page.locator('#selected'),glyph).toContainText(`Text "${glyph}"`);
  await page.keyboard.press('Escape');await page.mouse.click(5,5);
  await page.locator('.object-row').first().click();await page.keyboard.press('Delete');
  await expect(page.locator('.object-row')).toHaveCount(0);
 }
 expect(errors).toEqual([]);
});

// Add rectangle and Add ellipse select the new shape, so the inspector shows its thread and stitch controls, and the hint
// names the default 24 × 16 mm size.
test('add rectangle and add ellipse select the new shape and say where it went',async({page})=>{page.on('dialog',d=>d.accept());const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await newDesign(page);
 await page.locator('#rect').click();
 await expect(page.locator('#selected')).toContainText('Rectangle');
 await expect(page.locator('#selHint')).toBeHidden();
 await expect(page.locator('#thread')).toBeVisible();
 await expect(page.locator('#toast')).toContainText('Rectangle added, 24 × 16 mm');
 await page.keyboard.press('Escape');await page.locator('#ellipse').click();
 await expect(page.locator('#selected')).toContainText('Ellipse');
 await expect(page.locator('#selHint')).toBeHidden();
 await expect(page.locator('#thread')).toBeVisible();
 await expect(page.locator('#toast')).toContainText('Ellipse added beside the others, 24 × 16 mm');
 expect(errors).toEqual([]);
});

// Successive adds with no drag: each new shape gets its own free slot near the hoop centre, so three adds
// leave three shapes on screen that do not overlap, and the toast on the second add says it went beside the others.
test('three adds with no drag leave three shapes that do not overlap',async({page})=>{page.on('dialog',d=>d.accept());const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await newDesign(page);
 await page.locator('#rect').click();await page.keyboard.press('Escape');
 await page.locator('#ellipse').click();
 await expect(page.locator('#toast')).toContainText('Ellipse added beside the others');await page.keyboard.press('Escape');
 await page.locator('#rect').click();
 await expect(page.locator('#toast')).toContainText('Rectangle added beside the others');await page.keyboard.press('Escape');
 const boxes=await page.locator('#shapes [data-id]').evaluateAll(els=>els.map(el=>{const r=el.getBoundingClientRect();return {x0:r.left,y0:r.top,x1:r.right,y1:r.bottom};}));
 expect(boxes).toHaveLength(3);
 for(let i=0;i<3;i++)for(let j=i+1;j<3;j++){const a=boxes[i],b=boxes[j];
  const overlaps=a.x0<b.x1&&b.x0<a.x1&&a.y0<b.y1&&b.y0<a.y1;expect(overlaps,`shapes ${i} and ${j} overlap`).toBe(false);}
 expect(errors).toEqual([]);
});

test('thread picker returns focus to its button after a pick, Add and Escape; the button has a tooltip',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);await page.locator('#rect').click();
 const btn=page.locator('#thread + .thread-btn');
 await expect(btn).toHaveAttribute('title',"Change this object's thread color");
 // Keyboard: open, pick a swatch with Enter, focus returns to the button
 await btn.focus();await page.keyboard.press('Enter');await expect(page.locator('#threadPop')).toBeVisible();
 await page.locator('#threadPop .thread-grid button[title="Red"]').focus();await page.keyboard.press('Enter');
 await expect(page.locator('#threadPop')).toBeHidden();await expect(btn).toBeFocused();await expect(page.locator('#thread')).toHaveValue('#c8281e');
 // Hex field and Use
 await btn.press('Enter');await openCustom(page);await page.locator('#threadPop input[type=text]').fill('#123abc');await page.getByRole('button',{name:'Add this colour',exact:true}).click();
 await expect(page.locator('#threadPop')).toBeHidden();await expect(btn).toBeFocused();await expect(page.locator('#thread')).toHaveValue('#123abc');
 // Escape closes without a change and returns focus
 await btn.press('Enter');await expect(page.locator('#threadPop')).toBeVisible();await page.keyboard.press('Escape');
 await expect(page.locator('#threadPop')).toBeHidden();await expect(btn).toBeFocused();await expect(page.locator('#thread')).toHaveValue('#123abc');
 // Swatch names keep title and aria-label
 await btn.press('Enter');await expect(page.locator('#threadPop .thread-grid button[title="Red"]')).toHaveAttribute('aria-label','Red');
 await page.keyboard.press('Escape');
 expect(errors).toEqual([]);
});

test('Enter on the focused Thread button opens the color picker without starting node edit',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);await page.locator('#rect').click();
 const btn=page.locator('#thread + .thread-btn');await btn.focus();await page.keyboard.press('Enter');
 await expect(page.locator('#threadPop')).toBeVisible();await expect(page.locator('.path-node')).toHaveCount(0);
 await page.keyboard.press('Escape');await btn.focus();await page.keyboard.press('Space');
 await expect(page.locator('#threadPop')).toBeVisible();await expect(page.locator('.path-node')).toHaveCount(0);
 expect(errors).toEqual([]);
});

test('Enter on the export format select only chooses; Escape closes the export dialog without a download',async({page})=>{
 await page.goto('/');
 let downloads=0;page.on('download',()=>{downloads++;});
 await page.locator('#export').click();await expect(page.locator('#exportDialog')).toBeVisible();
 await pickFormat(page,'dst');await page.locator('#format').focus();await page.keyboard.press('Enter');
 await page.waitForTimeout(600);
 expect(downloads).toBe(0);await expect(page.locator('#exportDialog')).toBeVisible();await expect(page.locator('#format')).toHaveValue('dst');
 await page.keyboard.press('Escape');await expect(page.locator('#exportDialog')).toBeHidden();expect(downloads).toBe(0);
});

test('blank document: export looks disabled, its reason is its tooltip, and keyboard users reach it',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 let downloads=0;page.on('download',()=>{downloads++;});
 await page.goto('/');await newDesign(page);
 await expect(page.locator('#objects .object-row')).toHaveCount(0);
 const btn=page.locator('#export');
 await expect(btn).toHaveAttribute('aria-disabled','true');
 await expect(btn).toHaveAttribute('aria-describedby','exportReason');
 await expect(page.locator('#exportReason')).toHaveText('Add an object to export');
 // Tab from the top of the page until focus lands on the export button (aria-disabled keeps it focusable).
 await page.evaluate(()=>document.activeElement?.blur());
 let reached=false;
 for(let i=0;i<80&&!reached;i++){await page.keyboard.press('Tab');reached=await page.evaluate(()=>document.activeElement?.id==='export');}
 expect(reached).toBe(true);
 const m=await page.evaluate(()=>{
  const parse=s=>{const p=s.match(/rgba?\(([^)]+)\)/)[1].split(',').map(parseFloat);return {r:p[0],g:p[1],b:p[2],a:p.length>3?p[3]:1};};
  const lum=({r,g,b})=>{const c=[r,g,b].map(v=>{v/=255;return v<=0.03928?v/12.92:((v+0.055)/1.055)**2.4;});return 0.2126*c[0]+0.7152*c[1]+0.0722*c[2];};
  const ratio=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05);};
  // Effective background: composite the translucent layers from the element outward over white.
  const bgOf=el=>{const layers=[];for(let e=el;e;e=e.parentElement){const c=parse(getComputedStyle(e).backgroundColor);if(c.a>0){layers.push(c);if(c.a===1)break;}}let base={r:255,g:255,b:255};for(const c of layers.reverse())base={r:c.r*c.a+base.r*(1-c.a),g:c.g*c.a+base.g*(1-c.a),b:c.b*c.a+base.b*(1-c.a)};return base;};
  const btn=document.querySelector('#export'),reason=document.querySelector('#exportReason'),split=btn.parentElement;
  const label=parse(getComputedStyle(btn).color);
  const rb=reason.getBoundingClientRect(),sb=split.getBoundingClientRect();
  return {
   labelRatio:ratio(label,bgOf(btn)),
   reasonRatio:ratio(parse(getComputedStyle(reason).color),bgOf(reason)),
   reasonDrawn:rb.width>1&&rb.height>1,
   fill:getComputedStyle(split).backgroundColor,
  };
 });
 expect(m.reasonDrawn,'the reason is screen-reader text, not drawn beside Export').toBe(false);
 await expect(btn).toHaveAttribute('data-tooltip','Add an object to export');
 expect(m.labelRatio).toBeGreaterThanOrEqual(4.5);
 // Activating the disabled export does nothing: no dialog, no download.
 await page.keyboard.press('Enter');
 await page.waitForTimeout(300);
 await expect(page.locator('#exportDialog')).toBeHidden();
 expect(downloads).toBe(0);
 expect(errors).toEqual([]);
});

// Layer rows are buttons with a pressed state: Enter or Space selects, and Hide and Lock are their own buttons, reached with Tab.
test('sewing order: a row selects from the keyboard, and its Hide and Lock toggle from the keyboard',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 await page.locator('#rect').click();await page.locator('.object-row').first().locator('.row-name').dblclick();await page.locator('.row-rename').fill('Wildflower');await page.locator('.row-rename').press('Enter');
 // A second object, so the first (Wildflower) starts unselected: a new object is selected when drawn.
 await page.locator('#ellipse').click();await expect(page.locator('.object-row')).toHaveCount(2);
 const row=page.getByRole('button',{name:/^Wildflower/});
 const focused=async loc=>loc.evaluate(el=>el===document.activeElement);
 for(let i=0;i<150&&!(await focused(row));i++)await page.keyboard.press('Tab');
 await expect(row).toBeFocused();
 await expect(row).toHaveAttribute('aria-pressed','false');
 await page.keyboard.press('Enter');
 await expect(row).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('#selected')).toContainText('Wildflower');
 await expect(page.locator('#selHint')).toBeHidden();
 await page.keyboard.press('Tab');
 const hide=page.getByRole('button',{name:'Hide Wildflower'});
 await expect(hide).toBeFocused();
 await expect(hide).toHaveAttribute('aria-pressed','false');
 await page.keyboard.press('Enter');
 await expect(hide).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('.object-row.is-hidden')).toHaveCount(1);
 await page.keyboard.press(' ');
 await expect(hide).toHaveAttribute('aria-pressed','false');
 await expect(page.locator('.object-row.is-hidden')).toHaveCount(0);
 await page.keyboard.press('Tab');
 const lock=page.getByRole('button',{name:'Lock Wildflower'});
 await expect(lock).toBeFocused();
 await expect(lock).toHaveAttribute('aria-pressed','false');
 await page.keyboard.press(' ');
 await expect(lock).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('.object-row.is-locked')).toHaveCount(1);
 // The row keeps its selected state, and its name is the object's, not its controls'.
 await expect(row).toHaveAttribute('aria-pressed','true');
 await expect(row).toHaveAccessibleName(/^Wildflower/);
 await expect(row).not.toHaveAccessibleName(/Hide|Lock/);
 expect(errors).toEqual([]);
});

test('Escape or Enter closing the lettering box returns focus to Add lettering, and Tab moves on from there',async({page})=>{
 page.on('dialog',d=>d.accept());
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await newDesign(page);
 const activeId=()=>page.evaluate(()=>document.activeElement?.id||document.activeElement?.tagName);
 // Escape cancels a new lettering box: focus must not fall back to BODY, and the next Tab continues from Add lettering.
 await page.locator('#letter').click();await expect(page.locator('#canvasText')).toBeFocused();await page.keyboard.type('ROSES');
 await page.keyboard.press('Escape');await expect(page.locator('#canvasText')).toHaveCount(0);
 expect(await activeId()).toBe('letter');expect(await activeId()).not.toBe('BODY');
 await page.keyboard.press('Tab');await expect(page.locator('#line')).toBeFocused();
 // Enter commits and returns focus to the same control.
 await page.locator('#letter').click();await page.keyboard.type('FOX');await page.keyboard.press('Enter');
 await expect(page.locator('#canvasText')).toHaveCount(0);expect(await activeId()).toBe('letter');
 await page.keyboard.press('Tab');await expect(page.locator('#line')).toBeFocused();
 expect(errors).toEqual([]);
});

test('an open lettering box shows a caption saying Enter or a click outside saves; it is gone after commit',async({page})=>{page.on('dialog',d=>d.accept());const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');await newDesign(page);await page.locator('#letter').click();await expect(page.locator('#canvasText')).toBeFocused();await expect(page.locator('#canvasText')).toHaveAttribute('aria-label','Edit text content');const hint=page.locator('#canvasTextHint');await expect(hint).toBeVisible();await expect(hint).toContainText('Enter or clicking outside saves the text. Escape cancels.');await expect(page.locator('#canvasText')).toHaveAttribute('aria-describedby','canvasTextHint');const tb=await page.locator('.canvas .floating').boundingBox();const hb=await hint.boundingBox();expect(hb.y).toBeGreaterThan(tb.y+tb.height);await page.keyboard.type('HI');await page.keyboard.press('Enter');await expect(page.locator('#canvasText')).toHaveCount(0);await expect(hint).toHaveCount(0);await expect(page.locator('.object-row').first()).toContainText('Text "HI"');expect(errors).toEqual([]);});

test('Ctrl+A and Command+A select all lettering text, on a fresh object and an existing one',async({page})=>{page.on('dialog',d=>d.accept());const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');await newDesign(page);
 // Fresh object: the on-canvas box opens with the placeholder; Ctrl+A then typing replaces it.
 await page.locator('#letter').click();await expect(page.locator('#canvasText')).toBeFocused();await page.keyboard.press('Control+a');await page.keyboard.type('Hi');await expect(page.locator('#canvasText')).toHaveValue('Hi');await page.keyboard.press('Enter');await expect(page.locator('.object-row').first()).toContainText('Text "Hi"');
 // Existing object, panel field: Ctrl+A then typing replaces the text; Command+A does the same.
 await page.locator('#letteringText').focus();await page.keyboard.press('Control+a');await page.keyboard.type('Yo');await expect(page.locator('#letteringText')).toHaveValue('Yo');await page.keyboard.press('Tab');await expect(page.locator('.object-row').first()).toContainText('Text "Yo"');
 await page.locator('#letteringText').focus();await page.keyboard.press('Meta+a');await page.keyboard.type('Ok');await expect(page.locator('#letteringText')).toHaveValue('Ok');await page.keyboard.press('Tab');await expect(page.locator('.object-row').first()).toContainText('Text "Ok"');
 // Existing object, on-canvas box: double-click opens it, Ctrl+A then typing replaces the text.
 const t=page.locator('#shapes g.shape').first(),tb=await t.boundingBox();await page.mouse.dblclick(tb.x+tb.width/2,tb.y+tb.height/2);await expect(page.locator('#canvasText')).toBeFocused();await page.keyboard.press('Control+a');await page.keyboard.type('Fox');await expect(page.locator('#canvasText')).toHaveValue('Fox');await page.keyboard.press('Escape');
 expect(errors).toEqual([]);});
test('design canvas is a Tab stop: an object selected by keyboard focus moves with arrow keys, Escape deselects',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('/');await newDesign(page);
 await page.locator('#rect').click();await expect(page.locator('.object-row.selected')).toHaveCount(1);
 const pos=async()=>({x:Number(await page.locator('#posX').inputValue()),y:Number(await page.locator('#posY').inputValue())});
 // Tab from the page reaches the design canvas, which has a role and a name
 let reached=false;for(let i=0;i<150&&!reached;i++){await page.keyboard.press('Tab');reached=await page.evaluate(()=>document.activeElement?.id==='art');}
 expect(reached).toBe(true);
 await expect(page.locator('#art')).toHaveAttribute('role','application');await expect(page.locator('#art')).toHaveAttribute('aria-label',/^Design canvas, /);
 // arrow keys move the selected object by 1 mm; Shift+arrow by the existing 5 mm nudge step
 const p0=await pos();
 await page.keyboard.press('ArrowRight');const p1=await pos();expect(p1.x).toBeCloseTo(p0.x+1,1);expect(p1.y).toBeCloseTo(p0.y,1);
 await page.keyboard.press('Shift+ArrowDown');const p2=await pos();expect(p2.x).toBeCloseTo(p1.x,1);expect(p2.y).toBeCloseTo(p1.y+5,1);
 // Escape deselects
 await page.keyboard.press('Escape');await expect(page.locator('.object-row.selected')).toHaveCount(0);
 expect(errors).toEqual([]);
});

// Tab from the top of the page reaches the first drawing tool within one stop: the skip link. Before it, Tab passed
// about 28 stops through the object list and the hoop fields. The agreed limit is one stop before the tool.
test('Tab reaches the first drawing tool within one stop of the top of the page, via the skip link',async({page})=>{const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');
 const AGREED_MAX_STOPS_BEFORE_TOOL=1;
 const focusId=()=>page.evaluate(()=>document.activeElement?.id||document.activeElement?.className||'');
 let stops=0;
 while(await focusId()!=='select'){
  if(stops>AGREED_MAX_STOPS_BEFORE_TOOL)break;
  await page.keyboard.press('Tab');stops++;
  if(await page.evaluate(()=>document.activeElement?.classList.contains('skip-link')))await page.keyboard.press('Enter');
 }
 expect(stops).toBeLessThanOrEqual(AGREED_MAX_STOPS_BEFORE_TOOL);
 expect(await focusId()).toBe('select');
 expect(errors).toEqual([]);
});

test('a keyboard user Tabs from Add lettering to the lettering object, Enter opens its text selected, Shift+Tab returns to the object',async({page})=>{
 page.on('dialog',d=>d.accept());const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await newDesign(page);
 await page.locator('#letter').click();await page.keyboard.type('FOX');await page.keyboard.press('Enter');
 await expect(page.locator('#letter')).toBeFocused();await expect(page.locator('.object-row.selected')).toHaveCount(1);
 // Tab from Add lettering reaches the object's selection handle (the first handle, after the canvas) with a visible focus ring.
 for(let i=0;i<40;i++){await page.keyboard.press('Tab');if(await page.evaluate(()=>document.activeElement?.classList.contains('sel-handle')))break;}
 await expect(page.locator('.sel-handle').first()).toBeFocused();
 expect(await page.evaluate(()=>getComputedStyle(document.activeElement).outlineStyle)).not.toBe('none');
 // Enter on the focused handle opens the lettering box focused, with its text selected.
 await page.keyboard.press('Enter');
 await expect(page.locator('#canvasText')).toBeFocused();await expect(page.locator('#canvasText')).toHaveAttribute('aria-label','Edit text content');
 expect(await page.evaluate(()=>[document.activeElement.selectionStart,document.activeElement.selectionEnd])).toEqual([0,3]);
 // Shift+Tab from the box commits the text and returns to the same object, not to BODY.
 await page.keyboard.press('Shift+Tab');
 await expect(page.locator('#canvasText')).toHaveCount(0);
 await expect(page.locator('.sel-handle').first()).toBeFocused();
 await expect(page.locator('.object-row').first()).toContainText('Text "FOX"');
 // The object is still selected, so Enter reopens its text again.
 await page.keyboard.press('Enter');await expect(page.locator('#canvasText')).toBeFocused();
 expect(errors).toEqual([]);
});

// Focus after adding a shape from the keyboard. Add rectangle is a Tab stop; the first Stitch type control is the
// first enabled radio in the Stitch type group. Tab stops counted from Add rectangle are measured below; the target in the issue
// was 8, and the path from the tool row is not that short, so the I shortcut is the documented short path.
test('keyboard add moves focus to the new shape\'s Stitch type control; I focuses it; the toast is a polite live region',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto('/');await newDesign(page);
 await expect(page.locator('#toast')).toHaveAttribute('aria-live','polite');
 const stitchFocused=()=>page.evaluate(()=>!!document.activeElement?.closest('.form-choice'));
 // Count Tab stops from Add rectangle to the first Stitch type control (an object must be selected for those controls to show).
 await page.locator('#rect').click();await expect(page.locator('.object-row.selected')).toHaveCount(1);
 await page.locator('#rect').focus();
 let stops=0;while(!(await stitchFocused())&&stops<140){await page.keyboard.press('Tab');stops++;}
 expect(await stitchFocused()).toBe(true);
 console.log(`Tab stops from Add rectangle to Stitch type: ${stops}`);
 // I focuses the selected object's Stitch type control from anywhere outside a field.
 await page.locator('.design-canvas, #art').first().focus().catch(()=>{});await page.evaluate(()=>document.activeElement?.blur());
 await page.keyboard.press('i');expect(await stitchFocused()).toBe(true);
 await expect(page.locator('#typeChoice')).toBeFocused();
 // A keyboard add of a rectangle: focus lands on the new shape's Stitch type control and a toast is announced.
 await page.locator('#rect').focus();await page.keyboard.press('Enter');
 await expect(page.locator('.object-row')).toHaveCount(2);
 await expect.poll(stitchFocused).toBe(true);
 await expect(page.locator('#toast .toast-item').first()).toBeAttached();
 expect(errors).toEqual([]);
});

// The format select must receive its arrow keys: the page's own handlers leave them alone. Headless Chromium on macOS does not
// change the select's value on ArrowDown (the native list popup takes the key, and headless has no popup), so the value is not
// asserted here; what the page controls is whether the key is cancelled before the select sees it.
test('the export format select does not cancel its arrow keys',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');await newDesign(page);
 await page.locator('#rect').click();await expect(page.locator('.object-row')).toHaveCount(1);
 await page.locator('#export').click();await expect(page.locator('#format')).toBeVisible();
 await page.locator('#format').focus();
 // Read defaultPrevented on window, the last stop of the bubble path, so every page handler has run by then.
 await page.evaluate(()=>{window.__fmtPrevented=null;window.addEventListener('keydown',e=>{if(e.key==='ArrowDown')window.__fmtPrevented=e.defaultPrevented;},{once:true});});
 await page.keyboard.press('ArrowDown');
 expect(await page.evaluate(()=>window.__fmtPrevented)).toBe(false);
 expect(errors).toEqual([]);
});

test('sewing-order list: Shift selects a range, Ctrl or Cmd adds or removes one row, and a batch edit applies to the range',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');page.on('dialog',d=>d.accept());await newDesign(page);
 for(let i=0;i<6;i++){await page.locator('#rect').click();await page.locator('#posX').fill(String(-60+i*20));await page.locator('#posX').press('Tab');await page.locator('#posY').fill('-10');await page.locator('#posY').press('Tab');}
 const rows=page.locator('.object-row'),selected=page.locator('.object-row.selected');
 await expect(rows).toHaveCount(6);
 await rows.nth(0).click();await expect(selected).toHaveCount(1);
 await rows.nth(3).click({modifiers:['Shift']});await expect(selected).toHaveCount(4);
 for(const i of [0,1,2,3]) await expect(rows.nth(i)).toHaveClass(/selected/);
 await expect(page.getByText('4 objects selected')).toBeVisible();
 await rows.nth(1).click({modifiers:['ControlOrMeta']});await expect(selected).toHaveCount(3);await expect(rows.nth(1)).not.toHaveClass(/selected/);
 await rows.nth(5).click({modifiers:['ControlOrMeta']});await expect(selected).toHaveCount(4);await expect(rows.nth(5)).toHaveClass(/selected/);
 await expect(page.getByText('4 objects selected')).toBeVisible();
 // A batch edit on the selection reaches every selected object (the anchor is still row 1, so Shift now runs from it).
 await rows.nth(0).click();await rows.nth(2).click({modifiers:['Shift']});await expect(selected).toHaveCount(3);
 const before=await page.locator('#angle').inputValue();await page.locator('#angle').fill('30');await page.locator('#angle').press('Tab');
 await rows.nth(4).click();await expect(page.locator('#angle')).not.toHaveValue('30');await rows.nth(1).click();await expect(page.locator('#angle')).toHaveValue('30');await rows.nth(2).click({modifiers:['ControlOrMeta']});await rows.nth(0).click({modifiers:['ControlOrMeta']});expect(before).not.toBe('30');
 expect(errors).toEqual([]);
});

test('export dialog groups machine formats apart from print and vector outputs',async({page})=>{
 await page.goto('/');
 await page.locator('#rect').click();
 await page.locator('#export').click();
 const groups=page.locator('#format optgroup');
 await expect(groups).toHaveCount(2);
 await expect(groups.nth(0)).toHaveAttribute('label','Machine embroidery formats');
 await expect(groups.nth(1)).toHaveAttribute('label','Print and vector');
 await page.locator('#format').selectOption('__more_formats__');
 await expect(groups.nth(0).locator('option')).toHaveCount(13);
 await expect(groups.nth(1).locator('option')).toHaveText(['SVG · vector design','Print template','Appliqué templates','DXF · paths (CAD)']);
});

test('a selected imported run path reports its W and H in the transform panel',async({page})=>{
 page.on('dialog',d=>d.accept());await page.goto('/');await newDesign(page);
 // A stroke-only path with no stroke-width imports as a running stitch. In the 0..100 viewBox it spans x 10..60 and y 10..40,
 // which the importer scales to 110/100 mm: 55 mm wide, 33 mm tall, its top-left at (-44, -44).
 await page.locator('#file').setInputFiles({name:'run.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M10 10 L60 10 L60 40" stroke="#527461" fill="none"/></svg>')});
 await page.locator('.object-row').filter({hasText:'Imported path'}).click();
 const num=async id=>Number(await page.locator(id).inputValue());
 expect(Math.abs(await num('#sizeW')-55)).toBeLessThanOrEqual(0.1);
 expect(Math.abs(await num('#sizeH')-33)).toBeLessThanOrEqual(0.1);
 expect(Math.abs(await num('#posX')-(-44))).toBeLessThanOrEqual(0.1);
 expect(Math.abs(await num('#posY')-(-44))).toBeLessThanOrEqual(0.1);
});

test('a batch row spacing edit on two objects is one undo step named for the batch',async({page})=>{page.on('dialog',d=>d.accept());await page.goto('/');await newDesign(page);
 await page.locator('#rect').click();await page.locator('#rect').click();
 const rows=page.locator('.object-row');await expect(rows).toHaveCount(2);
 const readSpacing=async i=>{await rows.nth(i).click();return page.locator('#spacing').inputValue();};
 const before=[await readSpacing(0),await readSpacing(1)];
 await rows.nth(0).click();await rows.nth(1).click({modifiers:['Shift']});
 await page.locator('#spacing').fill('0.6');await page.locator('#spacing').press('Tab');
 await expect(page.locator('#undo')).toHaveAttribute('aria-label','Undo batch: row spacing on 2 objects');
 expect(await readSpacing(0)).toBe('0.6');expect(await readSpacing(1)).toBe('0.6');
 await page.locator('#undo').click();
 expect([await readSpacing(0),await readSpacing(1)]).toEqual(before);
 await expect(page.locator('#redo')).toHaveAttribute('aria-label','Redo batch: row spacing on 2 objects');
 await page.locator('#redo').click();
 expect(await readSpacing(0)).toBe('0.6');expect(await readSpacing(1)).toBe('0.6');
});

// Synthetic drops (a DataTransfer with one File, no OS drag): the handler must cancel the browser's default for every file
// drop, refuse pictures and other types with a message, and never lose unsaved work. Native OS drops are not tested here.
const dropFile=async(page,name,type,text)=>page.evaluate(([name,type,text])=>{
 const dt=new DataTransfer();dt.items.add(new File([text],name,{type}));
 for(const kind of ['dragenter','dragover']){window.dispatchEvent(new DragEvent(kind,{dataTransfer:dt,bubbles:true,cancelable:true}));}
 const drop=new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true});
 const notCancelled=window.dispatchEvent(drop);
 return {prevented:!notCancelled};
},[name,type,text]);
test('dropped files: indicator, SVG opens as an undoable step, pictures and other types are refused, unsaved work survives',async({page})=>{
 await page.goto('/');await newDesign(page);
 await page.locator('#rect').click();await expect(page.locator('.object-row')).toHaveCount(1);
 const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect x="10" y="10" width="40" height="30" fill="#527461"/><ellipse cx="70" cy="80" rx="5" ry="4" fill="#89a377"/><path d="M20 70 C30 50 40 90 80 60" stroke="#d9897e" fill="none"/></svg>';
 await page.evaluate(()=>{const dt=new DataTransfer();window.dispatchEvent(new DragEvent('dragenter',{dataTransfer:dt,bubbles:true,cancelable:true}));});
 await expect(page.locator('#dropIndicator')).toBeHidden(); // a drag with no files shows nothing
 await page.evaluate(()=>{const dt=new DataTransfer();dt.items.add(new File(['x'],'pic.png',{type:'image/png'}));window.dispatchEvent(new DragEvent('dragenter',{dataTransfer:dt,bubbles:true,cancelable:true}));});
 await expect(page.locator('#dropIndicator')).toBeVisible();
 await page.evaluate(()=>{const dt=new DataTransfer();dt.items.add(new File(['x'],'pic.png',{type:'image/png'}));window.dispatchEvent(new DragEvent('dragleave',{dataTransfer:dt,bubbles:true,cancelable:true}));});
 await expect(page.locator('#dropIndicator')).toBeHidden();

 // A picture is refused: the browser default is cancelled, the document is unchanged, and the toast says where pictures come from.
 expect((await dropFile(page,'logo.png','image/png','\x89PNG')).prevented).toBe(true);
 await expect(page.locator('#toast')).toContainText('Drop an SVG, or use Trace for a picture');
 await expect(page.locator('.object-row')).toHaveCount(1);await expect(page.locator('#discardDialog')).toBeHidden();
 await expect(page.locator('#toast')).toContainText('Drop an SVG, or use Trace for a picture');
 expect((await dropFile(page,'logo.jpg','image/jpeg','\xff\xd8')).prevented).toBe(true);
 await expect(page.locator('.object-row')).toHaveCount(1);

 // Another type names the accepted types and changes nothing.
 expect((await dropFile(page,'notes.txt','text/plain','hello')).prevented).toBe(true);
 await expect(page.locator('#toast')).toContainText('Drop an SVG, .welcome, .dxf or JSON file to open it.');
 await expect(page.locator('.object-row')).toHaveCount(1);

 // An SVG over unsaved work asks first; Cancel keeps the work.
 await dropFile(page,'badge.svg','image/svg+xml',svg);
 await expect(page.locator('#discardDialog')).toBeVisible();await page.locator('#discardDialog [data-close-control]').click();
 await expect(page.locator('.object-row')).toHaveCount(1);await expect(page.locator('#toast')).toContainText('Open canceled.');

 // Discard, then the SVG imports exactly as the File menu import does, and one Undo brings the discarded design back.
 await dropFile(page,'badge.svg','image/svg+xml',svg);
 await page.locator('#discardDiscard').click();
 await expect(page.locator('.object-row')).toHaveCount(3);
 await page.locator('#undo').click();await expect(page.locator('.object-row')).toHaveCount(1);
 await page.locator('#redo').click();await expect(page.locator('.object-row')).toHaveCount(3);
});

test('zoom bar Fit hoop shows the whole hoop in the canvas',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());await page.goto('/');await newDesign(page);
 const btn=page.locator('#zoomFit');await expect(btn).toHaveText('Fit hoop');await expect(btn).toHaveAttribute('title','Fit hoop');
 // Hoop bounds as the canvas draws them: the ring rectangle, in the same user units as the #art viewBox.
 const inside=async()=>{const v=await viewBox(page),r=page.locator('#hoopRing');const x=Number(await r.getAttribute('x')),y=Number(await r.getAttribute('y')),w=Number(await r.getAttribute('width')),h=Number(await r.getAttribute('height'));
  return x>=v[0]&&y>=v[1]&&x+w<=v[0]+v[2]&&y+h<=v[1]+v[3];};
 await page.locator('#hoopW').fill('260');await page.locator('#hoopW').press('Tab');await page.locator('#hoopH').fill('160');await page.locator('#hoopH').press('Tab');
 const box=await page.locator('.canvas').boundingBox();await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.wheel(0,-600);
 await expect.poll(async()=>(await viewBox(page))[2]).toBeLessThan(200);expect(await inside()).toBe(false);
 await btn.click();expect(await inside()).toBe(true);
 await page.locator('#zoomAll').click();await btn.click();expect(await inside()).toBe(true);
 expect(errors).toEqual([]);
});

test('Ctrl+Shift+E opens the export dialog, the same as the Export button',async({page})=>{
 await page.goto('/');
 await expect(page.locator('#exportDialog')).toBeHidden();
 await page.keyboard.press('Control+Shift+E');
 await expect(page.locator('#exportDialog h2')).toHaveText('Export');
 await page.keyboard.press('Escape');
 await expect(page.locator('#exportDialog')).toBeHidden();
});
// The command palette: ⌘K opens it, the list filters as you type, a run from it lands in Recent, and repeat-last-action re-runs
// the last undoable edit (and says so when there is none). Disabled commands stay listed, greyed out.
test('command palette: opens with its key, filters, runs into Recent, and repeat-last-action repeats the last edit',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());await page.goto('/');await newDesign(page);
 const rows=page.locator('.object-row'), palette=page.locator('#commandPalette'), items=page.locator('#commandPalette .palette-row');
 const open=APPLE_KEYS?'Meta+k':'Control+k', repeat=APPLE_KEYS?'Meta+Shift+y':'Control+Shift+y';
 // Nothing has run yet, so repeat-last-action says so instead of doing nothing silently.
 await page.keyboard.press(repeat);await expect(page.locator('#toast')).toContainText('No previous action to repeat.');
 await page.locator('#rect').click();await expect(rows).toHaveCount(1);
 // Copy needs a selection: with nothing selected it is listed but disabled.
 await page.keyboard.press('Escape');await page.keyboard.press(open);await expect(palette).toBeVisible();await expect(page.locator('#paletteInput')).toBeFocused();
 await expect(page.locator('#commandPalette .palette-heading').first()).toHaveText('All commands');
 await page.keyboard.type('copy');await expect(items).toHaveCount(2);await expect(items.first()).toHaveText(/^Copy/);await expect(items.first()).toHaveClass(/is-disabled/);
 await page.keyboard.press('Enter');await expect(palette).toBeVisible();
 // Filtering ignores case and matches anywhere in the label.
 await page.locator('#paletteInput').fill('TO FRONT');await expect(items.first()).toContainText('Bring to front');
 await page.keyboard.press('Escape');await expect(palette).toBeHidden();
 // Select the rectangle again; Duplicate then runs from the palette and becomes the Recent entry at the top.
 await rows.nth(0).click();await page.keyboard.press(open);await page.keyboard.type('duplicate');await page.keyboard.press('Enter');await expect(palette).toBeHidden();
 await expect(rows).toHaveCount(2);
 await page.keyboard.press(open);await expect(page.locator('#commandPalette .palette-heading').first()).toHaveText('Recent');
 await expect(items.first()).toContainText('Duplicate');
 await page.keyboard.press('Escape');
 await expect.poll(()=>page.evaluate(()=>document.activeElement?.id)).not.toBe('paletteInput');
 // Repeat-last-action re-runs Duplicate (the last undoable edit) and keeps it as the remembered command.
 await page.keyboard.press(repeat);await expect(rows).toHaveCount(3);
 expect(errors).toEqual([]);
});

// A 40-character lettering stays clear of the floating toolbar, its font preview is in the field colour,
// and the Text box shows the start of the string until it is focused.
test('long lettering stays clear of the floating toolbar and the Text box shows its start',async({page})=>{page.on('dialog',d=>d.accept());const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');await newDesign(page);await page.locator('#letter').click();
 const long='ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789ABCDEF';await page.locator('#font').selectOption('inkstitch/allegria20');await page.locator('#letteringText').fill(long);await page.locator('#letteringText').press('Tab');
 await expect(page.locator('.object-row').first()).toContainText(long.slice(0,24));
 await page.locator('#letteringText').evaluate(el=>el.blur());
 const box=page.locator('#letteringText');await expect.poll(()=>box.evaluate(el=>el.scrollTop)).toBe(0);
 // The text sits inside the canvas and clear of the floating toolbar, or the view has been moved so it is reachable.
 const shape=await page.locator('#shapes g.shape').first().boundingBox(),bar=await page.locator('.canvas .floating').boundingBox(),art=await page.locator('#art').boundingBox();
 expect(shape.x>=art.x&&shape.x+shape.width<=art.x+art.width&&shape.y>=art.y&&shape.y+shape.height<=art.y+art.height).toBe(true);
 const clear=shape.x+shape.width<=bar.x||shape.x>=bar.x+bar.width||shape.y+shape.height<=bar.y||shape.y>=bar.y+bar.height;expect(clear).toBe(true);
 // The font preview draws in the normal field colour, not the thread colour.
 const fills=await page.locator('#fontButtonPreview path').evaluateAll(ps=>ps.map(p=>p.getAttribute('fill')==='none'?p.getAttribute('stroke'):p.getAttribute('fill')));expect(fills.length).toBeGreaterThan(0);expect(new Set(fills)).toEqual(new Set(['#1d2925']));
 // Focused, the caret end is visible (the box scrolls to its end).
 await box.focus();await expect.poll(()=>box.evaluate(el=>Math.ceil(el.scrollTop+el.clientHeight)>=el.scrollHeight-1)).toBe(true);
 await page.locator('#letteringText').evaluate(el=>el.blur());await expect.poll(()=>box.evaluate(el=>el.scrollTop)).toBe(0);
 await page.screenshot({path:process.env.SHOT_205||'test-results/lettering-40-chars.png'});
 expect(errors).toEqual([]);
});

// At 1024 px the inspector sits below the canvas. The Properties button in the object list opens it (scrolled into view) and folds
// it away again; folding must not move the canvas or the object list, and the page goes back to where it was.
test('1024 px: Properties opens and folds the inspector without moving the canvas or the object list',async({page})=>{
 await page.setViewportSize({width:1024,height:680});await page.goto('/');
 await page.locator('.object-row').first().click();
 const toggle=page.locator('.inspector-toggle');await expect(toggle).toHaveAttribute('aria-expanded','true');
 const geo=()=>page.evaluate(()=>['.canvas','#objects'].map(s=>Math.round(document.querySelector(s).getBoundingClientRect().y)));
 const before=await geo();
 await toggle.click();await expect(toggle).toHaveAttribute('aria-expanded','false');await expect(page.locator('#type')).toBeHidden();
 expect(await geo()).toEqual(before);
 await toggle.click();await expect(toggle).toHaveAttribute('aria-expanded','true');await expect(page.locator('#type')).toBeVisible();
 await expect.poll(()=>page.evaluate(()=>Math.round(document.querySelector('#type').getBoundingClientRect().bottom))).toBeLessThanOrEqual(680);
 await toggle.click();await expect(toggle).toHaveAttribute('aria-expanded','false');
 expect(await geo()).toEqual(before);
});

test('inspector: every field starts on one control column at 1440 px',async({page})=>{
 await page.setViewportSize({width:1440,height:900});await page.goto('/');await newDesign(page);
 await page.locator('#rect').click();const b=await page.locator('.canvas').boundingBox();
 await page.mouse.move(b.x+b.width*.4,b.y+b.height*.4);await page.mouse.down();await page.mouse.move(b.x+b.width*.6,b.y+b.height*.6,{steps:5});await page.mouse.up();
 // The stitch type is a form row like the others: its button sits on the control column. The wide pickers (type, fill pattern,
 // thread, underlay, accordion curve) are exempt, as in the phone form.
 await expect(page.locator('#typeChoice')).toBeVisible();
 const cols=await page.locator('#inspector .form-row:visible:not(.form-row-switch):not(:has(.form-choice)):not(:has(.thread-btn)):not(:has(select#underlayType)):not(:has(select#accordionEase)) > .form-control').evaluateAll(cs=>cs.map(c=>{const r=c.getBoundingClientRect();return {left:Math.round(r.left),width:Math.round(r.width),label:c.closest('.form-row').querySelector('label')?.textContent};}));
 expect(cols.length).toBeGreaterThan(5);
 expect(new Set(cols.map(c=>c.left)).size,JSON.stringify(cols)).toBe(1);
 expect(new Set(cols.map(c=>c.width)).size,JSON.stringify(cols)).toBe(1);
 const inputs=await page.locator('#inspector .form-control input').evaluateAll(ins=>ins.map(i=>{const p=i.closest('#inspector').getBoundingClientRect();const r=i.getBoundingClientRect();return {right:Math.round(r.right),panelRight:Math.round(p.right)};}));
 expect(inputs.length).toBeGreaterThanOrEqual(4);for(const x of inputs) expect(x.right,JSON.stringify(inputs)).toBeLessThanOrEqual(x.panelRight);
});

test('new lettering stays selected after a stray canvas click, and typing goes to its text field; a later click deselects it',async({page})=>{page.on('dialog',d=>d.accept());const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');await newDesign(page);await page.locator('#letter').click();await expect(page.locator('#canvasText')).toBeFocused();await expect(page.locator('#selected')).toContainText('Text');const a=await page.locator('#art').boundingBox();await page.mouse.click(a.x+a.width*0.2,a.y+a.height/2);await expect(page.locator('#canvasText')).toHaveCount(0);await expect(page.locator('#selected')).toContainText('Text');await expect(page.locator('#letteringText')).toBeFocused();await page.keyboard.type('WE');await expect(page.locator('#letteringText')).toHaveValue('WE');await expect(page.locator('.object-row').first()).toContainText('Text "WE"');await page.mouse.click(a.x+a.width*0.2,a.y+a.height/2);await expect(page.locator('#selected')).not.toContainText('Text "WE"');expect(errors).toEqual([]);});

test('a tool hint ends with its step: closing a polygon and selecting it clears the path hint, and switching tool clears the line hint, and pressing on the canvas ends it',async({page})=>{
 page.on('dialog',d=>d.accept());await page.goto('/');await newDesign(page);
 const m=await page.evaluate(()=>{const m=document.querySelector('#art').getScreenCTM();return {a:m.a,d:m.d,e:m.e,f:m.f};}),at=(x,y)=>({x:m.a*x+m.e,y:m.d*y+m.f});
 const hints=()=>page.locator('#toast .toast-item');
 await page.locator('#path').click();await expect(hints()).toHaveCount(1);await expect(hints()).toContainText('Click to add points');
 for(const [x,y] of [[-20,-20],[20,-20],[20,20],[-20,-20]]){const p=at(x,y);await page.mouse.click(p.x,p.y);}
 await expect(page.locator('.object-row').last()).toContainText('Polygon');await expect(page.locator('#toast')).not.toContainText('Click to add points');
 await page.locator('.object-row').last().click();await expect(page.locator('#toast')).not.toContainText('Click to add points');
 await page.locator('#line').click();const a=at(-30,30),b=at(30,30);
 await expect(hints()).toHaveCount(1);await expect(hints()).toContainText('Drag on the canvas to draw a line');
 await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(b.x,b.y,{steps:3});
 await expect(page.locator('#toast')).not.toContainText('Drag on the canvas to draw a line');await page.mouse.up();
 await page.locator('#line').click();await expect(hints()).toContainText('Drag on the canvas to draw a line');
 await page.locator('#select').click();await expect(page.locator('#toast')).not.toContainText('Drag on the canvas to draw a line');
 await page.locator('#polygon').click();await expect(hints()).toHaveCount(1);await expect(hints()).toContainText('Drag from the center');await expect(page.locator('#toast')).not.toContainText('Drag on the canvas');
});

test('unsaved status and title clear on a .welcome save, and the browser asks before leaving unsaved work',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const leaveDialogs=[];page.on('dialog',d=>{if(d.type()==='beforeunload'){leaveDialogs.push(d.type());d.accept();}else d.accept();});
 await page.goto('/');await page.waitForTimeout(300);
 await expect(page.locator('#unsavedMark')).toHaveCount(0);await expect(page).toHaveTitle(/^(?!• )/);
 const rows=await page.locator('.object-row').count();
 await page.locator('#rect').click();await expect(page.locator('.object-row')).toHaveCount(rows+1);
 await expect(page.locator('#unsavedMark')).toBeVisible();await expect(page).toHaveTitle(/^• .+ — Welcome Embroidery$/);
 await expect(page.locator('#unsavedMark')).toHaveAttribute('aria-label','Autosaved in this browser');
 const saved=page.waitForEvent('download');await page.locator('#save').click();await saved;
 await expect(page.locator('#unsavedMark')).toHaveCount(0);await expect(page).toHaveTitle(/^(?!• ).+ — Welcome Embroidery$/);
 await page.waitForTimeout(1000);await page.reload();await expect(page.locator('#restoreDialog')).toBeVisible();await page.locator('#restoreYes').click();await expect(page.locator('#restoreDialog')).toBeHidden();await expect(page.locator('#unsavedMark')).toHaveCount(0);
 expect(leaveDialogs).toEqual([]);
 await page.locator('#rect').click();await expect(page.locator('#unsavedMark')).toBeVisible();
 await page.reload();await expect.poll(()=>leaveDialogs.length).toBe(1);
 expect(errors).toEqual([]);
});

test('export and an SVG open leave the unsaved status set, and reload asks before leaving',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const leaveDialogs=[];page.on('dialog',d=>{if(d.type()==='beforeunload'){leaveDialogs.push(d.type());d.accept();}else d.accept();});
 await page.goto('/');await page.waitForTimeout(300);
 await page.locator('#file').setInputFiles({name:'badge.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect x="10" y="10" width="40" height="30" fill="#527461"/></svg>')});
 await expect(page.locator('.object-row').first()).toBeVisible();
 await expect(page.locator('#unsavedMark')).toBeVisible();await expect(page).toHaveTitle(/^• .+ — Welcome Embroidery$/);
 await page.reload();await expect.poll(()=>leaveDialogs.length).toBe(1);
 leaveDialogs.length=0;
 await page.locator('#rect').click();await expect(page.locator('#unsavedMark')).toBeVisible();
 const download=page.waitForEvent('download');await page.locator('#export').click();await page.locator('#format').selectOption('svg');await page.locator('#download').click();await download;
 await expect(page.locator('#unsavedMark')).toBeVisible();await expect(page).toHaveTitle(/^• .+ — Welcome Embroidery$/);
 expect(errors).toEqual([]);
});

test('array copies and the shape-path limits clamp to their range with a note, and a blank step restores',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await openRectangle(page);
 await page.locator('#secArray > summary').click();
 await expect(page.locator('#arrCount')).toBeVisible();
 await page.locator('#arrCount').fill('1');await page.locator('#arrCount').press('Tab');
 await expect(page.locator('#arrCount')).toHaveValue('2');
 await expect(page.locator('#arrCount').locator('..').locator('.clamp-note')).toContainText('Min 2');
 const a0=await page.locator('#arrA').inputValue();await page.locator('#arrA').fill('');await page.locator('#arrA').press('Tab');
 await expect(page.locator('#arrA')).toHaveValue(a0);
 await page.locator('#secPath > summary').click();
 await page.locator('#strokeW').fill('0.1');await page.locator('#strokeW').press('Enter');
 await expect(page.locator('#strokeW')).toHaveValue('0.5');
 await expect(page.locator('#strokeW').locator('xpath=../..').locator('.clamp-note')).toContainText('Min 0.5 mm');
 await expect(page.locator('#toast')).not.toContainText('Invalid Welcome project');
 expect(errors).toEqual([]);
});

test('a satin column width of 0.1 clamps to 0.5 with a note',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');page.on('dialog',d=>d.accept());await page.locator('#new').click();
 await page.locator('#line').click();const m=await page.evaluate(()=>{const m=document.querySelector('#art').getScreenCTM();return {a:m.a,d:m.d,e:m.e,f:m.f};}),at=(x,y)=>({x:m.a*x+m.e,y:m.d*y+m.f}),a=at(-25,0),b=at(25,0);
 await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(b.x,b.y,{steps:4});await page.mouse.up();
 await page.locator('#type').selectOption('satin');await expect(page.locator('#satinWidth')).toBeVisible();
 await page.locator('#satinWidth').fill('0.1');await page.locator('#satinWidth').press('Tab');
 await expect(page.locator('#satinWidth')).toHaveValue('0.5');
 await expect(page.locator('#satinWidth').locator('xpath=../..').locator('.clamp-note')).toContainText('Min 0.5 mm');
 expect(errors).toEqual([]);
});

test('numeric fields clamp to their range with a note, restore a blank value, and never store an invalid one',async({page})=>{page.on('dialog',d=>d.accept());
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.locator('#new').click();await page.locator('#letter').click();
 await expect(page.locator('#letteringHeight')).toBeEnabled();await page.locator('#letteringHeight').fill('400');await page.locator('#letteringHeight').press('Enter');
 await expect(page.locator('#letteringHeight')).toHaveValue('77.0');await expect(page.locator('#letteringHeight').locator('..').locator('.clamp-note')).toContainText('Max 77 mm');
 await expect(page.locator('#toast')).not.toContainText('Invalid Welcome project');
 await page.locator('#rect').click();
 const x0=await page.locator('#posX').inputValue();await page.locator('#posX').fill('');await page.locator('#posX').press('Tab');
 await expect(page.locator('#posX')).toHaveValue(x0);
 await page.locator('#sizeW').fill('0.2');await page.locator('#sizeW').press('Tab');await expect(page.locator('#sizeW')).toHaveValue('0.5');
 await expect(page.locator('#sizeW').locator('..').locator('.clamp-note')).toContainText('Min 0.5 mm');
 await page.locator('#type').selectOption('fill');await page.locator('#spacing').fill('0.1');await page.locator('#spacing').press('Tab');await expect(page.locator('#spacing')).toHaveValue('0.25');
 await page.locator('#spacing').fill('2');await page.locator('#spacing').press('Tab');await expect(page.locator('#spacing')).toHaveValue('1.2');
 await page.evaluate(()=>document.activeElement?.blur());await page.keyboard.press('Escape');await page.locator('#hoopH').fill('400');await page.locator('#hoopH').press('Tab');await expect(page.locator('#hoopH')).toHaveValue('400.0');
 expect(errors).toEqual([]);
});

// Export clicked right after committing lettering, before the debounced compile has finished: Export waits for that compile
// and downloads the design, so the file holds the 26 stitches of "WE" and no "no sewable geometry" error shows.
test('export clicked right after committing lettering waits for the pending compile and downloads WE',async({page})=>{
 page.on('dialog',d=>d.accept());const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await newDesign(page);
 await page.locator('#letter').click();const a=await page.locator('#art').boundingBox();await page.mouse.click(a.x+a.width/2,a.y+a.height/2);
 await expect(page.locator('#canvasText')).toBeFocused();await expect(page.locator('#canvasText')).toHaveValue('Text');await expect.poll(()=>page.locator('#canvasText').evaluate(t=>[t.selectionStart,t.selectionEnd])).toEqual([0,4]);
 await useSmallLettering(page);
 await page.keyboard.type('WE');await page.mouse.click(a.x+a.width*0.8,a.y+a.height/2);
 const download=page.waitForEvent('download');
 await page.locator('#export').click();await pickFormat(page,'dst');await page.locator('#download').click();
 const file=await download;expect(file.suggestedFilename()).toBe('WE.dst');
 const path=await file.path();const bytes=new Uint8Array(readFileSync(path));
 let stitches=0;for(let i=512;i+2<bytes.length;i+=3){const b2=bytes[i+2];if((b2&0xF3)===0xF3)break;if((b2&0x83)!==0x83)stitches++;}
 expect(stitches).toBe(26);
 await expect(page.locator('#count')).not.toContainText("Can't compile");
 expect(errors).toEqual([]);
});

test('lettering placed by a canvas click starts with its placeholder selected, so typing WE gives WE, not TextWE',async({page})=>{page.on('dialog',d=>d.accept());const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');await newDesign(page);await page.locator('#letter').click();const a=await page.locator('#art').boundingBox();await page.mouse.click(a.x+a.width/2,a.y+a.height/2);await expect(page.locator('#canvasText')).toBeFocused();await expect(page.locator('#canvasText')).toHaveValue('Text');await expect.poll(()=>page.locator('#canvasText').evaluate(t=>[t.selectionStart,t.selectionEnd])).toEqual([0,4]);await page.keyboard.type('WE');await expect(page.locator('#canvasText')).toHaveValue('WE');await page.keyboard.press('Enter');await expect(page.locator('#canvasText')).toHaveCount(0);await expect(page.locator('.object-row').first()).toContainText('Text "WE"');await expect(page.locator('.object-row').first()).not.toContainText('TextWE');expect(errors).toEqual([]);});
test('lettering typed over the placeholder lands at the same X in Spanish as in English',async({browser})=>{const xs={};for(const lang of ['en','es']){const context=await browser.newContext();const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());await page.goto(`/?lang=${lang}`);await newDesign(page);await page.locator('#letter').click();const a=await page.locator('#art').boundingBox();await page.mouse.click(a.x+a.width/2,a.y+a.height/2);await expect(page.locator('#canvasText')).toBeFocused();await page.keyboard.type('WE');await page.keyboard.press('Enter');await expect(page.locator('#canvasText')).toHaveCount(0);await expect(page.locator('.object-row').first()).toContainText('WE');xs[lang]=Number((await page.locator('#posX').inputValue()).replace(',','.'));expect(errors).toEqual([]);await context.close();}expect(Math.abs(xs.es-xs.en)).toBeLessThan(0.1);});
test('a lettering box placed then left blank or cancelled leaves no stray Text object',async({page})=>{page.on('dialog',d=>d.accept());const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');await newDesign(page);const before=await page.locator('.object-row').count();await page.locator('#letter').click();await expect.poll(()=>page.locator('#canvasText').evaluate(t=>[t.selectionStart,t.selectionEnd])).toEqual([0,4]);await page.keyboard.press('Backspace');await page.keyboard.press('Enter');await expect(page.locator('#canvasText')).toHaveCount(0);await expect(page.locator('.object-row')).toHaveCount(before);await page.locator('#letter').click();await page.keyboard.press('Escape');await expect(page.locator('#canvasText')).toHaveCount(0);await expect(page.locator('.object-row')).toHaveCount(before);expect(errors).toEqual([]);});
test('export dialog Tab order follows the layout: Close first, then Machine before Format, the file-name options before the sewing sheet, Download last, Shift+Tab reverses',async({page})=>{page.on('dialog',d=>d.accept());const errors=[];page.on('pageerror',e=>errors.push(e.message));const name=()=>page.evaluate(()=>{const a=document.activeElement;return a.id||a.getAttribute('aria-label')||a.textContent.trim()||a.tagName;});for(const width of [1280,1024]){await page.setViewportSize({width,height:800});await page.goto('/');await page.locator('#export').click();await expect(page.locator('#exportDialog')).toBeVisible();const forward=[await name()];for(let i=0;i<8;i++){await page.keyboard.press('Tab');forward.push(await name());}expect(forward.slice(0,8),`${width}px forward`).toEqual(['Close','machine','format','exportFileStem','perName','perHoop','withWorksheet','download']);expect(forward[8],`${width}px wraps to first stop`).toBe('Close');const back=[];for(let i=0;i<2;i++){await page.keyboard.press('Shift+Tab');back.push(await name());}expect(back,`${width}px reverse`).toEqual(['download','withWorksheet']);await page.keyboard.press('Escape');}expect(errors).toEqual([]);});

test('imported PES status count follows the export format picked in the dialog, without an edit',async({page})=>{
 page.on('dialog',d=>d.accept());const [[,bytes]]=[...readMachineFixtures(/random1-ew\.pes$/i)];
 await page.goto('/');await newDesign(page);await page.locator('#importMachine').click();
 await page.locator('#machineFile').setInputFiles({name:'random1-ew.pes',mimeType:'application/octet-stream',buffer:Buffer.from(bytes)});
 await expect(page.locator('.object-row')).toHaveCount(1);
 await page.locator('#export').click();await pickFormat(page,'pes');
 await expect(page.locator('#count')).toContainText('30 stitches in the PES export');
 await expect(page.locator('.object-row').first()).toContainText('30 stitches');await expect(page.locator('.object-row').first()).not.toContainText('118');
 await page.screenshot({path:'test-results/status-pes-v1.png'});
 await pickFormat(page,'dst');
 await expect(page.locator('#count')).toContainText('118 stitches in the DST export');
 await expect(page.locator('.object-row').first()).toContainText('118 stitches');
 await page.screenshot({path:'test-results/status-dst.png'});
});
