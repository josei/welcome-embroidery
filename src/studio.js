// @ts-check
// The Studio view: the design laid on a work table in a photo studio set. The table is a procedural wood surface, the backdrop
// is a curved paper cyc, three soft lights fall off across the set, and a contact shadow sits under the hoop. The design uses
// the thread colours and geometry of the compiled plan. This module is loaded only when the Studio view is opened (see
// simulation.js), so the 3D preview never pays for it.

// Every drawn point is in millimetres, the same space as the plan. The table is level at z = TABLE_Z; the cloth lies on it.
const TABLE_Z = -2;
const CLOTH_Z = 0;
const THREAD_Z = 0.25;
const THREAD_MM = 0.4;
const TABLE_HALF = 700;
const TABLE_BACK = 40;
const CYC_RADIUS = 120;
const CYC_HEIGHT = 600;
const FOV = 35 * Math.PI / 180;
const FALLBACK_THREAD = '#527461';
const CLOTH_COLOUR = '#ebe6da';
const BACKDROP_COLOUR = '#d6d6d3';
const MIN_TILT = 0.12;
const MAX_TILT = 1.45;
const ORBIT_SPEED = 0.008;

// The materials of the design, generated in code (no texture file). Lengths are millimetres; the shader reads these values as
// uniforms, so this object is the one place to tune them. The thread is a three-ply twist with a soft sheen that moves with the
// light and the camera. The fabric is a matte plain weave with no highlight at all, and its weave only shows when the view is
// close enough for a weave to be more than a few pixels wide.
export const STUDIO_MATERIALS = Object.freeze({
  thread: Object.freeze({twistPitch: 0.2, twistStrength: 0.35, sheen: 0.55, shininess: 36}),
  fabric: Object.freeze({weavePitch: 0.42, weaveStrength: 0.1}),
});

const VERT = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec3 aColor;
layout(location=3) in float aMat;
layout(location=4) in vec2 aUV;
layout(location=5) in vec2 aAcross;
uniform mat4 uVP;
out vec3 vPos;
out vec3 vNormal;
out vec3 vColor;
out float vMat;
out vec2 vUV;
out vec2 vAcross;
void main(){
  vPos=aPos; vNormal=aNormal; vColor=aColor; vMat=aMat; vUV=aUV; vAcross=aAcross;
  gl_Position=uVP*vec4(aPos,1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
in vec3 vPos;
in vec3 vNormal;
in vec3 vColor;
in float vMat;
in vec2 vUV;
in vec2 vAcross;
uniform vec4 uHoop;
uniform vec3 uEye;
uniform vec2 uTwist;   // thread: twist pitch (mm), twist strength
uniform vec2 uSheen;   // thread: sheen strength, shininess
uniform vec2 uWeave;   // fabric: weave pitch (mm), weave strength
out vec4 outColor;

const float TAU=6.2831853;

float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),f.x),mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),f.x),f.y);
}
float fbm(vec2 p){
  float s=0.0, a=0.5;
  for(int i=0;i<4;i++){s+=a*noise(p); p*=2.03; a*=0.5;}
  return s;
}
// Light arriving from a point source with a soft falloff: a K-sized set makes the far table darker than the near one.
vec3 fromLight(vec3 P, vec3 N, vec3 lightPos, vec3 colour, float K){
  vec3 L=lightPos-P;
  float d2=dot(L,L);
  return colour*(K*K/(K*K+d2))*max(dot(N,L*inversesqrt(d2)),0.0);
}
// Distance from a point to a box given as (x0, y0, x1, y1); negative inside.
float boxDistance(vec2 p, vec4 r){
  vec2 c=(r.xy+r.zw)*0.5, h=(r.zw-r.xy)*0.5;
  vec2 q=abs(p-c)-h;
  return length(max(q,0.0))+min(max(q.x,q.y),0.0);
}

