// @ts-check
// The studio backdrop: a work table in a fashion studio, drawn behind the 3D preview's design, in every 3D view. The table is a
// procedural wood surface, the room behind it is a painted equirectangular panorama, sampled by view direction at a coarse mip
// level so it stays soft at every zoom, and a contact shadow sits under the hoop. The 3D preview owns the camera, the cloth and the
// thread; this module only draws the set through the preview's own view-projection matrix. It is imported with the 3D view (see
// simulation.js).

// Every drawn point is in millimetres, the same space as the plan. The table is level at z = TABLE_Z; the cloth lies on it.
const TABLE_Z = -2;
// The table is centred on the origin, where the hoop is centred, and extends the same distance on every side, so the cloth
// has the same margin of table at each edge.
const TABLE_HALF = 700;
/** The work table's bounds in mm: level at z, and centred on the hoop's centre (the origin). */
export const STUDIO_TABLE = Object.freeze({z: TABLE_Z, x0: -TABLE_HALF, x1: TABLE_HALF, y0: -TABLE_HALF, y1: TABLE_HALF});
const FALLBACK_THREAD = '#527461';

// The room is painted on a 2:1 equirectangular canvas (longitude across, latitude down, zenith at the top row). Its mip level is
// fixed, so every zoom sees the same soft room.
const PANO_W = 2048;
const PANO_H = 1024;
const PANO_LOD = 0;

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

// The room: a full-screen pass drawn first, with no depth write. Each pixel's view ray is the line between the near and far points
// its clip position unprojects to, so the room is sampled by direction and sits at infinity behind every object.
const BG_VERT = `#version 300 es
out vec2 vNdc;
void main(){
  // One oversized triangle covers the screen; no vertex buffer is needed.
  vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2))*2.0-1.0;
  vNdc=p;
  gl_Position=vec4(p,1.0,1.0);
}`;

const BG_FRAG = `#version 300 es
precision highp float;
in vec2 vNdc;
uniform mat4 uInvVP;
uniform sampler2D uRoom;
out vec4 outColor;
const float PI=3.14159265;
void main(){
  vec4 n=uInvVP*vec4(vNdc,-1.0,1.0);
  vec4 f=uInvVP*vec4(vNdc,1.0,1.0);
  vec3 d=normalize(f.xyz/f.w-n.xyz/n.w);
  // World up is +z, the work table's normal. Longitude runs around the room; latitude runs from the zenith (top row) to the nadir.
  float lon=atan(d.y,d.x);
  float lat=asin(clamp(d.z,-1.0,1.0));
  vec2 uv=vec2(lon/(2.0*PI)+0.5,0.5-lat/PI);
  // An explicit level keeps the room soft at every zoom and avoids a seam where the longitude wraps.
  outColor=vec4(textureLod(uRoom,uv,${PANO_LOD}.0).rgb,1.0);
}`;

