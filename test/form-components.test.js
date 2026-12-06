import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';

// The panel-body form components render to markup that the stylesheet sizes: a command, a pair, a text box and a fact list
// each carry the class its height, border and radius come from. The markup is checked here, not by eye.

let server;
let components;

before(async () => {
  server = await createServer({configFile: false, root: process.cwd(), logLevel: 'silent', appType: 'custom', server: {middlewareMode: true, hmr: false}});
  components = await server.ssrLoadModule('/src/components/FormControls.tsx');
});

after(async () => {
  await server?.close();
});

const render = (element) => renderToStaticMarkup(element);

test('a command is a button at the field height, full width by default', () => {
  const html = render(createElement(components.FormCommand, {label: 'Rotate the hoop', onClick: () => {}}));
  assert.match(html, /^<button[^>]* type="button"/);
  assert.match(html, /class="form-command form-command-full"/);
  assert.match(html, />Rotate the hoop<\/button>$/);
});

test('a command takes the half width by a prop', () => {
  const html = render(createElement(components.FormCommand, {label: 'Mirror', width: 'half'}));
  assert.match(html, /class="form-command form-command-half"/);
});

test('a command that stays on marks its pressed state for the stylesheet', () => {
  const html = render(createElement(components.FormCommand, {label: 'Move on canvas', pressed: true, onClick: () => {}}));
  assert.match(html, /aria-pressed="true"/);
});

test('a command with a glyph keeps the glyph out of its accessible name', () => {
  const html = render(createElement(components.FormCommand, {label: 'Mirror', glyph: 'i-flip-v'}));
  assert.match(html, /<svg[^>]*aria-hidden="true"[^>]*><use href="#i-flip-v"/);
});

test('a button pair puts two equal command halves in one group row', () => {
  const html = render(createElement(components.FormButtonPair, {
    first: {label: 'Undo'},
    second: {label: 'Redo'},
  }));
  assert.match(html, /class="form-row"/);
  assert.match(html, /<div class="form-button-pair" role="group">/);
  assert.equal((html.match(/class="form-command form-command-full"/g) ?? []).length, 2);
  assert.match(html, /<label class="form-label"><\/label>/);
});

test('a text box sits in the form row, its label in the label column and the field in the control column', () => {
  const html = render(createElement(components.FormText, {id: 'docName', label: 'Name', value: 'Hoop', onChange: () => {}}));
  assert.match(html, /^<div class="form-row">/);
  assert.match(html, /<label class="form-label" for="docName">Name<\/label>/);
  assert.match(html, /<div class="form-control"><input id="docName" type="text" class="form-field" value="Hoop"/);
});

test('a section names its unit once, in a caption before its rows', () => {
  const html = render(createElement(components.FormSection, {caption: 'Size in mm'}, createElement('div', null, 'row')));
  assert.equal((html.match(/class="form-caption"/g) ?? []).length, 1);
  assert.match(html, /^<div class="form-section"><p class="form-caption">Size in mm<\/p><div>row<\/div><\/div>$/);
});

test('a fact list pairs each name with its value and shows the tick only where asked', () => {
  const html = render(createElement(components.FormFacts, {facts: [
    {name: 'Hoop', value: '130 × 180 mm', tick: true},
    {name: 'Stitches', value: '1 204'},
  ]}));
  assert.match(html, /<dl class="form-facts">/);
  assert.equal((html.match(/class="form-row form-fact"/g) ?? []).length, 2);
  assert.equal((html.match(/<use href="#i-apply"/g) ?? []).length, 1);
  assert.match(html, /<dt class="form-label">Hoop<\/dt>/);
  assert.match(html, /<dt class="form-label">Stitches<\/dt>/);
});
