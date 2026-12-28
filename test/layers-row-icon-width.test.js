// Checks the desktop Layers row CSS in styles.css. The Hide and Lock buttons are 24 px boxes at 30 px and 4 px from the row's
// right edge, so the row must reserve at least 54 px on its right in every state, and that one value must hold at every mouse
// width from 1101 px up. A padding that changes on hover, focus or a hidden or locked object moves the stitch count under the icons.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Comments are dropped so their words never end up in a selector.
const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

const ICON_RESERVE_PX = 54;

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

// Every rule in the text as {selector, body}. Nested at-rules are flattened: their inner rules are matched on their own.
function rules(text) {
  return [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({
    selector: selector.trim(),
    body,
  }));
}

// The padding-right values declared on the Layers row, in any state, across the whole stylesheet.
function rowPaddingRightValues(source) {
  const values = [];
  for (const {selector, body} of rules(source)) {
    if (!selector.includes('.object-line:not(.group-line)') || !selector.includes('.object-row')) continue;
    const match = body.match(/padding-right:\s*([\d.]+)px/);
    if (match) values.push({selector, px: Number(match[1])});
  }
  return values;
}

test('Layers row keeps its icon width reserved in every state', () => {
  const desktop = blockAt(css, '@media (min-width:1101px) and (hover:hover) and (pointer:fine){');
  const inDesktop = rules(desktop).filter(
    ({selector, body}) => selector.includes('.object-row') && /padding-right\s*:/.test(body),
  );

  // One rule sets the reserve for the row, and no hover, focus, hidden or locked rule changes it.
  assert.equal(inDesktop.length, 1, 'the desktop block sets padding-right on the row exactly once');
  assert.equal(inDesktop[0].selector, '.object-line:not(.group-line)>.object-row');

  // That value holds both icon boxes: eye at 30–54 px and lock at 4–28 px from the row edge.
  const px = Number(inDesktop[0].body.match(/padding-right:\s*([\d.]+)px/)[1]);
  assert.ok(px >= ICON_RESERVE_PX, `padding-right ${px}px is less than ${ICON_RESERVE_PX}px`);

  // Across the stylesheet, no state or width overrides the reserve for the row.
  const all = rowPaddingRightValues(css);
  assert.ok(all.length >= 1);
  for (const {selector, px: value} of all) {
    assert.equal(value, px, `${selector} sets padding-right to ${value}px, not ${px}px`);
  }
});
