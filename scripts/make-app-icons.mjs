// Writes every app icon from one SVG: src-tauri/icons/source/welcome-w.svg.
// usage: node scripts/make-app-icons.mjs   (needs rsvg-convert on PATH: brew install librsvg)
//
// The SVG holds three named parts: the macOS plate (#plate), its teal gradient, and the
// W (#welcome-w). Every target uses the same W. Only the background shape changes:
// the macOS plate for the desktop app and its icns, a full-bleed square for Windows,
// iOS, Android, and the web, and a circle for Android's round icon.
// PNG, ICO and ICNS bytes are encoded here from the rendered pixels, not by a tool,
// so running the script twice gives byte-identical files on any machine.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const iconsDir = 'src-tauri/icons';
const source = fs.readFileSync(path.join(root, iconsDir, 'source/welcome-w.svg'), 'utf8');

const grab = (re, what) => {
  const m = source.match(re);
  if (!m) throw Error(`The icon source has no ${what}.`);
  return m[0];
};
const gradient = grab(/<linearGradient id="teal"[\s\S]*?<\/linearGradient>/, 'teal gradient');
const mark = grab(/<g id="welcome-w"[\s\S]*?<\/g>/, 'W group');

const CANVAS = 1024;
const svgOpen = `<svg xmlns="http://www.w3.org/2000/svg" width="${CANVAS}" height="${CANVAS}" viewBox="0 0 ${CANVAS} ${CANVAS}">`;
const square = `<rect width="${CANVAS}" height="${CANVAS}" fill="url(#teal)"/>`;
const variants = {
  // The macOS grid: the source file as it is, with the rounded plate and its shadow.
  plate: source,
  // Full bleed to every edge. The platform rounds it, or nothing does.
  square: `${svgOpen}<defs>${gradient}</defs>${square}${mark}</svg>`,
  // Android's round launcher icon: the square clipped to a circle.
  round: `${svgOpen}<defs>${gradient}<clipPath id="disc"><circle cx="512" cy="512" r="512"/></clipPath></defs><g clip-path="url(#disc)">${square}${mark}</g></svg>`,
  // Android's adaptive foreground: the W alone on transparent.
  foreground: `${svgOpen}${mark}</svg>`,
};

// The rendering is cached: several targets share the same size.
const renders = new Map();
function render(variant, px) {
  const key = `${variant}:${px}`;
  if (!renders.has(key)) {
    let out;
    try {
      out = execFileSync('rsvg-convert', ['-w', String(px), '-h', String(px), '-f', 'png'], {input: variants[variant], maxBuffer: 1 << 26});
    } catch (e) {
      if (e.code === 'ENOENT') throw Error('rsvg-convert is not installed: brew install librsvg');
      throw e;
    }
    renders.set(key, decodePng(out));
  }
  return renders.get(key);
}
const png = (variant, px, {alpha = true} = {}) => encodePng(render(variant, px), {alpha});

