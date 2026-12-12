import {test} from 'node:test';
import assert from 'node:assert/strict';
import {towelHash,towelLoopTop} from '../src/preview3d.js';

// Each towel loop's crown height comes from a per-cell hash. Neighbouring loops must not share a height, or the pile reads as a
// regular grid of identical rings, and the height must stay within 30 % of the loop's nominal height.

test('towel hash returns values in [0, 1) that differ between neighbouring cells', () => {
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const h = towelHash(x, y);
      assert.ok(h >= 0 && h < 1, `hash(${x}, ${y}) = ${h}`);
      assert.notEqual(h, towelHash(x + 1, y));
      assert.notEqual(h, towelHash(x, y + 1));
    }
  }
});

test('adjacent towel loops never share a crown height', () => {
  for (let y = -16; y < 48; y++) {
    for (let x = -16; x < 48; x++) {
      const top = towelLoopTop(x, y);
      assert.notEqual(top, towelLoopTop(x + 1, y), `cells (${x}, ${y}) and (${x + 1}, ${y})`);
      assert.notEqual(top, towelLoopTop(x, y + 1), `cells (${x}, ${y}) and (${x}, ${y + 1})`);
    }
  }
});

test('towel loop heights stay within 30 % of their nominal 1.4 to 3.2 mm', () => {
  let lo = Infinity, hi = -Infinity;
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const nominal = 1.4 + 1.8 * towelHash(x + 59, y + 59);
      const top = towelLoopTop(x, y);
      assert.ok(top >= nominal * 0.7 - 1e-9 && top <= nominal * 1.3 + 1e-9, `cell (${x}, ${y})`);
      lo = Math.min(lo, top);
      hi = Math.max(hi, top);
    }
  }
  // The spread is real: the loops are not all one height.
  assert.ok(hi - lo > 1, `spread ${hi - lo}`);
});