// A small, fixed, seeded generator, so the room is the same picture on every load.
function mulberry32(/** @type {number} */ seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The room's layout in degrees: longitude around the table's normal (the far wall's centre is 0, the 3D view's default look is -90)
// and latitude above the table's plane. At its lowest orbit the 3D view sees only two strips of the room (see the studio room test):
// a horizon strip just above the table's far edge, and a near strip below the cloth. Windows put their sill in the first and a
// softbox face in the second.
export const STUDIO_ROOM = {
  windows: [-90, 0, 90, 180].map((lon) => ({ lon, half: 20, top: 12, bottom: -34, sillTop: -1, sillBottom: -3 })),
  softboxes: [{ lon: -90, half: 15, top: 2, bottom: -1 }],
};

// Paints the fashion studio as an equirectangular picture: a pale room with windows, clothing rails, dress forms, shelves, softboxes,
// pendant lamps and a plant. The shapes are then softened by a down-and-up pass, so the room reads as out of focus.
function paintStudioRoom() {
  const W = PANO_W, H = PANO_H;
  const c = /** @type {HTMLCanvasElement} */ (document.createElement('canvas'));
  c.width = W; c.height = H;
  const x = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
  // Longitude and latitude in degrees to canvas pixels. The table is seen from above, so the room that shows is mostly the wall and
  // the floor below the horizon (latitude 0 down to -60), and the set is laid out there. Shapes are drawn one copy either side, so
  // the ones at the seam wrap.
  const L = (/** @type {number} */ lon) => (lon + 180) / 360 * W;
  const T = (/** @type {number} */ lat) => (90 - lat) / 180 * H;
  const copies = (/** @type {() => void} */ draw) => { for (const dx of [-W, 0, W]) { x.save(); x.translate(dx, 0); draw(); x.restore(); } };
  const box = (/** @type {number} */ x0, /** @type {number} */ y0, /** @type {number} */ x1, /** @type {number} */ y1, /** @type {string} */ fill) =>
    copies(() => { x.fillStyle = fill; x.fillRect(x0, y0, x1 - x0, y1 - y0); });
  const blob = (/** @type {number} */ cx, /** @type {number} */ cy, /** @type {number} */ r, /** @type {string} */ rgb, /** @type {number} */ a) =>
    copies(() => {
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
      x.fillStyle = g; x.fillRect(cx - r, cy - r, 2 * r, 2 * r);
    });
  const oval = (/** @type {number} */ cx, /** @type {number} */ cy, /** @type {number} */ rx, /** @type {number} */ ry, /** @type {string} */ fill) =>
    copies(() => { x.fillStyle = fill; x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); x.fill(); });
  const rand = mulberry32(1366);

  // The room: a pale ceiling, a warm wall, and a darker floor that starts at the skirting.
  const room = x.createLinearGradient(0, 0, 0, H);
  room.addColorStop(0, '#ebe8e2'); room.addColorStop(0.38, '#dcd7ce'); room.addColorStop(0.5, '#d0cabf');
  room.addColorStop(0.58, '#b9b0a3'); room.addColorStop(0.64, '#9d9386'); room.addColorStop(0.85, '#7d7367'); room.addColorStop(1, '#5e564d');
  x.fillStyle = room; x.fillRect(0, 0, W, H);
  // Uneven light across the room, so no band of it is one flat tone.
  for (let i = 0; i < 140; i++) {
    const v = rand() < 0.5 ? '255,255,255' : '60,55,50';
    blob(rand() * W, T(rand() * 140 - 70), 120 + rand() * 300, v, 0.05 + rand() * 0.06);
  }

  // Windows on the far wall. Each has glass, a grid of narrow dark mullions, a transom and a sill. The sill sits in the horizon strip
  // the 3D view sees above the table, so the windows read at the lowest orbit, not only at higher ones.
  for (const w of STUDIO_ROOM.windows) {
    const l0 = w.lon - w.half, l1 = w.lon + w.half;
    box(L(l0), T(w.top), L(l1), T(w.bottom), '#f7f5ef');
    // The sill is a lighter ledge, and the dark mullions are drawn over it, so no row across the sill is one flat tone.
    box(L(l0 - 1), T(w.sillTop), L(l1 + 1), T(w.sillBottom), '#b8b0a2');
    box(L(l0), T(-14), L(l1), T(-16.5), '#7a7267');
    box(L(l0 - 2), T(w.bottom), L(l1 + 2), T(w.bottom - 2), '#7a7267');
    for (let k = -3; k <= 3; k++) box(L(w.lon + k * 5.5 - 0.65), T(w.top), L(w.lon + k * 5.5 + 0.65), T(w.bottom), '#7a7267');
    blob(L(w.lon), T(-10), 260, '255,252,244', 0.35);
  }

  // Softboxes: a lit panel with a dark rim and a stand, in the near strip the 3D view sees below the cloth.
  for (const s of STUDIO_ROOM.softboxes) {
    box(L(s.lon - s.half - 0.6), T(s.top + 0.6), L(s.lon + s.half + 0.6), T(s.bottom - 0.6), '#3c3a37');
    // The panel is a soft light: brightest at its centre and falling off toward its edges and foot, as a diffuser does. There is no
    // grid on the face, because a grid of bars reads as window mullions and the panel would not read as a light.
    copies(() => {
      const px0 = L(s.lon - s.half), pw = L(s.lon + s.half) - px0, py0 = T(s.top), ph = T(s.bottom) - py0;
      const fall = x.createLinearGradient(0, py0, 0, py0 + ph);
      fall.addColorStop(0, '#fffdf8'); fall.addColorStop(1, '#cfc8bb');
      x.fillStyle = fall; x.fillRect(px0, py0, pw, ph);
      x.save();
      x.beginPath(); x.rect(px0, py0, pw, ph); x.clip();
      const glow = x.createRadialGradient(px0 + pw / 2, py0 + ph / 2, 0, px0 + pw / 2, py0 + ph / 2, Math.max(pw, ph) / 2);
      glow.addColorStop(0, 'rgba(255,255,255,0)'); glow.addColorStop(0.7, 'rgba(120,112,100,0)'); glow.addColorStop(1, 'rgba(120,112,100,0.45)');
      x.fillStyle = glow; x.fillRect(px0, py0, pw, ph);
      x.restore();
    });
    box(L(s.lon - 0.8), T(s.bottom), L(s.lon + 0.8), T(s.bottom - 16), '#3c3a37');
  }

  // Clothing rails: a heavy bar with long garments hanging from it, each one a clear block of colour. They hang in the gaps between
  // the windows, so they do not cover the glass.
  const garments = ['#b9a58f', '#7e8a8f', '#d8cfc2', '#6f6258', '#9aa39a', '#c7b2a4', '#4f5660'];
  for (const [from, to] of [[-68, -22], [112, 158]]) {
    box(L(from), T(-6), L(to), T(-9), '#3d3a36');
    for (let lon = from + 2; lon < to - 3; lon += 9) {
      const h = 22 + rand() * 12;
      box(L(lon), T(-9), L(lon + 7), T(-9 - h), garments[Math.floor(rand() * garments.length)]);
    }
  }

  // Shelves on the wall, with boxes and bolts of cloth.
  for (const lat of [-22, -34]) {
    box(L(24), T(lat), L(66), T(lat - 1.6), '#7d7060');
    for (let lon = 26; lon < 64; lon += 10) box(L(lon), T(lat + 7), L(lon + 8), T(lat), garments[Math.floor(rand() * garments.length)]);
  }

  // Dress forms standing on the floor between the windows: a dark stand, a pale body about 40% of the panorama's height, and a head.
  for (const lon of [-135, -45, 45, 135]) {
    box(L(lon - 0.8), T(-40), L(lon + 0.8), T(-60), '#4f4740');
    oval(L(lon), T(-22), 30, 72, '#ece6dc');
    oval(L(lon), T(-2), 14, 14, '#ece6dc');
  }

  // Pendant lamps hanging from the top of the room, between the windows.
  for (const lon of [-45, 45, 135]) {
    box(L(lon - 0.2), T(60), L(lon + 0.2), T(40), '#3c3a37');
    blob(L(lon), T(36), 160, '255,250,236', 0.7);
  }

  // A plant in a pot on the floor, with leaves.
  box(L(-156), T(-30), L(-144), T(-40), '#6b5a4c');
  for (let i = 0; i < 26; i++) {
    const shade = ['95,125,80', '77,107,67', '115,144,101'][Math.floor(rand() * 3)];
    blob(L(-150 + (rand() - 0.5) * 12), T(-18 - rand() * 14), 40 + rand() * 30, shade, 0.85);
  }

  // Soften the whole room: down to half size, then back up. The blur is light enough that windows, rails and forms keep their edges,
  // so the room reads as out of focus rather than as a flat wash.
  const small = /** @type {HTMLCanvasElement} */ (document.createElement('canvas'));
  small.width = W / 2; small.height = H / 2;
  const sx = /** @type {CanvasRenderingContext2D} */ (small.getContext('2d'));
  sx.imageSmoothingQuality = 'high';
  sx.drawImage(c, 0, 0, small.width, small.height);
  x.clearRect(0, 0, W, H);
  x.imageSmoothingQuality = 'high';
  x.drawImage(small, 0, 0, W, H);
  return c;
}

