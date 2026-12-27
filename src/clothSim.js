// @ts-check
// The fabric under the 3D thread preview as a height field: a grid of points, each pulled toward its neighbours (tension) and
// back toward the hoop's flat rest (the cloth's own springiness). The ring of points outside the hoop is pinned flat, so the
// cloth is held taut in it. A press pushes a soft round tip into the surface; releasing it lets the cloth spring back, and a
// moving press sends waves out that die away in about a second. Stiffness varies per point: thread density makes the cloth
// stiffer, so a dense fill dents far less than bare cloth. Units are millimetres and seconds.

/** Points along each side of the grid, so the spacing is about 1 mm over a 110 mm hoop plus its margin. */
export const CLOTH_POINTS = 128;
/** Cloth past the hoop's edge, in mm, held by the ring. */
export const CLOTH_MARGIN = 10;
/** The visible cloth stops this far past the hoop's edge, in mm; the preview keeps nothing beyond it. */
export const CLOTH_RIM = 3;
/** The outer part of that rim rolls down and under, over this many mm. */
export const CLOTH_HEM = 1;
// Wave speed on bare cloth is sqrt(TENSION) = 40 mm/s.
const TENSION = 1600;
// Pulls every point back to flat. With DAMP = 2*sqrt(SPRING) the cloth settles without overshoot. The spring is 1.5625 times the
// first tuning (which was 16, DAMP 8): the cloth comes back to flat within the 1.5 s a release allows. The press and the wave are
// scaled by the same factor, so the dent's depth and a wave's swell stay as they were; only the return is quicker.
const SPRING = 25;
const DAMP = 10;
// The soft tip's push, in mm/s² on each point under it, and its radius in mm. The push is a force, not a target depth, so the
// stiffness of the cloth decides how far it dents.
const PRESS = 2187.5;
const PRESS_RADIUS = 3;
// The push on a stiff point grows with the cube root of its stiffness. Thread stiffens the cloth about 6x, and with the push
// unchanged a press on dense thread dented only 0.7 mm, under the 1 mm a press must make. A cube root lifts that to about
// 1.25 mm, and keeps dense fill under 40 % of bare cloth's dent. Bare cloth (stiffness 1) is unchanged.
const PRESS_STIFFNESS_POWER = 1 / 3;
// Fixed time step: stable for stiffness up to 6x bare cloth, where the explicit step limit is about 7 ms.
const STEP = 1 / 500;
// A wave is one swell of a travelling sine over WAVE_TIME seconds, pushed through the same springs as a press.
const WAVE_TIME = 1.2, WAVE_LENGTH = 60, WAVE_FREQ = 0.8, WAVE_FORCE = 234.375;
// The wave dies away over this many mm inside the hoop's edge, so the swell never reaches the hoop line. Without it the whole
// hooped piece rose as one slab against the flat cloth outside, and a straight lit edge ran along each side for the swell's length.
// At the hoop line the cloth stays at its rest height for every amplitude, so the edge matches the rest look.
const WAVE_FADE = 40;

/**
 * @param {{hoopW: number, hoopH: number, n?: number, margin?: number}} options
 */
