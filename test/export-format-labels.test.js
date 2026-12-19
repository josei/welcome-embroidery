import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ES_ADDITIONS } from '../src/i18nAdditions.js';

// A format label that names more than a brand (a word such as "thread color list") needs a Spanish entry under the same
// key, so the es-ES export dialog never shows English. A label that is only a brand ("JEF · Janome") reads the same in both.
test('every export format label with words has a Spanish translation under the same key', () => {
  const source = readFileSync(new URL('../src/exportFormatState.ts', import.meta.url), 'utf8');
  const labels = [...source.matchAll(/value: '[^']+', label: '([^']+)', group:/g)].map(m => m[1]);
  assert.ok(labels.length >= 17, 'found the format labels');
  const brandOnly = /^[A-Z][\w]*( \(v\d\))?$/;
  const missing = labels.filter(label => {
    const named = label.split(' · ')[1] ?? '';
    return !brandOnly.test(named) && !(label in ES_ADDITIONS);
  });
  assert.deepEqual(missing, [], 'labels without a Spanish entry');
});