// Inverts a 4x4 matrix given column-major, as the preview's view-projection is. Returns null when it is singular.
export function invert4(/** @type {Float32Array} */ m) {
  const inv = new Float64Array(16);
  inv[0] = m[5]*m[10]*m[15]-m[5]*m[11]*m[14]-m[9]*m[6]*m[15]+m[9]*m[7]*m[14]+m[13]*m[6]*m[11]-m[13]*m[7]*m[10];
  inv[4] = -m[4]*m[10]*m[15]+m[4]*m[11]*m[14]+m[8]*m[6]*m[15]-m[8]*m[7]*m[14]-m[12]*m[6]*m[11]+m[12]*m[7]*m[10];
  inv[8] = m[4]*m[9]*m[15]-m[4]*m[11]*m[13]-m[8]*m[5]*m[15]+m[8]*m[7]*m[13]+m[12]*m[5]*m[11]-m[12]*m[7]*m[9];
  inv[12] = -m[4]*m[9]*m[14]+m[4]*m[10]*m[13]+m[8]*m[5]*m[14]-m[8]*m[6]*m[13]-m[12]*m[5]*m[10]+m[12]*m[6]*m[9];
  inv[1] = -m[1]*m[10]*m[15]+m[1]*m[11]*m[14]+m[9]*m[2]*m[15]-m[9]*m[3]*m[14]-m[13]*m[2]*m[11]+m[13]*m[3]*m[10];
  inv[5] = m[0]*m[10]*m[15]-m[0]*m[11]*m[14]-m[8]*m[2]*m[15]+m[8]*m[3]*m[14]+m[12]*m[2]*m[11]-m[12]*m[3]*m[10];
  inv[9] = -m[0]*m[9]*m[15]+m[0]*m[11]*m[13]+m[8]*m[1]*m[15]-m[8]*m[3]*m[13]-m[12]*m[1]*m[11]+m[12]*m[3]*m[9];
  inv[13] = m[0]*m[9]*m[14]-m[0]*m[10]*m[13]-m[8]*m[1]*m[14]+m[8]*m[2]*m[13]+m[12]*m[1]*m[10]-m[12]*m[2]*m[9];
  inv[2] = m[1]*m[6]*m[15]-m[1]*m[7]*m[14]-m[5]*m[2]*m[15]+m[5]*m[3]*m[14]+m[13]*m[2]*m[7]-m[13]*m[3]*m[6];
  inv[6] = -m[0]*m[6]*m[15]+m[0]*m[7]*m[14]+m[4]*m[2]*m[15]-m[4]*m[3]*m[14]-m[12]*m[2]*m[7]+m[12]*m[3]*m[6];
  inv[10] = m[0]*m[5]*m[15]-m[0]*m[7]*m[13]-m[4]*m[1]*m[15]+m[4]*m[3]*m[13]+m[12]*m[1]*m[7]-m[12]*m[3]*m[5];
  inv[14] = -m[0]*m[5]*m[14]+m[0]*m[6]*m[13]+m[4]*m[1]*m[14]-m[4]*m[2]*m[13]-m[12]*m[1]*m[6]+m[12]*m[2]*m[5];
  inv[3] = -m[1]*m[6]*m[11]+m[1]*m[7]*m[10]+m[5]*m[2]*m[11]-m[5]*m[3]*m[10]-m[9]*m[2]*m[7]+m[9]*m[3]*m[6];
  inv[7] = m[0]*m[6]*m[11]-m[0]*m[7]*m[10]-m[4]*m[2]*m[11]+m[4]*m[3]*m[10]+m[8]*m[2]*m[7]-m[8]*m[3]*m[6];
  inv[11] = -m[0]*m[5]*m[11]+m[0]*m[7]*m[9]+m[4]*m[1]*m[11]-m[4]*m[3]*m[9]-m[8]*m[1]*m[7]+m[8]*m[3]*m[5];
  inv[15] = m[0]*m[5]*m[10]-m[0]*m[6]*m[9]-m[4]*m[1]*m[10]+m[4]*m[2]*m[9]+m[8]*m[1]*m[6]-m[8]*m[2]*m[5];
  const det = m[0]*inv[0] + m[1]*inv[4] + m[2]*inv[8] + m[3]*inv[12];
  if (!det || !Number.isFinite(det)) return null;
  const out = new Float32Array(16);
  for (let i = 0; i < 16; i++) out[i] = inv[i] / det;
  return out;
}