export function createCloth({hoopW, hoopH, n = CLOTH_POINTS, margin = CLOTH_MARGIN}) {
  const half = Math.max(hoopW, hoopH) / 2 + margin;
  const hx = hoopW / 2, hy = hoopH / 2;
  const h = (2 * half) / (n - 1);
  const h2 = h * h;
  const count = n * n;
  const x = new Float32Array(count), y = new Float32Array(count);
  const z = new Float32Array(count), v = new Float32Array(count);
  const stiffness = new Float32Array(count).fill(1);
  const pinned = new Uint8Array(count);
  for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) {
    const i = j * n + k;
    x[i] = -half + k * h;
    y[i] = -half + j * h;
    pinned[i] = Math.abs(x[i]) > hx + 1e-6 || Math.abs(y[i]) > hy + 1e-6 ? 1 : 0;
  }
  // The grid's rest positions, so a point's displacement in the plane is its x and y minus these.
  const restX = x.slice(), restY = y.slice();
  /** Where the soft tip is, in mm, or null when nothing presses. */
  /** @type {{x: number, y: number}|null} */
  let tip = null;
  /** True while the surface is moving or pressed: the caller redraws only then. */
  let moving = false;

  // Every acceleration is worked out from the heights at the start of the step, then all points move together. Updating in
  // place would let each point see its neighbours' new heights, which made stiff cloth blow up.
  // The hem: the outer HEM mm of the visible rim, 2 to 3 mm past the hoop, rolls over as a quarter circle of radius HEM, down from the
  // flat cloth and out to its edge. Its shading normal leans outward and up from the start of the roll (straight up) to the edge
  // (45 degrees up and out), so the roll catches the key light rather than dropping to a dark line at the lip. Returns
  // [x, y, z, nx, ny, nz] or null for points elsewhere.
  const rimInner = CLOTH_RIM - CLOTH_HEM;
  /** @param {number} px @param {number} py */
  function hemVertex(px, py) {
    const ax = Math.abs(px) - hx, ay = Math.abs(py) - hy;
    const alongX = ax >= ay;
    const m = alongX ? ax : ay;
    if (m <= rimInner || m > CLOTH_RIM) return null;
    const d = CLOTH_RIM - m;                       // 0 at the visible edge, HEM at the start of the roll
    const theta = (1 - d / CLOTH_HEM) * Math.PI / 2; // 0 where the roll meets the flat cloth, pi/2 at the edge
    const sinT = Math.sin(theta), cosT = Math.cos(theta);
    const reach = (alongX ? hx : hy) + rimInner + CLOTH_HEM * sinT;
    const sg = alongX ? Math.sign(px) : Math.sign(py);
    const drop = -CLOTH_HEM * (1 - cosT);
    // Outward and up: the normal is (sinT, 0, 1 + cosT), normalised. It is never level, so the lip is lit.
    const len = Math.hypot(sinT, 1 + cosT);
    const ox = sinT / len, uz = (1 + cosT) / len;
    if (alongX) return [sg * reach, py, drop, sg * ox, 0, uz];
    return [px, sg * reach, drop, 0, sg * ox, uz];
  }
  let waveAge = -1;
  const acc = new Float32Array(count);
  // How much of the wave reaches each point: 0 at the hoop's edge, rising smoothly to 1 WAVE_FADE mm inside it.
  const waveFade = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const inside = Math.min(hx - Math.abs(x[i]), hy - Math.abs(y[i]));
    const t = Math.min(1, Math.max(0, inside / WAVE_FADE));
    waveFade[i] = t * t * (3 - 2 * t);
  }
  function substep(/** @type {number} */ dt) {
    const r2 = PRESS_RADIUS * PRESS_RADIUS;
    const env = waveAge >= 0 ? Math.sin(Math.PI * waveAge / WAVE_TIME) : 0;
    for (let j = 1; j < n - 1; j++) for (let k = 1; k < n - 1; k++) {
      const i = j * n + k;
      if (pinned[i]) continue;
      const s = stiffness[i];
      const lap = (z[i - 1] + z[i + 1] + z[i - n] + z[i + n] - 4 * z[i]) / h2;
      let force = TENSION * s * lap - SPRING * s * z[i] - DAMP * v[i];
      if (tip) {
        const dx = x[i] - tip.x, dy = y[i] - tip.y, d2 = dx * dx + dy * dy;
        if (d2 < r2) force -= PRESS * Math.pow(s, PRESS_STIFFNESS_POWER) * (1 - d2 / r2);
      }
      if (env) force += WAVE_FORCE * env * waveFade[i] * Math.sin((2 * Math.PI * x[i]) / WAVE_LENGTH - 2 * Math.PI * WAVE_FREQ * waveAge) / s;
      acc[i] = force;
    }
    for (let j = 1; j < n - 1; j++) for (let k = 1; k < n - 1; k++) {
      const i = j * n + k;
      if (pinned[i]) continue;
      v[i] += acc[i] * dt;
      z[i] += v[i] * dt;
    }
    if (waveAge >= 0) waveAge = waveAge + dt < WAVE_TIME ? waveAge + dt : -1;
  }

  return {
    n,
    count,
    /** Grid points in mm, the same order as the height and the stiffness arrays. */
    x,
    y,
    /** Height in mm above the hoop's rest plane; negative is down into the hoop. */
    z,
    /** Relative stiffness per point: 1 is bare cloth. */
    stiffness,
    /** Starts a press at (px, py) mm, or moves it there while held. */
    press(/** @type {number} */ px, /** @type {number} */ py) {
      tip = {x: px, y: py};
      moving = true;
    },
    /** Lifts the press: the cloth springs back and settles. */
    release() {
      tip = null;
      moving = true;
    },
    /** Sets the whole piece travelling in one swell, which then settles. */
    wave() {
      waveAge = 0;
      moving = true;
    },
    /** The point of greatest height, in mm, signed: negative is a dent, positive a bulge. Zero when the cloth is flat. */
    low() {
      let most = 0;
      for (let i = 0; i < count; i++) if (Math.abs(z[i]) > Math.abs(most)) most = z[i];
      return most;
    },
    /** Whether a press is held. */
    get pressed() {
      return tip !== null;
    },
    /** Whether the surface still moves or is pressed, so it has to be drawn again. */
    get active() {
      return moving;
    },
    /** Advances the simulation by `seconds` in fixed steps. */
    step(/** @type {number} */ seconds) {
      if (!moving) return;
      let left = seconds;
      while (left > 1e-9) {
        const dt = Math.min(STEP, left);
        substep(dt);
        left -= dt;
      }
      let peak = 0;
      for (let i = 0; i < count; i++) {
        const a = Math.abs(z[i]) + Math.abs(v[i]);
        if (a > peak) peak = a;
      }
      if (!tip && waveAge < 0 && peak < 1e-4) {
        z.fill(0);
        v.fill(0);
        moving = false;
      }
    },
    /** Height in mm at a point of the plane, bilinear between grid points. Outside the grid it is 0. */
    heightAt(/** @type {number} */ px, /** @type {number} */ py) {
      const fk = (px + half) / h, fj = (py + half) / h;
      if (fk < 0 || fj < 0 || fk > n - 1 || fj > n - 1) return 0;
      const k = Math.min(n - 2, Math.floor(fk)), j = Math.min(n - 2, Math.floor(fj));
      const tk = fk - k, tj = fj - j, i = j * n + k;
      const top = z[i] * (1 - tk) + z[i + 1] * tk;
      const bottom = z[i + n] * (1 - tk) + z[i + n + 1] * tk;
      return top * (1 - tj) + bottom * tj;
    },
    /** Stiffness at a point of the plane, from the nearest grid point. Outside the grid it is 1, bare cloth. */
    stiffnessAt(/** @type {number} */ px, /** @type {number} */ py) {
      const k = Math.round((px + half) / h), j = Math.round((py + half) / h);
      if (k < 0 || j < 0 || k >= n || j >= n) return 1;
      return stiffness[j * n + k];
    },
    /**
     * Sets each point's stiffness from the thread laid over it. `segments` is the preview's packed list, eight numbers a
     * segment (x0, y0, x1, y1, r, g, b, sequence), in mm. Thread length near a point, averaged over its neighbours, sets how
     * much stiffer than bare cloth it is: dense fill reaches 6x, satin in between.
     */
    setThreadDensity(/** @type {ArrayLike<number>} */ segments) {
      const cover = new Float32Array(count);
      const step = h / 4;
      for (let s = 0; s + 3 < segments.length; s += 8) {
        const ax = segments[s], ay = segments[s + 1], bx = segments[s + 2], by = segments[s + 3];
        const len = Math.hypot(bx - ax, by - ay);
        const samples = Math.max(1, Math.ceil(len / step));
        for (let q = 0; q <= samples; q++) {
          const t = q / samples;
          const px = ax + (bx - ax) * t, py = ay + (by - ay) * t;
          const k = Math.round((px + half) / h), j = Math.round((py + half) / h);
          if (k < 0 || j < 0 || k >= n || j >= n) continue;
          cover[j * n + k] += len / (samples + 1);
        }
      }
      // A box blur of three points each way gives the density under each point its neighbourhood's thread.
      for (let i = 0; i < count; i++) {
        const j = Math.floor(i / n), k = i - j * n;
        if (j < 2 || k < 2 || j > n - 3 || k > n - 3) {
          stiffness[i] = 1;
          continue;
        }
        let sum = 0;
        for (let dj = -2; dj <= 2; dj++) for (let dk = -2; dk <= 2; dk++) sum += cover[i + dj * n + dk];
        // Solid fill lays about 1 mm of thread per mm² of cloth; the stiffness reaches 6x there and eases to 1x on bare cloth.
        const density = sum / (25 * h * h);
        stiffness[i] = 1 + 5 * Math.min(1, density);
      }
      moving = true;
    },
    /**
     * Writes one vertex per point into `out` as x, y, z, nx, ny, nz (six numbers a point), with the surface normal from the
     * height's slopes. Points in the visible rim's outer 1 mm are rolled over the hem (see `hemVertex`). Returns `out`.
     */
    vertices(/** @type {Float32Array} */ out) {
      for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) {
        const i = j * n + k, o = i * 6;
        const hem = hemVertex(x[i], y[i]);
        if (hem) {
          out[o] = hem[0];
          out[o + 1] = hem[1];
          out[o + 2] = hem[2];
          out[o + 3] = hem[3];
          out[o + 4] = hem[4];
          out[o + 5] = hem[5];
          continue;
        }
        const zl = z[k > 0 ? i - 1 : i], zr = z[k < n - 1 ? i + 1 : i];
        const zd = z[j > 0 ? i - n : i], zu = z[j < n - 1 ? i + n : i];
        const dzdx = (zr - zl) / (h * (k > 0 && k < n - 1 ? 2 : 1));
        const dzdy = (zu - zd) / (h * (j > 0 && j < n - 1 ? 2 : 1));
        const len = Math.hypot(dzdx, dzdy, 1);
        out[o] = x[i];
        out[o + 1] = y[i];
        out[o + 2] = z[i];
        out[o + 3] = -dzdx / len;
        out[o + 4] = -dzdy / len;
        out[o + 5] = 1 / len;
      }
      return out;
    },
    /**
     * Height under each thread segment's ends, and at evenly spaced points between them, so a stitch can sit on the cloth.
     * Writes `samples + 1` heights per segment into `out` (allocated when missing), in segment order, each segment's first
     * point first. With samples 1 that is the two ends. Segments use the eight-number layout of `setThreadDensity`.
     * @param {ArrayLike<number>} segments
     * @param {number} [samples]
     * @param {Float32Array} [out]
     */
    threadHeights(segments, samples = 1, out) {
      const segCount = Math.floor(segments.length / 8);
      const width = samples + 1;
      const result = out && out.length >= segCount * width ? out : new Float32Array(segCount * width);
      for (let s = 0; s < segCount; s++) {
        const ax = segments[s * 8], ay = segments[s * 8 + 1], bx = segments[s * 8 + 2], by = segments[s * 8 + 3];
        for (let q = 0; q <= samples; q++) {
          const t = q / samples;
          result[s * width + q] = this.heightAt(ax + (bx - ax) * t, ay + (by - ay) * t);
        }
      }
      return result;
    },
    /**
     * The 3D point of the sheet under each thread segment's ends, and at the points between them, in the same order and
     * layout as `threadHeights`, but three numbers per point: x, y, z in mm. The point is the end's own position moved by
     * how far the sheet has moved there, and its z is the height from `threadHeights`. On flat cloth x and y are the end's
     * position and z is today's ride height. Writes `3 * (samples + 1)` numbers per segment into `out` (allocated when
     * missing).
     * @param {ArrayLike<number>} segments
     * @param {number} [samples]
     * @param {Float32Array} [out]
     */
    threadPoints(segments, samples = 1, out) {
      const segCount = Math.floor(segments.length / 8);
      const width = samples + 1;
      const size = segCount * width * 3;
      const result = out && out.length >= size ? out : new Float32Array(size);
      for (let s = 0; s < segCount; s++) {
        const ax = segments[s * 8], ay = segments[s * 8 + 1], bx = segments[s * 8 + 2], by = segments[s * 8 + 3];
        for (let q = 0; q <= samples; q++) {
          const t = q / samples;
          const px = ax + (bx - ax) * t, py = ay + (by - ay) * t;
          const o = (s * width + q) * 3;
          const fk = (px + half) / h, fj = (py + half) / h;
          if (fk < 0 || fj < 0 || fk > n - 1 || fj > n - 1) {
            result[o] = px; result[o + 1] = py; result[o + 2] = 0;
            continue;
          }
          const k = Math.min(n - 2, Math.floor(fk)), j = Math.min(n - 2, Math.floor(fj));
          const tk = fk - k, tj = fj - j, i = j * n + k;
          // Displacement from rest, interpolated between the four grid points around the end.
          const bilinear = (/** @type {Float32Array} */ a, /** @type {Float32Array} */ r) => {
            const d = (m) => a[m] - r[m];
            return (d(i) * (1 - tk) + d(i + 1) * tk) * (1 - tj) + (d(i + n) * (1 - tk) + d(i + n + 1) * tk) * tj;
          };
          result[o] = px + bilinear(x, restX);
          result[o + 1] = py + bilinear(y, restY);
          result[o + 2] = this.heightAt(px, py);
        }
      }
      return result;
    },
  };
}

/**
 * Triangle indices for the grid, two per cell, counter-clockwise seen from above.
 * @param {number} n
 */
export function clothIndices(n) {
  const out = new Uint32Array((n - 1) * (n - 1) * 6);
  let o = 0;
  for (let j = 0; j < n - 1; j++) for (let k = 0; k < n - 1; k++) {
    const a = j * n + k, b = a + 1, c = a + n, d = c + 1;
    out[o++] = a; out[o++] = b; out[o++] = d;
    out[o++] = a; out[o++] = d; out[o++] = c;
  }
  return out;
}
