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
export function createClothDrape({stiffness = null, bendLength = DRAPE_START_BEND_LENGTH, tilt = 0, tipSpeed = DEFAULTS.tipSpeed} = {}) {
  const o = {...DEFAULTS, tilt, tipSpeed};
  const n = DRAPE_POINTS, count = n * n, FREE = n - PINNED_ROWS;
  const x = new Float64Array(count), y = new Float64Array(count), z = new Float64Array(count);
  const px = new Float64Array(count), py = new Float64Array(count), pz = new Float64Array(count);
  const inv = new Float64Array(count).fill(1);
  for (let i = FREE * n; i < count; i++) inv[i] = 0;
  const stiff = new Float64Array(count).fill(1);
  if (stiffness) stiff.set(stiffness);

  const bend = makeBending(stiff, () => DRAPE_STEP);
  const dent = makeBending(stiff, (L) => DRAPE_STEP * o.dentTau * (20 / L) ** o.dentPower);
  const coarse = COARSE_STRIDES.map((s) => buildCoarseLevel(n, s, inv));
  const work = makeWork();
  const state = {target: bendLength, current: -1, dentFor: -1, elapsed: 0, accumulator: 0, tip: null, tipNow: null};
  const gfield = new Float64Array(count);

  function startDrop() {
    for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) {
      const i = j * n + k;
      x[i] = px[i] = -SHEET_MM / 2 + k * SPACING;
      y[i] = py[i] = -SHEET_MM / 2 + j * SPACING;
      z[i] = pz[i] = 0;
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
    if (o.shearLength > 0) rowShear(x, y, z, work, o.shearLength);
    // At least o.rounds rounds; more, up to o.maxRounds, while a row pass still finds a link off by more than o.tolerance.
    // The column pass reports the largest column error the row pass left; the frame stops once that is under tolerance.
    for (let r = 0; r < o.maxRounds; r++) {
      if (tip) contact(x, y, z, inv, tip);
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
      const dx = x[i] - t.cx, dy = y[i] - t.cy, dz = z[i] - t.cz, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= r2) continue;
      const b = dx * t.nx + dy * t.ny + dz * t.nz, q = b + Math.sqrt(b * b - d2 + r2);
      if (q > depth) { depth = q; best = i; }
    }
    if (best < 0) return;
    dent.green(best, gfield);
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
  const r2 = t.r * t.r;
  for (let i = 0; i < NFREE * N; i++) {
    const dx = x[i] - t.cx, dy = y[i] - t.cy, dz = z[i] - t.cz, d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= r2) continue;
    const b = dx * t.nx + dy * t.ny + dz * t.nz, q = b + Math.sqrt(b * b - d2 + r2);
    x[i] -= q * t.nx; y[i] -= q * t.ny; z[i] -= q * t.nz;
  }
}

function makeWork() {
  return {
    ex: new Float64Array(NN), ey: new Float64Array(NN), ez: new Float64Array(NN), c: new Float64Array(NN),
    cp: new Float64Array(NN), dp: new Float64Array(NN), lam: new Float64Array(NN),
    tX: new Float64Array(NN), tY: new Float64Array(NN), tZ: new Float64Array(NN),
    sig: new Float64Array(N), rcp: new Float64Array(N), rdp: new Float64Array(N), rlam: new Float64Array(N), shift: new Float64Array(N),
  };
}

