// @ts-check
// Splits each stitch into straight pieces so a long satin can bend with the cloth. Each piece is drawn as its own quad.
// Only a stitch's real two ends are darkened in the shader; the joints between pieces are not, so a satin shows no band.

// Longest piece a stitch is drawn in, in millimetres.
export const PIECE_MM = 1.5;

// Width of a plain thread, in millimetres.
export const THREAD_MM = 0.5;

// Satin stitches are drawn this much wider than the gap to the next stitch, so neighbours overlap and lie shoulder to shoulder.
export const SATIN_OVERLAP = 1.05;

// The widest a satin ribbon is drawn, in millimetres: twice a plain thread. Satin sewn at more than about 1 mm spacing
// shows cloth between its stitches, and a wider ribbon would fill the 3D view with fewer than three thread widths.
export const SATIN_MAX_MM = 2 * THREAD_MM;

/**
 * Appends the pieces of one stitch. Each piece adds 8 numbers to `out` (x0, y0, x1, y1, r, g, b, sequence) and
 * 2 to `caps` (1 if the piece's start is a stitch's real start, 1 if its end is a stitch's real end, else 0).
 * When `widths` is given, each piece also adds its ribbon width in millimetres to it.
 * When `grooves` is given, each piece adds how far it starts along its segment, in millimetres, so the thread's twist
 * keeps its phase across the joints between pieces.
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
 * @param {number} [width]
 * @param {number[]|null} [widths]
 * @param {number[]|null} [grooves]
 */
export function splitSegment(out, caps, x0, y0, x1, y1, r, g, b, seq, width = THREAD_MM, widths = null, grooves = null) {
  const len = Math.hypot(x1 - x0, y1 - y0);
  const parts = Math.max(1, Math.ceil(len / PIECE_MM));
  for (let k = 0; k < parts; k++) {
    const a = k / parts, c = (k + 1) / parts;
    out.push(x0 + (x1 - x0) * a, y0 + (y1 - y0) * a, x0 + (x1 - x0) * c, y0 + (y1 - y0) * c, r, g, b, seq);
    caps.push(k === 0 ? 1 : 0, k === parts - 1 ? 1 : 0);
    if (widths) widths.push(width);
    if (grooves) grooves.push(a * len);
  }
}

// A thread lies this far above the cloth for each other thread it crosses, and never higher than the most a thread rises.
export const RISE_PER_CROSSING_MM = 0.12;
export const RISE_MAX_MM = 0.48;

// Side of a grid cell, in millimetres, used to find the segments that might cross one another.
const CROSS_CELL_MM = 1;

/**
 * Whether segments i and j of a flat list (four numbers each: x0, y0, x1, y1) properly cross. Segments that share an end,
 * as a stitch does with its neighbour, do not count.
 * @param {ArrayLike<number>} segs
 * @param {number} i
 * @param {number} j
 */
function segmentsCross(segs, i, j) {
  const ax = segs[4 * i], ay = segs[4 * i + 1], bx = segs[4 * i + 2], by = segs[4 * i + 3];
  const cx = segs[4 * j], cy = segs[4 * j + 1], dx = segs[4 * j + 2], dy = segs[4 * j + 3];
  const same = (/** @type {number} */ p, /** @type {number} */ q, /** @type {number} */ r, /** @type {number} */ t) =>
    Math.abs(p - r) + Math.abs(q - t) < 1e-9;
  if (same(ax, ay, cx, cy) || same(ax, ay, dx, dy) || same(bx, by, cx, cy) || same(bx, by, dx, dy)) return false;
  const orient = (/** @type {number} */ px, /** @type {number} */ py, /** @type {number} */ qx, /** @type {number} */ qy, /** @type {number} */ rx, /** @type {number} */ ry) =>
    (qx - px) * (ry - py) - (qy - py) * (rx - px);
  const o1 = orient(ax, ay, bx, by, cx, cy), o2 = orient(ax, ay, bx, by, dx, dy);
  const o3 = orient(cx, cy, dx, dy, ax, ay), o4 = orient(cx, cy, dx, dy, bx, by);
  return o1 * o2 < 0 && o3 * o4 < 0;
}

