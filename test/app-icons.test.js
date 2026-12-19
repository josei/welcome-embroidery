import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

// Checks the files scripts/make-app-icons.mjs writes: they exist, have the right pixel sizes and
// alpha, and the Android and HTML references to them resolve. Run `npm run icons` to regenerate.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const bytes = rel => fs.readFileSync(path.join(root, rel));
const exists = rel => fs.existsSync(path.join(root, rel));
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function pngHeader(buf) {
  assert.ok(buf.subarray(0, 8).equals(PNG_SIGNATURE), 'the file is a PNG');
  return {width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), colourType: buf[25]};
}

function pngSize(rel) {
  const {width, height} = pngHeader(bytes(rel));
  assert.equal(width, height, `${rel} is square`);
  return width;
}

function icoFrames(buf) {
  assert.equal(buf.readUInt16LE(2), 1, 'the file is an icon, not a cursor');
  const count = buf.readUInt16LE(4);
  const frames = [];
  for (let i = 0; i < count; i++) {
    const e = 6 + 16 * i;
    const size = buf.readUInt32LE(e + 8), offset = buf.readUInt32LE(e + 12);
    const png = buf.subarray(offset, offset + size);
    const width = buf[e] || 256;
    assert.equal(pngHeader(png).width, width, 'the frame header matches its PNG');
    frames.push(width);
  }
  return frames;
}

function icnsChunks(buf) {
  assert.equal(buf.toString('latin1', 0, 4), 'icns', 'the file starts with the icns signature');
  assert.equal(buf.readUInt32BE(4), buf.length, 'the icns length covers the whole file');
  const chunks = new Map();
  for (let pos = 8; pos < buf.length; ) {
    const type = buf.toString('latin1', pos, pos + 4);
    const len = buf.readUInt32BE(pos + 4);
    chunks.set(type, pngHeader(buf.subarray(pos + 8, pos + len)).width);
    pos += len;
  }
  return chunks;
}

const DESKTOP_PNG = {
  'icon.png': 512, '32x32.png': 32, '64x64.png': 64, '128x128.png': 128, '128x128@2x.png': 256, 'StoreLogo.png': 50,
  'Square30x30Logo.png': 30, 'Square44x44Logo.png': 44, 'Square71x71Logo.png': 71, 'Square89x89Logo.png': 89,
  'Square107x107Logo.png': 107, 'Square142x142Logo.png': 142, 'Square150x150Logo.png': 150,
  'Square284x284Logo.png': 284, 'Square310x310Logo.png': 310,
};

const ANDROID = [['mdpi', 48, 108], ['hdpi', 72, 162], ['xhdpi', 96, 216], ['xxhdpi', 144, 324], ['xxxhdpi', 192, 432]];

test('the desktop app PNG icons are the pixel size their file names give', () => {
  for (const [name, px] of Object.entries(DESKTOP_PNG)) {
    assert.equal(pngSize(`src-tauri/icons/${name}`), px, name);
  }
});

test('the Windows icon holds 16, 24, 32, 48, 64, 128 and 256 pixel frames', () => {
  assert.deepEqual(icoFrames(bytes('src-tauri/icons/icon.ico')), [16, 24, 32, 48, 64, 128, 256]);
});

test('the macOS icon set holds the 16 to 1024 pixel sizes, with their @2x variants', () => {
  const chunks = icnsChunks(bytes('src-tauri/icons/icon.icns'));
  const sizes = new Set(chunks.values());
  for (const px of [16, 32, 64, 128, 256, 512, 1024]) assert.ok(sizes.has(px), `has a ${px} px frame`);
  assert.equal(chunks.get('ic10'), 1024);
  assert.equal(chunks.get('ic09'), 512);
  assert.equal(chunks.get('ic07'), 128);
});

test('every iOS app icon is present at the pixel size in its file name', () => {
  const files = fs.readdirSync(path.join(root, 'src-tauri/icons/ios')).filter(f => /^AppIcon-.*\.png$/.test(f));
  assert.ok(files.length >= 18, 'the iOS set is complete');
  for (const name of files) {
    const m = name.match(/^AppIcon-([\d.]+)(?:x[\d.]+)?@(\d)x/);
    assert.ok(m, `${name} has a point size and scale`);
    assert.equal(pngSize(`src-tauri/icons/ios/${name}`), Math.round(Number(m[1]) * Number(m[2])), name);
  }
  assert.equal(pngSize('src-tauri/icons/ios/AppIcon-512@2x.png'), 1024);
});

test('iOS app icons have no alpha channel, so the platform rounds a filled square', () => {
  for (const name of fs.readdirSync(path.join(root, 'src-tauri/icons/ios')).filter(f => f.endsWith('.png'))) {
    const {colourType} = pngHeader(bytes(`src-tauri/icons/ios/${name}`));
    assert.ok(colourType === 0 || colourType === 2, `${name} is RGB or greyscale (colour type ${colourType})`);
  }
});

