// Checks the Layers row CSS in styles.css. A group row and an object row share one touch layout, so no selector in the touch
// block is written for a group line alone, and the group's own geometry (its caret width, name and count) comes from the shared
// rules. A rule scoped to the group line would make the two kinds of row drift apart again.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Comments are dropped so their words never end up in a selector.
const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

// Returns the text inside the braces of the first at-rule that starts with the given prefix.
function blockAt(source, prefix) {
  const start = source.indexOf(prefix);
  assert.notEqual(start, -1, `no block starts with ${prefix}`);
  const open = source.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    if (source[i] === '{') depth++;
    if (source[i] === '}' && --depth === 0) return source.slice(open + 1, i);
  }
  assert.fail(`unclosed block at ${prefix}`);
}

// Every rule in the text as its selector list.
function selectors(text) {
  return [...text.matchAll(/([^{}]+)\{[^{}]*\}/g)].map(([, selector]) => selector.trim());
}

test('the touch Layers row has no selector written for a group line alone', () => {
  const touch = blockAt(css, '@media (max-width:1100px),(min-width:1101px) and (orientation:landscape) and (pointer:coarse){');
  const scoped = selectors(touch).filter(sel => sel.includes('group-line'));
  assert.deepEqual(scoped, [], 'a touch-row selector names group-line');
});

test('no selector in the stylesheet is scoped to the group line', () => {
  assert.equal(css.includes('group-line'), false, 'styles.css names group-line; the group row shares the object row rules');
});