// Every free row to its rest lengths: one Newton step of the chain projection, (J J^T) lambda = C, all points free.
// All 126 rows at once with the inner loop across rows, so the 126 tridiagonal recurrences run side by side.
// Work arrays are laid out [link q][row j].
function projectRows(x, y, z, w) {
  const {ex, ey, ez, cp, dp, lam} = w, L = N - 1, R = NFREE;
  let worst = 0;
  // link 0
  for (let j = 0; j < R; j++) {
    const a = j * N, dx = x[a + 1] - x[a], dy = y[a + 1] - y[a], dz = z[a + 1] - z[a];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz), r = 1 / d;
    ex[j] = dx * r; ey[j] = dy * r; ez[j] = dz * r; dp[j] = d - SPACING; // c_0 parked in dp
    const e = dp[j] < 0 ? -dp[j] : dp[j]; if (e > worst) worst = e;
  }
  // forward: compute link q + 1, then eliminate link q
  for (let q = 0; q < L; q++) {
    const o = q * N, o1 = o + N;
    for (let j = 0; j < R; j++) {
      const i = o + j;
      let off = 0;
      if (q < L - 1) {
        const a = j * N + q + 1, dx = x[a + 1] - x[a], dy = y[a + 1] - y[a], dz = z[a + 1] - z[a];
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz), r = 1 / d;
        const fx = dx * r, fy = dy * r, fz = dz * r;
        ex[o1 + j] = fx; ey[o1 + j] = fy; ez[o1 + j] = fz; const e = d - SPACING; dp[o1 + j] = e;
        if (e > worst) worst = e; else if (-e > worst) worst = -e;
        off = -(ex[i] * fx + ey[i] * fy + ez[i] * fz);
      }
      // den = 2 - off_{q-1} cp_{q-1}; off_{q-1} was stored in lam[i - N] on the previous q
      const pOff = q > 0 ? lam[i - N] : 0, pCp = q > 0 ? cp[i - N] : 0, pDp = q > 0 ? dp[i - N] : 0;
      const den = 2 - pOff * pCp;
      cp[i] = off / den;
      dp[i] = (dp[i] - pOff * pDp) / den;
      lam[i] = off;
    }
  }
  // back substitution and update: point q + 1 moves by e_{q+1} lam_{q+1} - e_q lam_q
  for (let q = L - 1; q >= 0; q--) {
    const o = q * N;
    for (let j = 0; j < R; j++) {
      const i = o + j, b = j * N + q + 1;
      let nx = 0, ny = 0, nz = 0, l;
      if (q < L - 1) { const ln = dp[i + N]; l = dp[i] - cp[i] * ln; nx = ex[i + N] * ln; ny = ey[i + N] * ln; nz = ez[i + N] * ln; } else l = dp[i];
      dp[i] = l;
      x[b] += nx - ex[i] * l; y[b] += ny - ey[i] * l; z[b] += nz - ez[i] * l;
    }
  }
  for (let j = 0; j < R; j++) { const a = j * N, l = dp[j]; x[a] += ex[j] * l; y[a] += ey[j] * l; z[a] += ez[j] * l; }
  return worst;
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
  const {ex, ey, ez, c, cp, dp} = w, L = NFREE;
  let worst = 0;
  for (let t = 0; t < L; t++) {
    const up = (NFREE - t) * N, lo = up - N, o = t * N;
    for (let k = 0; k < N; k++) {
      const dx = x[lo + k] - x[up + k], dy = y[lo + k] - y[up + k], dz = z[lo + k] - z[up + k];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz), r = 1 / d;
      ex[o + k] = dx * r; ey[o + k] = dy * r; ez[o + k] = dz * r; const e = d - SPACING; c[o + k] = e;
      if (e > worst) worst = e; else if (-e > worst) worst = -e;
    }
  }
  for (let t = 0; t < L; t++) {
    const o = t * N, diag = t === 0 ? 1 : 2;
    for (let k = 0; k < N; k++) {
      const i = o + k;
      const off = t < L - 1 ? -(ex[i] * ex[i + N] + ey[i] * ey[i + N] + ez[i] * ez[i + N]) : 0;
      const prevOff = t > 0 ? -(ex[i - N] * ex[i] + ey[i - N] * ey[i] + ez[i - N] * ez[i]) : 0;
      const den = t > 0 ? diag - prevOff * cp[i - N] : diag;
      cp[i] = off / den;
      dp[i] = (c[i] - (t > 0 ? prevOff * dp[i - N] : 0)) / den;
    }
  }
  // back substitution in place in dp (dp becomes lambda), then move each lower point
  for (let t = L - 2; t >= 0; t--) { const o = t * N; for (let k = 0; k < N; k++) dp[o + k] -= cp[o + k] * dp[o + k + N]; }
  for (let t = 0; t < L; t++) {
    const o = t * N, lo = (NFREE - t - 1) * N, up = lo + N;
    for (let k = 0; k < N; k++) {
      const i = o + k, l = dp[i];
      // link t pulls its upper point toward the lower (unless pinned) and the lower toward the upper
      if (t > 0) { x[up + k] += ex[i] * l; y[up + k] += ey[i] * l; z[up + k] += ez[i] * l; }
      x[lo + k] -= ex[i] * l; y[lo + k] -= ey[i] * l; z[lo + k] -= ez[i] * l;
    }
  }
  return worst;
}

