// Cloth hanging from its top edge. A 128 x 128 grid of points is held by its top two rows and falls under gravity; a
// fingertip can press into it. Each frame is one 1/60 s step with no substeps:
//   1. Verlet prediction with damping.
//   2. Implicit line bending along every column, then every row. Thread density scales the bending stiffness only.
//   3. Press: the point deepest inside the tip is pushed out to its surface, its neighbours follow the bending response
//      to that push, and any point still inside is put on the surface. The tip's depth changes at most a fixed amount a
//      frame, so it cannot jump through the cloth.
//   4. Coarse stretch correction on two coarser grids (every 16th, then every 4th point), stretch only.
//   5. Bias shear: each row may slide along itself relative to the row above, pulled back toward square by the fabric's
//      shear length. Structural links are held hard by the projections below, so shear is the only soft constraint.
//   6. Rounds of contact, then every row and every column back to its rest length.
// Units are millimetres and seconds.

export const DRAPE_POINTS = 128;
const SHEET_MM = 130;
const SPACING = SHEET_MM / (DRAPE_POINTS - 1);
const GRAVITY = 9810;
export const DRAPE_STEP = 1 / 60;
const DAMPING = 3;
export const DRAPE_START_BEND_LENGTH = 20;
const RAMP_START = 1.0;
const RAMP_MM_PER_FRAME = 1;
const PINNED_ROWS = 2;
const COARSE_STRIDES = [16, 4];
const COARSE_PASSES = 8;
// Gathered top: the pleat's waves across the sheet, and how much of the pleat is set into the rows' rest shape.
const GATHER_WAVES = 4;
const GATHER_HEM_SET = 0.9;

// Tuning. Changing a value here changes how every drop behaves; the tests fix the figures the design was checked against.
const DEFAULTS = {
  // structural rounds per frame (the first uses the top-down column pass)
  rounds: 2,
  maxRounds: 5,
  tolerance: 0.01,
  // shear length G / (w g), mm. Woven cotton is about 500 mm. 0 = no shear stiffness.
  shearLength: 470,
  // the tip moves toward where it is asked to be at most this far per frame, mm (18 mm/s at 60 fps); 0 = jumps
  tipSpeed: 0.3,
  // dent width: the push uses the bending response over tau = dt * dentTau * (20 / bendLength)
  dentTau: 0.25,
  dentPower: 1,
  greenPushes: 2,
};