// ---- PNG -------------------------------------------------------------------

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const CRC_TABLE = Array.from({length: 256}, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

// Encodes 8-bit RGBA pixels. With alpha: false it writes RGB, and it refuses any
// pixel that is not opaque, so an iOS or Android icon cannot ship with transparency.
function encodePng({width, height, rgba}, {alpha = true} = {}) {
  const channels = alpha ? 4 : 3;
  const stride = width * channels;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter: none
    for (let x = 0; x < width; x++) {
      const p = (y * width + x) * 4;
      if (!alpha && rgba[p + 3] !== 255) throw Error(`Pixel ${x},${y} is not opaque, so the RGB icon would lose it.`);
      for (let c = 0; c < channels; c++) raw[y * (stride + 1) + 1 + x * channels + c] = rgba[p + c];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = alpha ? 6 : 2; // colour type: RGBA or RGB
  return Buffer.concat([
    PNG_SIGNATURE,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, {level: 9})),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// Reads the 8-bit PNG that rsvg-convert writes. cairo writes RGB when every pixel is
// opaque (the full-bleed squares), so both RGB and RGBA come back as RGBA pixels.
function decodePng(buf) {
  if (!buf.subarray(0, 8).equals(PNG_SIGNATURE)) throw Error('rsvg-convert did not write a PNG.');
  let width, height, bitDepth, colourType, interlace;
  const idat = [];
  for (let pos = 8; pos < buf.length; ) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('latin1', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colourType = data[9];
      interlace = data[12];
    } else if (type === 'IDAT') idat.push(data);
    pos += 12 + len;
  }
  const channels = colourType === 6 ? 4 : colourType === 2 ? 3 : 0;
  if (bitDepth !== 8 || !channels || interlace !== 0) throw Error('Expected a non-interlaced 8-bit RGB or RGBA PNG from rsvg-convert.');
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const pixels = Buffer.alloc(width * height * 4);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const cur = Buffer.alloc(stride);
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? cur[i - channels] : 0;
      const b = prev[i];
      const c = i >= channels ? prev[i - channels] : 0;
      const x = line[i];
      let v;
      if (filter === 0) v = x;
      else if (filter === 1) v = x + a;
      else if (filter === 2) v = x + b;
      else if (filter === 3) v = x + ((a + b) >> 1);
      else if (filter === 4) {
        const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        v = x + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
      } else throw Error(`Unknown PNG filter ${filter}.`);
      cur[i] = v & 0xff;
    }
    for (let x = 0; x < width; x++) {
      const p = (y * width + x) * 4;
      for (let c = 0; c < channels; c++) pixels[p + c] = cur[x * channels + c];
      if (channels === 3) pixels[p + 3] = 255;
    }
    prev = cur;
  }
  return {width, height, rgba: pixels};
}

// ---- ICO and ICNS ----------------------------------------------------------

// Windows icon: one PNG frame per size.
function ico(frames) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(frames.length, 4);
  const dir = Buffer.alloc(16 * frames.length);
  let offset = header.length + dir.length;
  frames.forEach(({size, png: data}, i) => {
    const e = i * 16;
    dir[e] = size >= 256 ? 0 : size; // 0 means 256
    dir[e + 1] = size >= 256 ? 0 : size;
    dir.writeUInt16LE(1, e + 4); // colour planes
    dir.writeUInt16LE(32, e + 6); // bits per pixel
    dir.writeUInt32LE(data.length, e + 8);
    dir.writeUInt32LE(offset, e + 12);
    offset += data.length;
  });
  return Buffer.concat([header, dir, ...frames.map(f => f.png)]);
}

// macOS icon set: the chunk types macOS's own iconutil writes, with the pixel size each one holds.
const ICNS_CHUNKS = [
  ['icp4', 16], ['ic11', 32], ['icp5', 32], ['ic12', 64], ['icp6', 64],
  ['ic07', 128], ['ic13', 256], ['ic08', 256], ['ic14', 512], ['ic09', 512], ['ic10', 1024],
];
function icns(pngOfSize) {
  const chunks = ICNS_CHUNKS.map(([type, px]) => {
    const data = pngOfSize(px);
    const head = Buffer.alloc(8);
    head.write(type, 0, 'latin1');
    head.writeUInt32BE(data.length + 8, 4);
    return Buffer.concat([head, data]);
  });
  const body = Buffer.concat(chunks);
  const head = Buffer.alloc(8);
  head.write('icns', 0, 'latin1');
  head.writeUInt32BE(body.length + 8, 4);
  return Buffer.concat([head, body]);
}

// ---- Targets ---------------------------------------------------------------