// Vertex layout: position (3), normal (3), colour (3), material (1), uv (2), across (2). Material 0 is the table, 1 is
// unused, 2 the cloth, 3 the thread. A thread's uv is (across the ribbon, along it in mm); its across is the ribbon's unit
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

// The work table: a level top centred on the hoop, with the cloth lying on it. The room is not geometry: it is the
// painted panorama behind the table, so the table's far edge simply meets the room.
function studioSet() {
  const verts = /** @type {number[]} */ ([]), index = /** @type {number[]} */ ([]);
  const up = [0, 0, 1];
  const {x0, x1, y0, y1, z} = STUDIO_TABLE;
  pushQuad(verts, index, [x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], up, [0, 0, 0], 0);
  return {verts: new Float32Array(verts), index: new Uint32Array(index)};
}

/**
 * Creates the studio set's GL objects on the 3D preview's WebGL 2 context. The set is uploaded once. The caller draws it with its
 * own view-projection matrix, eye and hoop size, into the bound framebuffer, before the cloth and the thread.
 * @param {WebGL2RenderingContext} gl
 */
export function createStudioStage(gl) {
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
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'program');
  const uVP = gl.getUniformLocation(prog, 'uVP');
  const uHoop = gl.getUniformLocation(prog, 'uHoop');
  const uEye = gl.getUniformLocation(prog, 'uEye');
  const room = gl.createProgram();
  gl.attachShader(room, compile(gl.VERTEX_SHADER, BG_VERT));
  gl.attachShader(room, compile(gl.FRAGMENT_SHADER, BG_FRAG));
  gl.linkProgram(room);
  if (!gl.getProgramParameter(room, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(room) || 'room program');
  const uInvVP = gl.getUniformLocation(room, 'uInvVP');
  // The room is painted once and uploaded with its mip chain; the shader reads a fixed mip level.
  const roomTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, roomTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, paintStudioRoom());
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.bindTexture(gl.TEXTURE_2D, null);
  const roomVao = gl.createVertexArray();
  gl.useProgram(prog);
  gl.uniform2f(gl.getUniformLocation(prog, 'uTwist'), STUDIO_MATERIALS.thread.twistPitch, STUDIO_MATERIALS.thread.twistStrength);
  gl.uniform2f(gl.getUniformLocation(prog, 'uSheen'), STUDIO_MATERIALS.thread.sheen, STUDIO_MATERIALS.thread.shininess);
  gl.uniform2f(gl.getUniformLocation(prog, 'uWeave'), STUDIO_MATERIALS.fabric.weavePitch, STUDIO_MATERIALS.fabric.weaveStrength);

  const set = studioSet();
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, set.verts, gl.STATIC_DRAW);
  const stride = STRIDE * 4;
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
  gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, stride, 24);
  gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride, 36);
  gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 2, gl.FLOAT, false, stride, 40);
  gl.enableVertexAttribArray(5); gl.vertexAttribPointer(5, 2, gl.FLOAT, false, stride, 48);
  const ibo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, set.index, gl.STATIC_DRAW);
  gl.bindVertexArray(null);

  return {
    /**
     * Draws the set. Depth is tested and written, and blending and the stencil are off, so the set sits behind whatever is drawn
     * after it. The caller restores its own state afterwards.
     * @param {Float32Array} vp view-projection matrix, column-major
     * @param {number[]} eye camera position in mm
     * @param {{w: number, h: number}} hoop
     */
    draw(vp, eye, hoop) {
      gl.disable(gl.BLEND);
      gl.disable(gl.STENCIL_TEST);
      // The room first, at infinity: it passes every depth test and writes none, so the table and everything after it draw over it.
      const inv = invert4(vp);
      if (inv) {
        gl.disable(gl.DEPTH_TEST);
        gl.useProgram(room);
        gl.uniformMatrix4fv(uInvVP, false, inv);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, roomTex);
        gl.bindVertexArray(roomVao);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindVertexArray(null);
        gl.bindTexture(gl.TEXTURE_2D, null);
      }
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(true);
      gl.useProgram(prog);
      gl.uniformMatrix4fv(uVP, false, vp);
      gl.uniform3f(uEye, eye[0], eye[1], eye[2]);
      const hw = hoop.w / 2, hh = hoop.h / 2;
      gl.uniform4f(uHoop, -hw, -hh, hw, hh);
      gl.bindVertexArray(vao);
      gl.drawElements(gl.TRIANGLES, set.index.length, gl.UNSIGNED_INT, 0);
      gl.bindVertexArray(null);
    },
  };
}
