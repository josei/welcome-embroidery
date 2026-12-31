import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {loadBundledFonts} from '../server-fonts.js';
import {initialDocument, compile} from '../src/engine.js';
import {roundBends, THREAD_MM} from '../src/threadPieces.js';

// The default design's stitches, split into thread segments the way the preview reads them (see planThreadPieces),
// then bent by roundBends. Every bend of the design is checked, not a synthetic corner.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
loadBundledFonts(ROOT);
const plan = compile(initialDocument());
const collected = [];
{
  let last = null, colour = plan.colors?.[0] || '#527461', lastSat = -2, runId = -1;
  for (let i = 0; i < plan.stitches.length; i++) {
    const s = plan.stitches[i];
    if (s.cmd === 'color') { colour = s.thread || colour; last = [s.x, s.y]; continue; }
    if (s.cmd === 'jump') { last = [s.x, s.y]; continue; }
    if (s.cmd === 'trim' || s.cmd === 'end') { last = null; continue; }
    if (s.cmd !== 'stitch') continue;
    if (last && (last[0] !== s.x || last[1] !== s.y)) {
      let group = -1;
      if (s.satin === true) { if (lastSat !== i - 1) runId++; lastSat = i; group = runId; }
      collected.push({x0: last[0], y0: last[1], x1: s.x, y1: s.y, o: i, key: colour, satin: s.satin === true,
        under: s.underlay === true || s.travel === true, cs: 1, ce: 1, group, r: 0, g: 0, b: 0});
    }
    last = [s.x, s.y];
  }
}
const out = roundBends(collected);

test('every arc in the default design has a centre radius of at least one thread width', () => {
  const arcs = out.filter(p => p.circle);
  assert.ok(arcs.length > 0, 'the default design has at least one bend that is drawn as an arc');
  for (const p of arcs) assert.ok(p.circle.r >= THREAD_MM - 1e-9, `arc of radius ${p.circle.r} mm`);
});

test('every bend in the default design that is not an arc keeps a real stitch end on both sides', () => {
  for (let k = 0; k + 1 < out.length; k++) {
    const a = out[k], b = out[k + 1];
    if (a.circle || b.circle) continue;
    const joined = Math.abs(a.x1 - b.x0) < 1e-9 && Math.abs(a.y1 - b.y0) < 1e-9;
    if (!joined || a.key !== b.key || a.satin || b.satin) continue;
    assert.ok(a.ce === 1 && b.cs === 1, `corner at (${a.x1.toFixed(2)}, ${a.y1.toFixed(2)}) keeps both stitch ends`);
  }
});
