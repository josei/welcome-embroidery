import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {join} from 'node:path';

// The 3D preview always draws the studio behind the design, checked from the source without a browser. The browser checks (the
// 3D view at each size, the drawn studio, the screenshots) live in the Playwright specs.

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('the studio is imported with the 3D view and drawn in every 3D view', () => {
  const simulation = read('src/simulation.js');
  assert.match(simulation, /^import \{createStudioStage\} from '\.\/studio\.js';/m, 'static import of the studio module');
  assert.match(simulation, /preview3d\.setStage\(createStudioStage\)/, 'the studio is set as the backdrop');
  assert.doesNotMatch(simulation, /import\('\.\/studio\.js'\)/, 'no dynamic import of the studio module');
});

test('no Plain/Studio environment choice is left in the code', () => {
  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(new URL(`../${dir}`, import.meta.url))) {
      const path = join(dir, name);
      if (statSync(new URL(`../${path}`, import.meta.url)).isDirectory()) walk(path);
      else if (/\.(js|ts|tsx|mjs|css|html)$/.test(name)) files.push(path);
    }
  };
  walk('src');
  walk('scripts');
  for (const file of files) {
    const text = read(file);
    assert.doesNotMatch(text, /previewEnvironment/, `${file} has no environment group`);
    assert.doesNotMatch(text, /PreviewEnvironment/, `${file} has no environment type`);
    assert.doesNotMatch(text, /data-environment|dataset\.environment/, `${file} has no environment attribute`);
    assert.doesNotMatch(text, /chooseEnvironment/, `${file} has no environment action`);
  }
});

test('the environment strings are gone from the Spanish table', () => {
  const i18n = read('src/i18nAdditions.js');
  assert.doesNotMatch(i18n, /'Environment'|'Plain'|'Studio'|'The cloth alone'/);
});