test('the Android launcher PNGs are present at each density size', () => {
  for (const [density, legacy] of ANDROID) {
    for (const name of ['ic_launcher.png', 'ic_launcher_round.png']) {
      assert.equal(pngSize(`src-tauri/icons/android/mipmap-${density}/${name}`), legacy, `${density} ${name}`);
    }
  }
});

test('the Android adaptive layers are present at 108 dp per density', () => {
  for (const [density, , layer] of ANDROID) {
    for (const name of ['ic_launcher_foreground.png', 'ic_launcher_background.png']) {
      assert.equal(pngSize(`src-tauri/icons/android/mipmap-${density}/${name}`), layer, `${density} ${name}`);
    }
  }
});

test('the Android adaptive icon XML refers only to layers and colours that exist', () => {
  const mipmapFiles = new Set(ANDROID.flatMap(([d]) => [`mipmap-${d}/ic_launcher_foreground.png`, `mipmap-${d}/ic_launcher_background.png`]));
  const colourNames = new Set([...fs.readdirSync(path.join(root, 'src-tauri/icons/android/values'))].flatMap(f =>
    [...bytes(`src-tauri/icons/android/values/${f}`).toString('utf8').matchAll(/<color name="([^"]+)"/g)].map(m => m[1])));
  for (const name of ['ic_launcher.xml', 'ic_launcher_round.xml']) {
    const rel = `src-tauri/icons/android/mipmap-anydpi-v26/${name}`;
    assert.ok(exists(rel), `${name} exists`);
    const xml = bytes(rel).toString('utf8');
    assert.match(xml, /<adaptive-icon/, `${name} is an adaptive icon`);
    const refs = [...xml.matchAll(/@mipmap\/(\w+)/g)].map(m => m[1]);
    assert.ok(refs.includes('ic_launcher_foreground') && refs.includes('ic_launcher_background'), `${name} refers to both layers`);
    for (const ref of refs) {
      const found = [...mipmapFiles].some(f => f.endsWith(`/${ref}.png`));
      assert.ok(found, `@mipmap/${ref} has a PNG in every density`);
    }
    for (const [, colour] of xml.matchAll(/@color\/(\w+)/g)) assert.ok(colourNames.has(colour), `@color/${colour} is defined in values/`);
  }
});

test('the web favicon, touch icon and manifest icons are present at their sizes', () => {
  assert.ok(exists('public/favicon.svg'), 'the SVG favicon exists');
  assert.deepEqual(icoFrames(bytes('public/favicon.ico')), [16, 32, 48]);
  assert.equal(pngSize('public/apple-touch-icon.png'), 180);
  assert.equal(pngSize('public/icon-192.png'), 192);
  assert.equal(pngSize('public/icon-512.png'), 512);
  assert.equal(pngSize('public/icon-512-maskable.png'), 512);
});

test('the touch icon is opaque so iOS can fill its corners', () => {
  assert.equal(pngHeader(bytes('public/apple-touch-icon.png')).colourType, 2);
});

test('the web manifest lists icons that exist at their declared sizes', () => {
  const manifest = JSON.parse(bytes('public/manifest.webmanifest').toString('utf8'));
  const declared = manifest.icons.map(i => [i.src, Number(i.sizes.split('x')[0]), i.purpose]);
  assert.deepEqual(declared.map(([src, px]) => [src, px]), [['icon-192.png', 192], ['icon-512.png', 512], ['icon-512-maskable.png', 512]]);
  assert.ok(declared.some(([, , purpose]) => purpose === 'maskable'), 'a 512 px maskable icon is listed');
  for (const [src, px] of declared) assert.equal(pngSize(`public/${src}`), px, src);
});

test('the editor and the landing page link the favicon, touch icon and manifest', () => {
  for (const rel of ['index.html', 'site/index.html']) {
    const html = bytes(rel).toString('utf8');
    const href = re => {
      const m = html.match(re);
      assert.ok(m, `${rel} has the ${re} link`);
      return m[1];
    };
    assert.ok(exists(path.join('public', href(/<link rel="icon" href="([^"]+)" type="image\/svg\+xml"/))), `${rel} links an existing SVG favicon`);
    assert.ok(exists(path.join('public', href(/<link rel="icon" href="([^"]+\.ico)"/))), `${rel} links an existing ICO favicon`);
    assert.ok(exists(path.join('public', href(/<link rel="apple-touch-icon" href="([^"]+)"/))), `${rel} links an existing touch icon`);
    assert.ok(exists(path.join('public', href(/<link rel="manifest" href="([^"]+)"/))), `${rel} links an existing manifest`);
  }
});

test('the icon source is one SVG that draws the macOS plate and the shared W', () => {
  const svg = bytes('src-tauri/icons/source/welcome-w.svg').toString('utf8');
  assert.match(svg, /<path id="plate"/);
  assert.match(svg, /<g id="welcome-w"/);
});
