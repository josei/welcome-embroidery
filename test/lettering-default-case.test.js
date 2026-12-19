import test from 'node:test';
import assert from 'node:assert/strict';
import {loadBundledFonts} from '../server-fonts.js';
import {getFont} from '../src/fonts.js';
import {applyOperations, initialDocument, textPrimitives} from '../src/engine.js';
import {DEFAULT_LETTERING_FONT} from '../src/fontHelpers.js';

const FONT_ROOT = new URL('..', import.meta.url).pathname;
loadBundledFonts(FONT_ROOT);

function typed(text, font) {
  const d = initialDocument();
  d.objects = [];
  applyOperations(d, [{op: 'add_text', id: 't', text, x: 0, y: 0, font, height: 8, thread: '#527461'}]);
  return d.objects[0];
}

test('new lettering starts in a bundled font that has lower-case letters', () => {
  const font = getFont(DEFAULT_LETTERING_FONT);
  assert.ok(font, 'the default lettering font is a bundled font');
  assert.equal(font.letterCase ?? '', '', 'the default font is not forced to one case');
  assert.notEqual(DEFAULT_LETTERING_FONT, 'welcome-mono/1', 'Welcome Mono draws capitals only');
});

test('typing "Ana" in the default font keeps the text and draws lower-case glyphs', () => {
  const o = typed('Ana', DEFAULT_LETTERING_FONT);
  assert.equal(o.text, 'Ana');
  const drawn = JSON.stringify(textPrimitives(o));
  const capitals = JSON.stringify(textPrimitives({...o, text: 'ANA'}));
  assert.notEqual(drawn, capitals, 'the lower-case letters are drawn from their own glyphs');
});