// iOS: each file keeps the pixel size it already has. The platform rounds the corners.
const IOS = {
  'AppIcon-20x20@1x.png': 20, 'AppIcon-20x20@2x-1.png': 40, 'AppIcon-20x20@2x.png': 40, 'AppIcon-20x20@3x.png': 60,
  'AppIcon-29x29@1x.png': 29, 'AppIcon-29x29@2x-1.png': 58, 'AppIcon-29x29@2x.png': 58, 'AppIcon-29x29@3x.png': 87,
  'AppIcon-40x40@1x.png': 40, 'AppIcon-40x40@2x-1.png': 80, 'AppIcon-40x40@2x.png': 80, 'AppIcon-40x40@3x.png': 120,
  'AppIcon-512@2x.png': 1024,
  'AppIcon-60x60@2x.png': 120, 'AppIcon-60x60@3x.png': 180,
  'AppIcon-76x76@1x.png': 76, 'AppIcon-76x76@2x.png': 152,
  'AppIcon-83.5x83.5@2x.png': 167,
};

// Android: legacy launcher size, then adaptive layer size, per density.
const ANDROID = [
  ['mdpi', 48, 108], ['hdpi', 72, 162], ['xhdpi', 96, 216], ['xxhdpi', 144, 324], ['xxxhdpi', 192, 432],
];

// Desktop Square*Logo.png and StoreLogo.png, by pixel size.
const WINDOWS_LOGOS = {
  'Square30x30Logo.png': 30, 'Square44x44Logo.png': 44, 'Square71x71Logo.png': 71, 'Square89x89Logo.png': 89,
  'Square107x107Logo.png': 107, 'Square142x142Logo.png': 142, 'Square150x150Logo.png': 150,
  'Square284x284Logo.png': 284, 'Square310x310Logo.png': 310, 'StoreLogo.png': 50,
};

const outputs = new Map(); // repo-relative path -> Buffer
const put = (rel, data) => outputs.set(rel, Buffer.isBuffer(data) ? data : Buffer.from(data, 'utf8'));

// Desktop: the macOS plate for the app icon, icns, and the Linux PNGs.
put(`${iconsDir}/icon.png`, png('plate', 512));
put(`${iconsDir}/32x32.png`, png('plate', 32));
put(`${iconsDir}/64x64.png`, png('plate', 64));
put(`${iconsDir}/128x128.png`, png('plate', 128));
put(`${iconsDir}/128x128@2x.png`, png('plate', 256));
put(`${iconsDir}/icon.icns`, icns(px => png('plate', px)));

// Windows: square with no corners added here.
put(`${iconsDir}/icon.ico`, ico([16, 24, 32, 48, 64, 128, 256].map(size => ({size, png: png('square', size)}))));
for (const [name, px] of Object.entries(WINDOWS_LOGOS)) put(`${iconsDir}/${name}`, png('square', px));

// iOS: opaque square, no alpha channel.
for (const [name, px] of Object.entries(IOS)) put(`${iconsDir}/ios/${name}`, png('square', px, {alpha: false}));

// Android: legacy square and round icons, and the adaptive foreground and background.
for (const [density, legacy, layer] of ANDROID) {
  const dir = `${iconsDir}/android/mipmap-${density}`;
  put(`${dir}/ic_launcher.png`, png('square', legacy, {alpha: false}));
  put(`${dir}/ic_launcher_round.png`, png('round', legacy));
  put(`${dir}/ic_launcher_foreground.png`, png('foreground', layer));
  put(`${dir}/ic_launcher_background.png`, png('square', layer, {alpha: false}));
}

// Web: favicon, touch icon and manifest icons, published beside the editor in public/.
put('public/favicon.svg', variants.square);
put('public/favicon.ico', ico([16, 32, 48].map(size => ({size, png: png('square', size)}))));
put('public/apple-touch-icon.png', png('square', 180, {alpha: false}));
put('public/icon-192.png', png('square', 192, {alpha: false}));
put('public/icon-512.png', png('square', 512, {alpha: false}));
put('public/icon-512-maskable.png', png('square', 512, {alpha: false}));

for (const [rel, data] of outputs) {
  fs.mkdirSync(path.dirname(path.join(root, rel)), {recursive: true});
  fs.writeFileSync(path.join(root, rel), data);
}
console.log(`Wrote ${outputs.size} icon files from ${iconsDir}/source/welcome-w.svg.`);
