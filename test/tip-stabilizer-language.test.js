import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

// The tip's text is chosen when src/i18n.js loads, so each language runs in its own Node process with the
// language stored before the first import.
const childScript = `
globalThis.localStorage = {getItem: key => (key === 'welcome.lang' ? process.env.TIP_LANG : null), setItem() {}};
const {initialDocument, applyOperations, validateDocument, designWarnings} = await import('../src/engine.js');
const doc = initialDocument();
doc.objects = [];
applyOperations(doc, [
  {op: 'add_shape', id: 'r', kind: 'rect', x: -20, y: -15, width: 40, height: 30, stitch: 'fill'},
  {op: 'set_settings', fabric: process.env.TIP_FABRIC},
]);
validateDocument(doc);
const tips = designWarnings(doc).filter(w => w.category === 'fabric');
process.stdout.write(JSON.stringify(tips.map(w => w.message)));
`;

/**
 * @param {string} language
 * @param {string} fabric
 */
function fabricTipIn(language, fabric) {
 const out = execFileSync(process.execPath, ['--input-type=module', '-e', childScript], {
  cwd: fileURLToPath(new URL('.', import.meta.url)),
  env: {...process.env, TIP_LANG: language, TIP_FABRIC: fabric},
  encoding: 'utf8',
 });
 return JSON.parse(out);
}

test('the towel stabilizer tip reads in Spanish when the UI is Spanish', () => {
 assert.deepEqual(fabricTipIn('es', 'towel'), [
  'Estabilizador para Toalla de rizo o polar: respaldo desgarrable con una capa hidrosoluble sobre los bucles, para que las puntadas no se hundan en el rizo.',
 ]);
});

test('the towel stabilizer tip keeps the English text in en-US', () => {
 assert.deepEqual(fabricTipIn('en', 'towel'), [
  'Stabilizer for Terry towel or fleece: tear-away backing with a water-soluble topping on the loops, so the stitches do not sink into the pile.',
 ]);
});

test('the knit stabilizer tip reads fully in Spanish when the UI is Spanish', () => {
 assert.deepEqual(fabricTipIn('es', 'knit'), [
  'Estabilizador para Punto elástico: malla cut-away. El punto se estira, así que el respaldo debe quedarse bajo las puntadas; el desgarrable deja que las puntadas se frunzan.',
 ]);
});

test('the denim stabilizer tip reads fully in Spanish when the UI is Spanish', () => {
 assert.deepEqual(fabricTipIn('es', 'denim'), [
  'Estabilizador para Vaquero: respaldo cut-away o desgarrable grueso para un tejido denso y estable.',
 ]);
});