// `tilt` turns gravity sideways in the cloth's plane by this many radians, and `tipSpeed` overrides the tip speed limit
// (0 removes it). They exist so tests and stress runs can load the sheet in pure shear or move the tip without the
// limit; the app leaves both at their defaults.
// `gather` (0 to 1) hangs the sheet gathered: its top is shorter than the hem by that fraction, laid out as vertical
// pleats whose rest shape the bending holds. 0 is the flat start.
export function createClothDrape({stiffness = null, bendLength = DRAPE_START_BEND_LENGTH, tilt = 0, tipSpeed = DEFAULTS.tipSpeed, gather = 0} = {}) {
  const o = {...DEFAULTS, tilt, tipSpeed};
  const n = DRAPE_POINTS, count = n * n, FREE = n - PINNED_ROWS;
  const x = new Float64Array(count), y = new Float64Array(count), z = new Float64Array(count);
  const px = new Float64Array(count), py = new Float64Array(count), pz = new Float64Array(count);
  const inv = new Float64Array(count).fill(1);
  for (let i = FREE * n; i < count; i++) inv[i] = 0;
  const stiff = new Float64Array(count).fill(1);
  if (stiffness) stiff.set(stiffness);

  const bend = makeBending(stiff, () => DRAPE_STEP);
  const gathered = gather > 0;
  const pleat = gathered ? gatherPleat(gather) : null;
  if (gathered) bend.setRest(...gatherRest(pleat));
  const dent = makeBending(stiff, (L) => DRAPE_STEP * o.dentTau * (20 / L) ** o.dentPower);
  const coarse = COARSE_STRIDES.map((s) => buildCoarseLevel(n, s, inv));
  const work = makeWork();
  const state = {target: bendLength, current: -1, dentFor: -1, elapsed: 0, accumulator: 0, tip: null, tipNow: null};

  function startDrop() {
    if (gathered) {
      // Vertical heading: row n-1 at z = 0, row n-2 one spacing below, and every free row hangs straight below them.
      for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) {
        const i = j * n + k;
        x[i] = px[i] = pleat.x[k];
        y[i] = py[i] = pleat.y[k];
        z[i] = pz[i] = -SPACING * (n - 1 - j);
      }
    } else {
      for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) {
        const i = j * n + k;
        x[i] = px[i] = -SHEET_MM / 2 + k * SPACING;
        y[i] = py[i] = -SHEET_MM / 2 + j * SPACING;
        z[i] = pz[i] = 0;
      }
    }
    state.elapsed = 0; state.accumulator = 0;
    setCurrent(DRAPE_START_BEND_LENGTH);
  }
  function setCurrent(mm) { if (mm === state.current) return; state.current = mm; bend.refactor(mm); }
  function setBendLength(mm) { state.target = mm; if (mm < state.current) setCurrent(mm); }
  function setTip(tip) {
    state.tip = tip ? {cx: tip.cx, cy: tip.cy, cz: tip.cz, r: tip.radius, nx: tip.nx, ny: tip.ny, nz: tip.nz} : null;
    if (!tip) state.tipNow = null;
  }
  function advance(seconds) {
    state.accumulator += seconds;
    while (state.accumulator >= DRAPE_STEP) { state.accumulator -= DRAPE_STEP; step(); }
  }
  // The tip enters from the surface along its normal. Its depth along the normal changes at most tipSpeed a frame;
  // sideways it follows the finger at once.
  function moveTip() {
    const t = state.tip;
    if (!t) { state.tipNow = null; return; }
    if (!o.tipSpeed) { state.tipNow = t; return; }
    if (!state.tipNow) state.tipNow = {...t, cx: t.cx + t.nx * t.r, cy: t.cy + t.ny * t.r, cz: t.cz + t.nz * t.r};
    const c = state.tipNow, dx = t.cx - c.cx, dy = t.cy - c.cy, dz = t.cz - c.cz;
    const along = dx * t.nx + dy * t.ny + dz * t.nz, lim = Math.max(-o.tipSpeed, Math.min(o.tipSpeed, along));
    c.cx += dx - (along - lim) * t.nx; c.cy += dy - (along - lim) * t.ny; c.cz += dz - (along - lim) * t.nz;
    c.r = t.r; c.nx = t.nx; c.ny = t.ny; c.nz = t.nz;
  }

  function step() {
    state.elapsed += DRAPE_STEP;
    if (state.elapsed >= RAMP_START && state.current < state.target) setCurrent(Math.min(state.target, state.current + RAMP_MM_PER_FRAME));
    moveTip();
    const tip = state.tipNow;
    predict(x, y, z, px, py, pz, inv, o.tilt);
    bend.solve(x, y, z);
    if (tip) {
      if (state.dentFor !== state.current) { dent.refactor(state.current); state.dentFor = state.current; }
      for (let g = 0; g < o.greenPushes; g++) greenPush(tip);
      contact(x, y, z, inv, tip);
    }
    for (const level of coarse) correctCoarse(level, x, y, z, inv);
    if (o.shearLength > 0) rowShear(x, y, z, work, o.shearLength, gathered);
    // At least o.rounds rounds; more, up to o.maxRounds, while a row pass still finds a link off by more than o.tolerance.
    // The column pass reports the largest column error the row pass left; the frame stops once that is under tolerance.
    for (let r = 0; r < o.maxRounds; r++) {
      if (tip && (!gathered || r === 0)) contact(x, y, z, inv, tip);
      projectRows(x, y, z, work);
      if (r === 0) { columnsTopDown(x, y, z); continue; }
      const off = columnsNewton(x, y, z, work);
      if (r >= o.rounds - 1 && off < o.tolerance * SPACING) break;
    }
  }

  function greenPush(t) {
    const r2 = t.r * t.r;
    let best = -1, depth = 0;
    for (let i = 0; i < FREE * n; i++) {
      const dx = x[i] - t.cx;
      if (dx * dx >= r2) continue;
      const dy = y[i] - t.cy, dz = z[i] - t.cz, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= r2) continue;
      const b = dx * t.nx + dy * t.ny + dz * t.nz, q = b + Math.sqrt(b * b - d2 + r2);
      if (q > depth) { depth = q; best = i; }
    }
    if (best < 0) return;
    const gfield = dent.green(best);
    // Below the press the column response grows toward the free hem (a lever); it is capped at the pressed point's, so
    // the hem swings back by at most the dent.
    const gc = gfield[best], mu = depth / gc, ax = -mu * t.nx, ay = -mu * t.ny, az = -mu * t.nz;
    for (let i = 0; i < FREE * n; i++) { const g = gfield[i] < gc ? gfield[i] : gc; x[i] += g * ax; y[i] += g * ay; z[i] += g * az; }
  }

  function copyPositions(out) {
    for (let i = 0, k = 0; i < count; i++, k += 3) { out[k] = x[i]; out[k + 1] = y[i]; out[k + 2] = z[i]; }
    return out;
  }
  /** Largest warp or weft stretch as a fraction of rest length (shear is soft and not included). */
  function maxLinkStretch() {
    let worst = 0;
    for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) {
      const i = j * n + k;
      if (k < n - 1) worst = Math.max(worst, Math.abs(Math.hypot(x[i + 1] - x[i], y[i + 1] - y[i], z[i + 1] - z[i]) / SPACING - 1));
      if (j > 0) worst = Math.max(worst, Math.abs(Math.hypot(x[i - n] - x[i], y[i - n] - y[i], z[i - n] - z[i]) / SPACING - 1));
    }
    return worst;
  }
  startDrop();
  return {
    x, y, z, count, startDrop, setBendLength, setTip, advance, step, copyPositions, maxLinkStretch,
    get bendLength() { return state.current; }, get elapsed() { return state.elapsed; },
  };
}

// ---------------------------------------------------------------- kernels (module level, typed arrays only)
const N = DRAPE_POINTS, NFREE = N - PINNED_ROWS, NN = N * N;

