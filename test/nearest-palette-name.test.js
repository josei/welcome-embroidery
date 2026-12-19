import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nearestPaletteName } from '../src/threads.js';

const palette = [['Red', '#c8281e'], ['Blue', '#2f6fc4'], ['Navy', '#17275c']];

test('an exact palette colour gives its own name', () => {
  assert.equal(nearestPaletteName('#2f6fc4', palette), 'Blue');
});

test('an unnamed colour gives the name of the nearest palette colour, however far away', () => {
  assert.equal(nearestPaletteName('#b5614f', palette), 'Red');
  assert.equal(nearestPaletteName('#9c7a3a', palette), 'Red');
  assert.equal(nearestPaletteName('#101a40', palette), 'Navy');
});

test('the comparison ignores the case of the hex digits', () => {
  assert.equal(nearestPaletteName('#2F6FC4', palette), 'Blue');
});

test('a value that is not a six-digit hex colour, or an empty palette, has no name', () => {
  assert.equal(nearestPaletteName('blue', palette), null);
  assert.equal(nearestPaletteName('#abc', palette), null);
  assert.equal(nearestPaletteName('#2f6fc4', []), null);
});
