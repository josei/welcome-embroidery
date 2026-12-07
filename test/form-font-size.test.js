import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

// Every form rule sets its text size from a design token, so a label, a field, a command and an action always share one size.
// A literal px size in a form rule would split the sizes again, so this reads the stylesheet and fails on one.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

// The innermost rules: each is a selector list and its declarations. An @media wrapper has no declarations of its own.
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => ({selector: m[1].trim(), declarations: m[2]}));

// The form rules: the panel-body classes and the inspector's own rules, which set the controls inside Properties.
const FORM_SELECTOR = /\.form-|#inspector|#exportDialog \.form-/;

test('form rules size their text with a --fs token, never a px literal', () => {
  const literal = rules
    .filter(r => FORM_SELECTOR.test(r.selector))
    .filter(r => /font-size\s*:\s*\d+(\.\d+)?px/.test(r.declarations))
    .map(r => r.selector);
  assert.deepEqual(literal, [], `form rules with a px font size: ${literal.join(' | ')}`);
});

test('the form font size is the label token, not a larger one', () => {
  const field = rules.find(r => r.selector === '.form-field');
  assert.ok(field, 'the .form-field rule exists');
  assert.match(field.declarations, /font-size\s*:\s*var\(--fs-body\)/, 'fields take --fs-body');
  const label = rules.find(r => r.selector === '.form-label');
  assert.match(label.declarations, /font-size\s*:\s*var\(--fs-body\)/, 'labels take --fs-body');
});
