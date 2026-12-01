import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Every icon in the editor's two sprites draws a different shape. Two commands that share a drawing show the same glyph on
// one screen, so a copied or mis-pointed drawing is caught here rather than by eye.

const SOURCES = ['src/components/EditorIcons.tsx', 'src/components/ReadoutIcons.tsx'];
const SYMBOL = /<symbol id=\{"(i-[^"]+)"\}[^>]*>([\s\S]*?)<\/symbol>/g;

// The drawing of a symbol with its layout whitespace removed, so two symbols compare by what they draw.
function drawingOf(body) {
  return body.replace(/\{" "\}/g, '').replace(/\s+/g, '');
}

function symbolsOf(file) {
  const text = readFileSync(file, 'utf8');
  return [...text.matchAll(SYMBOL)].map(([, id, body]) => ({id, drawing: drawingOf(body)}));
}

test('every icon in the sprites has its own drawing', () => {
  const symbols = SOURCES.flatMap(symbolsOf);
  assert.ok(symbols.length > 100, `found ${symbols.length} icons`);
  const byDrawing = new Map();
  for (const {id, drawing} of symbols) {
    byDrawing.set(drawing, [...(byDrawing.get(drawing) ?? []), id]);
  }
  const shared = [...byDrawing.values()].filter((ids) => ids.length > 1);
  assert.deepEqual(shared, []);
});

test('Cut and Close draw different shapes', () => {
  const symbols = SOURCES.flatMap(symbolsOf);
  const drawing = (id) => symbols.find((s) => s.id === id)?.drawing;
  assert.ok(drawing('i-cut'), 'i-cut exists');
  assert.notEqual(drawing('i-cut'), drawing('i-close'));
});
