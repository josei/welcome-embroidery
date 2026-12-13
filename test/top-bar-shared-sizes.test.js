// Checks the top-bar CSS in styles.css. Between 601 and 1100 px wide (any height from 501 px, either orientation, touch or mouse) every size, position,
// spacing, wrap and text-size property that reaches a top-bar element comes from a shared component class. Media
// queries in that range only switch the components' custom properties and hide elements. A rule that names one
// element (an id, a tag, a class only one element carries) fails, even when its selector also carries a shared class.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const CSS_PATH = process.env.TOP_BAR_CSS ? new URL(`file://${process.env.TOP_BAR_CSS}`) : new URL('../styles.css', import.meta.url);
const css = readFileSync(CSS_PATH, 'utf8');

// The shared components of the top bar. Adding a class here is a design change a reviewer sees in the diff.
const COMPONENTS = new Set([
 'top',            // the bar: height from --top-bar-h, padding and gap from --bar-pad and --chrome-gap
 'chrome-control', // every control box: height, border, radius, padding from --chrome-pad
 'chrome-square',  // glyph-only controls and the logo: as wide as they are tall
 'chrome-trigger', // a control that opens a menu (the three-line Menu and the word menus): its open state
 'chrome-primary', // the dark-fill command (Export): fill and its --chrome-pad, no size of its own
 'chrome-field',   // the design name: its box, the name and mark columns, the hidden copy that sizes it
 'chrome-spacer',  // where the spare width goes
 'chrome-state',   // hover, pressed, selected and focus looks shared with the rest of the chrome
 'has-line',       // the chrome-field variant with the stitch count as a second line
 'sep',            // the group divider
 'chrome-group',   // a run of controls that sit closer than the bar's gap (Undo, Redo, Duplicate, Delete)
 'file-menu',      // a menu trigger's anchor, so its list opens under it
 'hugs-name',      // the chrome-field variant whose save mark follows the name's text (phones and tablets up to 1024 px)
 'segmented',      // the view switch: segments in a group the bar's control height tall
]);
// Parts a component lays out inside itself, reachable only as a child (>) of that component.
const PARTS = {
 'chrome-field': new Set(['input', 'save-status', 'top-status', 'figure', 'icon']),
 'chrome-control': new Set(['icon', 'logo-mark', 'export-label', 'export-icon']),
 'top-status': new Set(['figure', 'icon']),
 'figure': new Set(['icon']),
 'save-status': new Set(['icon']),
 'hugs-name': new Set(['input']),
 'segmented': new Set(['button']),
};
// What lives in the bar, so a rule that does not say .top is still caught (#name{...}, .logo-mark{...}).
const BAR_IDS = ['name', 'export', 'exportReason', 'new', 'open', 'importMachine', 'save', 'undo', 'redo', 'duplicate', 'remove',
 'helpBtn', 'settingsBtn', 'fileMenu', 'editMenu', 'arrangeMenu', 'viewMenu', 'phoneMenu', 'issuesBtn', 'savedStatus', 'unsavedMark', 'idleStatus'];
const BAR_CLASSES = ['name-field', 'export-split', 'export-reason', 'export-label', 'export-icon', 'logo', 'logo-mark', 'save-status',
 'top-design', 'top-status', 'issues-tile', 'issues-count', 'edit-tools', 'menu-trigger', 'file-menu', 'agent-pill'];