// The same light as fromLight, as a highlight: strongest where the half-way vector meets the normal.
vec3 highlight(vec3 P, vec3 N, vec3 V, vec3 lightPos, vec3 colour, float K, float shin){
  vec3 L=lightPos-P;
  float d2=dot(L,L);
  vec3 H=normalize(L*inversesqrt(d2)+V);
  return colour*(K*K/(K*K+d2))*pow(max(dot(N,H),0.0),shin);
}

void main(){
  vec3 N=normalize(vNormal);
  vec3 albedo;
  vec3 gloss=vec3(0.0);
  float shade=1.0;
  vec3 P=vPos;
  vec3 V=normalize(uEye-P);
  if(vMat<0.5){
    // Work-table wood: warm and matte, with grain running along x and a slow variation in tone.
    float grain=0.5+0.5*sin(vPos.y*1.1+fbm(vec2(vPos.x*0.01,vPos.y*0.8))*9.0);
    float mottle=fbm(vPos.xy*0.012);
    float rough=fbm(vPos.xy*0.9);
    albedo=mix(vec3(0.36,0.24,0.14),vec3(0.46,0.33,0.21),0.55*grain+0.45*mottle);
    albedo*=0.92+0.12*rough;
    // The hoop and the design cast a soft contact shadow, offset away from the key light.
    float d=boxDistance(vPos.xy-vec2(3.0,5.0),uHoop);
    shade=1.0-0.5*(1.0-smoothstep(0.0,12.0,d));
  } else if(vMat<1.5){
    albedo=pow(vColor,vec3(2.2));
  } else if(vMat<2.5){
    // Fabric: a plain weave. Warp and weft threads take turns on top, so the cloth shades in a fine check. The weave fades out
    // where one pixel covers more than a quarter of a weave pitch, so it is seen only up close and never shimmers when far away.
    albedo=pow(vColor,vec3(2.2));
    vec2 q=vPos.xy*TAU/uWeave.x;
    float seen=1.0-smoothstep(0.1,0.3,fwidth(vPos.x)/uWeave.x);
    float a=sin(q.x), b=sin(q.y);
    float ridge=mix(0.5+0.5*a,0.5+0.5*b,step(0.0,a*b));
    shade=1.0+uWeave.y*seen*(2.0*ridge-1.0);
  } else {
    // Thread: a three-ply twist along each stitch. vUV.y runs along the stitch in millimetres and vUV.x across the ribbon from -1
    // to 1. The plies make a diagonal rope pattern, and the normal leans with each ply so the sheen runs along the twist.
    albedo=pow(vColor,vec3(2.2));
    float phase=fract(vUV.y/uTwist.x+0.25*vUV.x);
    float ply=0.5+0.5*cos(TAU*3.0*phase);
    albedo*=1.0-uTwist.y*(1.0-ply);
    float lean=-sin(TAU*3.0*phase)*uTwist.y*2.0;
    N=normalize(N+vec3(vAcross*lean,0.0));
    gloss+=uSheen.x*highlight(P,N,V,vec3(-320.0,-380.0,420.0),vec3(1.0,0.96,0.90)*4.0,300.0,uSheen.y);
    gloss+=uSheen.x*highlight(P,N,V,vec3(380.0,-260.0,260.0),vec3(0.85,0.9,1.0)*1.3,300.0,uSheen.y);
    gloss+=uSheen.x*highlight(P,N,V,vec3(120.0,420.0,320.0),vec3(1.0)*2.0,280.0,uSheen.y);
    // A thread turns bright at a low angle to the eye, so the sheen moves as the camera orbits.
    gloss+=uSheen.x*0.2*pow(1.0-max(dot(N,V),0.0),3.0);
  }
  vec3 light=vec3(0.0);
  light+=fromLight(P,N,vec3(-320.0,-380.0,420.0),vec3(1.0,0.96,0.90)*4.0,300.0);
  light+=fromLight(P,N,vec3(380.0,-260.0,260.0),vec3(0.85,0.9,1.0)*1.3,300.0);
  light+=fromLight(P,N,vec3(120.0,420.0,320.0),vec3(1.0)*2.0,280.0);
  light+=vec3(0.16);
  vec3 c=albedo*light*shade+gloss;
  c=1.0-exp(-c*1.1);
  outColor=vec4(pow(c,vec3(1.0/2.2)),1.0);
}`;

function hexToRgb(/** @type {string} */ hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  const v = m ? parseInt(m[1], 16) : parseInt(FALLBACK_THREAD.slice(1), 16);
  return [(v >> 16 & 255) / 255, (v >> 8 & 255) / 255, (v & 255) / 255];
}

// Vertex layout: position (3), normal (3), colour (3), material (1), uv (2), across (2). Material 0 is the table, 1 the
// backdrop, 2 the cloth, 3 the thread. A thread's uv is (across the ribbon, along it in mm); its across is the ribbon's unit
// direction across the stitch in the cloth plane.
const STRIDE = 14;
const ZERO2 = [0, 0];
/** @param {number[]} out @param {number[]} p @param {number[]} n @param {number[]} c @param {number} mat @param {number[]} uv @param {number[]} across */
const pushVertex = (out, p, n, c, mat, uv = ZERO2, across = ZERO2) =>
  out.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], mat, uv[0], uv[1], across[0], across[1]);

// A flat quad from four corners in order, two triangles, with one normal and colour. uvs and across are optional.
/** @param {number[]} verts @param {number[]} index @param {number[]} a @param {number[]} b @param {number[]} c @param {number[]} d @param {number[]} n @param {number[]} col @param {number} mat @param {number[][]} [uvs] @param {number[]} [across] */
function pushQuad(verts, index, a, b, c, d, n, col, mat, uvs = [ZERO2, ZERO2, ZERO2, ZERO2], across = ZERO2) {
  const base = verts.length / STRIDE;
  pushVertex(verts, a, n, col, mat, uvs[0], across); pushVertex(verts, b, n, col, mat, uvs[1], across);
  pushVertex(verts, c, n, col, mat, uvs[2], across); pushVertex(verts, d, n, col, mat, uvs[3], across);
  index.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

// The table and the cyc: a level floor that rises through a quarter circle into a wall behind the design.
function studioSet() {
  const verts = /** @type {number[]} */ ([]), index = /** @type {number[]} */ ([]);
  const up = [0, 0, 1], white = hexToRgb(BACKDROP_COLOUR);
  pushQuad(verts, index, [-TABLE_HALF, -TABLE_HALF, TABLE_Z], [TABLE_HALF, -TABLE_HALF, TABLE_Z], [TABLE_HALF, TABLE_BACK, TABLE_Z], [-TABLE_HALF, TABLE_BACK, TABLE_Z], up, [0, 0, 0], 0);
  const steps = 24;
  const profile = /** @type {number[][]} */ ([]);
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI / 2;
    profile.push([TABLE_BACK + CYC_RADIUS * Math.sin(a), TABLE_Z + CYC_RADIUS * (1 - Math.cos(a)), -Math.sin(a), Math.cos(a)]);
  }
  profile.push([profile[steps][0], CYC_HEIGHT, -1, 0]);
  for (let i = 0; i + 1 < profile.length; i++) {
    const [y0, z0, ny0, nz0] = profile[i], [y1, z1, ny1, nz1] = profile[i + 1];
    const n0 = [0, ny0, nz0], n1 = [0, ny1, nz1];
    const base = verts.length / STRIDE;
    pushVertex(verts, [-TABLE_HALF, y0, z0], n0, white, 1); pushVertex(verts, [TABLE_HALF, y0, z0], n0, white, 1);
    pushVertex(verts, [TABLE_HALF, y1, z1], n1, white, 1); pushVertex(verts, [-TABLE_HALF, y1, z1], n1, white, 1);
    index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  return {verts: new Float32Array(verts), index: new Uint32Array(index)};
}

// The hoop's cloth and the thread on it, from the plan's stitches. A thread is a flat ribbon along each stitch.
/** @param {any} plan @param {{w: number, h: number}} hoop */
function designMesh(plan, hoop) {
  const verts = /** @type {number[]} */ ([]), index = /** @type {number[]} */ ([]);
  const cloth = hexToRgb(CLOTH_COLOUR), up = [0, 0, 1];
  const hw = hoop.w / 2, hh = hoop.h / 2;
  pushQuad(verts, index, [-hw, -hh, CLOTH_Z], [hw, -hh, CLOTH_Z], [hw, hh, CLOTH_Z], [-hw, hh, CLOTH_Z], up, cloth, 2);
  let colour = plan.colors?.[0] || FALLBACK_THREAD;
  let last = /** @type {number[] | null} */ (null);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of plan.stitches) {
    if (s.cmd === 'color') { colour = s.thread || colour; last = [s.x, s.y]; continue; }
    if (s.cmd === 'jump') { last = [s.x, s.y]; continue; }
    if (s.cmd === 'trim' || s.cmd === 'end') { last = null; continue; }
    if (s.cmd !== 'stitch') continue;
    if (last && (last[0] !== s.x || last[1] !== s.y)) {
      // The camera looks from -y toward the backdrop at +y, so screen up is +y; flip the design's y to match the 2D view's +y down.
      const [ax, rawAy] = last, ay = -rawAy, bx = s.x, by = -s.y;
      const len = Math.hypot(bx - ax, by - ay) || 1;
      const nx = -(by - ay) / len * THREAD_MM / 2, ny = (bx - ax) / len * THREAD_MM / 2;
      const col = hexToRgb(s.thread || colour);
      // The ribbon's uv runs across it from -1 to 1 and along the stitch in millimetres, for the twist pattern.
      const across = [-(by - ay) / len, (bx - ax) / len];
      pushQuad(verts, index,
        [ax + nx, ay + ny, THREAD_Z], [ax - nx, ay - ny, THREAD_Z], [bx - nx, by - ny, THREAD_Z], [bx + nx, by + ny, THREAD_Z],
        up, col, 3, [[1, 0], [-1, 0], [-1, len], [1, len]], across);
      x0 = Math.min(x0, ax, bx); y0 = Math.min(y0, ay, by); x1 = Math.max(x1, ax, bx); y1 = Math.max(y1, ay, by);
    }
    last = [s.x, s.y];
  }
  return {verts: new Float32Array(verts), index: new Uint32Array(index), hoop, designBox: x0 < Infinity ? {x0, y0, x1, y1} : null};
}

// Column-major 4×4 matrices, as WebGL reads them.
function perspective(/** @type {number} */ fovy, /** @type {number} */ aspect, /** @type {number} */ near, /** @type {number} */ far) {
  const f = 1 / Math.tan(fovy / 2);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]);
}
function lookAt(/** @type {number[]} */ eye, /** @type {number[]} */ at) {
  const sub = (/** @type {number[]} */ a, /** @type {number[]} */ b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (/** @type {number[]} */ a, /** @type {number[]} */ b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (/** @type {number[]} */ a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const dot = (/** @type {number[]} */ a, /** @type {number[]} */ b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const f = norm(sub(at, eye)), s = norm(cross(f, [0, 0, 1])), u = cross(s, f);
  return new Float32Array([s[0], u[0], -f[0], 0, s[1], u[1], -f[1], 0, s[2], u[2], -f[2], 0, -dot(s, eye), -dot(u, eye), dot(f, eye), 1]);
}
function multiply(/** @type {Float32Array} */ a, /** @type {Float32Array} */ b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let sum = 0;
    for (let k = 0; k < 4; k++) sum += a[k * 4 + r] * b[c * 4 + k];
    out[c * 4 + r] = sum;
  }
  return out;
}

/**
 * Creates the Studio view on a canvas. Returns {available: false} when WebGL 2 is missing. The view is drawn on demand, only
 * while it is shown, so a hidden Studio costs nothing per frame.
 * @param {HTMLCanvasElement} canvas
 */
export function createStudioView(canvas) {
  const ctx = canvas.getContext('webgl2', {antialias: true, alpha: false, preserveDrawingBuffer: true});
  if (!ctx) return {available: false};
  const gl = ctx;
  const compile = (/** @type {number} */ type, /** @type {string} */ src) => {
    const sh = /** @type {WebGLShader} */ (gl.createShader(type));
    gl.shaderSource(sh, src); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) || 'shader');
    return sh;
  };
  const prog = /** @type {WebGLProgram} */ (gl.createProgram());
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  const uVP = gl.getUniformLocation(prog, 'uVP');
  const uHoop = gl.getUniformLocation(prog, 'uHoop');
  const uEye = gl.getUniformLocation(prog, 'uEye');
  gl.useProgram(prog);
  gl.uniform2f(gl.getUniformLocation(prog, 'uTwist'), STUDIO_MATERIALS.thread.twistPitch, STUDIO_MATERIALS.thread.twistStrength);
  gl.uniform2f(gl.getUniformLocation(prog, 'uSheen'), STUDIO_MATERIALS.thread.sheen, STUDIO_MATERIALS.thread.shininess);
  gl.uniform2f(gl.getUniformLocation(prog, 'uWeave'), STUDIO_MATERIALS.fabric.weavePitch, STUDIO_MATERIALS.fabric.weaveStrength);
  // The settings are on the canvas too, so a test can read the values the view is drawing with.
  canvas.dataset.materials = JSON.stringify(STUDIO_MATERIALS);

  // Each mesh has its own buffers and vertex array, so the set is uploaded once and the design only when the plan changes.
  const meshGl = (/** @type {{verts: Float32Array, index: Uint32Array}} */ mesh) => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.verts, gl.STATIC_DRAW);
    const stride = STRIDE * 4;
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, stride, 24);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride, 36);
    gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 2, gl.FLOAT, false, stride, 40);
    gl.enableVertexAttribArray(5); gl.vertexAttribPointer(5, 2, gl.FLOAT, false, stride, 48);
    const ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.index, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return {vao, count: mesh.index.length};
  };

  const set = studioSet();
  const setMesh = meshGl(set);
  /** @type {any} */
  let design = null;
  /** @type {{vao: WebGLVertexArrayObject, count: number} | null} */
  let designGl = null;
  /** @type {{x0: number, y0: number, x1: number, y1: number} | null} */
  let designBox = null;
  let hoop = {w: 110, h: 110};
  let yaw = 0, tilt = 0.6, radius = 220;
  let baseRadius = 220;
  let visible = false;
  let raf = 0;
  let lastW = 0, lastH = 0;
  /** @type {{d: number, r: number} | null} */
  let pinch = null;
  const pointers = new Map();
  // Radius and tilt are read by tests (data-radius, data-tilt) so the camera's state is checked without guessing from pixels.
  const target = () => (designBox ? [(designBox.x0 + designBox.x1) / 2, (designBox.y0 + designBox.y1) / 2, 0] : [0, 0, 0]);

  function resetCamera() {
    yaw = 0; tilt = 0.6; radius = baseRadius;
    schedule();
  }

  function draw() {
    raf = 0;
    if (!visible) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr)), h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (w !== lastW || h !== lastH) { canvas.width = w; canvas.height = h; lastW = w; lastH = h; }
    gl.viewport(0, 0, w, h);
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0.84, 0.84, 0.82, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const t = target();
    const eye = [t[0] + radius * Math.sin(yaw) * Math.cos(tilt), t[1] - radius * Math.cos(yaw) * Math.cos(tilt), t[2] + radius * Math.sin(tilt)];
    const vp = multiply(perspective(FOV, w / h, 5, 4000), lookAt(eye, t));
    gl.useProgram(prog);
    gl.uniformMatrix4fv(uVP, false, vp);
    gl.uniform3f(uEye, eye[0], eye[1], eye[2]);
    const hw = hoop.w / 2, hh = hoop.h / 2;
    gl.uniform4f(uHoop, -hw, -hh, hw, hh);
    gl.bindVertexArray(setMesh.vao);
    gl.drawElements(gl.TRIANGLES, setMesh.count, gl.UNSIGNED_INT, 0);
    if (designGl) {
      gl.bindVertexArray(designGl.vao);
      gl.drawElements(gl.TRIANGLES, designGl.count, gl.UNSIGNED_INT, 0);
    }
    gl.bindVertexArray(null);
    canvas.dataset.ready = 'true';
    canvas.dataset.yaw = yaw.toFixed(3);
    canvas.dataset.tilt = tilt.toFixed(3);
    canvas.dataset.radius = radius.toFixed(1);
    canvas.dataset.triangles = String(design ? design.index.length / 3 : 0);
    canvas.dataset.frames = String(Number(canvas.dataset.frames || 0) + 1);
  }

  function schedule() {
    if (!raf && visible) raf = requestAnimationFrame(draw);
  }

  // One finger orbits; two fingers pinch to zoom. A wheel zooms about the design.
  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture?.(e.pointerId);
    pointers.set(e.pointerId, {x: e.clientX, y: e.clientY});
    pinch = pointers.size === 2 ? {d: pointerDistance(), r: radius} : null;
  });
  canvas.addEventListener('pointermove', e => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    if (pointers.size === 1) {
      yaw -= (e.clientX - p.x) * ORBIT_SPEED;
      tilt = Math.min(MAX_TILT, Math.max(MIN_TILT, tilt + (e.clientY - p.y) * ORBIT_SPEED));
    } else if (pinch) {
      radius = clampRadius(pinch.r * pinch.d / pointerDistance());
    }
    p.x = e.clientX; p.y = e.clientY;
    schedule();
  });
  const release = (/** @type {PointerEvent} */ e) => {
    pointers.delete(e.pointerId);
    pinch = pointers.size === 2 ? {d: pointerDistance(), r: radius} : null;
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    radius = clampRadius(radius * Math.exp(e.deltaY * 0.0015));
    schedule();
  }, {passive: false});
  canvas.addEventListener('dblclick', resetCamera);

  function pointerDistance() {
    const [a, b] = [...pointers.values()];
    return a && b ? Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) : 1;
  }
  function clampRadius(/** @type {number} */ r) {
    return Math.min(baseRadius * 1.6, Math.max(baseRadius * 0.25, r));
  }

  return {
    available: true,
    materials: STUDIO_MATERIALS,
    /**
     * Lays the plan's thread on the hoop's cloth. Only the thread changes; the set is uploaded once.
     * @param {any} plan
     * @param {{w: number, h: number}} size
     */
    setPlan(plan, size) {
      hoop = size;
      const mesh = designMesh(plan, size);
      design = mesh;
      designBox = mesh.designBox;
      if (designGl) { gl.deleteVertexArray(designGl.vao); }
      designGl = meshGl(mesh);
      // The camera frames the hoop or the design, whichever is larger, with room to orbit.
      const span = Math.max(size.w, size.h, designBox ? Math.max(designBox.x1 - designBox.x0, designBox.y1 - designBox.y0) : 0);
      baseRadius = span * 2;
      if (!pointers.size) radius = baseRadius;
      schedule();
    },
    /** Shows or hides the set. A hidden set draws nothing. */
    show(/** @type {boolean} */ on) {
      visible = on;
      canvas.hidden = !on;
      if (on) schedule();
    },
    resetCamera,
  };
}
