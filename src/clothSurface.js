// @ts-check
// The cloth interface the 3D thread preview draws and simulates through. The preview never imports a cloth module
// directly: it is given a factory that returns an object with these members, so a second cloth (a hanging sheet, say)
// can be passed in without changing the preview.
import {createCloth, clothIndices, CLOTH_RIM} from './clothSim.js';
import {createClothDrape, DRAPE_POINTS} from './clothDrape.js';

/**
 * @typedef {Object} ClothSurface
 * @property {number} n Points along each side of the grid.
 * @property {number} count Points in the grid (n × n).
 * @property {number} rim Millimetres the visible cloth extends past the hoop's edge.
 * @property {boolean} active True while the surface moves or is pressed, so it has to be drawn again.
 * @property {(px: number, py: number) => void} press Starts a press at (px, py) mm, or moves it there while held.
 * @property {() => void} release Lifts the press.
 * @property {() => void} wave Sets the whole piece travelling in one swell.
 * @property {() => number} low The point of greatest height in mm, signed; zero when flat.
 * @property {(seconds: number) => void} step Advances the simulation by `seconds`.
 * @property {(px: number, py: number) => number} heightAt Height in mm at a point of the plane.
 * @property {() => {drop: number, sag: number}} [hang] Hanging sheet only: drop of the bottom edge below the top, and bow of the middle, in mm.
 * @property {(segments: ArrayLike<number>) => void} setThreadDensity Sets how stiff each part of the cloth is from the thread laid on it.
 * @property {(out: Float32Array) => Float32Array} vertices Writes six numbers per point (position and normal) into `out`.
 * @property {() => Uint32Array} indices Triangle indices for the grid, matching the order of `vertices`.
 * @property {(segments: Float32Array, samples?: number, out?: Float32Array) => Float32Array} threadPoints
 *   Height and position of each stitch segment's ends, sampled along the cloth.
 */

/**
 * The flat Tensa cloth: a pinned grid the hoop holds, delegating every call to `createCloth` in clothSim.js.
 * @param {{hoopW: number, hoopH: number}} options
 * @returns {ClothSurface}
 */
export function createTensaCloth({hoopW, hoopH}) {
  const cloth = createCloth({hoopW, hoopH});
  return {
    get n() { return cloth.n; },
    get count() { return cloth.count; },
    rim: CLOTH_RIM,
    get active() { return cloth.active; },
    press(px, py) { cloth.press(px, py); },
    release() { cloth.release(); },
    wave() { cloth.wave(); },
    low() { return cloth.low(); },
    step(seconds) { cloth.step(seconds); },
    heightAt(px, py) { return cloth.heightAt(px, py); },
    setThreadDensity(segments) { cloth.setThreadDensity(segments); },
    vertices(out) { return cloth.vertices(out); },
    indices() { return clothIndices(cloth.n); },
    threadPoints(segments, samples = 1, out) { return cloth.threadPoints(segments, samples, out); },
  };
}

/**
 * The cloth for a drape mode: 'tensa' is the flat hoop cloth, 'suelta' the hanging sheet. Defaults to 'tensa'.
 * @param {'tensa' | 'suelta'} [mode]
 * @returns {(size: {hoopW: number, hoopH: number}) => ClothSurface}
 */
export function clothForMode(mode = 'tensa') {
  return mode === 'suelta' ? createSueltaCloth : createTensaCloth;
}

// The hanging sheet (Suelta): the 3D solver in clothDrape.js, seen through the same interface. Its grid is fixed at
// 130 mm square, centred on the hoop, so it covers hoops up to 110 mm; thread outside it lies flat at zero height.
const SUELTA_SHEET_MM = 130;
const SUELTA_TIP_RADIUS = 3;
// The top is gathered 20% shorter than the hem, so the hanging sheet shows vertical folds.
const SUELTA_GATHER = 0.2;
const SUELTA_TIP_DEPTH = 3;
// How long after the last change the hanging sheet keeps being redrawn: the fall, the bending ramp and the springback.
const SUELTA_SETTLE_SECONDS = 6;

/**
 * The hanging cloth: a 128 × 128 sheet held by its top two rows and dropped under gravity (clothDrape.js).
 * @param {{hoopW: number, hoopH: number}} _size The hoop size; the sheet has a fixed size, so this is unused.
 * @returns {ClothSurface}
 */
