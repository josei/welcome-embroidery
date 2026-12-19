import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {STUDIO_MATERIALS} from '../src/studio.js';

// The Studio view's materials are generated in code. These checks read the settings the view draws with, so the realistic values
// are pinned without a browser. The browser checks (the canvas, the screenshots, the frame times) live in studio-realistic.spec.js.

test('the thread is a visible twist with a soft sheen', () => {
  const {twistPitch, twistStrength, sheen, shininess} = STUDIO_MATERIALS.thread;
  assert.ok(twistPitch > 0.05 && twistPitch < 1, 'a twist pitch of a fraction of a millimetre');
  assert.ok(twistStrength > 0 && twistStrength < 1, 'the twist shows, and does not wipe out the colour');
  assert.ok(sheen > 0 && sheen < 1, 'the sheen is soft, not a mirror');
  assert.ok(shininess > 1, 'the sheen is a broad highlight, not a point');
});

test('the fabric has a weave that shows only up close, and no highlight', () => {
  const {weavePitch, weaveStrength} = STUDIO_MATERIALS.fabric;
  assert.ok(weavePitch > 0.2 && weavePitch < 1, 'a weave pitch that a close view resolves');
  assert.ok(weaveStrength > 0 && weaveStrength < 0.3, 'the weave is subtle');
  assert.deepEqual(Object.keys(STUDIO_MATERIALS.fabric).sort(), ['weavePitch', 'weaveStrength'], 'the fabric has no shine setting');
});

test('the settings cannot be changed at run time', () => {
  assert.ok(Object.isFrozen(STUDIO_MATERIALS));
  assert.ok(Object.isFrozen(STUDIO_MATERIALS.thread));
  assert.ok(Object.isFrozen(STUDIO_MATERIALS.fabric));
});

test('the Studio module reads no texture file', () => {
  const src = readFileSync(new URL('../src/studio.js', import.meta.url), 'utf8');
  assert.ok(!/sampler2D|texImage2D|\.png|\.jpg|fetch\(/.test(src), 'no texture sampler, image upload or network call');
});
