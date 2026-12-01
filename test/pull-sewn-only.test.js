import test from 'node:test';
import assert from 'node:assert/strict';
import {distortionGrid, sewnStitchesUpTo} from '../src/fabrics.js';

// Two colour blocks: a flower sewn first, then a leaf in a different place that is not sewn yet at the playhead.
const run = (from, to, y) => Array.from({length: to - from}, (_, i) => ({cmd: 'stitch', x: from + i * 0.5, y}));
const flower = run(-20, -10, -5);
const leaf = run(10, 20, 10);
const plan = {stitches: [...flower, {cmd: 'colour', x: 0, y: 0}, ...leaf]};
const hoop = {w: 110, h: 110};

// The painted cells are the grid cells whose value is above zero.
const paintedCells = grid => grid.values.reduce((cells, v, i) => (v > 0 ? [...cells, i] : cells), []);
const cellOf = (grid, x, y) => Math.floor((y - grid.y0) / grid.cell) * grid.cols + Math.floor((x - grid.x0) / grid.cell);

test('pull overlay paints no stitch from a colour block that is not sewn at the playhead', () => {
  const playhead = flower.length + 1; // the flower is sewn, the leaf is not
  const grid = distortionGrid(sewnStitchesUpTo(plan, playhead), 'woven', hoop);
  const leafCells = new Set(leaf.map(s => cellOf(grid, s.x, s.y)));
  const painted = new Set(paintedCells(grid));
  for (const cell of leafCells) assert.ok(!painted.has(cell), `the unsewn leaf cell ${cell} is painted`);
  assert.ok(painted.size > 0, 'the sewn flower is painted');
});

test('pull overlay paints the whole plan once every stitch is sewn', () => {
  const grid = distortionGrid(sewnStitchesUpTo(plan, plan.stitches.length), 'woven', hoop);
  const leafCells = leaf.map(s => cellOf(grid, s.x, s.y));
  assert.ok(leafCells.some(cell => grid.values[cell] > 0), 'the leaf is painted once it is sewn');
});

test('sewnStitchesUpTo keeps only the stitches before the limit and clamps the range', () => {
  assert.equal(sewnStitchesUpTo(plan, 3).stitches.length, 3);
  assert.equal(sewnStitchesUpTo(plan, -4).stitches.length, 0);
  assert.equal(sewnStitchesUpTo(plan, 10_000).stitches.length, plan.stitches.length);
});