export function createSueltaCloth(_size) {
  const n = DRAPE_POINTS, count = n * n, spacing = SUELTA_SHEET_MM / (n - 1), half = SUELTA_SHEET_MM / 2;
  let drape = createClothDrape({gather: SUELTA_GATHER});
  let pressed = null;
  let lastChange = 0;
  const nowSeconds = () => drape.elapsed;
  const touch = () => { lastChange = nowSeconds(); };
  // The solver hangs its sheet with its top rows at +half on y and the drop along -z. The design is drawn with its top at -y
  // (the camera projects +y down the screen), so the solver's frame is mapped onto the design's: x stays x, the solver's
  // y is the design's -y, the drop -z becomes +y (down the screen), and the sheet's face, +y in the solver, faces the viewer
  // at +z. The mapping is a rotation, so the sheet is not mirrored. A design point (px, py) sits at solver y = -py.
  const toWorld = (X, Y, Z) => [X, -half - Z, Y - half];

  // Rest-grid cell and weights under a point of the hoop plane, clamped to the sheet.
  function cellAt(px, py) {
    const fk = Math.min(n - 1, Math.max(0, (px + half) / spacing)), fj = Math.min(n - 1, Math.max(0, (half - py) / spacing));
    const k = Math.min(n - 2, Math.floor(fk)), j = Math.min(n - 2, Math.floor(fj));
    return {i: j * n + k, tk: fk - k, tj: fj - j};
  }
  function inside(px, py) { return px >= -half && px <= half && py >= -half && py <= half; }
  function sheetAt(i, tk, tj) {
    // Interpolated position of the sheet over one cell: x, y, z.
    const a = i, b = i + 1, c = i + n, d = i + n + 1;
    const w = [(1 - tk) * (1 - tj), tk * (1 - tj), (1 - tk) * tj, tk * tj], idx = [a, b, c, d];
    let X = 0, Y = 0, Z = 0;
    for (let q = 0; q < 4; q++) {
      X += w[q] * drape.x[idx[q]]; Y += w[q] * drape.y[idx[q]]; Z += w[q] * drape.z[idx[q]];
    }
    return [X, Y, Z];
  }
  // Writes the unit normal of point i into out[o..o+2] without allocating.
  function normalInto(i, out, o) {
    const j = Math.floor(i / n), k = i - j * n;
    const k0 = Math.max(0, k - 1), k1 = Math.min(n - 1, k + 1), j0 = Math.max(0, j - 1), j1 = Math.min(n - 1, j + 1);
    const a = j * n + k1, b = j * n + k0, c = j1 * n + k, d = j0 * n + k;
    const ux = drape.x[a] - drape.x[b], uy = drape.y[a] - drape.y[b], uz = drape.z[a] - drape.z[b];
    const vx = drape.x[c] - drape.x[d], vy = drape.y[c] - drape.y[d], vz = drape.z[c] - drape.z[d];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    nx /= len; ny /= len; nz /= len;
    // The sheet hangs in the solver's x-z plane, so its face is ±y: the face toward the viewer is +y.
    if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
    out[o] = nx; out[o + 1] = ny; out[o + 2] = nz;
  }
  function normalAt(i) {
    const v = new Float64Array(3);
    normalInto(i, v, 0);
    return [v[0], v[1], v[2]];
  }
  // Each stitch end's rest cell is looked up by the same bilinear weights as the sheet.
  function heightOf(px, py) {
    if (!inside(px, py)) return 0;
    const {i, tk, tj} = cellAt(px, py);
    return sheetAt(i, tk, tj)[1] - half;
  }
  function stiffnessFrom(segments) {
    const cover = new Float32Array(count), step = spacing / 4;
    for (let s = 0; s + 3 < segments.length; s += 8) {
      const ax = segments[s], ay = segments[s + 1], bx = segments[s + 2], by = segments[s + 3];
      const len = Math.hypot(bx - ax, by - ay);
      const samples = Math.max(1, Math.ceil(len / step));
      for (let q = 0; q <= samples; q++) {
        const t = q / samples, px = ax + (bx - ax) * t, py = ay + (by - ay) * t;
        const k = Math.round((px + half) / spacing), j = Math.round((half - py) / spacing);
        if (k < 0 || j < 0 || k >= n || j >= n) continue;
        cover[j * n + k] += len / (samples + 1);
      }
    }
    // The same five-by-five density and the same 1x to 6x stiffness as the flat cloth in clothSim.js.
    const stiffness = new Float64Array(count).fill(1);
    for (let j = 2; j < n - 2; j++) for (let k = 2; k < n - 2; k++) {
      let sum = 0;
      for (let dj = -2; dj <= 2; dj++) for (let dk = -2; dk <= 2; dk++) sum += cover[(j + dj) * n + k + dk];
      stiffness[j * n + k] = 1 + 5 * Math.min(1, sum / (25 * spacing * spacing));
    }
    return stiffness;
  }

  return {
    get n() { return n; },
    get count() { return count; },
    rim: 0,
    get active() { return pressed !== null || nowSeconds() - lastChange < SUELTA_SETTLE_SECONDS; },
    press(px, py) {
      // The fingertip meets the sheet at the grid point under the pick, along the sheet's normal toward the viewer.
      const row = Math.min(n - 1, Math.max(0, Math.round((half - py) / spacing)));
      const col = Math.min(n - 1, Math.max(0, Math.round((px + half) / spacing)));
      const idx = row * n + col;
      const [nx, ny, nz] = normalAt(idx);
      const x = drape.x[idx], y = drape.y[idx], z = drape.z[idx];
      const c = SUELTA_TIP_RADIUS - SUELTA_TIP_DEPTH;
      pressed = idx;
      drape.setTip({cx: x + nx * c, cy: y + ny * c, cz: z + nz * c, radius: SUELTA_TIP_RADIUS, nx, ny, nz});
      touch();
    },
    release() { pressed = null; drape.setTip(null); touch(); },
    wave() { touch(); },
    // Where the sheet hangs, in mm: how far its bottom edge sits below its top edge (positive when below), and how far
    // the middle column bows in the side view. The side view looks along the top edge, so each point is projected onto
    // the plane across that edge; the bow is then its distance from the chord between the column's two ends.
    hang() {
      const X = drape.x, Y = drape.y, Z = drape.z, mid = n >> 1;
      let topZ = 0, bottomZ = 0;
      for (let k = 0; k < n; k++) { topZ += Z[(n - 1) * n + k]; bottomZ += Z[k]; }
      const top = (n - 1) * n;
      const ex = X[top + n - 1] - X[top], ey = Y[top + n - 1] - Y[top], ez = Z[top + n - 1] - Z[top];
      const eLen = Math.hypot(ex, ey, ez) || 1;
      const e1 = [ex / eLen, ey / eLen, ez / eLen];
      const across = (vx, vy, vz) => { const d = vx * e1[0] + vy * e1[1] + vz * e1[2]; return [vx - d * e1[0], vy - d * e1[1], vz - d * e1[2]]; };
      const a = top + mid, b = mid;
      const chord = across(X[b] - X[a], Y[b] - Y[a], Z[b] - Z[a]);
      const chordLen = Math.hypot(chord[0], chord[1], chord[2]) || 1;
      const e2 = chord.map(v => v / chordLen);
      const e3 = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      let sag = 0;
      for (let j = 0; j < n; j++) {
        const i = j * n + mid;
        const p = across(X[i] - X[a], Y[i] - Y[a], Z[i] - Z[a]);
        sag = Math.max(sag, Math.abs(p[0] * e3[0] + p[1] * e3[1] + p[2] * e3[2]));
      }
      return {drop: (topZ - bottomZ) / n, sag};
    },
    low() {
      // The height of the sheet's face, which is the solver's y less half: the greatest signed value.
      let most = 0;
      for (let i = 0; i < count; i++) { const h = drape.y[i] - half; if (Math.abs(h) > Math.abs(most)) most = h; }
      return most;
    },
    step(seconds) { drape.advance(seconds); },
    heightAt(px, py) { return heightOf(px, py); },
    setThreadDensity(segments) {
      // The solver reads stiffness when it is built, so a new sheet starts its fall with the thread laid on it.
      drape = createClothDrape({stiffness: stiffnessFrom(segments), gather: SUELTA_GATHER});
      pressed = null;
      touch();
    },
    vertices(out) {
      // Same arithmetic as normalInto, walked row by row so the neighbour indices are plain counters.
      const X = drape.x, Y = drape.y, Z = drape.z;
      for (let j = 0; j < n; j++) {
        const j0 = j > 0 ? j - 1 : 0, j1 = j < n - 1 ? j + 1 : n - 1;
        for (let k = 0; k < n; k++) {
          const i = j * n + k, o = i * 6;
          const k0 = k > 0 ? k - 1 : 0, k1 = k < n - 1 ? k + 1 : n - 1;
          const a = j * n + k1, b = j * n + k0, c = j1 * n + k, d = j0 * n + k;
          const ux = X[a] - X[b], uy = Y[a] - Y[b], uz = Z[a] - Z[b];
          const vx = X[c] - X[d], vy = Y[c] - Y[d], vz = Z[c] - Z[d];
          let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
          const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
          nx /= len; ny /= len; nz /= len;
          // The face toward the viewer is +y in the solver (see normalInto), and the mapping to the design frame is toWorld.
          if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
          out[o] = X[i]; out[o + 1] = -half - Z[i]; out[o + 2] = Y[i] - half;
          out[o + 3] = nx; out[o + 4] = -nz; out[o + 5] = ny;
        }
      }
      return out;
    },
    indices() { return clothIndices(n); },
    threadPoints(segments, samples = 1, out) {
      const segCount = Math.floor(segments.length / 8), width = samples + 1;
      const size = segCount * width * 3;
      const result = out && out.length >= size ? out : new Float32Array(size);
      for (let s = 0; s < segCount; s++) {
        const ax = segments[s * 8], ay = segments[s * 8 + 1], bx = segments[s * 8 + 2], by = segments[s * 8 + 3];
        for (let q = 0; q <= samples; q++) {
          const t = q / samples, px = ax + (bx - ax) * t, py = ay + (by - ay) * t;
          const o = (s * width + q) * 3;
          if (!inside(px, py)) { result[o] = px; result[o + 1] = py; result[o + 2] = 0; continue; }
          const {i, tk, tj} = cellAt(px, py);
          const [X, Y, Z] = toWorld(...sheetAt(i, tk, tj));
          result[o] = X; result[o + 1] = Y; result[o + 2] = Z;
        }
      }
      return result;
    },
  };
}