// The gathered row's in-plane shape: link q turns by A sin(2 pi waves (q + 0.5) / (n - 1)) from the x axis, with A
// chosen so the row's chord is (1 - gather) times the sheet. Returns the points' x and y, centred on their mean.
function gatherPleat(gather) {
  const L = N - 1, target = SHEET_MM * (1 - gather);
  const angles = (amp) => Float64Array.from({length: L}, (_, q) => amp * Math.sin(2 * Math.PI * GATHER_WAVES * (q + 0.5) / L));
  const chordOf = (amp) => {
    let cx = 0, cy = 0;
    for (const a of angles(amp)) { cx += SPACING * Math.cos(a); cy += SPACING * Math.sin(a); }
    return Math.hypot(cx, cy);
  };
  let lo = 0, hi = Math.PI / 2;
  for (let it = 0; it < 80; it++) {
    const mid = (lo + hi) / 2;
    if (chordOf(mid) > target) lo = mid; else hi = mid;
  }
  return pleatPoints(angles((lo + hi) / 2));
}

function pleatPoints(theta) {
  const px = new Float64Array(N), py = new Float64Array(N);
  for (let k = 0; k < N - 1; k++) {
    px[k + 1] = px[k] + SPACING * Math.cos(theta[k]);
    py[k + 1] = py[k] + SPACING * Math.sin(theta[k]);
  }
  let mx = 0, my = 0;
  for (let k = 0; k < N; k++) { mx += px[k]; my += py[k]; }
  mx /= N; my /= N;
  for (let k = 0; k < N; k++) { px[k] -= mx; py[k] -= my; }
  return {x: px, y: py};
}

// Rest shape of the free rows: the pleat with its angles scaled, full at the heading and GATHER_HEM_SET at the hem.
// Free row j is row j of the grid; the arrays are laid out [row][column] for the free rows only.
function gatherRest(pleat) {
  const FREE = N - PINNED_ROWS, rx = new Float64Array(FREE * N), ry = new Float64Array(FREE * N), rz = new Float64Array(FREE * N);
  // the pleat's angles are recovered from its link directions so each row can be scaled
  const base = Float64Array.from({length: N - 1}, (_, q) => Math.atan2(pleat.y[q + 1] - pleat.y[q], pleat.x[q + 1] - pleat.x[q]));
  for (let j = 0; j < FREE; j++) {
    const f = GATHER_HEM_SET + (1 - GATHER_HEM_SET) * j / (FREE - 1);
    const p = pleatPoints(base.map((a) => a * f));
    for (let k = 0; k < N; k++) {
      rx[j * N + k] = p.x[k]; ry[j * N + k] = p.y[k]; rz[j * N + k] = -SPACING * (N - 1 - j);
    }
  }
  return [rx, ry, rz];
}

function predict(x, y, z, px, py, pz, inv, tilt) {
  const keep = Math.exp(-DAMPING * DRAPE_STEP), h2 = GRAVITY * DRAPE_STEP * DRAPE_STEP;
  const gz = -h2 * Math.cos(tilt), gx = h2 * Math.sin(tilt);
  for (let i = 0; i < NFREE * N; i++) {
    const vx = (x[i] - px[i]) * keep, vy = (y[i] - py[i]) * keep, vz = (z[i] - pz[i]) * keep;
    px[i] = x[i]; py[i] = y[i]; pz[i] = z[i];
    x[i] += vx + gx; y[i] += vy; z[i] += vz + gz;
  }
}

// Pushes points inside the tip out along its normal.
function contact(x, y, z, inv, t) {
  const r2 = t.r * t.r, cx = t.cx, cy = t.cy, cz = t.cz, nx = t.nx, ny = t.ny, nz = t.nz;
  for (let i = 0; i < NFREE * N; i++) {
    const dx = x[i] - cx;
    if (dx * dx >= r2) continue;
    const dy = y[i] - cy, dz = z[i] - cz, d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= r2) continue;
    const b = dx * nx + dy * ny + dz * nz, q = b + Math.sqrt(b * b - d2 + r2);
    x[i] -= q * nx; y[i] -= q * ny; z[i] -= q * nz;
  }
}

function makeWork() {
  return {
    tX: new Float64Array(NN), tY: new Float64Array(NN), tZ: new Float64Array(NN),
    sig: new Float64Array(N), rx: new Float64Array(N), ry: new Float64Array(N), rz: new Float64Array(N), rc: new Float64Array(N), rd: new Float64Array(N), rcp: new Float64Array(N), rdp: new Float64Array(N), rlam: new Float64Array(N), shift: new Float64Array(N),
  };
}

