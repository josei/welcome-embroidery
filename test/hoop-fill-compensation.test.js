import test from 'node:test';
import assert from 'node:assert/strict';
import {initialDocument, compile, designWarnings, applyOperations, validateDocument} from '../src/engine.js';

// A filled outline is sewn with its pull compensation on every side, and the compile measures that outline against the hoop. The
// hoop tip must measure the same outline, so a fill that sits on the hoop's edge is flagged, and its fix clears the compile too.

function fillAt(x, stitch = 'fill') {
  const doc = initialDocument();
  doc.objects = [];
  doc.hoop = 400;
  applyOperations(doc, [{op: 'add_shape', id: 'edge', kind: 'rect', x, y: 0, width: 20, height: 15, thread: '#cc3333', stitch}]);
  validateDocument(doc);
  return doc;
}

test('a fill that reaches the hoop edge only with its compensation gets a hoop tip, and the fix clears the compile', () => {
  // The rectangle spans 180 to 200 mm, exactly the hoop's half-width: its outline with compensation reaches 200.2 mm.
  const doc = fillAt(180);
  const tip = designWarnings(doc).find(w => w.category === 'hoop');
  assert.ok(tip, 'the hoop tip is listed');
  assert.equal(compile(doc).issues.length, 1, 'the compile reports the overrun the tip describes');
  applyOperations(doc, tip.fix);
  validateDocument(doc);
  assert.equal(designWarnings(doc).some(w => w.category === 'hoop'), false, 'the fix clears the tip');
  assert.deepEqual(compile(doc).issues, [], 'the fix clears the compile too');
});

test('a run stitch is measured on its outline, so a run at the hoop edge gets no hoop tip', () => {
  const doc = fillAt(180, 'run');
  assert.equal(designWarnings(doc).some(w => w.category === 'hoop'), false);
  assert.deepEqual(compile(doc).issues, []);
});
