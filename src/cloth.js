// @ts-check
// The cloth under the 3D preview's fabric: a grid of heights that dents under a press, ripples and drapes around the dent, and
// settles back once released. A wave shakes the whole piece. Stitched cloth is stiffer than bare cloth, so each node carries a
// stiffness from the stitch cover, and the stitched area moves less under the same press or wave.
// The grid is always CLOTH_NODES by CLOTH_NODES, so the GPU mesh is built once; only the frame's size changes with the hoop.

export const CLOTH_CELLS = 96;
export const CLOTH_NODES = CLOTH_CELLS + 1;

// Explicit integration: the step is well inside the stable range for the tension below on a 1.5 mm grid.
const STEP = 1 / 480;
const MAX_STEPS_PER_FRAME = 24;
// Tension sets how fast a dent's ripple travels (40 mm/s); REST pulls every node back to flat; DAMP settles it within a few seconds.
const TENSION = 40 * 40;
const REST = 60;
const DAMP = 6;
// A press pulls the nodes under it down to a Gaussian dish, PRESS_DEPTH mm at the centre, with a spring of stiffness PRESS_K.
const PRESS_DEPTH = 3;
const PRESS_RADIUS = 4;
const PRESS_K = 400;
// A wave is one swell of a travelling sine over WAVE_TIME seconds, driven through a spring so the cloth follows it with its own lag.
const WAVE_TIME = 1.8;
const WAVE_AMP = 1.2;
const WAVE_LENGTH = 40;
const WAVE_FREQ = 1.6;
const WAVE_K = 150;
// Stitches take this share of a press or wave off a node at full cover: stitched cloth moves less than bare cloth.
const STITCH_STIFF = 0.85;
const REST_EPSILON = 1e-3;

/**
 * @param {number} x0 left edge of the cloth, mm
 * @param {number} y0 bottom edge of the cloth, mm
 * @param {number} w width, mm
 * @param {number} h height, mm
 */