// Every free row to its rest lengths: one Newton step of the chain projection, (J J^T) lambda = C, all points free.
// All 126 rows at once with the inner loop across rows, so the 126 tridiagonal recurrences run side by side.
// Work arrays are laid out [link q][row j].
function projectRows(x, y, z, w) {
  // one row at a time; the recurrence carries the previous link in locals and the work arrays are one row long
  const ex = w.rx, ey = w.ry, ez = w.rz, cp = w.rc, dp = w.rd, L = N - 1;
  for (let j = 0; j < NFREE; j++) {
    const a0 = j * N;
    let dx = x[a0 + 1] - x[a0], dy = y[a0 + 1] - y[a0], dz = z[a0 + 1] - z[a0];
    let d = Math.sqrt(dx * dx + dy * dy + dz * dz), r = 1 / d;
    let px = dx * r, py = dy * r, pz = dz * r, pdp = d - SPACING;
    ex[0] = px; ey[0] = py; ez[0] = pz;
    let pOff = 0, pCp = 0, pDpE = 0;
    for (let q = 0; q < L - 1; q++) {
      const a = a0 + q + 1;
      dx = x[a + 1] - x[a]; dy = y[a + 1] - y[a]; dz = z[a + 1] - z[a];
      d = Math.sqrt(dx * dx + dy * dy + dz * dz); r = 1 / d;
      const fx = dx * r, fy = dy * r, fz = dz * r, e = d - SPACING;
      ex[q + 1] = fx; ey[q + 1] = fy; ez[q + 1] = fz;
      const off = -(px * fx + py * fy + pz * fz);
      let c, dd;
      if (q === 0) { c = off / 2; dd = pdp / 2; }
      else { const den = 2 - pOff * pCp; c = off / den; dd = (pdp - pOff * pDpE) / den; }
      cp[q] = c; dp[q] = dd;
      pOff = off; pCp = c; pDpE = dd; px = fx; py = fy; pz = fz; pdp = e;
    }
    let ln;
    { const den = 2 - pOff * pCp; ln = (pdp - pOff * pDpE) / den; }
    { const b = a0 + L, q = L - 1; x[b] += 0 - ex[q] * ln; y[b] += 0 - ey[q] * ln; z[b] += 0 - ez[q] * ln; }
    for (let q = L - 2; q >= 0; q--) {
      const b = a0 + q + 1, l = dp[q] - cp[q] * ln;
      x[b] += ex[q + 1] * ln - ex[q] * l; y[b] += ey[q + 1] * ln - ey[q] * l; z[b] += ez[q + 1] * ln - ez[q] * l;
      ln = l;
    }
    x[a0] += ex[0] * ln; y[a0] += ey[0] * ln; z[a0] += ez[0] * ln;
  }
}

// Exact top-down column pass: each point one rest length below the point above it.
function columnsTopDown(x, y, z) {
  for (let j = NFREE; j > 0; j--) {
    const up = j * N, lo = up - N;
    for (let k = 0; k < N; k++) {
      const a = up + k, b = lo + k, dx = x[b] - x[a], dy = y[b] - y[a], dz = z[b] - z[a];
      const f = SPACING / Math.sqrt(dx * dx + dy * dy + dz * dz);
      x[b] = x[a] + dx * f; y[b] = y[a] + dy * f; z[b] = z[a] + dz * f;
    }
  }
}

// Every column to its rest lengths: one mass-weighted Newton step, all 128 columns at once (inner loop across columns,
// contiguous in memory). Link t joins row NFREE - t (above) to row NFREE - t - 1; the top point of link 0 is pinned.
function columnsNewton(x, y, z, w) {
  // one column at a time, work arrays one column long; link t joins row NFREE - t (up) to row NFREE - t - 1 (lo)
  const ex = w.rx, ey = w.ry, ez = w.rz, cp = w.rc, dp = w.rd, L = NFREE;
  let worst = 0;
  for (let k = 0; k < N; k++) {
    let up = NFREE * N + k, lo = up - N;
    let dx = x[lo] - x[up], dy = y[lo] - y[up], dz = z[lo] - z[up];
    let d = Math.sqrt(dx * dx + dy * dy + dz * dz), r = 1 / d;
    let px = dx * r, py = dy * r, pz = dz * r, e = d - SPACING;
    if (e > worst) worst = e; else if (-e > worst) worst = -e;
    ex[0] = px; ey[0] = py; ez[0] = pz;
    let pc = e, prevOff = 0, pCp = 0, pDp = 0;
    for (let t = 0; t < L - 1; t++) {
      up = lo; lo = up - N;
      dx = x[lo] - x[up]; dy = y[lo] - y[up]; dz = z[lo] - z[up];
      d = Math.sqrt(dx * dx + dy * dy + dz * dz); r = 1 / d;
      const fx = dx * r, fy = dy * r, fz = dz * r; e = d - SPACING;
      if (e > worst) worst = e; else if (-e > worst) worst = -e;
      ex[t + 1] = fx; ey[t + 1] = fy; ez[t + 1] = fz;
      const off = -(px * fx + py * fy + pz * fz);
      let c, dd;
      if (t === 0) { c = off / 1; dd = (pc - 0) / 1; }
      else { const den = 2 - prevOff * pCp; c = off / den; dd = (pc - prevOff * pDp) / den; }
      cp[t] = c; dp[t] = dd;
      prevOff = off; pCp = c; pDp = dd; px = fx; py = fy; pz = fz; pc = e;
    }
    let ln;
    { const den = 2 - prevOff * pCp; ln = (pc - prevOff * pDp) / den; }
    x[k] -= ex[L - 1] * ln; y[k] -= ey[L - 1] * ln; z[k] -= ez[L - 1] * ln;
    for (let t = L - 2; t >= 0; t--) {
      const g = (NFREE - t - 1) * N + k, l = dp[t] - cp[t] * ln;
      x[g] = x[g] - ex[t] * l + ex[t + 1] * ln; y[g] = y[g] - ey[t] * l + ey[t + 1] * ln; z[g] = z[g] - ez[t] * l + ez[t + 1] * ln;
      ln = l;
    }
  }
  return worst;
}