/**
 * How far each segment rises above the cloth, in millimetres: RISE_PER_CROSSING_MM for each other segment it crosses,
 * up to RISE_MAX_MM. Overlap alone sets the stacking, so a thread's height does not depend on the order it was sewn in.
 * @param {ArrayLike<number>} segs four numbers per segment: x0, y0, x1, y1 (mm)
 * @returns {Float32Array}
 */
export function crossingRise(segs) {
  const n = Math.floor(segs.length / 4);
  const rise = new Float32Array(n);
  // A grid of cells, each listing the segments whose bounds touch it: only segments in the same cell are tested.
  /** @type {Map<number, number[]>} */
  const grid = new Map();
  const cellKey = (/** @type {number} */ ix, /** @type {number} */ iy) => (ix + 1e6) * 2e6 + (iy + 1e6);
  /** @param {number} k */
  const cellsOf = (k) => {
    const x0 = Math.floor(Math.min(segs[4 * k], segs[4 * k + 2]) / CROSS_CELL_MM), x1 = Math.floor(Math.max(segs[4 * k], segs[4 * k + 2]) / CROSS_CELL_MM);
    const y0 = Math.floor(Math.min(segs[4 * k + 1], segs[4 * k + 3]) / CROSS_CELL_MM), y1 = Math.floor(Math.max(segs[4 * k + 1], segs[4 * k + 3]) / CROSS_CELL_MM);
    return {x0, x1, y0, y1};
  };
  for (let k = 0; k < n; k++) {
    const c = cellsOf(k);
    for (let ix = c.x0; ix <= c.x1; ix++) for (let iy = c.y0; iy <= c.y1; iy++) {
      const key = cellKey(ix, iy);
      let list = grid.get(key);
      if (!list) grid.set(key, (list = []));
      list.push(k);
    }
  }
  // seen[j] is the segment whose crossings were last counted with j, so a segment in several shared cells counts once.
  const seen = new Int32Array(n).fill(-1);
  for (let i = 0; i < n; i++) {
    const c = cellsOf(i);
    let count = 0;
    for (let ix = c.x0; ix <= c.x1; ix++) for (let iy = c.y0; iy <= c.y1; iy++) {
      const list = grid.get(cellKey(ix, iy));
      if (!list) continue;
      for (const j of list) {
        if (j === i || seen[j] === i) continue;
        seen[j] = i;
        if (segmentsCross(segs, i, j)) count++;
      }
    }
    rise[i] = Math.min(RISE_MAX_MM, RISE_PER_CROSSING_MM * count);
  }
  return rise;
}

/**
 * The ribbon width of each segment, in millimetres. A plain segment is THREAD_MM wide. A satin segment is at least
 * its stitch spacing times SATIN_OVERLAP, where the spacing is the distance between it and the next satin segment,
 * measured across the stitch's own direction (or back to the previous one at the column's end). It is never narrower
 * than THREAD_MM, and never wider than SATIN_MAX_MM.
 * @param {ArrayLike<number>} xy 4 numbers per segment: x0, y0, x1, y1
 * @param {ArrayLike<boolean|number>} satin 1 (or true) for each satin segment
 * @returns {number[]}
 */
export function ribbonWidths(xy, satin) {
  const n = satin.length;
  const mid = (/** @type {number} */ k) => [(xy[k * 4] + xy[k * 4 + 2]) / 2, (xy[k * 4 + 1] + xy[k * 4 + 3]) / 2];
  const normal = (/** @type {number} */ k) => {
    const dx = xy[k * 4 + 2] - xy[k * 4], dy = xy[k * 4 + 3] - xy[k * 4 + 1], l = Math.hypot(dx, dy) || 1;
    return [-dy / l, dx / l];
  };
  // Spacing from segment k to segment j, measured across segment k's own direction.
  const gap = (/** @type {number} */ k, /** @type {number} */ j) => {
    const [mk, mj] = [mid(k), mid(j)], [nx, ny] = normal(k);
    return Math.abs((mj[0] - mk[0]) * nx + (mj[1] - mk[1]) * ny);
  };
  const out = new Array(n).fill(THREAD_MM);
  for (let k = 0; k < n; k++) {
    if (!satin[k]) continue;
    let spacing = 0;
    if (k + 1 < n && satin[k + 1]) spacing = gap(k, k + 1);
    else if (k > 0 && satin[k - 1]) spacing = gap(k, k - 1);
    out[k] = Math.min(SATIN_MAX_MM, Math.max(THREAD_MM, spacing * SATIN_OVERLAP));
  }
  return out;
}

