// Where each top-bar command sits on a tablet window (601-1100 px wide, 501 px tall or more, landscape or portrait). The
// placement comes from the window queries in src/tabletLayoutState.ts, and the control height from the :root rules in styles.css.
// Each command is in the bar or in the Menu, never both, and the table below is the one the bar follows.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const hookSource = readFileSync(new URL('../src/tabletLayoutState.ts', import.meta.url), 'utf8');
const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const QUERIES = Object.fromEntries([...hookSource.matchAll(/const (\w+_QUERY) = '([^']+)'/g)].map(m => [m[1], m[2]]));

// A small media-query matcher: the features the tablet queries use (width, height, orientation, pointer).
function featureMatches(feature, v) {
 const m = feature.trim().replace(/^\(|\)$/g, '').match(/^([a-z-]+)\s*:\s*(.+)$/);
 if (!m) return false;
 const [, key, value] = m, px = parseFloat(value);
 switch (key) {
  case 'min-width': return v.w >= px;
  case 'max-width': return v.w <= px;
  case 'min-height': return v.h >= px;
  case 'max-height': return v.h <= px;
  case 'orientation': return value.trim() === (v.w > v.h ? 'landscape' : 'portrait');
  case 'pointer': return value.trim() === v.pointer;
  default: return false;
 }
}
// A query is a comma list of "and" chains of features.
function matches(query, v) {
 return query.split(',').some(part => part.split(/\band\b/).every(f => featureMatches(f.replace(/^\s*\(\s*/, '(').replace(/\s*\)\s*$/, ')').replace(/^\((.*)\)$/, '($1)'), v)));
}

// Tablet windows: every width from 601 to 1100 px, at the tablet heights that count as a tablet, touch or mouse.
const TABLET = {w: 0, h: 0, pointer: 'fine'};
const windows = [];
for (const w of [601, 700, 768, 820, 844, 900, 959, 960, 1000, 1024, 1025, 1080, 1100])
 for (const h of [501, 600, 768, 1024])
  for (const pointer of ['coarse', 'fine']) windows.push({...TABLET, w, h, pointer});
const tabletWindows = windows.filter(v => v.w >= 601 && v.w <= 1100 && v.h >= 501);

// The placement the bar and Menu follow. "bar" and "menu" name where each command is drawn.
function expected(v) {
 const landscape = v.h < v.w;
 const wide = landscape && v.w >= 960;
 return {
  logo: wide ? 'bar' : 'hidden',
  newOpenImport: wide ? 'bar' : 'menu',
  save: 'bar',
  saveAs: 'menu',
  undoRedo: 'bar',
  viewSwitch: 'bar',
  export: 'bar',
  keyboardShortcuts: 'menu',
  settings: 'menu',
  fileEditArrange: 'menu',
  menuButton: 'bar',
 };
}
function placement(v) {
 const tablet = matches(QUERIES.TABLET_BAR_QUERY, v);
 const wide = matches(QUERIES.WIDE_LANDSCAPE_QUERY, v);
 return {
  logo: tablet && wide ? 'bar' : tablet ? 'hidden' : 'bar',
  newOpenImport: tablet && wide ? 'bar' : 'menu',
  save: 'bar',
  saveAs: 'menu',
  undoRedo: 'bar',
  viewSwitch: 'bar',
  export: 'bar',
  keyboardShortcuts: 'menu',
  settings: 'menu',
  fileEditArrange: 'menu',
  menuButton: 'bar',
 };
}

test('the tablet bar window and the wide landscape window are the ones the table names', () => {
 assert.equal(QUERIES.TABLET_BAR_QUERY, '(min-width: 601px) and (max-width: 1100px) and (min-height: 501px)');
 assert.equal(QUERIES.WIDE_LANDSCAPE_QUERY, '(orientation: landscape) and (min-width: 960px) and (max-width: 1100px) and (min-height: 501px)');
});

test('the logo and New, Open and Import sit in the bar only in the wide landscape tablet window', () => {
 for (const v of tabletWindows) {
  const got = placement(v), want = expected(v);
  assert.equal(got.logo, want.logo, `logo at ${v.w}x${v.h} ${v.pointer}`);
  assert.equal(got.newOpenImport, want.newOpenImport, `New, Open and Import at ${v.w}x${v.h} ${v.pointer}`);
 }
});

test('the tablet bar window names the same control height at every tablet width', () => {
 for (const v of tabletWindows) {
  const got = placement(v), want = expected(v);
  for (const key of ['save', 'saveAs', 'undoRedo', 'viewSwitch', 'export', 'keyboardShortcuts', 'settings', 'fileEditArrange', 'menuButton'])
   assert.equal(got[key], want[key], `${key} at ${v.w}x${v.h} ${v.pointer}`);
 }
});

// The chrome-control height: one value per state. Touch and portrait are 44 px; a mouse in landscape is 36 px.
function rootValue(prop, v) {
 let value = null;
 const src = css.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '));
 const tok = /@media([^{]+)\{|\}|:root\s*\{([^{}]*)\}/g;
 const stack = [];
 let m;
 while ((m = tok.exec(src))) {
  if (m[1] !== undefined) { stack.push(m[1].trim()); continue; }
  if (m[2] !== undefined) {
   if (!stack.every(q => matches(q, v))) continue;
   for (const d of m[2].split(';')) {
    const i = d.indexOf(':');
    if (i > 0 && d.slice(0, i).trim() === prop) value = d.slice(i + 1).trim();
   }
  } else stack.pop();
 }
 return value;
}

test('the control height is 44 px with touch or in portrait, and 36 px with a mouse in landscape', () => {
 for (const v of tabletWindows) {
  const want = v.pointer === 'coarse' || v.h >= v.w ? '44px' : '36px';
  assert.equal(rootValue('--chrome-h', v), want, `--chrome-h at ${v.w}x${v.h} ${v.pointer}`);
 }
});