// Bias shear over the chain of rows. sigma_j: mean offset along the row of row j's points from the points above them.
function rowShear(x, y, z, w, shearLength, alongChord = false) {
  const {tX, tY, tZ, sig, rcp, rdp, rlam, shift} = w;
  const rEnd = 1 / SPACING, rMid = 0.5 / SPACING;
  for (let j = 0; j < NFREE; j++) {
    const row = j * N;
    let s = 0;
    if (alongChord) {
      // a gathered row slides along its end-to-end chord, which is where the fabric's threads run
      const last = row + N - 1, cl = Math.hypot(x[last] - x[row], y[last] - y[row], z[last] - z[row]), ux = (x[last] - x[row]) / cl, uy = (y[last] - y[row]) / cl, uz = (z[last] - z[row]) / cl;
      for (let i = row; i < row + N; i++) {
        tX[i] = ux; tY[i] = uy; tZ[i] = uz;
        s += (x[i] - x[i + N]) * ux + (y[i] - y[i + N]) * uy + (z[i] - z[i + N]) * uz;
      }
      sig[j] = s / N;
      continue;
    }
    {
      const i = row, tx = (x[i + 1] - x[i]) * rEnd, ty = (y[i + 1] - y[i]) * rEnd, tz = (z[i + 1] - z[i]) * rEnd;
      tX[i] = tx; tY[i] = ty; tZ[i] = tz;
      s += (x[i] - x[i + N]) * tx + (y[i] - y[i + N]) * ty + (z[i] - z[i + N]) * tz;
    }
    for (let i = row + 1; i < row + N - 1; i++) {
      const tx = (x[i + 1] - x[i - 1]) * rMid, ty = (y[i + 1] - y[i - 1]) * rMid, tz = (z[i + 1] - z[i - 1]) * rMid;
      tX[i] = tx; tY[i] = ty; tZ[i] = tz;
      s += (x[i] - x[i + N]) * tx + (y[i] - y[i + N]) * ty + (z[i] - z[i + N]) * tz;
    }
    {
      const i = row + N - 1, tx = (x[i] - x[i - 1]) * rEnd, ty = (y[i] - y[i - 1]) * rEnd, tz = (z[i] - z[i - 1]) * rEnd;
      tX[i] = tx; tY[i] = ty; tZ[i] = tz;
      s += (x[i] - x[i + N]) * tx + (y[i] - y[i + N]) * ty + (z[i] - z[i + N]) * tz;
    }
    sig[j] = s / N;
  }
  // XPBD: (A + alpha) lambda = -sigma; A = J W J^T, W = 1/N per row slide; the row under the pinned row has one neighbour.
  const alpha = SPACING * SPACING / ((N - 1) * GRAVITY * shearLength * DRAPE_STEP * DRAPE_STEP);
  const wr = 1 / N, m = NFREE;
  let prevOff = 0;
  for (let j = 0; j < m; j++) {
    const dq = (j < m - 1 ? 2 * wr : wr) + alpha, off = j < m - 1 ? -wr : 0;
    const den = j > 0 ? dq - prevOff * rcp[j - 1] : dq;
    rcp[j] = off / den;
    rdp[j] = (-sig[j] - (j > 0 ? prevOff * rdp[j - 1] : 0)) / den;
    prevOff = off;
  }
  rlam[m - 1] = rdp[m - 1];
  for (let j = m - 2; j >= 0; j--) rlam[j] = rdp[j] - rcp[j] * rlam[j + 1];
  for (let j = 0; j < m; j++) shift[j] = wr * (rlam[j] - (j > 0 ? rlam[j - 1] : 0));
  for (let j = 0; j < m; j++) {
    const d = shift[j];
    for (let k = 0, i = j * N; k < N; k++, i++) { x[i] += d * tX[i]; y[i] += d * tY[i]; z[i] += d * tZ[i]; }
  }
}