// How far below the fabric surface a stitch's real end sinks, in millimetres, and how far along the thread the sink
// tapers back to the surface.
export const NEEDLE_DIP_MM = 0.2;
export const NEEDLE_DIP_TAPER_MM = 0.3;
// How far from a needle point the fabric is pulled down, and how far down at the point.
export const FABRIC_PULL_RANGE_MM = 0.25;
export const FABRIC_PULL_MM = 0.2;

/**
 * Depth a thread's end sinks below the surface, at `distMm` along the thread from its real end: NEEDLE_DIP_MM at the end,
 * tapering linearly to 0 at NEEDLE_DIP_TAPER_MM and staying 0 beyond.
 * @param {number} distMm
 */
export function needleDip(distMm) {
  return NEEDLE_DIP_MM * Math.max(0, 1 - distMm / NEEDLE_DIP_TAPER_MM);
}

/**
 * How far the fabric is pulled down at `distMm` from a needle point: largest at the point, tapering linearly to 0 at
 * FABRIC_PULL_RANGE_MM and staying 0 beyond. The renderer lowers the cloth by it around each stitch end (fabricPullPatch).
 * @param {number} distMm
 */
export function fabricPull(distMm) {
  return FABRIC_PULL_MM * Math.max(0, 1 - distMm / FABRIC_PULL_RANGE_MM);
}

// Segments around each stitch end's dip. Three rings (at the point, half the range, and the range) make the cone's wall
// smooth enough to shade without a visible facet.
export const FABRIC_PULL_PATCH_SEGMENTS = 12;

/**
 * Triangles of the cloth dipping into one real stitch end at (x, y), on the cloth surface at height z. Each vertex is
 * x, y, z, then its normal's x, y, z. The surface follows fabricPull: lowest at the point, level with the cloth at
 * FABRIC_PULL_RANGE_MM. Its edge matches the flat cloth, so the patch can be drawn over the cloth without a seam.
 * @param {number} x
 * @param {number} y
 * @param {number} z cloth height at (x, y), in mm
 * @param {number} [segments]
 * @returns {number[]} 9 * segments vertices, 6 numbers each
 */
export function fabricPullPatch(x, y, z, segments = FABRIC_PULL_PATCH_SEGMENTS) {
  const R = FABRIC_PULL_RANGE_MM, slope = FABRIC_PULL_MM / R;
  /** @type {number[]} */
  const out = [];
  /**
   * One vertex at distance d along angle a. The profile rises at `slope` outward, so the normal leans toward the point.
   * The point itself has no direction, so it keeps the cloth's upward normal.
   * @param {number} d distance from the point, in mm
   * @param {number} a angle around the point, in radians
   */
  const vertex = (/** @type {number} */ d, /** @type {number} */ a) => {
    const ux = Math.cos(a), uy = Math.sin(a), s = d > 0 ? slope : 0;
    const nx = 0 - s * ux, ny = 0 - s * uy, len = Math.hypot(nx, ny, 1);
    out.push(x + d * ux, y + d * uy, z - fabricPull(d), nx / len, ny / len, 1 / len);
  };
  for (let i = 0; i < segments; i++) {
    const a0 = (2 * Math.PI * i) / segments, a1 = (2 * Math.PI * (i + 1)) / segments;
    // Centre fan up to the middle ring.
    vertex(0, a0); vertex(R / 2, a0); vertex(R / 2, a1);
    // Strip from the middle ring out to the edge.
    vertex(R / 2, a0); vertex(R, a0); vertex(R, a1);
    vertex(R / 2, a0); vertex(R, a1); vertex(R / 2, a1);
  }
  return out;
}