export function createCloth(x0, y0, w, h) {
  const N = CLOTH_NODES, n = N * N;
  const dx = w / CLOTH_CELLS, dy = h / CLOTH_CELLS;
  const z = new Float32Array(n), v = new Float32Array(n), a = new Float32Array(n), stiff = new Float32Array(n);
  /** @type {{x: number, y: number}|null} */
  let press = null;
  let waveAge = -1;
  let version = 0;

  // The cloth's height (mm) at a point of the frame, bilinear between the four nodes around it. Points off the cloth take the edge.
  function height(/** @type {number} */ x, /** @type {number} */ y) {
    const gx = Math.min(CLOTH_CELLS, Math.max(0, (x - x0) / dx)), gy = Math.min(CLOTH_CELLS, Math.max(0, (y - y0) / dy));
    const i = Math.min(CLOTH_CELLS - 1, Math.floor(gx)), j = Math.min(CLOTH_CELLS - 1, Math.floor(gy));
    const fx = gx - i, fy = gy - j;
    const top = z[j * N + i] * (1 - fx) + z[j * N + i + 1] * fx;
    const bottom = z[(j + 1) * N + i] * (1 - fx) + z[(j + 1) * N + i + 1] * fx;
    return top * (1 - fy) + bottom * fy;
  }

  // Marks the nodes under the stitches, then turns the marks into a soft stiffness so the edge of the stitched area eases in.
  function setStitches(/** @type {ArrayLike<number>} */ segs, /** @type {number} */ stride) {
    const mark = new Float32Array(n);
    const step = Math.min(dx, dy) / 2;
    for (let s = 0; s + 3 < segs.length; s += stride) {
      const ax = segs[s], ay = segs[s + 1], bx = segs[s + 2], by = segs[s + 3];
      const len = Math.hypot(bx - ax, by - ay);
      const samples = Math.ceil(len / step) + 1;
      for (let k = 0; k <= samples; k++) {
        const t = k / samples;
        const i = Math.round((ax + (bx - ax) * t - x0) / dx), j = Math.round((ay + (by - ay) * t - y0) / dy);
        if (i >= 0 && i < N && j >= 0 && j < N) mark[j * N + i] = 1;
      }
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      let sum = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const ii = i + di, jj = j + dj;
        if (ii >= 0 && ii < N && jj >= 0 && jj < N) sum += mark[jj * N + ii];
      }
      stiff[j * N + i] = Math.min(1, sum / 4.5);
    }
  }

  // One fixed step of the simulation. Each node is pulled by its neighbours' tension, back to flat, by the press and the wave, and
  // damped; stitched nodes take only part of that force.
  function stepOnce() {
    const dt = STEP;
    const waving = waveAge >= 0;
    const env = waving ? Math.sin(Math.PI * waveAge / WAVE_TIME) : 0;
    for (let j = 0; j < N; j++) {
      const jm = Math.max(j - 1, 0) * N, jp = Math.min(j + 1, N - 1) * N, jr = j * N;
      for (let i = 0; i < N; i++) {
        const k = jr + i;
        const zc = z[k];
        const lap = (z[jr + Math.max(i - 1, 0)] + z[jr + Math.min(i + 1, N - 1)] - 2 * zc) / (dx * dx)
          + (z[jm + i] + z[jp + i] - 2 * zc) / (dy * dy);
        // The cloth's own tension, rest and damping act on every node; the press and the wave are the outside forces that
        // stitching resists, so only those are scaled down on a stitched node.
        let f = TENSION * lap - REST * zc - DAMP * v[k];
        let ext = 0;
        if (press) {
          const px = x0 + i * dx - press.x, py = y0 + j * dy - press.y;
          const r2 = px * px + py * py;
          if (r2 < 9 * PRESS_RADIUS * PRESS_RADIUS) {
            const target = -PRESS_DEPTH * Math.exp(-r2 / (2 * PRESS_RADIUS * PRESS_RADIUS));
            ext += PRESS_K * (target - zc);
          }
        }
        if (waving) {
          const target = WAVE_AMP * env * Math.sin(2 * Math.PI * (x0 + i * dx) / WAVE_LENGTH - 2 * Math.PI * WAVE_FREQ * waveAge);
          ext += WAVE_K * (target - zc);
        }
        a[k] = f + ext * (1 - STITCH_STIFF * stiff[k]);
      }
    }
    for (let k = 0; k < n; k++) {
      v[k] += a[k] * dt;
      z[k] += v[k] * dt;
    }
    if (waving) {
      waveAge += dt;
      if (waveAge >= WAVE_TIME) waveAge = -1;
    }
    version++;
  }

  // Moves the simulation forward by the given seconds, in fixed steps. Once the cloth is flat to within a thousandth of a millimetre
  // it is set flat, so an idle preview stops asking for frames.
  function advance(/** @type {number} */ seconds) {
    if (!active()) return;
    const steps = Math.min(MAX_STEPS_PER_FRAME, Math.max(1, Math.round(seconds / STEP)));
    for (let s = 0; s < steps; s++) stepOnce();
    if (!press && waveAge < 0 && !moving()) {
      z.fill(0);
      v.fill(0);
      version++;
    }
  }

  function moving() {
    for (let k = 0; k < z.length; k++) if (Math.abs(z[k]) > REST_EPSILON || Math.abs(v[k]) > REST_EPSILON) return true;
    return false;
  }

  // Whether the cloth needs more steps: held, waving, or not yet flat.
  function active() {
    return press !== null || waveAge >= 0 || moving();
  }

  return {
    x0, y0, w, h, dx, dy,
    get version() { return version; },
    height,
    /** The lowest node (mm): the bottom of the deepest dent, or 0 while the cloth is flat. */
    low() { let m = 0; for (let k = 0; k < n; k++) if (z[k] < m) m = z[k]; return m; },
    setStitches,
    advance,
    active,
    /** Presses the cloth at a point of the frame, in mm. Moving the press moves the dent. */
    press(/** @type {number} */ x, /** @type {number} */ y) { press = {x, y}; },
    release() { press = null; },
    wave() { waveAge = 0; },
    /** The node heights, row by row, N nodes to a row, for the GPU. */
    heights: z,
    /** The node count per side. */
    nodes: N,
  };
}