// ---------------------------------------------------------------- bending
// (I + s S) x = x* along every column (free rows 125..0, the two pinned rows enter as known terms) and then every row,
// S the stiffness-weighted second difference squared. Columns are solved all at once with the inner loop across columns.
function makeBending(stiff, tauOf) {
  const M = NFREE; // free points per column; also the number of free rows
  // column system, position i = 0..M-1 is row M-1-i; entries per (i, k)
  const cd = new Float64Array(M * N), ce1 = new Float64Array(M * N), ce2 = new Float64Array(M * N);
  // known terms from the pinned rows: position i gets -coef * x[pinned row]
  const fixed = []; // {i, row, coef: Float64Array(N)}
  {
    const f00 = new Float64Array(N), f01 = new Float64Array(N), f10 = new Float64Array(N);
    for (let k = 0; k < N; k++) {
      // line positions t = 0 (row N-1), 1 (row N-2) pinned; t = 2.. free (position i = t - 2)
      const sAt = (t) => stiff[(N - 1 - t) * N + k];
      for (let t = 1; t < N - 1; t++) {
        const kd = sAt(t), ts = [t - 1, t, t + 1], g = [1, -2, 1];
        for (let p = 0; p < 3; p++) for (let q = 0; q < 3; q++) {
          const pa = ts[p] - 2, pb = ts[q] - 2, cc = kd * g[p] * g[q];
          if (pa < 0) continue;
          if (pb < 0) {
            if (pa === 0 && pb === -2) f00[k] += cc; else if (pa === 0 && pb === -1) f01[k] += cc; else if (pa === 1 && pb === -1) f10[k] += cc;
            else throw new Error('unexpected fixed term');
            continue;
          }
          const o = pb * N + k;
          if (pa === pb) cd[pa * N + k] += cc; else if (pa - pb === 1) ce1[o] += cc; else if (pa - pb === 2) ce2[o] += cc;
        }
      }
    }
    fixed.push({i: 0, row: N - 1, coef: f00}, {i: 0, row: N - 2, coef: f01}, {i: 1, row: N - 2, coef: f10});
  }
  // row systems, per (j, k), all free
  const rd = new Float64Array(M * N), re1 = new Float64Array(M * N), re2 = new Float64Array(M * N);
  for (let j = 0; j < M; j++) {
    const o = j * N;
    for (let t = 1; t < N - 1; t++) {
      const kd = stiff[o + t], ts = [t - 1, t, t + 1], g = [1, -2, 1];
      for (let p = 0; p < 3; p++) for (let q = 0; q < 3; q++) {
        const pa = ts[p], pb = ts[q], cc = kd * g[p] * g[q];
        if (pa === pb) rd[o + pa] += cc; else if (pa - pb === 1) re1[o + pb] += cc; else if (pa - pb === 2) re2[o + pb] += cc;
      }
    }
  }
  const CD = new Float64Array(M * N), CL1 = new Float64Array(M * N), CL2 = new Float64Array(M * N);
  const RD = new Float64Array(M * N), RL1 = new Float64Array(M * N), RL2 = new Float64Array(M * N);
  const RID = new Float64Array(M * N), CID = new Float64Array(M * N); // 1 / D
  let scale = 0;
  // Rest shape of the free rows: S x_rest for each row, S the same stiffness-weighted second difference the row system
  // uses. Null until set, so the flat path solves exactly as before.
  let restS = null;
  function setRest(rx, ry, rz) {
    const SX = [new Float64Array(M * N), new Float64Array(M * N), new Float64Array(M * N)];
    const src = [rx, ry, rz];
    for (let j = 0; j < M; j++) {
      const o = j * N;
      for (let c = 0; c < 3; c++) {
        const v = src[c], out = SX[c], cs = new Float64Array(N);
        for (let t = 1; t < N - 1; t++) cs[t] = stiff[o + t] * (v[o + t - 1] - 2 * v[o + t] + v[o + t + 1]);
        for (let m = 0; m < N; m++) out[o + m] = (m + 1 < N ? cs[m + 1] : 0) - 2 * cs[m] + (m >= 1 ? cs[m - 1] : 0);
      }
    }
    restS = SX;
  }

  function refactor(L) {
    const tau = tauOf(L), s = GRAVITY * L ** 3 / SPACING ** 4 * tau * tau;
    scale = s;
    // columns, vectorised across k
    for (let i = 0; i < M; i++) {
      const o = i * N;
      for (let k = 0; k < N; k++) {
        const g = o + k;
        let D = 1 + s * cd[g];
        if (i >= 1) D -= CL1[g - N] * CL1[g - N] * CD[g - N];
        if (i >= 2) D -= CL2[g - 2 * N] * CL2[g - 2 * N] * CD[g - 2 * N];
        CD[g] = D; CID[g] = 1 / D;
        CL1[g] = i + 1 < M ? (s * ce1[g] - (i >= 1 ? CL2[g - N] * CL1[g - N] * CD[g - N] : 0)) / D : 0;
        CL2[g] = i + 2 < M ? s * ce2[g] / D : 0;
      }
    }
    // rows
    for (let j = 0; j < M; j++) {
      const o = j * N;
      for (let i = 0; i < N; i++) {
        const g = o + i;
        let D = 1 + s * rd[g];
        if (i >= 1) D -= RL1[g - 1] * RL1[g - 1] * RD[g - 1];
        if (i >= 2) D -= RL2[g - 2] * RL2[g - 2] * RD[g - 2];
        RD[g] = D; RID[g] = 1 / D;
        RL1[g] = i + 1 < N ? (s * re1[g] - (i >= 1 ? RL2[g - 1] * RL1[g - 1] * RD[g - 1] : 0)) / D : 0;
        RL2[g] = i + 2 < N ? s * re2[g] / D : 0;
      }
    }
  }

  // Column position i lives in row M-1-i, so the column solve works directly on the coordinate arrays.
  function solveColumns3(x, y, z) {
    for (let f = 0; f < fixed.length; f++) {
      const dst = (M - 1 - fixed[f].i) * N, src = fixed[f].row * N, cf = fixed[f].coef;
      for (let k = 0; k < N; k++) { const c = scale * cf[k]; x[dst + k] -= c * x[src + k]; y[dst + k] -= c * y[src + k]; z[dst + k] -= c * z[src + k]; }
    }
    { const r = (M - 2) * N, r1 = r + N; for (let k = 0; k < N; k++) { const l1 = CL1[k]; x[r + k] -= l1 * x[r1 + k]; y[r + k] -= l1 * y[r1 + k]; z[r + k] -= l1 * z[r1 + k]; } }
    for (let i = 2; i < M; i++) {
      const r = (M - 1 - i) * N, r1 = r + N, r2 = r1 + N, o1 = (i - 1) * N, o2 = o1 - N;
      for (let k = 0; k < N; k++) {
        const l1 = CL1[o1 + k], l2 = CL2[o2 + k];
        x[r + k] -= l1 * x[r1 + k] + l2 * x[r2 + k]; y[r + k] -= l1 * y[r1 + k] + l2 * y[r2 + k]; z[r + k] -= l1 * z[r1 + k] + l2 * z[r2 + k];
      }
    }
    { const o = (M - 1) * N; for (let k = 0; k < N; k++) { const d = CID[o + k]; x[k] *= d; y[k] *= d; z[k] *= d; } }
    { const r = N, o = (M - 2) * N; for (let k = 0; k < N; k++) { const d = CID[o + k], l1 = CL1[o + k]; x[r + k] = x[r + k] * d - l1 * x[k]; y[r + k] = y[r + k] * d - l1 * y[k]; z[r + k] = z[r + k] * d - l1 * z[k]; } }
    for (let i = M - 3; i >= 0; i--) {
      const r = (M - 1 - i) * N, r1 = r - N, r2 = r1 - N, o = i * N;
      for (let k = 0; k < N; k++) {
        const d = CID[o + k], l1 = CL1[o + k], l2 = CL2[o + k];
        x[r + k] = x[r + k] * d - (l1 * x[r1 + k] + l2 * x[r2 + k]); y[r + k] = y[r + k] * d - (l1 * y[r1 + k] + l2 * y[r2 + k]); z[r + k] = z[r + k] * d - (l1 * z[r1 + k] + l2 * z[r2 + k]);
      }
    }
  }
  // All free rows at once, inner loop across rows (independent recurrences side by side).
  function solveRows3(x, y, z) {
    // one row at a time; the two previous values of each coordinate stay in locals
    for (let j = 0; j < M; j++) {
      const o = j * N;
      if (restS) {
        const [sx, sy, sz] = restS;
        for (let g = o; g < o + N; g++) { x[g] += scale * sx[g]; y[g] += scale * sy[g]; z[g] += scale * sz[g]; }
      }
      let x2 = x[o], y2 = y[o], z2 = z[o];
      let x1, y1, z1;
      { const g = o + 1, l1 = RL1[o]; x1 = x[g] - l1 * x2; y1 = y[g] - l1 * y2; z1 = z[g] - l1 * z2; x[g] = x1; y[g] = y1; z[g] = z1; }
      for (let g = o + 2; g < o + N; g++) {
        const l1 = RL1[g - 1], l2 = RL2[g - 2];
        const xv = x[g] - (l1 * x1 + l2 * x2), yv = y[g] - (l1 * y1 + l2 * y2), zv = z[g] - (l1 * z1 + l2 * z2);
        x[g] = xv; y[g] = yv; z[g] = zv; x2 = x1; y2 = y1; z2 = z1; x1 = xv; y1 = yv; z1 = zv;
      }
      { const g = o + N - 1, d = RID[g]; x2 = x[g] * d; y2 = y[g] * d; z2 = z[g] * d; x[g] = x2; y[g] = y2; z[g] = z2; }
      { const g = o + N - 2, d = RID[g], l1 = RL1[g]; x1 = x[g] * d - l1 * x2; y1 = y[g] * d - l1 * y2; z1 = z[g] * d - l1 * z2; x[g] = x1; y[g] = y1; z[g] = z1; }
      for (let g = o + N - 3; g >= o; g--) {
        const d = RID[g], l1 = RL1[g], l2 = RL2[g];
        const xv = x[g] * d - (l1 * x1 + l2 * x2), yv = y[g] * d - (l1 * y1 + l2 * y2), zv = z[g] * d - (l1 * z1 + l2 * z2);
        x[g] = xv; y[g] = yv; z[g] = zv; x2 = x1; y2 = y1; z2 = z1; x1 = xv; y1 = yv; z1 = zv;
      }
    }
  }
  function solve(x, y, z) { solveColumns3(x, y, z); solveRows3(x, y, z); }
  // Response of the solve to a unit push at point c (pinned rows stay 0): one column, then every row. The last answer
  // is kept until the factors change, since a held tip asks for the same point frame after frame.
  const gtmp = new Float64Array(NN);
  const slots = [{c: -1, scale: -1, v: new Float64Array(NN)}, {c: -1, scale: -1, v: new Float64Array(NN)}];
  // Returns the response to a push at c. The last two answers are kept until the factors change: a held tip's deepest
  // point often alternates between two neighbours.
  function green(c) {
    if (slots[0].c === c && slots[0].scale === scale) return slots[0].v;
    if (slots[1].c === c && slots[1].scale === scale) { const s = slots[1]; slots[1] = slots[0]; slots[0] = s; return s.v; }
    const slot = slots[1]; slots[1] = slots[0]; slots[0] = slot;
    const out = slot.v;
    out.fill(0); out[c] = 1;
    // the single column, strided
    const k = c % N, i0 = M - 1 - ((c - k) / N);
    gtmp.fill(0, 0, M); gtmp[i0] = 1;
    for (let i = 1; i < M; i++) gtmp[i] -= CL1[(i - 1) * N + k] * gtmp[i - 1] + (i >= 2 ? CL2[(i - 2) * N + k] * gtmp[i - 2] : 0);
    for (let i = 0; i < M; i++) gtmp[i] *= CID[i * N + k];
    for (let i = M - 2; i >= 0; i--) gtmp[i] -= CL1[i * N + k] * gtmp[i + 1] + (i + 2 < M ? CL2[i * N + k] * gtmp[i + 2] : 0);
    for (let i = 0; i < M; i++) out[(M - 1 - i) * N + k] = gtmp[i];
    // Each row holds one value, at column k, and +0 elsewhere. The forward sweep leaves every entry left of k as it is
    // (+0 stays +0, the value at k minus a signed zero is itself), so it starts at k + 1. A zero at k takes the full path.
    for (let j = 0; j < M; j++) {
      const o = j * N, v = out[o + k];
      let i = v === 0 ? 1 : k + 1;
      if (i === 1) { out[o + 1] -= RL1[o] * out[o]; i = 2; }
      for (let g = o + i; g < o + N; g++) out[g] -= RL1[g - 1] * out[g - 1] + RL2[g - 2] * out[g - 2];
      out[o + N - 1] *= RID[o + N - 1];
      { const g = o + N - 2; out[g] = out[g] * RID[g] - RL1[g] * out[g + 1]; }
      for (let g = o + N - 3; g >= o; g--) out[g] = out[g] * RID[g] - (RL1[g] * out[g + 1] + RL2[g] * out[g + 2]);
    }
    slot.c = c; slot.scale = scale;
    return out;
  }
  return {refactor, setRest, solve, green};
}

