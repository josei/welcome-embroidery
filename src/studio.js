// @ts-check
// The studio backdrop: a work table in a photo studio set, drawn behind the 3D preview's design, in every 3D view. The table is a procedural
// wood surface. Behind it, a studio environment fills the view: a soft sweep of light with three softboxes and a painted room (a clothing
// rail with garments, and dress forms), sampled by view direction
// on an infinitely far sphere, so it reads as a blurred room behind the set and never sits between the camera and the design. A
// contact shadow sits under the hoop. The 3D preview owns the camera, the cloth and the thread; this module only draws the set through
// the preview's own view-projection matrix. It is imported with the 3D view (see simulation.js).

// Every drawn point is in millimetres, the same space as the plan. The table is level at z = TABLE_Z; the cloth lies on it.
const TABLE_Z = -2;
// The table is centred on the origin, where the hoop is centred, and extends the same distance on every side, so the cloth
// has the same margin of table at each edge.
const TABLE_HALF = 700;
/** The work table's bounds in mm: level at z, and centred on the hoop's centre (the origin). */
export const STUDIO_TABLE = Object.freeze({z: TABLE_Z, x0: -TABLE_HALF, x1: TABLE_HALF, y0: -TABLE_HALF, y1: TABLE_HALF});
const FALLBACK_THREAD = '#527461';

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

// The studio environment, drawn as a full-screen pass that reads each pixel's view direction. The far plane is at depth 1 and the pass
// does not write depth, so the table and the design, drawn after it, always sit in front of it. The sweep is a smooth function of
// the direction, so it is blurred at every zoom; the softboxes are wide lobes at the key light's directions, and a faint hash dither
// keeps the gradient from banding into flat rows.
const SKY_VERT = `#version 300 es
layout(location=0) in vec2 aNdc;
out vec2 vNdc;
void main(){
  vNdc=aNdc;
  gl_Position=vec4(aNdc,1.0,1.0);
}`;

