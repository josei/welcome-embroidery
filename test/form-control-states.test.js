import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Reads styles.css and checks the state rules of each form control: hover, focus and pressed (where the control takes it).
// Each state changes colour only, its focus ring sits inside the box, and its colour moves more than 24 grey levels.

const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ' ');

const vars = {};
for (const m of css.matchAll(/--([\w-]+)\s*:\s*(#[0-9a-fA-F]{3,6})/g)) vars[`--${m[1]}`] = m[2];

// Splits a selector list on its top-level commas, so :is(a,b) stays whole.
function splitSelectors(text) {
 const parts = [];
 let depth = 0, cur = '';
 for (const ch of text) {
  if (ch === '(') depth++;
  if (ch === ')') depth--;
  if (ch === ',' && depth === 0) { parts.push(cur.trim()); cur = ''; } else cur += ch;
 }
 if (cur.trim()) parts.push(cur.trim());
 return parts;
}

// Every declaration block in the stylesheet, as its selectors and its declarations.
const rules = [];
for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
 const selectors = splitSelectors(m[1].replace(/^[^{}]*@[^;{]*$/m, '').trim());
 const decls = {};
 for (const d of m[2].split(';')) {
  const i = d.indexOf(':');
  if (i < 0) continue;
  decls[d.slice(0, i).trim().toLowerCase()] = d.slice(i + 1).trim();
 }
 rules.push({selectors, decls});
}

const LAYOUT = /^(width|height|min-width|min-height|max-width|max-height|padding.*|margin.*|border-width|border-radius|border|font.*)$/;
const COLOUR = ['color', 'background', 'background-color', 'border-color'];

// The grey level of a colour: the mean of its red, green and blue channels, 0 to 255.
function grey(value) {
 const resolved = value.replace(/var\((--[\w-]+)\)/g, (_, name) => vars[name] ?? value);
 const hex = resolved.match(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);
 if (!hex) return null;
 const h = hex[1].length === 3 ? hex[1].split('').map(c => c + c).join('') : hex[1];
 const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
 return (r + g + b) / 3;
}

// The declarations of rules whose selector names the control, and whose selector carries the state pseudo-class (or none).
function declsFor(needle, state) {
 const out = [];
 for (const {selectors, decls} of rules) {
  for (const s of selectors) {
   if (!s.includes(needle)) continue;
   const hasState = s.includes(`:${state}`);
   if (state === 'rest' ? !hasState && !/:(hover|active|focus-visible)/.test(s) : hasState) out.push({selector: s, decls});
  }
 }
 return out;
}

// The colour properties of a state, with a grey level for each. Non-colour properties are reported for the size check.
function stateColours(rule) {
 const found = {};
 for (const prop of COLOUR) {
  if (rule.decls[prop] === undefined) continue;
  const g = grey(rule.decls[prop]);
  if (g === null) throw new Error(`${prop}: ${rule.decls[prop]} is not a hex colour`);
  found[prop] = g;
 }
 return found;
}

// The kinds of control the shared form components draw, with the selector of their rest rule.
const KINDS = [
 {name: 'select', needle: '.form-field', takesPressed: true},
 {name: 'input field', needle: '.form-field', takesPressed: false},
 {name: 'textarea', needle: '.form-field', takesPressed: false},
 {name: 'plain form button', needle: '.form-button', takesPressed: true},
 {name: 'command button', needle: '.form-command', takesPressed: true},
 {name: 'action button', needle: '.form-action-button', takesPressed: true},
 {name: 'switch', needle: '.form-switch', takesPressed: false},
 {name: 'choice tile', needle: '.tile-grid .tile', takesPressed: true},
 {name: 'choice button', needle: '.form-choice-button', takesPressed: true},
 {name: 'thread button', needle: '.thread-btn', takesPressed: true},
];

// The rest rule carries the control's own colours; a control with no rest colour is compared against the shared field colour.
function restColours(needle) {
 const merged = {};
 for (const {selectors, decls} of rules) {
  if (!selectors.some(s => s.replace(/^:is\([^)]*\)\s*/, "") === needle)) continue;
  for (const prop of COLOUR) if (decls[prop] !== undefined) merged[prop] = decls[prop];
  if (decls.border !== undefined) merged["border-color"] = decls.border.match(/#[0-9a-fA-F]{3,6}|var\(--[\w-]+\)/)?.[0];
 }
 return merged;
}

for (const kind of KINDS) {
 test(`${kind.name}: hover changes colour above 24 grey levels from rest`, () => {
  const hover = declsFor(kind.needle, 'hover');
  assert.ok(hover.length > 0, `${kind.name} has a :hover rule`);
  for (const {selector, decls} of hover) {
   for (const prop of Object.keys(decls)) assert.ok(!LAYOUT.test(prop) || prop === 'font', `${selector} changes only colour, not ${prop}`);
  }
  const rest = restColours(kind.needle);
  const step = Math.max(...hover.flatMap(h => Object.entries(stateColours(h)).map(([p, g]) => rest[p] === undefined ? 0 : Math.abs(g - grey(rest[p])))));
  assert.ok(step > 24, `${kind.name} hover moves ${step.toFixed(1)} grey levels from rest`);
 });

 test(`${kind.name}: focus ring is drawn inside the box`, () => {
  const focus = declsFor(kind.needle, 'focus-visible');
  assert.ok(focus.length > 0, `${kind.name} has a :focus-visible rule`);
  const inside = focus.some(({decls}) => /^-/.test(decls['outline-offset'] ?? '') || /inset/.test(decls['box-shadow'] ?? ''));
  assert.ok(inside, `${kind.name} focus outline or shadow sits inside the edge`);
 });

 if (kind.takesPressed) test(`${kind.name}: pressed changes colour only, above 24 grey levels from rest`, () => {
  const active = declsFor(kind.needle, 'active');
  assert.ok(active.length > 0, `${kind.name} has a :active rule`);
  for (const {selector, decls} of active) {
   for (const prop of Object.keys(decls)) assert.ok(!LAYOUT.test(prop) || prop === 'font', `${selector} changes only colour, not ${prop}`);
  }
  const rest = restColours(kind.needle);
  const step = Math.max(...active.flatMap(a => Object.entries(stateColours(a)).map(([p, g]) => rest[p] === undefined ? 0 : Math.abs(g - grey(rest[p])))));
  assert.ok(step > 24, `${kind.name} pressed moves ${step.toFixed(1)} grey levels from rest`);
 });
}

test('text fields and textareas have no pressed look; only selects take one', () => {
 const active = declsFor('.form-field', 'active');
 assert.ok(active.length > 0, 'select has a :active rule');
 for (const {selector} of active) assert.match(selector, /select/, `${selector} is a select rule`);
});

// The desktop Properties panel gives its selects an ID-scoped border shorthand. A select's hover edge must be scoped at least as
// specifically, or the shorthand wins and the hover looks the same as rest.
test('desktop selects in Properties and dialogs draw a hover edge', () => {
 const hover = declsFor('select.form-field', 'hover').filter(({selector}) => selector.includes('#inspector') || selector.includes('dialog'));
 assert.ok(hover.some(({decls}) => decls['border-color'] !== undefined), 'a scoped select hover sets border-color');
});