// ---------------------------------------------------------------- coarse correction
function correctCoarse(level, x, y, z, inv) {
  const {cx, cy, cz, ox, oy, oz, cm, fine, cell, weight, cols} = level;
  for (let c = 0; c < level.nodes; c++) { const i = fine[c]; cx[c] = ox[c] = x[i]; cy[c] = oy[c] = y[i]; cz[c] = oz[c] = z[i]; }
  const {a, b, r} = level.links;
  let moved = false;
  for (let p = 0; p < COARSE_PASSES; p++) {
    for (let q = 0; q < a.length; q++) {
      const i = a[q], j = b[q], wi = cm[i], wj = cm[j], ws = wi + wj;
      if (ws === 0) continue;
      const dx = cx[j] - cx[i], dy = cy[j] - cy[i], dz = cz[j] - cz[i], d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d <= r[q]) continue;
      if (d > r[q] * (1 + 1e-4)) moved = true;
      const f = (d - r[q]) / (d * ws);
      cx[i] += wi * f * dx; cy[i] += wi * f * dy; cz[i] += wi * f * dz;
      cx[j] -= wj * f * dx; cy[j] -= wj * f * dy; cz[j] -= wj * f * dz;
    }
  }
  if (!moved) return;
  const dX = level.dX, dY = level.dY, dZ = level.dZ;
  for (let c = 0; c < level.nodes; c++) { dX[c] = cx[c] - ox[c]; dY[c] = cy[c] - oy[c]; dZ[c] = cz[c] - oz[c]; }
  for (let i = 0; i < NFREE * N; i++) {
    const c = cell[i], w4 = i * 4, c01 = c + 1, c10 = c + cols, c11 = c10 + 1;
    const w0 = weight[w4], w1 = weight[w4 + 1], w2 = weight[w4 + 2], w3 = weight[w4 + 3];
    x[i] += w0 * dX[c] + w1 * dX[c01] + w2 * dX[c10] + w3 * dX[c11];
    y[i] += w0 * dY[c] + w1 * dY[c01] + w2 * dY[c10] + w3 * dY[c11];
    z[i] += w0 * dZ[c] + w1 * dZ[c01] + w2 * dZ[c10] + w3 * dZ[c11];
  }
}

