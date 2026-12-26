// The view of the studio room at the 3D preview's lowest orbit, shared by the Node test and the browser checks. It rebuilds the
// preview's camera (the lens's 34-degree vertical field, yaw 0, the orbit clamped at tilt 1.3 rad, the target at the origin, as in
// preview3d.js) and says, for a point on the screen, whether the work table hides it and, if not, which direction of the room it
// shows. The room is sampled by view direction, so this is all the room's visible part depends on.
import {invert4, STUDIO_TABLE} from '../src/studio.js';

export const LOWEST_TILT = 1.3;
const FOV = 34 * Math.PI / 180;
// The table as the renderer draws it, so the model's hidden directions match the frame.
const TABLE = {z: STUDIO_TABLE.z, half: STUDIO_TABLE.x1, back: STUDIO_TABLE.y1};
const DEG = 180 / Math.PI;

// Column-major 4x4 product, as preview3d.js uses.
function mul(a, b) {
  const o = new Float64Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let s = 0;
    for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
    o[c * 4 + r] = s;
  }
  return o;
}

// The camera at each size, as the preview canvas reports it at the lowest orbit with the design at its default framing: the canvas's
// aspect, the camera's distance D (mm) and the aim point (mm). The canvas is smaller than the viewport (the toolbar and the page take
// room), so the aspect and the distance come from the canvas, not the window. studio-background.spec.js checks these against the live canvas.
export const LOWEST_CAMERAS = {
  '390x844': {aspect: 390 / 639, D: 189.268, aim: [-7.2, 2.3]},
  '844x390': {aspect: 844 / 244, D: 103.374, aim: [-7.2, 2.3]},
  '768x1024': {aspect: 428 / 814, D: 214.873, aim: [-7.2, 2.3]},
  '1440x900': {aspect: 804 / 721, D: 117.136, aim: [-7.2, 2.3]},
};

// The view-projection of the preview camera at distance D (mm) from its aim point, with the aspect of the canvas, as preview3d.js builds it.
export function viewProjection(D, aspect, aim = [0, 0]) {
  const f = 1 / Math.tan(FOV / 2);
  const near = D * 0.08, far = D * 4;
  const ct = Math.cos(LOWEST_TILT), st = Math.sin(LOWEST_TILT);
  const proj = new Float64Array([f / aspect, 0, 0, 0, 0, -f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]);
  const back = new Float64Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -D, 1]);
  const rx = new Float64Array([1, 0, 0, 0, 0, ct, st, 0, 0, -st, ct, 0, 0, 0, 0, 1]);
  const shift = new Float64Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -aim[0], -aim[1], 0, 1]);
  return mul(proj, mul(back, mul(rx, shift)));
}

// The room direction seen through the screen point (ndcX, ndcY), in [-1, 1] with +y up. `hidden` is true when the table is in the way.
// Otherwise lat and lon are the direction's latitude above the table's plane and its longitude, in degrees, as the room is sampled.
export function rayAt(ndcX, ndcY, D, aspect, aim = [0, 0]) {
  const inv = invert4(Float32Array.from(viewProjection(D, aspect, aim)));
  if (!inv) throw new Error('the view-projection inverts');
  const unproject = (p) => {
    const q = [0, 1, 2, 3].map((r) => inv[r] * p[0] + inv[4 + r] * p[1] + inv[8 + r] * p[2] + inv[12 + r] * p[3]);
    return [q[0] / q[3], q[1] / q[3], q[2] / q[3]];
  };
  const a = unproject([ndcX, ndcY, -1, 1]), b = unproject([ndcX, ndcY, 1, 1]);
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len = Math.hypot(...d);
  d[0] /= len; d[1] /= len; d[2] /= len;
  const eye = [aim[0], aim[1] + Math.sin(LOWEST_TILT) * D, Math.cos(LOWEST_TILT) * D];
  let hidden = false;
  if (d[2] < 0) {
    const s = (TABLE.z - eye[2]) / d[2];
    if (s > 0) {
      const hx = eye[0] + s * d[0], hy = eye[1] + s * d[1];
      hidden = Math.abs(hx) <= TABLE.half && hy >= -TABLE.half && hy <= TABLE.back;
    }
  }
  return {hidden, lat: Math.asin(Math.max(-1, Math.min(1, d[2]))) * DEG, lon: Math.atan2(d[1], d[0]) * DEG};
}