const BAR = new RegExp(`(^|[^\\w-])(\\.top(?![\\w-])|${BAR_IDS.map(i => `#${i}(?![\\w-])`).join('|')}|${BAR_CLASSES.map(c => `\\.${c}(?![\\w-])`).join('|')})`);
const NOT_BAR = /file-menu-list|phoneMenuList|#exportDialog|\.zoombar|\.tool-rail|\.layers|#inspector|footer/;
// Bar elements whose rules are not checked yet. The portrait design-name stack is out of scope for this check.
const EXEMPT = ['top-design', 'has-line', 'top-status', 'issues-count'];
const EXEMPT_SELECTOR = new RegExp(`\\.(${EXEMPT.join('|')})(?![\\w-])`);

// Size, position, spacing, wrap and text-size properties. display is one too, except display:none.
const LAYOUT = /^(width|height|min-width|min-height|max-width|max-height|inline-size|block-size|padding.*|margin.*|inset.*|top|right|bottom|left|position|order|flex.*|gap|row-gap|column-gap|grid.*|place-self|align-self|justify-self|border|border-width|border-(top|right|bottom|left)(-width)?|border-radius|font|font-size|line-height|white-space|text-wrap|transform|translate|scale|box-sizing|overflow.*|display)$/;

// Every rule with the media and supports queries around it.
function* rules(src) {
 src = src.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '));
 const tok = /@(media|supports)([^{]+)\{|@[a-z-]+[^{;]*\{|([^{}]+)\{([^{}]*)\}|\}/g;
 const stack = [];
 let m;
 while ((m = tok.exec(src))) {
  if (m[1] === 'media') stack.push(m[2].trim());
  else if (m[1] === 'supports' || m[0].startsWith('@')) stack.push('all');
  else if (m[3] !== undefined) {
   const line = src.slice(0, m.index).split('\n').length + (m[0].match(/^\s*/)[0].split('\n').length - 1);
   yield {line, media: [...stack], selector: m[3].trim().replace(/\s+/g, ' '), body: m[4]};
  } else stack.pop();
 }
}

// Does a media query match one of the sample tablet windows?
const WINDOWS = [];
for (const w of [601, 700, 768, 820, 900, 901, 960, 1000, 1024, 1025, 1080, 1100])
 for (const h of [501, 600, 768, 810, 1024, 1180, 1366])
  for (const pointer of ['coarse', 'fine']) WINDOWS.push({w, h, pointer});
function feature(f, v) {
 const m = f.match(/^\s*\(?\s*([a-z-]+)\s*(?::\s*([^)]+?))?\s*\)?\s*$/);
 if (!m) return false;
 const [, k, val = ''] = m, px = parseFloat(val);
 switch (k) {
  case 'all': case 'screen': return true;
  case 'min-width': return v.w >= px;
  case 'max-width': return v.w <= px;
  case 'min-height': return v.h >= px;
  case 'max-height': return v.h <= px;
  case 'orientation': return (val === 'portrait') === (v.h >= v.w);
  case 'pointer': case 'any-pointer': return val === v.pointer;
  case 'hover': case 'any-hover': return val === (v.pointer === 'fine' ? 'hover' : 'none');
  case 'prefers-reduced-motion': return val === 'no-preference';
  default: return false;
 }
}
const matches = (query, v) => query === 'all' || query.split(',').some(part =>
 !/^\s*not\b/.test(part) && part.split(/\band\b/).every(f => feature(f, v)));
const inTabletRange = media => WINDOWS.some(v => media.every(q => matches(q, v)));

// A selector is a component rule when every compound names only component classes, states and declared parts.
const STATE = /^(:(hover|active|focus|focus-visible|focus-within|disabled|enabled|first-child|last-child)|::(before|after|placeholder)|:not\((\[[^\]]+\]|:[a-z-]+)\)|\[(aria-[a-z]+|data-input|data-tooltip|disabled)(=[^\]]+)?\])$/;
function componentSelector(sel) {
 if (/:has\(/.test(sel)) return false;
 const parts = sel.replace(/\s*>\s*/g, ' > ').split(' ').filter(Boolean);
 let parent = null, child = false;
 for (const p of parts) {
  if (p === '>') { child = true; continue; }
  if (/^html(\[data-input=["']?\w+["']?\])?$/.test(p)) { parent = null; child = false; continue; }
  const tokens = p.match(/(::?[a-z-]+(\([^)]*\))?|\.[\w-]+|#[\w-]+|\[[^\]]+\]|^[a-z]+|\*)/gi) || [];
  if (tokens.join('') !== p) return false;
  let named = null;
  for (const t of tokens) {
   if (STATE.test(t)) continue;
   const cls = t.startsWith('.') ? t.slice(1) : null;
   const tag = /^[a-z]+$/i.test(t) ? t.toLowerCase() : null;
   if (t.startsWith('#') || t === '*') return false;
   if (cls && COMPONENTS.has(cls)) { named = cls; continue; }
   if ((cls || tag) && child && parent && PARTS[parent]?.has(cls || tag)) { named = cls || tag; continue; }
   return false;
  }
  parent = named; child = false;
 }
 return true;
}

function offenders(source) {
 const bad = [];
 for (const r of rules(source)) {
  if (!inTabletRange(r.media)) continue;
  const decls = r.body.split(';').map(d => d.trim()).filter(Boolean).map(d => {
   const i = d.indexOf(':');
   return [d.slice(0, i).trim().toLowerCase(), d.slice(i + 1).trim()];
  });
  const layout = decls.filter(([p, v]) => !p.startsWith('--') && LAYOUT.test(p) && !(p === 'display' && /^none\b/.test(v)));
  // A custom property is a size in disguise: inside the bar it may be set only on :root or on a component class.
  const custom = decls.filter(([p]) => p.startsWith('--'));
  if (!layout.length && !custom.length) continue;
  for (const sel of r.selector.split(/,(?![^(]*\))/).map(s => s.trim())) {
   if (!BAR.test(sel) || NOT_BAR.test(sel) || EXEMPT_SELECTOR.test(sel)) continue;
   const where = r.media.length ? r.media.join(' & ') : 'every width';
   if (custom.length && !componentSelector(sel)) bad.push(`line ${r.line} [${where}] ${sel} sets custom property ${custom.map(([p]) => p).join(', ')}`);
   if (!layout.length) continue;
   // Inside a tablet media query only custom properties and display:none are allowed, even on a component.
   if (r.media.length) bad.push(`line ${r.line} [${where}] ${sel} sets ${layout.map(([p]) => p).join(', ')}`);
   else if (!componentSelector(sel)) bad.push(`line ${r.line} [${where}] ${sel} sets ${layout.map(([p]) => p).join(', ')}`);
  }
 }
 return bad;
}

test('between 601 and 1100 px no rule sizes, places or wraps a single top-bar element', () => {
 assert.deepEqual(offenders(css), []);
});

// The checker itself: it catches the overrides a shared class used to hide, and lets component rules through.
test('the check tells a component rule from a rule on one element', () => {
 const caught = [
  '.top #export{padding:0 14px}',
  '.top a.logo.chrome-control{width:44px}',
  '.top #name.chrome-field{padding-right:8px}',
  '.top .export-split:has(>#export.chrome-primary){height:44px}',
  '.top .file-menu>button.chrome-control{height:44px}',
  '.top .name-field::before{padding-right:32px}',
  '.top .logo{--chrome-pad:7px}',
  '.logo-mark{height:18px}',
  '@media (min-width:601px) and (max-width:1100px){.top .chrome-control{height:44px}}',
  '@media (max-width:1024px){.top .export-split>#export{width:44px}}',
  '@media (min-width:601px){.top .name-field::after{padding:0 8px}}',
  '@media (orientation:portrait) and (min-width:601px) and (max-width:1024px){.top{height:56px}}',
 ];
 for (const rule of caught) assert.equal(offenders(rule).length, 1, `not caught: ${rule}`);
 const allowed = [
  '.top .chrome-control{height:var(--chrome-h);padding:0 var(--chrome-pad)}',
  '.top .chrome-control{--logo-gap:0px}',
  ':root{--logo-h:18px}',
  '.top .chrome-square{width:var(--chrome-h);padding:0}',
  '.top .chrome-field>input{padding:0;width:0;min-width:100%}',
  '.chrome-field>.save-status{width:24px}',
  '.chrome-field::before{padding:0}',
  '.top{height:var(--top-bar-h)}',
  '@media (min-width:601px) and (max-width:1100px) and (pointer:coarse){:root{--chrome-h:44px}}',
  '@media (min-width:601px) and (max-width:1024px) and (orientation:portrait){.top #new,.top #open{display:none}}',
  '@media (max-width:600px){.top #export{width:44px}}',
  '@media (max-height:500px) and (max-width:900px){.top .logo{margin:0}}',
  '.top .chrome-trigger[aria-expanded=true]{background:#e1f1ec}',
  '.top .chrome-control[data-tooltip]::after{top:calc(100% + 7px)}',
 ];
 for (const rule of allowed) assert.deepEqual(offenders(rule), [], `wrongly caught: ${rule}`);
});
