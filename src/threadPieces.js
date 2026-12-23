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

// A thread that lies on an earlier thread lifts at least this far above the cloth, in millimetres.
export const LAYER_LIFT_MM = 0.12;

// A fill lies this far above the underlay or travel under it, in millimetres: one thread's diameter, so the underlay sits below the fill's top.
export const UNDER_CLEARANCE_MM = THREAD_MM;

// Side of a grid cell, in millimetres, used to find the segments that might overlap one another.
const CROSS_CELL_MM = 1;

/**
 * Distance between two segments (flat list of four numbers each: x0, y0, x1, y1), in millimetres. Segments that share an
 * end, as a stitch does with its neighbour, are not apart at all: they return Infinity, so a joint never stacks.
 * @param {ArrayLike<number>} segs
 * @param {number} i
 * @param {number} j
 * @returns {number}
 */
export function segmentDistance(segs, i, j) {
  const ax = segs[4 * i], ay = segs[4 * i + 1], bx = segs[4 * i + 2], by = segs[4 * i + 3];
  const cx = segs[4 * j], cy = segs[4 * j + 1], dx = segs[4 * j + 2], dy = segs[4 * j + 3];
  const same = (/** @type {number} */ p, /** @type {number} */ q, /** @type {number} */ r, /** @type {number} */ t) =>
    Math.abs(p - r) + Math.abs(q - t) < 1e-9;
  if (same(ax, ay, cx, cy) || same(ax, ay, dx, dy) || same(bx, by, cx, cy) || same(bx, by, dx, dy)) return Infinity;
  const orient = (/** @type {number} */ px, /** @type {number} */ py, /** @type {number} */ qx, /** @type {number} */ qy, /** @type {number} */ rx, /** @type {number} */ ry) =>
    (qx - px) * (ry - py) - (qy - py) * (rx - px);
  const o1 = orient(ax, ay, bx, by, cx, cy), o2 = orient(ax, ay, bx, by, dx, dy);
  const o3 = orient(cx, cy, dx, dy, ax, ay), o4 = orient(cx, cy, dx, dy, bx, by);
  if (o1 * o2 < 0 && o3 * o4 < 0) return 0;
  // Otherwise the closest approach is at one of the four ends.
  const pointSeg = (/** @type {number} */ px, /** @type {number} */ py, /** @type {number} */ x0, /** @type {number} */ y0, /** @type {number} */ x1, /** @type {number} */ y1) => {
    const ex = x1 - x0, ey = y1 - y0, l2 = ex * ex + ey * ey || 1e-12;
    const t = Math.max(0, Math.min(1, ((px - x0) * ex + (py - y0) * ey) / l2));
    return Math.hypot(px - (x0 + t * ex), py - (y0 + t * ey));
  };
  return Math.min(pointSeg(ax, ay, cx, cy, dx, dy), pointSeg(bx, by, cx, cy, dx, dy), pointSeg(cx, cy, ax, ay, bx, by), pointSeg(dx, dy, ax, ay, bx, by));
}

/**
 * How high each thread's top stands above the cloth, and the rise of its centre line, in millimetres.
 *
 * Threads are taken in sewing order (index order). A thread stacks on each earlier thread whose ribbon it overlaps: their
 * centre lines come within the mean of their widths. Parallel neighbours overlap too, so a fill's rows stack and show solid.
 * The top is the larger of the top of the highest earlier thread under it and the layer lift on the ridge, never their sum,
 * so a row of threads does not climb a step at a time. A satin's legs in one run (`group`) do not count as layers of their
 * own. A thread that lies on a fill's underlay or travel (`under`) stands UNDER_CLEARANCE_MM above it. Underlay and travel
 * never lift: they lie on the cloth and the fill above them is lifted, so they never climb. Equal heights stay equal: the 3D
 * preview draws pieces in sewing order and its depth test passes an equal depth, so the later thread shows. A height offset
 * per sewing index is too small for the depth buffer to keep apart, so it would not order them.
 * @param {ArrayLike<number>} segs four numbers per segment: x0, y0, x1, y1 (mm)
 * @param {ArrayLike<number>} widths ribbon width of each segment (mm)
 * @param {ArrayLike<boolean|number>} satin 1 (or true) for each satin segment
 * @param {ArrayLike<number>} group the satin run each satin segment belongs to (-1 for a plain segment)
 * @param {ArrayLike<boolean|number>} under 1 (or true) for each underlay or travel segment
 * @returns {{rise: Float32Array, top: Float64Array, rest: Float32Array}} rest holds each piece's near and far half rise, two per segment
 */