function buildCoarseLevel(n, stride, fineMass) {
  const rows = [];
  for (let j = n - 1; j >= 0; j -= stride) rows.push(j);
  if (rows.at(-1) !== 0) rows.push(0);
  const cols = [];
  for (let k = 0; k < n; k += stride) cols.push(k);
  if (cols.at(-1) !== n - 1) cols.push(n - 1);
  const R = rows.length, C = cols.length, nodes = R * C;
  const la = [], lb = [], lr = [];
  for (let a = 0; a < R; a++) {
    for (let b = 0; b < C - 1; b++) { la.push(a * C + b); lb.push(a * C + b + 1); lr.push((cols[b + 1] - cols[b]) * SPACING); }
    if (a < R - 1) for (let b = 0; b < C; b++) { la.push(a * C + b); lb.push((a + 1) * C + b); lr.push((rows[a] - rows[a + 1]) * SPACING); }
  }
  const fine = new Int32Array(nodes);
  for (let a = 0; a < R; a++) for (let b = 0; b < C; b++) fine[a * C + b] = rows[a] * n + cols[b];
  const cell = new Int32Array(n * n), weight = new Float64Array(n * n * 4);
  let a = 0;
  for (let j = n - 1; j >= 0; j--) {
    while (a < R - 2 && j < rows[a + 1]) a++;
    const tj = (rows[a] - j) / (rows[a] - rows[a + 1]);
    let b = 0;
    for (let k = 0; k < n; k++) {
      while (b < C - 2 && k > cols[b + 1]) b++;
      const tk = (k - cols[b]) / (cols[b + 1] - cols[b]), i = j * n + k;
      cell[i] = a * C + b;
      weight[i * 4] = (1 - tj) * (1 - tk); weight[i * 4 + 1] = (1 - tj) * tk; weight[i * 4 + 2] = tj * (1 - tk); weight[i * 4 + 3] = tj * tk;
    }
  }
  const cm = new Float64Array(nodes);
  for (let c = 0; c < nodes; c++) cm[c] = fineMass[fine[c]];
  const f = () => new Float64Array(nodes);
  return {
    nodes, cols: C, fine, cell, weight, cm, links: {a: Int32Array.from(la), b: Int32Array.from(lb), r: Float64Array.from(lr)},
    cx: f(), cy: f(), cz: f(), ox: f(), oy: f(), oz: f(), dX: f(), dY: f(), dZ: f(),
  };
}
