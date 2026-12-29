import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {loadBundledFonts} from '../server-fonts.js';
import {initialDocument, compile} from '../src/engine.js';
import {planThreadPieces, packThreadBuffers, packPieceTexture, packArcTexture} from '../src/threadBuffers.js';

// The thread buffers the 3D preview uploads for the default design, built in node the same way the preview builds them.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
loadBundledFonts(ROOT);
const plan = compile(initialDocument());

// The budget the thread buffers are measured against: 12.4 decimal megabytes. The test reports the total against it and never fails on it.
const BUDGET_BYTES = 12_400_000;

test('the default design buffers are measured and reported in bytes', () => {
  const t = planThreadPieces(plan);
  const pieces = t.count;
  const tubes = new Uint8Array(t.pieceTubes);
  const caps = new Float32Array(t.caps);
  const pieceArc = new Float32Array(t.pieceArc);
  const vertex = packThreadBuffers(tubes, caps, pieceArc);
  // The per-piece texture: each piece's values the shader reads (five texels a piece).
  const piece = packPieceTexture(new Float32Array(t.pieces), caps, new Float32Array(t.pieceRests),
    new Float32Array(t.pieceWidths), new Float32Array(t.pieceGrooves), new Float32Array(t.pieceUnders),
    new Float32Array(t.pieceReaches), pieceArc);
  // The bend arc texture: the centre line of every bend, two texels a vertex. Empty of bends it is one texel row.
  const arc = packArcTexture(new Float32Array(t.arcVerts));

  const vertexBytes = vertex.corners.byteLength + vertex.ring.byteLength + vertex.owner.byteLength;
  const indexBytes = vertex.indices.byteLength;
  const pieceBytes = piece.data.byteLength;
  const arcBytes = arc.data.byteLength;
  const total = vertexBytes + indexBytes + pieceBytes + arcBytes;

  console.log(`default design: ${pieces} thread pieces, ${t.arcVerts.length / 4} bend arc texels`);
  console.log(`vertex buffers: ${vertexBytes} bytes`);
  console.log(`index buffer: ${indexBytes} bytes`);
  console.log(`piece texture: ${pieceBytes} bytes`);
  console.log(`bend arc texture: ${arcBytes} bytes`);
  console.log(`total: ${total} bytes (${(total / 1e6).toFixed(3)} MB; budget ${BUDGET_BYTES} bytes, ${((100 * total) / BUDGET_BYTES).toFixed(1)}% of it)`);

  assert.ok(pieces > 0, 'the default design has thread pieces');
  assert.ok(Number.isFinite(total) && total > 0, 'the total is reported as a positive byte count');
});
