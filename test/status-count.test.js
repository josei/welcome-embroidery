import {test} from 'node:test';
import assert from 'node:assert/strict';
import {designCountState, issueCount, issueObjectIds, listedSewingTips} from '../src/statusCount.js';

const ready = {errors: [], issues: [], count: 2514};
const outside = {errors: ['Logo extends 2.5 mm past the hoop.'], issues: [{id: 1, message: 'x'}], count: 2514};

test('a design with nothing outside the hoop shows the ready count as a figure, not in the warning colour', () => {
  assert.deepEqual(designCountState({plan: ready, compileError: '', }), {figure: true, error: false});
});

test('an object past the hoop keeps the count as a figure and marks it as an error', () => {
  assert.deepEqual(designCountState({plan: outside, compileError: '', }), {figure: true, error: true});
});

test('a failed compile is an error and has no figure', () => {
  assert.deepEqual(designCountState({plan: null, compileError: 'boom', }), {figure: false, error: true});
});

test('the stitch view shows the same figure and error state as the design view', () => {
  assert.deepEqual(designCountState({plan: outside, compileError: ''}), {figure: true, error: true});
});

test('the issues chip counts each object with an issue or a sewing tip once', () => {
  assert.equal(issueCount({issues: [], tips: []}), 0);
  assert.equal(issueCount({issues: [{id: 'a'}], tips: [{id: 'a'}]}), 1);
  assert.equal(issueCount({issues: [{id: 'a'}], tips: [{id: 'b'}, {id: 'c'}]}), 3);
});

test('the issues chip cycles through each object once, in the order they were reported', () => {
  assert.deepEqual(issueObjectIds({issues: [{id: 'a'}], tips: [{id: 'a'}, {id: 'b'}]}), ['a', 'b']);
  assert.deepEqual(issueObjectIds({issues: [], tips: []}), []);
});

test('the issues list drops a hoop tip about an object the compile already reports past the hoop', () => {
  const issues = [{id: 'logo', message: 'Logo extends 2.5 mm past the hoop.'}];
  const tips = [{id: 'logo', category: 'hoop', message: 'Logo reaches outside the 100×100 mm hoop.'}, {id: 'logo', category: 'fill', message: 'x'}];
  assert.deepEqual(listedSewingTips({issues, tips}), [{id: 'logo', category: 'fill', message: 'x'}]);
});

test('the issues list keeps a hoop tip when the compile reports no issue for that object', () => {
  const tips = [{id: 'logo', category: 'hoop', message: 'Logo reaches outside the 100×100 mm hoop.'}];
  assert.deepEqual(listedSewingTips({issues: [], tips}), tips);
});
