import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {join} from 'node:path';

// The 3D preview's environment choice, checked from the source without a browser. The browser checks (the controls at each size,
// the touch-point projection, the screenshots) live in the Playwright specs.

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('the Studio set is loaded only by a dynamic import inside the Studio branch', () => {
  const simulation = read('src/simulation.js');
  assert.doesNotMatch(simulation, /^import .*from '\.\/studio\.js'/m, 'no static import of the studio module');
  const dynamic = simulation.match(/import\('\.\/studio\.js'\)/g) ?? [];
  assert.equal(dynamic.length, 1, 'one dynamic import of the studio module');
  const branch = simulation.indexOf("if (environment !== 'studio')");
  assert.ok(branch >= 0 && simulation.indexOf("import('./studio.js')") > branch,
    'the import comes after the Plain early return');
});

test('the environment choice offers two one-word labels, Plain first and Studio second', () => {
  const panel = read('src/components/PreviewPanel.tsx');
  const block = panel.match(/const ENVIRONMENTS[^;]*;/s)?.[0] ?? '';
  const labels = [...block.matchAll(/\['(plain|studio)', '([^']+)'/g)].map(([, id, label]) => [id, label]);
  assert.deepEqual(labels.map(([id]) => id), ['plain', 'studio']);
  for (const [, label] of labels) assert.match(label, /^[A-Za-z]+$/, `${label} is one word`);
});

test('the environment choice is in the 3D view, not in its own panel', () => {
  const panel = read('src/components/PreviewPanel.tsx');
  assert.match(panel, /id="previewEnvironment"/);
  assert.match(panel, /aria-label=\{t\('Environment'\)\}/);
});

test('no separate Studio view mode, canvas or icon is left in the code', () => {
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
    assert.doesNotMatch(text, /#studio\b/, `${file} has no #studio canvas`);
    assert.doesNotMatch(text, /i-studio/, `${file} has no i-studio icon`);
    assert.doesNotMatch(text, /viewMode[^\n]*'studio'/, `${file} has no 'studio' view mode`);
  }
});