const SKY_FRAG = `#version 300 es
precision highp float;
in vec2 vNdc;
uniform mat4 uInvVP;
uniform vec3 uEye;
out vec4 outColor;
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
// A soft mask: 1 inside an edge at x<0, 0 outside, blurred over about three pixels of the view.
float soft(float x,float w){return 1.0-smoothstep(-w,w,x);}
// The room's painted set, in angles (ae.x azimuth, ae.y elevation). Returns the colour and the coverage (a). Everything is blurred by
// about three pixels, so the rails and the forms read as soft shapes at any zoom and never as hard-edged cut-outs.
vec4 roomPaint(vec2 ae){
  vec2 w=max(fwidth(ae)*3.0,vec2(1e-4));
  // Everything painted lies within a band of elevations (the rail, the garments' hems, the forms' stands). Above or below it the
  // room is bare sweep, so the rest of the view skips the painting entirely; the derivatives are taken above, before this branch.
  if(ae.y<-0.1||ae.y>0.07)return vec4(0.0);
  // The rail: a bar across the room at about the height of the table's far edge and the garments' shoulders.
  float rail=soft(abs(ae.y-0.02)-0.005,w.y);
  vec3 col=vec3(0.0);float cov=0.0;
  // Garments hang from the rail in cells of 0.13 radians; each cell has its own colour, width and length.
  float cw=0.11;
  float u=ae.x/cw;float id=floor(u+0.5);float fx=(u-id)*cw;
  float h1=hash(vec2(id,1.7)),h2=hash(vec2(id,4.3)),h3=hash(vec2(id,9.1));
  float top=0.02,len=0.075+0.02*h2;
  // v runs from 0 at the rail to 1 at the hem. A shirt has shoulders at the top and a straight hem; a dress flares from the waist.
  float v=clamp((top-ae.y)/len,0.0,1.0);
  float dress=step(0.5,h1);
  float wShirt=(0.6+0.4*smoothstep(0.0,0.2,v))*(0.022+0.004*h3);
  float wDress=(0.45+0.55*smoothstep(0.0,0.35,v))*(0.02+0.004*h3)*(1.0+0.5*v);
  float wHang=mix(wShirt,wDress,dress);
  float gBody=soft(abs(fx)-wHang,w.x)*soft(top-len-ae.y,w.y)*soft(ae.y-top-0.012,w.y);
  vec3 gCol=mix(vec3(0.20,0.22,0.25),mix(vec3(0.80,0.76,0.70),vec3(0.58,0.44,0.42),step(0.5,h2)),step(0.35,h1));
  gCol*=0.92+0.08*sin(fx*120.0+h3*6.0);
  col=mix(col,gCol,gBody);cov=max(cov,gBody*0.85);
  // Dress forms: a torso on a stand with a head, one in every few cells of a wider pitch. They stand on the floor beyond the table.
  float fu=ae.x/0.42;float fid=floor(fu+0.5);float ffx=(fu-fid)*0.42;
  float fp=step(0.45,hash(vec2(fid,2.9)));
  float t=(ae.y+0.035)/0.05;
  float shoulder=smoothstep(0.78,0.84,t)*(1.0-smoothstep(0.9,0.96,t));
  float torsoHalf=mix(0.010,0.016,smoothstep(0.1,0.5,t))*(1.0-smoothstep(0.7,0.9,t))+0.006*shoulder;
  float torso=soft(abs(ffx)-torsoHalf,w.x)*soft(-t,w.y)*soft(t-0.9,w.y);
  float head=soft(length(vec2(ffx,ae.y-0.024))-0.0065,w.x);
  float stand=soft(abs(ffx)-0.003,w.x)*soft(ae.y+0.035,w.y)*soft(-(ae.y+0.04),w.y);
  float foot=soft(abs(ffx)-0.03,w.x)*soft(abs(ae.y+0.035)-0.004,w.y);
  float form=max(max(torso,head),max(stand,foot))*fp;
  col=mix(col,vec3(0.62,0.58,0.53),form);cov=max(cov,form*0.8);
  // The rail is a dark bar; it reads as metal and sits behind the hanging garments.
  col=mix(col,vec3(0.22,0.22,0.23),rail);cov=max(cov,rail*0.9);
  return vec4(col,cov);
}
void main(){
  vec4 far=uInvVP*vec4(vNdc,1.0,1.0);
  vec3 d=normalize(far.xyz/far.w-uEye);
  float up=d.z;
  // The sweep runs down through the whole view without a plateau, so no band of rows has one luminance.
  vec3 low=vec3(0.36,0.35,0.33), mid=vec3(0.70,0.68,0.65), top=vec3(0.44,0.44,0.43);
  vec3 c=mix(low,mid,smoothstep(-1.0,0.7,up));
  c=mix(c,top,smoothstep(0.2,1.0,up));
  // The room behind the set: a clothing rail with garments hanging from it, and dress forms standing on the floor beyond the table.
  // az is the angle round the vertical axis (0 is straight into the room) and el the elevation; both are in radians.
  vec4 room=roomPaint(vec2(atan(d.x,-d.y),asin(clamp(up,-1.0,1.0))));
  // The painted things take the room's light: their colour is scaled by how bright the sweep is here.
  c=mix(c,room.rgb*(0.55+0.6*c.g),room.a);
  // Softboxes at the key, fill and back lights' directions, in the same set coordinates as the table's light.
  c+=vec3(1.0,0.97,0.92)*0.55*pow(max(dot(d,normalize(vec3(-320.0,-380.0,420.0))),0.0),5.0);
  c+=vec3(0.85,0.9,1.0)*0.30*pow(max(dot(d,normalize(vec3(380.0,-260.0,260.0))),0.0),5.0);
  c+=vec3(1.0)*0.25*pow(max(dot(d,normalize(vec3(120.0,420.0,320.0))),0.0),7.0);
  c+=(hash(gl_FragCoord.xy)-0.5)/255.0;
  outColor=vec4(clamp(c,0.0,1.0),1.0);
}`;

