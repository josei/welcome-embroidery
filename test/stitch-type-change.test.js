import test from 'node:test';
import assert from 'node:assert/strict';
import {initialDocument, applyOperations, validateDocument} from '../src/engine.js';

const TYPES = ['fill', 'run', 'satin', 'motif', 'sequin', 'bead', 'bling'];
// Satin needs a path, and a fill needs a closed path. The stitch type menu refuses these before the change is made,
// so the document validator never sees them from the menu.
const GEOMETRY_REFUSALS = new Set(['center:satin', 'letters:satin', 'stem:fill']);

test('every starter object accepts each stitch type its shape allows', () => {
  for (const id of ['flower', 'center', 'stem', 'leaf', 'letters']) {
    for (const stitch of TYPES) {
      const doc = initialDocument();
      applyOperations(doc, [{op: 'set_object', id, stitch}]);
      if (GEOMETRY_REFUSALS.has(`${id}:${stitch}`)) {
        assert.throws(() => validateDocument(doc), undefined, `${id} as ${stitch} should stay refused`);
      } else {
        assert.doesNotThrow(() => validateDocument(doc), `${id} as ${stitch}`);
        assert.equal(doc.objects.find(o => o.id === id).stitch, stitch);
      }
    }
  }
});

test('changing the stitch type clears the settings only the old type used', () => {
  const doc = initialDocument();
  // Tallo: a tapered satin stem. Running stitch keeps no end width.
  applyOperations(doc, [{op: 'set_object', id: 'stem', stitch: 'run'}]);
  const stem = doc.objects.find(o => o.id === 'stem');
  assert.equal(stem.stitch, 'run');
  assert.equal('satinWidthEnd' in stem, false);
  assert.equal(stem.satinWidth, 2.4);
  validateDocument(doc);

  // Flor silvestre: a three-colour blend. A sequin fill keeps no blend palette.
  const flower = initialDocument();
  applyOperations(flower, [{op: 'set_object', id: 'flower', stitch: 'sequin'}]);
  const bloom = flower.objects.find(o => o.id === 'flower');
  assert.equal(bloom.stitch, 'sequin');
  assert.equal('blendPalette' in bloom, false);
  assert.equal('blendAngle' in bloom, false);
  validateDocument(flower);
});

test('a type that keeps its settings keeps them', () => {
  const doc = initialDocument();
  applyOperations(doc, [{op: 'set_object', id: 'stem', stitch: 'motif'}]);
  assert.equal(doc.objects.find(o => o.id === 'stem').satinWidthEnd, .8);
  applyOperations(doc, [{op: 'set_object', id: 'flower', stitch: 'fill'}]);
  assert.deepEqual(doc.objects.find(o => o.id === 'flower').blendPalette, ['#d9897e', '#e5b089', '#d3ad61']);
  validateDocument(doc);
});
