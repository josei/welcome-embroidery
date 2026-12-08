// @ts-check
// Splits each stitch into straight pieces so a long satin can bend with the cloth. Each piece is drawn as its own quad.
// Only a stitch's real two ends are darkened in the shader; the joints between pieces are not, so a satin shows no band.

// Longest piece a stitch is drawn in, in millimetres.
export const PIECE_MM = 1.5;

/**
 * Appends the pieces of one stitch. Each piece adds 8 numbers to `out` (x0, y0, x1, y1, r, g, b, sequence) and
 * 2 to `caps` (1 if the piece's start is a stitch's real start, 1 if its end is a stitch's real end, else 0).
 * @param {number[]} out
 * @param {number[]} caps
 * @param {number} x0
 * @param {number} y0
 * @param {number} x1
 * @param {number} y1
 * @param {number} r
 * @param {number} g
 * @param {number} b
 * @param {number} seq
 */
export function splitSegment(out, caps, x0, y0, x1, y1, r, g, b, seq) {
  const parts = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / PIECE_MM));
  for (let k = 0; k < parts; k++) {
    const a = k / parts, c = (k + 1) / parts;
    out.push(x0 + (x1 - x0) * a, y0 + (y1 - y0) * a, x0 + (x1 - x0) * c, y0 + (y1 - y0) * c, r, g, b, seq);
    caps.push(k === 0 ? 1 : 0, k === parts - 1 ? 1 : 0);
  }
}