// Inverts a 4x4 matrix stored column-major. Returns null when it is singular.
/** @param {Float32Array} m */
function invertMat4(m) {
  const inv = new Float64Array(16);
  inv[0] = m[5] * m[10] * m[15] - m[5] * m[11] * m[14] - m[9] * m[6] * m[15] + m[9] * m[7] * m[14] + m[13] * m[6] * m[11] - m[13] * m[7] * m[10];
  inv[4] = -m[4] * m[10] * m[15] + m[4] * m[11] * m[14] + m[8] * m[6] * m[15] - m[8] * m[7] * m[14] - m[12] * m[6] * m[11] + m[12] * m[7] * m[10];
  inv[8] = m[4] * m[9] * m[15] - m[4] * m[11] * m[13] - m[8] * m[5] * m[15] + m[8] * m[7] * m[13] + m[12] * m[5] * m[11] - m[12] * m[7] * m[9];
  inv[12] = -m[4] * m[9] * m[14] + m[4] * m[10] * m[13] + m[8] * m[5] * m[14] - m[8] * m[6] * m[13] - m[12] * m[5] * m[10] + m[12] * m[6] * m[9];
  inv[1] = -m[1] * m[10] * m[15] + m[1] * m[11] * m[14] + m[9] * m[2] * m[15] - m[9] * m[3] * m[14] - m[13] * m[2] * m[11] + m[13] * m[3] * m[10];
  inv[5] = m[0] * m[10] * m[15] - m[0] * m[11] * m[14] - m[8] * m[2] * m[15] + m[8] * m[3] * m[14] + m[12] * m[2] * m[11] - m[12] * m[3] * m[10];
  inv[9] = -m[0] * m[9] * m[15] + m[0] * m[11] * m[13] + m[8] * m[1] * m[15] - m[8] * m[3] * m[13] - m[12] * m[1] * m[11] + m[12] * m[3] * m[9];
  inv[13] = m[0] * m[9] * m[14] - m[0] * m[10] * m[13] - m[8] * m[1] * m[14] + m[8] * m[2] * m[13] + m[12] * m[1] * m[10] - m[12] * m[2] * m[9];
  inv[2] = m[1] * m[6] * m[15] - m[1] * m[7] * m[14] - m[5] * m[2] * m[15] + m[5] * m[3] * m[14] + m[13] * m[2] * m[7] - m[13] * m[3] * m[6];
  inv[6] = -m[0] * m[6] * m[15] + m[0] * m[7] * m[14] + m[4] * m[2] * m[15] - m[4] * m[3] * m[14] - m[12] * m[2] * m[7] + m[12] * m[3] * m[6];
  inv[10] = m[0] * m[5] * m[15] - m[0] * m[7] * m[13] - m[4] * m[1] * m[15] + m[4] * m[3] * m[13] + m[12] * m[1] * m[7] - m[12] * m[3] * m[5];
  inv[14] = -m[0] * m[5] * m[14] + m[0] * m[6] * m[13] + m[4] * m[1] * m[14] - m[4] * m[2] * m[13] - m[12] * m[1] * m[6] + m[12] * m[2] * m[5];
  inv[3] = -m[1] * m[6] * m[11] + m[1] * m[7] * m[10] + m[5] * m[2] * m[11] - m[5] * m[3] * m[10] - m[9] * m[2] * m[7] + m[9] * m[3] * m[6];
  inv[7] = m[0] * m[6] * m[11] - m[0] * m[7] * m[10] - m[4] * m[2] * m[11] + m[4] * m[3] * m[10] + m[8] * m[2] * m[7] - m[8] * m[3] * m[6];
  inv[11] = -m[0] * m[5] * m[11] + m[0] * m[7] * m[9] + m[4] * m[1] * m[11] - m[4] * m[3] * m[9] - m[8] * m[1] * m[7] + m[8] * m[3] * m[5];
  inv[15] = m[0] * m[5] * m[10] - m[0] * m[6] * m[9] - m[4] * m[1] * m[10] + m[4] * m[2] * m[9] + m[8] * m[1] * m[6] - m[8] * m[2] * m[5];
  const det = m[0] * inv[0] + m[1] * inv[4] + m[2] * inv[8] + m[3] * inv[12];
  if (!det || !Number.isFinite(det)) return null;
  const out = new Float32Array(16);
  for (let i = 0; i < 16; i++) out[i] = inv[i] / det;
  return out;
}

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

// The work table: a level floor at z = TABLE_Z, the wood's material 0.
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
  gl.useProgram(prog);
  gl.uniform2f(gl.getUniformLocation(prog, 'uTwist'), STUDIO_MATERIALS.thread.twistPitch, STUDIO_MATERIALS.thread.twistStrength);
  gl.uniform2f(gl.getUniformLocation(prog, 'uSheen'), STUDIO_MATERIALS.thread.sheen, STUDIO_MATERIALS.thread.shininess);
  gl.uniform2f(gl.getUniformLocation(prog, 'uWeave'), STUDIO_MATERIALS.fabric.weavePitch, STUDIO_MATERIALS.fabric.weaveStrength);

  const skyProg = /** @type {WebGLProgram} */ (gl.createProgram());
  gl.attachShader(skyProg, compile(gl.VERTEX_SHADER, SKY_VERT));
  gl.attachShader(skyProg, compile(gl.FRAGMENT_SHADER, SKY_FRAG));
  gl.linkProgram(skyProg);
  if (!gl.getProgramParameter(skyProg, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(skyProg) || 'program');
  const sInvVP = gl.getUniformLocation(skyProg, 'uInvVP');
  const sEye = gl.getUniformLocation(skyProg, 'uEye');
  // One triangle that covers the screen: every pixel's view direction comes from the inverse view-projection matrix.
  const skyVao = gl.createVertexArray();
  gl.bindVertexArray(skyVao);
  const skyVbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, skyVbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);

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
     * Draws the set. The environment is drawn first, at the far plane without writing depth; then the table, with depth tested and
     * written. Blending and the stencil are off, so the set sits behind whatever is drawn after it. The caller restores its own
     * state afterwards.
     * @param {Float32Array} vp view-projection matrix, column-major
     * @param {number[]} eye camera position in mm
     * @param {{w: number, h: number}} hoop
     */
    draw(vp, eye, hoop) {
      gl.disable(gl.BLEND);
      gl.disable(gl.STENCIL_TEST);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      const inv = invertMat4(vp);
      if (inv) {
        gl.depthMask(false);
        gl.useProgram(skyProg);
        gl.uniformMatrix4fv(sInvVP, false, inv);
        gl.uniform3f(sEye, eye[0], eye[1], eye[2]);
        gl.bindVertexArray(skyVao);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindVertexArray(null);
      }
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