export function stackRises(segs, widths, satin, group, under) {
  const n = Math.floor(segs.length / 4);
  const rise = new Float32Array(n), top = new Float64Array(n);
  // rest[2i] and rest[2i+1] are the rise of a plain thread's near and far half (see below); other pieces rest at their rise.
  const rest = new Float32Array(2 * n);
  // Scratch pair: one half-line of the thread being placed, and the earlier thread it is tested against.
  const pair = new Float64Array(8);
  /** @type {Map<number, number[]>} */
  const grid = new Map();
  const cellKey = (/** @type {number} */ ix, /** @type {number} */ iy) => (ix + 1e6) * 2e6 + (iy + 1e6);
  // A segment is listed in every cell its bounds reach, grown by half the widest ribbon: two segments that overlap share a cell.
  const grow = SATIN_MAX_MM / 2;
  /** @param {number} k */
  const cellsOf = (k) => ({
    x0: Math.floor((Math.min(segs[4 * k], segs[4 * k + 2]) - grow) / CROSS_CELL_MM), x1: Math.floor((Math.max(segs[4 * k], segs[4 * k + 2]) + grow) / CROSS_CELL_MM),
    y0: Math.floor((Math.min(segs[4 * k + 1], segs[4 * k + 3]) - grow) / CROSS_CELL_MM), y1: Math.floor((Math.max(segs[4 * k + 1], segs[4 * k + 3]) + grow) / CROSS_CELL_MM),
  });
  for (let k = 0; k < n; k++) {
    const c = cellsOf(k);
    for (let ix = c.x0; ix <= c.x1; ix++) for (let iy = c.y0; iy <= c.y1; iy++) {
      const key = cellKey(ix, iy);
      let list = grid.get(key);
      if (!list) grid.set(key, (list = []));
      list.push(k);
    }
  }
  // seen[j] is the segment whose neighbours were last tested with j, so a segment in several shared cells is tested once.
  const seen = new Int32Array(n).fill(-1);
  for (let i = 0; i < n; i++) {
    const ridge = 0.18 * widths[i];
    if (under[i]) {
      // Underlay and travel lie on the cloth: their top is their ridge alone.
      top[i] = ridge;
      continue;
    }
    const c = cellsOf(i);
    // Unit normal of the thread, and the offsets of its near and far halves from the centre line (a quarter of its width each way).
    const ex = segs[4 * i + 2] - segs[4 * i], ey = segs[4 * i + 3] - segs[4 * i + 1], el = Math.hypot(ex, ey) || 1;
    const nx = -ey / el, ny = ex / el, off = widths[i] / 4;
    const halfBelow = [-Infinity, -Infinity], halfAny = [false, false];
    let below = -Infinity, any = false;
    for (let ix = c.x0; ix <= c.x1; ix++) for (let iy = c.y0; iy <= c.y1; iy++) {
      const list = grid.get(cellKey(ix, iy));
      if (!list) continue;
      for (const j of list) {
        if (j >= i || seen[j] === i) continue;
        seen[j] = i;
        if (satin[i] && satin[j] && group[i] === group[j] && group[i] >= 0) continue;
        if (segmentDistance(segs, i, j) > (widths[i] + widths[j]) / 2) continue;
        // A fill lies a thread's diameter above the underlay or travel under it.
        const t = top[j] + (under[j] ? UNDER_CLEARANCE_MM : 0);
        if (t > below) below = t;
        any = true;
        // Each half of a plain thread rests on the earlier threads under that half only.
        if (satin[i] || under[i]) continue;
        for (let h = 0; h < 2; h++) {
          const side = h === 0 ? -off : off;
          pair[0] = segs[4 * i] + nx * side; pair[1] = segs[4 * i + 1] + ny * side;
          pair[2] = segs[4 * i + 2] + nx * side; pair[3] = segs[4 * i + 3] + ny * side;
          pair[4] = segs[4 * j]; pair[5] = segs[4 * j + 1]; pair[6] = segs[4 * j + 2]; pair[7] = segs[4 * j + 3];
          if (segmentDistance(pair, 0, 1) > widths[j] / 2) continue;
          halfAny[h] = true;
          if (t > halfBelow[h]) halfBelow[h] = t;
        }
      }
    }
    // A thread on the cloth has no rise, so its top is its ridge alone.
    top[i] = any ? Math.max(below, LAYER_LIFT_MM + ridge) : ridge;
    rise[i] = any ? top[i] - ridge : 0;
    rest[2 * i] = rest[2 * i + 1] = rise[i];
    if (!satin[i] && !under[i] && any) {
      // A half with no earlier thread under it lies on the cloth; a half with one rests on the highest of them.
      for (let h = 0; h < 2; h++) {
        const topH = halfAny[h] ? Math.max(halfBelow[h], LAYER_LIFT_MM + ridge) : ridge;
        rest[2 * i + h] = topH - ridge;
      }
    }
  }
  return {rise, top, rest};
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

// How far from a satin stitch's real end its shoulder rounds over, in millimetres. It equals the sink's taper, so the
// shoulder's bend points fall on the same stations as the sink's.
export const SHOULDER_MM = NEEDLE_DIP_TAPER_MM;

/**
 * Height of a satin ribbon's cross-section at `distMm` from its real end, as a share of its full height: a quarter-round
 * profile, 0 at the end, rising to 1 at SHOULDER_MM and staying 1 beyond. The thread reaches the cloth smoothly.
 * @param {number} distMm
 */
export function shoulderHeight(distMm) {
  const t = Math.min(1, Math.max(0, distMm) / SHOULDER_MM);
  return Math.sqrt(1 - (1 - t) * (1 - t));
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