// Bias shear over the chain of rows. sigma_j: mean offset along the row of row j's points from the points above them.
function rowShear(x, y, z, w, shearLength) {
  const {tX, tY, tZ, sig, rcp, rdp, rlam, shift} = w;
  for (let j = 0; j <= NFREE; j++) {
    const row = j * N;
    for (let k = 0; k < N; k++) {
      const a = row + (k > 0 ? k - 1 : 0), b = row + (k < N - 1 ? k + 1 : N - 1);
      // rows are held at rest length, so the chord over two links (one at the ends) is 2 (1) spacings long
      const r = k > 0 && k < N - 1 ? 0.5 / SPACING : 1 / SPACING;
      tX[row + k] = (x[b] - x[a]) * r; tY[row + k] = (y[b] - y[a]) * r; tZ[row + k] = (z[b] - z[a]) * r;
    }
  }
  for (let j = 0; j < NFREE; j++) {
    let s = 0;
    for (let k = 0, i = j * N; k < N; k++, i++) s += (x[i] - x[i + N]) * tX[i] + (y[i] - y[i + N]) * tY[i] + (z[i] - z[i + N]) * tZ[i];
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
    for (let i = 0; i < M; i++) { const r = (M - 1 - i) * N, o = i * N; for (let k = 0; k < N; k++) { const d = CID[o + k]; x[r + k] *= d; y[r + k] *= d; z[r + k] *= d; } }
    { const r = N, r1 = 0, o = (M - 2) * N; for (let k = 0; k < N; k++) { const l1 = CL1[o + k]; x[r + k] -= l1 * x[r1 + k]; y[r + k] -= l1 * y[r1 + k]; z[r + k] -= l1 * z[r1 + k]; } }
    for (let i = M - 3; i >= 0; i--) {
      const r = (M - 1 - i) * N, r1 = r - N, r2 = r1 - N, o = i * N;
      for (let k = 0; k < N; k++) {
        const l1 = CL1[o + k], l2 = CL2[o + k];
        x[r + k] -= l1 * x[r1 + k] + l2 * x[r2 + k]; y[r + k] -= l1 * y[r1 + k] + l2 * y[r2 + k]; z[r + k] -= l1 * z[r1 + k] + l2 * z[r2 + k];
      }
    }
  }
  // All free rows at once, inner loop across rows (independent recurrences side by side).
  function solveRows3(x, y, z) {
    for (let j = 0; j < M; j++) { const g = j * N + 1, l1 = RL1[g - 1]; x[g] -= l1 * x[g - 1]; y[g] -= l1 * y[g - 1]; z[g] -= l1 * z[g - 1]; }
    for (let i = 2; i < N; i++) for (let j = 0; j < M; j++) {
      const g = j * N + i, l1 = RL1[g - 1], l2 = RL2[g - 2];
      x[g] -= l1 * x[g - 1] + l2 * x[g - 2]; y[g] -= l1 * y[g - 1] + l2 * y[g - 2]; z[g] -= l1 * z[g - 1] + l2 * z[g - 2];
    }
    for (let g = 0; g < M * N; g++) { const d = RID[g]; x[g] *= d; y[g] *= d; z[g] *= d; }
    for (let j = 0; j < M; j++) { const g = j * N + N - 2, l1 = RL1[g]; x[g] -= l1 * x[g + 1]; y[g] -= l1 * y[g + 1]; z[g] -= l1 * z[g + 1]; }
    for (let i = N - 3; i >= 0; i--) for (let j = 0; j < M; j++) {
      const g = j * N + i, l1 = RL1[g], l2 = RL2[g];
      x[g] -= l1 * x[g + 1] + l2 * x[g + 2]; y[g] -= l1 * y[g + 1] + l2 * y[g + 2]; z[g] -= l1 * z[g + 1] + l2 * z[g + 2];
    }
  }
  function solveRows1(v) {
    for (let j = 0; j < M; j++) { const g = j * N + 1; v[g] -= RL1[g - 1] * v[g - 1]; }
    for (let i = 2; i < N; i++) for (let j = 0; j < M; j++) { const g = j * N + i; v[g] -= RL1[g - 1] * v[g - 1] + RL2[g - 2] * v[g - 2]; }
    for (let g = 0; g < M * N; g++) v[g] *= RID[g];
    for (let j = 0; j < M; j++) { const g = j * N + N - 2; v[g] -= RL1[g] * v[g + 1]; }
    for (let i = N - 3; i >= 0; i--) for (let j = 0; j < M; j++) { const g = j * N + i; v[g] -= RL1[g] * v[g + 1] + RL2[g] * v[g + 2]; }
  }
  function solve(x, y, z) { solveColumns3(x, y, z); solveRows3(x, y, z); }
  // Response of the solve to a unit push at point c (pinned rows stay 0): one column, then every row. The last answer
  // is kept until the factors change, since a held tip asks for the same point frame after frame.
  const gtmp = new Float64Array(NN);
  let lastC = -1, lastScale = -1;
  function green(c, out) {
    if (c === lastC && scale === lastScale) return;
    out.fill(0); out[c] = 1;
    // the single column, strided
    const k = c % N, i0 = M - 1 - ((c - k) / N);
    gtmp.fill(0, 0, M); gtmp[i0] = 1;
    for (let i = 1; i < M; i++) gtmp[i] -= CL1[(i - 1) * N + k] * gtmp[i - 1] + (i >= 2 ? CL2[(i - 2) * N + k] * gtmp[i - 2] : 0);
    for (let i = 0; i < M; i++) gtmp[i] *= CID[i * N + k];
    for (let i = M - 2; i >= 0; i--) gtmp[i] -= CL1[i * N + k] * gtmp[i + 1] + (i + 2 < M ? CL2[i * N + k] * gtmp[i + 2] : 0);
    for (let i = 0; i < M; i++) out[(M - 1 - i) * N + k] = gtmp[i];
    solveRows1(out);
    lastC = c; lastScale = scale;
  }
  return {refactor, solve, green};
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
