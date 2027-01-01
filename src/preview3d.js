// @ts-check
import {THREAD_MM,needleDip} from './threadPieces.js';
import {planThreadPieces,packThreadBuffers,packPieceTexture,packArcTexture,textureRows,hex,PIECE_COLS,SHOULDER_STATIONS} from './threadBuffers.js';
import {maxZoom} from './zoomLimit.js';
import {CLOTH_HEM} from './clothSim.js';
// WebGL2 thread preview: every needle-to-needle segment is an instanced ribbon shaded as a lit, slightly twisted cylinder
// (diffuse + Kajiya-Kay sheen along the thread), stacked by overlap so a thread rises only over the threads it crosses, with
// soft thread shadows on a fabric plane whose texture follows the fabric (woven, knit, towel, denim). Orbit by dragging the fabric (drag right to turn it
// right, drag down to look more from above), zoom with the wheel or a pinch, pan with the right button, Shift-drag, or two fingers, double-click to reset.
// The camera starts at the hoop's centre, three-quarter from above, so the cloth sits centred on the table; a turntable can spin it, and a loupe redraws the scene magnified under the pointer.
const VERT=`#version 300 es
precision highp float;
// Mirrors needleDip in threadPieces.js: 0.2 mm deep at a real stitch end, tapering to 0 over 0.3 mm.
const float NEEDLE_DIP_TAPER=.3;
float needleDip(float d){return .2*max(0.,1.-d/NEEDLE_DIP_TAPER);}
// Mirrors shoulderHeight in threadPieces.js: a satin ribbon's cross-section is a quarter-round at each real end.
float shoulderHeight(float d){float t=min(d/NEEDLE_DIP_TAPER,1.);return sqrt(max(1.-(1.-t)*(1.-t),0.));}
// Mirrors shoulderStationMm in threadBuffers.js: the distance of shoulder station j from a real end, capped at the shoulder's length.
const int SHOULDER_STATIONS=${SHOULDER_STATIONS};
float shoulderStationMm(int j,float side){return min(NEEDLE_DIP_TAPER*(1.-cos(3.14159265*float(j)/float(2*(SHOULDER_STATIONS+1)))),side);}
layout(location=0) in vec2 a_corner;      // x: station. A straight tube uses 0..2*SHOULDER_STATIONS+5: its push past the start, its real start, the start shoulder (its top last), the far shoulder mirrored, its real end, and the push past its end. A straight ribbon uses six of them; a bend uses 0..n-1, its centre line's vertices. y: -1/1 across it
layout(location=11) in vec3 a_ring;        // a satin tube's corner: cos and sin of its angle round the tube, and 1; a ribbon's corner has 0 here
layout(location=12) in float a_piece;      // the index of the piece this corner belongs to
// Each piece's values are read from textures, one texel per value, so no corner repeats them. Pieces fill rows of PIECE_COLS
// texels, in blocks: a block holds one row of texels per value a piece has (four for the piece, two for its ride).
const int PIECE_COLS=${PIECE_COLS};
uniform highp sampler2D u_piece;           // per piece: p0.xy and p1.xy (mm); rgb and rise; caps and rests; width, groove, under, overhang
uniform highp sampler2D u_ride;            // per piece: the 3D point under its start, and under its end (mm)
uniform highp sampler2D u_arc;             // per bend: the vertices of its centre line, each as x, y (mm), its arc length and its tangent's angle
uniform mat4 u_vp;uniform vec2 u_shadow;uniform float u_joint;uniform float u_pass;
out vec2 v_across;out vec3 v_color;out vec2 v_dir;out float v_len;out float v_pos;out vec3 v_world;out vec2 v_cap;out vec2 v_tip;out float v_w;out float v_geo;out float v_groove;out float v_sat;out float v_tube;out vec2 v_ring;out float v_vs;
void main(){
  int piece=int(a_piece+.5);
  ivec2 col=ivec2(piece%PIECE_COLS,(piece/PIECE_COLS)*5);
  vec4 a_seg=texelFetch(u_piece,col,0);
  vec4 a_color=texelFetch(u_piece,col+ivec2(0,1),0);
  vec4 caps=texelFetch(u_piece,col+ivec2(0,2),0);
  vec2 a_cap=caps.xy,a_rest=caps.zw;
  vec4 shape=texelFetch(u_piece,col+ivec2(0,3),0);
  float a_width=shape.x,a_groove=shape.y,a_under=shape.z;
  ivec2 ride=ivec2(piece%PIECE_COLS,(piece/PIECE_COLS)*2);
  vec3 a_ride0=texelFetch(u_ride,ride,0).xyz,a_ride1=texelFetch(u_ride,ride+ivec2(0,1),0).xyz;
  // Row 4 says whether the piece is a bend: its first vertex's texel, how many vertices it has (0 for a straight piece), and its arc length.
  vec4 arcInfo=texelFetch(u_piece,col+ivec2(0,4),0);
  bool curved=arcInfo.y>.5;
  // A satin tube's height share: 1 is round, less is pressed flat by neighbours packed closer than a thread (see satinFlatScale).
  float flatS=arcInfo.w>0.?arcInfo.w:1.;
  vec2 d=a_seg.zw-a_seg.xy;float chord=max(length(d),1e-4);vec2 dir=d/chord;
  float len=curved?arcInfo.z:chord;
  float w=a_width*(u_shadow.x>0.?1.5:1.);
  float tube=a_ring.z;
  // Each station is placed by its real distance g from the needle point (the piece's real end is at g = 0). The vertex push
  // moves the quad's ends e past the real ends (e = w*.42, or a bend's mitre overhang when one is set), so the stations sit at -e, 0, the two bend points, len, and len+e.
  // The taper's bend points are 0.3 mm from the needle point, measured in g; a piece under 0.6 mm uses its midpoint twice.
  float st=a_corner.x;
  int k=int(st+.5);
  float e=shape.w>0.?shape.w:w*.42;
  float s1=min(NEEDLE_DIP_TAPER,len*.5);
  float g=k==0?-e:k<=SHOULDER_STATIONS+2?shoulderStationMm(k-1,s1):k<=2*SHOULDER_STATIONS+4?len-shoulderStationMm(2*SHOULDER_STATIONS+4-k,s1):len+e;
  // A bend's stations are the vertices of its centre line, so the arc is one smooth tube with no joint inside it. Each gives the arc length,
  // the point and the tangent there; stations past the last vertex repeat it.
  vec2 arcPt=vec2(0.);vec2 arcRise=vec2(0.);
  if(curved){
    int tex=int(arcInfo.x)+2*int(min(st,arcInfo.y-1.)+.5);
    vec4 av=texelFetch(u_arc,ivec2(tex%PIECE_COLS,tex/PIECE_COLS),0);
    g=av.z;arcPt=av.xy;dir=vec2(cos(av.w),sin(av.w));
    arcRise=texelFetch(u_arc,ivec2((tex+1)%PIECE_COLS,(tex+1)/PIECE_COLS),0).xy;
  }
  vec2 n=vec2(-dir.y,dir.x);
  // The station's place across the quad, from 0 at its start push to 1 at its end push.
  float fx=(g+e)/(len+2.*e);
  // The segment rides on the moving sheet: its ends are the 3D points under them. Past an end, the quad is pushed along the thread.
  float fr=clamp(g/len,0.,1.);
  vec3 pe=mix(a_ride0,a_ride1,fr);
  // A satin stitch is a round tube a width across. Its radius rounds over to 0 at each real end, so the tube closes there.
  // A ribbon wider than a plain thread is drawn as before: its two edges sink to the cloth.
  float ridge=a_width>.5001?1.:0.;
  float dA=a_cap.x>.5?max(g,0.):1e3,dB=a_cap.y>.5?max(len-g,0.):1e3;
  float sh=shoulderHeight(min(dA,dB));
  float rad=w*.5*(tube>.5?sh:1.);
  // The tube's height is the width times the flatten share, blended to round at each real end so the end still closes round.
  float vs=tube>.5?mix(1.,flatS,sh):1.;
  float radV=rad*vs;
  // A bend's point is its centre line point, moved by the cloth's displacement at this place along the thread.
  vec2 p=curved?arcPt+(pe.xy-mix(a_seg.xy,a_seg.zw,fr))+n*a_corner.y*rad+u_shadow:pe.xy+n*a_corner.y*rad+dir*(g-clamp(g,0.,len))+u_shadow;
  // A stitch's real end sinks below the cloth and tapers back to it (see needleDip in threadPieces.js). The dip is worked out
  // at each station, measured from the needle point, and the GPU interpolates between them. That matches the taper exactly for
  // pieces 0.6 mm or longer, because the bend points are the taper's kinks.
  // The sink falls away with the cap's own shoulder (satinEndSink in threadBuffers.js), so the tip closes at the cloth's level.
  float dip=max(a_cap.x*needleDip(max(g,0.))*shoulderHeight(max(g,0.)),a_cap.y*needleDip(max(len-g,0.))*shoulderHeight(max(len-g,0.)));
  // a_color.a is the rise that stacks this thread on the earlier threads it overlaps (mm), set by stackRises in threadPieces.js.
  // Across the ribbon the rise runs from the near half's rest to the far half's, so each half sits on the thread under it. A bend's
  // arc carries the same two rises at each station.
  float half_=a_corner.y*.5+.5;
  float rise=curved?mix(arcRise.x,arcRise.y,half_):mix(a_rest.x,a_rest.y,half_);
  // A tube sits on its rise with its bottom point, so its top is a diameter above. A ribbon's top is a ridge, shaped by the same shoulder.
  float lift=tube>.5?rise+radV*(1.+a_ring.y):rise+w*.18*(1.-ridge*a_corner.y*a_corner.y)*(ridge>.5?sh:1.);
  float z=(u_shadow.x>0.?0.:lift)+pe.z-dip;
  // Distance in mm from each end of the quad, in units of the shadow's fade length (.84 of its width), so the shadow fades out at both ends.
  float quadLen=len+2.*e;v_tip=vec2(fx*quadLen,(1.-fx)*quadLen)/max(.84*w,1e-4);
  v_across=vec2(a_corner.y,fx);v_color=a_color.rgb;v_dir=dir;v_len=len;v_pos=clamp(g,0.,len);v_cap=a_cap;v_w=w;v_sat=ridge;v_geo=g;v_groove=a_groove*u_joint+v_geo;v_world=vec3(p,z);v_tube=tube;v_ring=a_ring.xy;v_vs=vs;
  // Pass 0 draws every piece, pass 1 the threads that are not under, pass 2 the ones that are (see drawScene).
  bool keep=u_pass<.5||(u_pass<1.5?a_under<.5:a_under>.5);
  gl_Position=keep?u_vp*vec4(p,z,1.):vec4(2.,2.,2.,1.);
}`;
const FRAG=`#version 300 es
precision highp float;
in vec2 v_across;in vec3 v_color;in vec2 v_dir;in float v_len;in float v_pos;in vec3 v_world;in vec2 v_cap;in vec2 v_tip;in float v_w;in float v_geo;in float v_groove;in float v_sat;in float v_tube;in vec2 v_ring;in float v_vs;
const float NEEDLE_DIP_TAPER_F=.3;
uniform float u_shadowPass;uniform float u_towel;uniform vec3 u_eye;uniform vec3 u_light;uniform float u_alpha;uniform float u_twist;uniform float u_flat;uniform vec3 u_keep;uniform float u_keepOn;
out vec4 o;
// Value noise for the thread's filaments: a hash of each cell, smoothed between cells.
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
// How much of a detail with this period (mm) to show, given the pixel footprint fw (mm): none below 2 px a period, all from 5 px.
float lod(float period,float fw){return clamp((period/fw-2.)/3.,0.,1.);}
// A tube's normal at this fragment: straight out from its axis at the fragment's angle round it (vertical share flattened by v_vs),
// tilted toward the nearer real end by the slope of its round cap. The cap's radius is R·sqrt(1-(1-t)²) with t = distance / NEEDLE_DIP_TAPER,
// so its slope along the thread is R·(1-t)/(NEEDLE_DIP_TAPER·sqrt(...)). Right at the end the slope is huge, so the normal is the axis.
vec3 tubeNormal(vec2 nn){
  vec3 c=vec3(nn*v_ring.x,v_ring.y/v_vs);
  float dA=v_cap.x>.5?max(v_geo,0.):1e3,dB=v_cap.y>.5?max(v_len-v_geo,0.):1e3;
  float t=min(min(dA,dB)/NEEDLE_DIP_TAPER_F,1.);
  float q=max(sqrt(max(1.-(1.-t)*(1.-t),0.)),1e-3);
  float slope=(v_w*.5)*(1.-t)/(NEEDLE_DIP_TAPER_F*q);
  return normalize(c-vec3(v_dir*(dA<=dB?1.:-1.)*slope,0.));
}
void main(){
  float s=v_across.x;
  // A stitch's real end is rounded: past the disc of the ribbon's half-width at that end, the quad's corners are cut away.
  float hw=v_w*.5,toEnd=v_len-v_geo;
  // A tube's ends close in its geometry, so only a ribbon's end is cut here.
  // A stitch shorter than the thread's width, with a real end at both sides, is one round bead: a disc of the half-width about its
  // middle. Clipping each end with its own disc would leave a pointed lens there.
  if(v_tube<.5){
    if(v_cap.x>.5&&v_cap.y>.5&&v_len<v_w){if(length(vec2(v_geo-v_len*.5,s*hw))>hw)discard;}
    else{
      if(v_cap.x>.5&&v_geo<hw&&length(vec2(v_geo-hw,s*hw))>hw)discard;
      if(v_cap.y>.5&&toEnd<hw&&length(vec2(toEnd-hw,s*hw))>hw)discard;
    }
  }
  float edge=v_tube>.5?1.:1.-smoothstep(.9,1.,abs(s));
  // Flat mode (a test readout): each thread's own colour, with a hard edge and no shading, at the same heights. A colour filter keeps one colour.
  if(u_flat>.5){if(u_keepOn>.5&&distance(v_color,u_keep)>.002)discard;if(edge<.5)discard;o=vec4(v_color,1.);return;}
  // The shadow's edge is soft, and it fades out at both ends of the thread (v_tip).
  // On a towel the shadow falls off over a wider band and is tinted toward the cloth's warm colour, not grey, so the loops read as pile.
  if(u_shadowPass>.5){
    float falloff=u_towel>.5?1.-smoothstep(-.3,1.,abs(s)):1.-smoothstep(.2,1.,abs(s));
    vec3 tint=u_towel>.5?vec3(.3,.22,.14):vec3(0.);
    o=vec4(tint,.22*falloff*clamp(min(v_tip.x,v_tip.y),0.,1.));return;}
  // The far half of a tube is hidden by its near half, so it is dropped before the costly shading.
  vec2 nn=vec2(-v_dir.y,v_dir.x);
  vec3 tN=v_tube>.5?tubeNormal(nn):vec3(0.,0.,1.);
  if(v_tube>.5&&dot(tN,normalize(u_eye-v_world))<0.)discard;
  float fw=max(fwidth(v_geo),1e-4);
  float h=sqrt(max(1.-s*s,0.));
  vec3 N=v_tube>.5?tN:normalize(vec3(nn*s*.9,h+.15));
  // Near a satin's real end the ribbon's top curves down to the cloth: tilt the normal toward that end by the curve's slope.
  if(v_sat>.5&&v_tube<.5){float dA=v_cap.x>.5?max(v_geo,0.):1e3,dB=v_cap.y>.5?max(v_len-v_geo,0.):1e3;float dd=min(dA,dB);
    if(dd<NEEDLE_DIP_TAPER_F){float t=dd/NEEDLE_DIP_TAPER_F,q=sqrt(max(1.-(1.-t)*(1.-t),1e-3));float slope=min((1.-t)/(NEEDLE_DIP_TAPER_F*q),8.)*v_w*.18;
      N=normalize(N+vec3(v_dir*(dA<=dB?-1.:1.)*slope,0.));}}
  // Two twisted plies, each a rounded strand one 0.45 mm period long. Where the plies meet there is a narrow dark crease,
  // and each strand's highlight breaks there. They fade in with zoom, as the fabric weave does.
  float kg=lod(.45,fw)*u_twist;
  // A tube's plies wind round it: their phase is the angle round the tube, so each strand climbs the tube as a helix.
  float u=v_groove/.45+(v_tube>.5?atan(v_ring.y,v_ring.x)/6.2831853:s*.35),x=2.*fract(u)-1.;
  float crown=sqrt(max(1.-x*x,0.)),slope=clamp(-x/max(crown,.15),-3.,3.);
  vec3 N0=N;
  N=normalize(N0+vec3(v_dir,0.)*slope*.35*kg);
  // Fine streaks run along each strand and fade out when zoomed out.
  float kf=lod(.45/24.,fw);float fil=vnoise(vec2(u*24.,s*1.5+v_groove*.5));
  vec3 L=normalize(u_light),V=normalize(u_eye-v_world),H=normalize(L+V);
  float diff=max(dot(N,L),0.);
  vec3 T=normalize(vec3(v_dir,0.));
  vec3 Tp=normalize(T-N0*slope*.35*kg);float tp=dot(Tp,H);
  float spec=pow(sqrt(max(1.-tp*tp,0.)),60.)*.32+pow(sqrt(max(1.-tp*tp,0.)),10.)*.05;
  float cap=v_pos<v_len*.5?v_cap.x:v_cap.y;
  float ao=mix(1.,mix(.62,1.,smoothstep(0.,.5,min(v_pos,v_len-v_pos))),cap)*mix(.7,1.,h);
  float fiber=.93+.07*sin(v_pos*38.+s*5.);
  // The crease darkens the thread where a strand's edge turns away; the highlight is weaker there too.
  float valley=1.-.6*kg*(1.-smoothstep(0.,.55,crown));
  float strand=(1.-.15*kf*fil)*valley;
  vec3 c=v_color*(.24+.78*diff)*ao*fiber*strand+vec3(1.,.97,.9)*spec*mix(.5,1.,diff)*valley*mix(1.-.6*kg,1.,crown);
  o=vec4(c,edge*u_alpha);
}`;
// The fabric is a mesh of points the cloth simulation moves (see clothSim.js): each vertex carries its height and normal.
const FABRIC_VERT=`#version 300 es
precision highp float;layout(location=0) in vec3 a_pos;layout(location=1) in vec3 a_normal;uniform mat4 u_vp;uniform vec4 u_rect;out vec2 v_mm;out float v_z;out vec3 v_n;
void main(){
  // Points past the visible cloth are moved onto its edge, at the hem's full drop, with the hem's outward, upward normal. The silhouette is
  // then made by triangles, which multisampling smooths; a fragment shader discard cannot be smoothed, so it is only a backstop.
  vec2 q=clamp(a_pos.xy,u_rect.xy,u_rect.xy+u_rect.zw);
  if(any(notEqual(q,a_pos.xy))){vec2 e=normalize(a_pos.xy-q);
    v_mm=q;v_z=-${CLOTH_HEM}.;v_n=normalize(vec3(e,1.));gl_Position=u_vp*vec4(q,v_z,1.);return;}
  v_mm=a_pos.xy;v_z=a_pos.z;v_n=a_normal;gl_Position=u_vp*vec4(a_pos,1.);}`;
const FABRIC_FRAG=`#version 300 es
precision highp float;in vec2 v_mm;in float v_z;in vec3 v_n;uniform vec4 u_rect;uniform sampler2D u_dip;uniform vec4 u_dipRect;uniform vec2 u_dipTexel;uniform vec2 u_dipStep;uniform sampler2D u_pull;uniform sampler2D u_pullDir;uniform vec4 u_pullRect;uniform float u_pullOn;uniform float u_fabric;uniform float u_weave;uniform float u_key;uniform vec3 u_press;uniform float u_stiff;uniform float u_held;
uniform vec3 u_light;uniform vec3 u_eye;out vec4 o;
// Integer hash: stable at any coordinate, unlike fract(sin()) whose argument loses precision far from the origin.
float hash(vec2 p){uvec2 q=uvec2(ivec2(floor(p))+ivec2(40000));uint h=q.x*1597334677u^q.y*3812015801u;h=(h^(h>>16))*2246822519u;h^=h>>13;return float(h)*(1./4294967296.);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
// How much of a detail with this period (mm) to show, given the pixel footprint fw (mm): none below 2 px a period, all from 5 px.
float lod(float period,float fw){return clamp((period/fw-2.)/3.,0.,1.);}
// One yarn's surface: what the fabric functions hand to the shared lighting.
struct Yarn{float h;vec3 n;vec3 t;float tone;};
// Twisted plies on a yarn: slanted grooves that tilt the normal along the yarn, plus fibre streaks that run along it.
void plies(inout Yarn y,float along,float across,float plyP,float fw,float amp){
  float k=lod(plyP,fw)*amp;float g=sin(6.2832*(along/plyP+across*1.1/plyP));
  y.n=normalize(y.n+y.t*g*.22*k);y.tone*=1.-.05*k*(.5-.5*g);
  float f=lod(.03,fw)*amp;y.tone*=1.-.10*f*noise(vec2(across/.012,along/.35));
}
// Crest compression for the fabric's diffuse light. N·L follows the key light up to CREST_K, then bends toward CREST_M, so a weave
// crest turned to the light stops short of clipping, while the flat cloth, which sits under CREST_K, keeps its response. SHEEN_K trims the
// sheen by the same aim. The gap tones lift the weave's dark spots toward the cloth's true tone. The woven gap is .6: at .5 its spots
// read too dark at close zoom, and at .9 the flat cloth at the hoop line is too bright against the rim.
const float WOVEN_GAP=.6,KNIT_GAP=.85,CREST_K=.93,CREST_M=.955,SHEEN_K=.25;
// Plain weave, 0.5 mm pitch: warp along y and weft along x, each over one and under the next. A yarn is a flattened tube 0.42 mm
// wide and 0.14 mm thick whose centre line rises and falls 0.05 mm (crimp), so each float is a pillow that dips at both ends where
// it passes under the crossing yarn, and the gaps where four floats meet are the deepest, darkest points.
Yarn woven(vec2 mm,float fw){
  const float P=.5,RW=.21,TH=.07,A=.05;vec2 g=mm/P;vec2 id=floor(g),a=(fract(g)-.5)*P;float par=mod(id.x+id.y,2.);
  Yarn y=Yarn(-A-TH,vec3(0,0,1),vec3(1,0,0),.55);
  // At the zoom limit a yarn's edge rounds down to the floor (no wall), and the gap shades by its distance to the nearest yarn.
  float soft=lod(.5,fw);
  // warp yarn of this column
  float phw=3.14159*(g.y-.5)+3.14159*id.x;float zw=A*cos(phw),dzw=-A*3.14159/P*sin(phw);
  float cw=a.x/RW;
  if(abs(cw)<1.){float tb=sqrt(max(1.-cw*cw,mix(.04,.01,soft)));float h=zw+TH*tb;
    if(h>y.h){y.h=h;y.t=normalize(vec3(0,1,dzw));y.n=normalize(vec3(TH*cw/tb/RW,-dzw,1.));y.tone=1.;plies(y,mm.y,a.x,.12,fw,.5);}}
  float phf=3.14159*(g.x-.5)+3.14159*id.y;float zf=-A*cos(phf),dzf=A*3.14159/P*sin(phf);
  float cf=a.y/RW;
  if(abs(cf)<1.){float tb=sqrt(max(1.-cf*cf,mix(.04,.01,soft)));float h=zf+TH*tb;
    if(h>y.h){y.h=h;y.t=normalize(vec3(1,0,dzf));y.n=normalize(vec3(-dzf,TH*cf/tb/RW,1.));y.tone=1.;plies(y,mm.x,a.y,.12,fw,.5);}}
  // Where neither yarn covers the point, e is its distance to the nearest yarn edge (0 at the edge, P/2-RW at the centre).
  float e=min(abs(a.x),abs(a.y))-RW;
  if(e>=0.)y.tone=mix(y.tone,mix(1.4,.9,smoothstep(0.,.035,e)),soft);
  y.tone*=mix(WOVEN_GAP,1.,smoothstep(-A-TH,A+TH,y.h));
  return y;
}
// Single jersey face, 0.8 mm wales by 0.6 mm courses: each stitch shows two legs that lean in to a V, each leg a 0.3 mm yarn
// that swells in the middle and dips under the neighbouring course at both ends. The chevron columns are the knit's signature.
void leg(inout Yarn y,vec2 p,vec2 a,vec2 b,float r,float fw){
  vec2 ab=b-a;float t=clamp(dot(p-a,ab)/dot(ab,ab),0.,1.);vec2 q=a+ab*t,d=p-q;float rr=r*(.75+.35*sin(3.14159*t));
  float c=length(d)/rr;if(c>=1.)return;float tb=sqrt(max(1.-c*c,.04));float lift=pow(sin(3.14159*t),.5);
  float h=-.12+.12*lift+r*.8*tb;if(h<=y.h)return;
  vec2 dn=d/max(length(d),1e-5);vec3 T=normalize(vec3(ab,(.12*3.14159*.5)*cos(3.14159*t)*(t<.5?1.:1.)));
  y.h=h;y.t=normalize(vec3(ab,0.));y.n=normalize(vec3(dn*c/tb*.8,1.)-y.t*(.6*cos(3.14159*t)));y.tone=1.;
  plies(y,dot(p,normalize(ab)),dot(d,vec2(-ab.y,ab.x)/length(ab)),.11,fw,.8);
}
Yarn knit(vec2 mm,float fw){
  const float W=.8,C=.6,R=.2;vec2 g=mm/vec2(W,C);vec2 id=floor(g);
  Yarn y=Yarn(-.16,vec3(0,0,1),vec3(0,1,0),.5);
  for(int k=-1;k<=1;k++){vec2 c=(id+vec2(.5,.5+float(k)))*vec2(W,C);vec2 p=mm-c;
    leg(y,p,vec2(-.33*W,.6*C),vec2(-.04*W,-.6*C),R,fw);
    leg(y,p,vec2(.33*W,.6*C),vec2(.04*W,-.6*C),R,fw);}
  y.tone*=mix(KNIT_GAP,1.,smoothstep(-.16,.12,y.h));
  return y;
}
// Denim, 3/1 twill: indigo warp yarns run along y and white weft along x. A warp floats over three weft yarns and under one, and
// the float steps one place along each row, so the diagonal comes from the yarns themselves. Both are round crimped tubes, the same
// geometry as the plain weave; the yarn on top sets the colour of each point.
// Warp-on-top state at diagonal position u: 1 on three steps of four, 0 on the fourth, blended over the second half of each step.
float tw(float u){float k=floor(u),f=fract(u);return mix(step(1.,mod(k,4.)),step(1.,mod(k+1.,4.)),smoothstep(.5,1.,f));}
Yarn denim(vec2 mm,float fw,out vec3 c){
  const float P=.5,RW=.21,TH=.07,A=.05;vec2 g=mm/P;vec2 a=(fract(g)-.5)*P;
  // The warp is on top in three steps of four along the diagonal u = x - y (in cells). tw() gives that state for any u, and blends
  // across each step over half a cell, so the bands of warp and weft cross along continuous diagonals rather than cell edges.
  Yarn y=Yarn(-A-TH,vec3(0,0,1),vec3(1,0,0),.8);c=vec3(.86,.88,.87);
  // Warp: its column is centred at x = (id.x+.5) and its state changes as it runs along y, so the crimp follows the diagonal.
  float wy=tw(floor(g.x)+.5-g.y);
  float zw=mix(-A,A,wy);float cw=a.x/RW;
  if(abs(cw)<1.){float tb=sqrt(max(1.-cw*cw,.04));float h=zw+TH*tb;
    if(h>y.h){y.h=h;y.t=vec3(0,1,0);y.n=normalize(vec3(TH*cw/tb/RW,0.,1.));y.tone=1.;c=vec3(.20,.30,.52);plies(y,mm.y,a.x,.12,fw,.4);}}
  // Weft is on top where the warp is not, so its state is the complement of the warp's along its own row.
  float wx=1.-tw(g.x-floor(g.y)-.5);
  float zf=mix(-A,A,wx);float cf=a.y/RW;
  if(abs(cf)<1.){float tb=sqrt(max(1.-cf*cf,.04));float h=zf+TH*tb;
    if(h>y.h){y.h=h;y.t=vec3(1,0,0);y.n=normalize(vec3(0.,TH*cf/tb/RW,1.));y.tone=1.;c=vec3(.86,.88,.87);plies(y,mm.x,a.y,.12,fw,.4);}}
  return y;
}
// Terry pile: one loop per 1 mm cell, moved up to 0.3 mm off the cell's centre, turned at random and leaning by a random amount,
// so from above each loop is a ring 0.9 mm across and 0.25 to 0.8 mm deep, of a 0.34 mm two-ply yarn. Loops 2.2 to 3.2 mm tall
// overlap their neighbours; the highest one at a point is seen, and the deeper a point sits in the pile the darker it is.
Yarn towel(vec2 mm,float fw){
  const float G=.8,RY=.16,REACH=.38+RY,HALO=.45;vec2 g=mm/G,id=floor(g),o2=step(.5,fract(g))-1.;
  Yarn y=Yarn(.6,vec3(0,0,1),vec3(1,0,0),.45+.3*noise(mm/.25));
  // Loops reach at most 0.9 of a cell from their cell's centre, so only the 2 x 2 cells nearest the point can cover it.
  vec2 bp=vec2(0);vec2 bab=vec2(1);float bd=0.,bcs=1.,bsn=0.;bool hit=false;float halo=0.;
  for(int l=0;l<2;l++)for(int j=0;j<2;j++)for(int i=0;i<2;i++){vec2 cell=id+o2+vec2(i,j);vec2 cid=cell+float(l)*vec2(91.,37.);
    float h1=hash(cid),h2=hash(cid+17.1);vec2 c=(cell+.5+(vec2(h1,h2)-.5)*.45)*G;vec2 p=mm-c;
    if(dot(p,p)>REACH*REACH)continue;
    float h3=hash(cid+31.7),h4=hash(cid+47.3);float th=h3*6.2832,cs=cos(th),sn=sin(th);
    p=vec2(cs*p.x+sn*p.y,-sn*p.x+cs*p.y);vec2 ab=vec2(.38,.1+.26*h4);
    float k0=length(p/ab),k1=length(p/(ab*ab));float d=(k0-1.)*k0/max(k1,1e-5);
    float cc=abs(d)/RY;
    // Just outside a loop's rim, loose fibre tips catch the light: a halo that fades out over HALO rim widths.
    if(cc>=1.){if(cc<1.+HALO)halo=max(halo,(1.-(cc-1.)/HALO)*(.5+.5*noise(vec2(atan(p.y,p.x)*10.,h3*50.))));continue;}
    // Each loop's height is 30 % either side of its nominal height, and its crown leans by a random amount.
    float top=(1.4+1.8*hash(cid+59.9))*(1.+.3*(2.*hash(cid+71.9)-1.));float lean=2.*hash(cid+83.1)-1.;
    float tb=sqrt(max(1.-cc*cc,.04));
    // The crown's side is found without atan: sin(phi) is the point's share of the ellipse's minor axis.
    float sphi=clamp(p.y/ab.y,-1.,1.);// The loop's middle is lifted into a dome, so the pile reads as a soft loop rather than a hollow ring of chain mail.
    float h=top*(.72+.28*sphi+.2*lean*clamp(p.x/ab.x,-1.,1.))+RY*tb+.35*top*max(0.,1.-k0*k0);if(h<=y.h)continue;
    y.h=h;bp=p;bab=ab;bd=d;bcs=cs;bsn=sn;hit=true;
  }
  // The fibre-tip halo ramps its tone in from the floor, so its edge fades into the dark pile instead of a flat grey band.
  if(!hit&&halo>0.){float hs=smoothstep(0.,1.,halo);y.h=.6+.5*halo;y.tone=mix(y.tone,1.,hs);}
  if(hit){
    float cc=abs(bd)/RY,tb=sqrt(max(1.-cc*cc,.04));vec2 gr=normalize(bp/(bab*bab))*sign(bd);
    vec2 gw=vec2(bcs*gr.x-bsn*gr.y,bsn*gr.x+bcs*gr.y);y.t=normalize(vec3(-gw.y,gw.x,0.));y.n=normalize(vec3(gw*cc/tb*.9,1.));y.tone=1.;
    float phi=atan(bp.y*bab.x,bp.x*bab.y),per=3.14159*(bab.x+bab.y);plies(y,phi/6.2832*per,bd,.3,fw,1.);
    float tw=sin(6.2832*(phi/6.2832*per/.3+bd*1.1/.3));y.tone*=1.-.12*lod(.3,fw)*(.5-.5*tw);y.tone*=1.-.12*lod(.06,fw)*noise(vec2(phi*40.,bd/.03));
  }
  y.tone*=mix(.5,1.,smoothstep(.8,3.2,y.h));
  return y;
}
float crest(float d){if(u_fabric>2.5)return d;return d<=CREST_K?d:CREST_K+(CREST_M-CREST_K)*tanh((d-CREST_K)/(CREST_M-CREST_K));}
// Denim keeps its sheen as it was; the trim applies to woven, knit and towel.
float sheenTrim(){return u_fabric>2.5?1.:SHEEN_K;}
// Lowest share of its rest light a press may leave the cloth at: the dent reads as a soft fall of light, never a dark funnel.
const float DENT_FLOOR=.6;
// The remap's target floor sits above DENT_FLOOR. The rest light it is measured against is the shader's own estimate, which can
// differ slightly from the drawn rest frame, so the target keeps a margin and the drawn dent stays at or above DENT_FLOOR.
const float DENT_TARGET=.64;
// The dent's deepest pressed-to-rest ratio, the point the remap starts from: the dent's floor lands just above DENT_TARGET.
const float DENT_X0=.5;
void main(){
  // The mesh covers the hoop plus a margin; only the hoop and its 3 mm rim are drawn, as before.
  if(any(lessThan(v_mm,u_rect.xy))||any(greaterThan(v_mm,u_rect.xy+u_rect.zw)))discard;
  vec2 fw2=fwidth(v_mm);float fw=max(fw2.x,fw2.y);
  // Pressing draws the weave toward the finger: the threads near it are read from a little further out, so they pull in. The pull
  // fades with distance from the press and grows with the dent; embroidered cloth is stiffer and so moves less.
  vec2 wmm=v_mm;
  if(u_press.z>0.){vec2 dd=v_mm-u_press.xy;float f=exp(-dot(dd,dd)/32.);wmm=v_mm+dd*(.5*min(u_press.z/2.,1.)/u_stiff*f);}
  vec3 albedo=vec3(.945,.925,.875);Yarn y;float period=.5,sheen=.18;
  if(u_fabric<.5){y=woven(wmm,fw);period=.5;}
  else if(u_fabric<1.5){y=knit(wmm,fw);period=.4;albedo=vec3(.96,.94,.9);sheen=.12;}
  else if(u_fabric<2.5){y=towel(wmm,fw);period=.45;albedo=vec3(.95,.93,.88);sheen=.05;}
  else{y=denim(wmm,fw,albedo);period=.5;sheen=.1;}
  // Far away the structure fades to its average so it never shimmers; it comes in as each period spans enough pixels.
  float s=lod(period,fw)*u_weave;
  // Denim's indigo and white switch within a pixel once the twill is small on screen, which would alias into moiré arcs, so its colour
  // fades to the average of the two as the structure does.
  if(u_fabric>2.5)albedo=mix(vec3(.53,.59,.7),albedo,s);
  vec3 L=normalize(u_light),V=normalize(u_eye-vec3(v_mm,v_z)),H=normalize(L+V);
  vec3 N=normalize(mix(normalize(v_n),y.n,s));
  // Each sewn stitch end sinks into the cloth: its dip is read per pixel from a texture of the hoop, so the slope tilts the
  // normal toward the end and the cloth darkens there, while the weave stays visible under it at every zoom.
  vec2 dq=(v_mm-u_dipRect.xy)/u_dipRect.zw;float dip=texture(u_dip,dq).r;
  vec2 gd=vec2(texture(u_dip,dq+vec2(u_dipTexel.x,0.)).r-texture(u_dip,dq-vec2(u_dipTexel.x,0.)).r,
    texture(u_dip,dq+vec2(0.,u_dipTexel.y)).r-texture(u_dip,dq-vec2(0.,u_dipTexel.y)).r);
  vec3 dN=normalize(vec3(gd*.2/(2.*u_dipStep),1.));N=normalize(mix(N,dN,smoothstep(0.,.4,dip)));
  float diff=crest(max(dot(N,L),0.));float th=dot(y.t,H);float kk=pow(sqrt(max(1.-th*th,0.)),40.)*sheen*s*sheenTrim();
  float avgTone=u_fabric<.5?.8:u_fabric<1.5?.8:u_fabric<2.5?.74:.75;
  float tone=mix(avgTone,y.tone,s);
  vec3 base=albedo*tone*(.35+.75*diff)+vec3(1.,.97,.92)*kk*tone;
  // holdOff is 0 while a press is held and rises to 1 over the first quarter of the release. The wave shading and the press dent
  // both follow it, so once the release is under way the dent is gone before a wave can pass under it, and a trough cannot
  // bring it back: the dent's depth is read from the cloth's height, which a wave also changes.
  float holdOff=clamp((1.-u_held)*4.,0.,1.);
  // A wave is shaded in the fabric's own colour from how its slopes face the light: the flank turned away is darkest, the
  // tops take a middle shade and the flank facing the light the least. Nothing is lifted toward white. The shade is measured
  // from the cloth's rest look, at the weave detail the cloth has at rest, so a flank that only looks more oblique on screen
  // does not fade toward the darker far-off average. A held press keeps its own shading: this is off while a press is held
  // and back within a quarter of the release. The rolled hem past the hoop is tilted at rest, so it is left out.
  // The cloth's rest light at this pixel, from its flat surface: a press's dent is held to a share of it below.
  vec3 restLook=base;
  {
    vec3 nn=normalize(v_n);float slope=length(nn.xy)/max(nn.z,1e-3);
    vec2 past=abs(v_mm)-(-u_rect.xy-3.);
    float gate=holdOff*(1.-smoothstep(1.5,2.,max(past.x,past.y)));
    float wave=clamp(max(slope/.15,abs(v_z)/.4),0.,1.);
    float facing=clamp(dot(nn.xy,normalize(L.xy))/.15,-1.,1.);
    vec3 hue=mix(vec3(1.),albedo/max(albedo.r,max(albedo.g,albedo.b)),.6);
    float fwr=fw*abs(dot(nn,V))/max(abs(V.z),.05);float sr=lod(period,fwr)*u_weave;
    vec3 alb=albedo;if(u_fabric>2.5&&s>.01)alb=mix(vec3(.53,.59,.7),(albedo-(1.-s)*vec3(.53,.59,.7))/s,sr);
    float tr=mix(avgTone,y.tone,sr);float kr=pow(sqrt(max(1.-th*th,0.)),40.)*sheen*sr*sheenTrim();
    vec3 N0=normalize(mix(vec3(0.,0.,1.),y.n,sr));N0=normalize(mix(N0,dN,smoothstep(0.,.4,dip)));
    vec3 rest=alb*tr*(.35+.75*crest(max(dot(N0,L),0.)))+vec3(1.,.97,.92)*kr*tr;
    float restLum=dot(rest,vec3(.2126,.7152,.0722));
    float shade=wave*min(.08/max(restLum,.05),.2)*(.6-.4*facing);
    restLook=rest;
    base=mix(base,rest*(vec3(1.)-shade*(2.-hue)),gate);
  }
  // The dent is shaded from the cloth's own surface: its bowl sits in shadow, and its rim catches the light.
  float tilt=1.-normalize(v_n).z;vec2 pd=v_mm-u_press.xy;
  // The dent shade belongs to a press's dent only: it is gated by the press's own footprint, so a wave's troughs (several mm
  // deep but broad) stay bright cloth instead of reading as dark blotches.
  // It fades with u_held, which is 1 while a press is held and falls to 0 as the dent relaxes after release, and it is off once
  // holdOff is 1, so a wave that later passes the old press point does not bring the dent's shade back.
  // A broad shade of 40 % carries the dent's soft fall of light; a narrow core of 50 % under the fingertip sets its deepest point.
  // Both stay in the cloth's own colour, never a near-black spot. The broad shade is deep enough that the dent still reads after the
  // rest-relative floor below takes part of it, on dark cloth too.
  float pw=u_held*(1.-holdOff)*min(u_press.z/1.5,1.);float r2=dot(pd,pd);
  base*=(1.-.5*pw*exp(-r2/80.))*(1.-.5*pw*exp(-r2/2.));
  // The pressed light is held to at least DENT_FLOOR of the cloth's rest light, which takes in the dent's slope from its dented
  // surface and its occlusion. Below the floor the target keeps a slight slope, so the dent's deepest point stays darker than its
  // rim instead of a flat plateau; above it the target is the pressed light itself. The weave is not clipped, so it keeps bending
  // into the dent.
  {
    vec3 lw=vec3(.2126,.7152,.0722);float rl=max(dot(restLook,lw),1e-3),bl=dot(base,lw);
    float x=bl/rl;
    // The pressed-to-rest ratio is remapped strictly upward into [DENT_FLOOR, 1]: the dent's deepest ratio (DENT_X0) lands just above
    // the floor, the rest ratio stays at 1, and the order of every pixel is kept, so the dent's floor stays the darkest point.
    float f=x>=1.?x:DENT_TARGET+(1.-DENT_TARGET)*(x<DENT_X0?.02*x/DENT_X0:.02+.98*(x-DENT_X0)/(1.-DENT_X0));
    float T=rl*f;
    base=mix(base,base*T/max(bl,1e-4),clamp(pw,0.,1.));
  }
  base+=vec3(1.,.97,.92)*.22*pow(max(dot(N,H),0.),24.)*smoothstep(.06,.3,tilt);
  // Deep shade in the towel's pile goes warm rather than grey: the darker the pixel is against its flat colour, the more it takes the tint.
  // The flat colour is the surface's own lit average with no pattern in it, as at the weave's mean.
  if(u_fabric>1.5&&u_fabric<2.5){vec3 flatLook=albedo*avgTone*(.35+.75*max(dot(normalize(v_n),L),0.));float shade=clamp((1.-dot(base,vec3(.333))/max(dot(flatLook,vec3(.333)),1e-3))*2.,0.,1.);base*=mix(vec3(1.),vec3(1.06,.9,.74),shade);}
  // At the zoom limit the dip darkens the cloth but never below a floor, so an already-dark weave gap keeps its soft tone.
  base=max(base*mix(1.,.55,smoothstep(0.,.5,dip)),min(base,vec3(.24*lod(.5,fw))));
  // The cloth past the hoop line is the same cloth: it is not darkened toward the edge, so no dark ridge or separate sheet shows at the hoop.
  vec2 uv=(v_mm-u_pullRect.xy)/u_pullRect.zw;
  if(u_pullOn>.5&&all(greaterThanEqual(uv,vec2(0.)))&&all(lessThanEqual(uv,vec2(1.)))){vec4 d=texture(u_pull,uv);vec2 dir=texture(u_pullDir,uv).rg*2.-1.;
    float lines=.5+.5*sin(dot(v_mm,vec2(-dir.y,dir.x))*6.2832/.8);base=mix(base,d.rgb,d.a);base*=mix(1.,.8+.2*lines,d.a);}
  o=u_key>.5?vec4(1.,0.,1.,1.):vec4(base,1.);
}`;
// Fabric textures by index: the shader branches on it, woven (0) keeps the plain weave.
/** @type {Record<string, number>} */
const FABRIC_INDEX={woven:0,knit:1,towel:2,denim:3};
// JS mirror of the shader's integer hash, so the towel's loop heights can be checked in a node test. Same bits as the GLSL uint maths.
/** @param {number} x @param {number} y */
export function towelHash(x,y){
 let h=(Math.imul(x+40000,1597334677)^Math.imul(y+40000,3812015801))>>>0;
 h=Math.imul((h^(h>>>16))>>>0,2246822519)>>>0;
 h=(h^(h>>>13))>>>0;
 return h/4294967296;
}
// Crown height (mm) of the towel loop in cell (x, y): a nominal 1.4 to 3.2 mm, scaled by a per-loop factor from 0.7 to 1.3.
/** @param {number} x @param {number} y */
export function towelLoopTop(x,y){
 return (1.4+1.8*towelHash(x+59,y+59))*(1+.3*(2*towelHash(x+71,y+71)-1));
}
const LOUPE=150,LOUPE_ZOOM=8,LOUPE_PX=300,SPIN_STEP=.008;
const mul=(/** @type {any} */ a,/** @type {any} */ b)=>{const o=new Float32Array(16);
for(let c=0;c<4;c++)for(let r=0;r<4;r++){let s=0;
for(let k=0;k<4;k++)s+=a[k*4+r]*b[c*4+k];
o[c*4+r]=s;
}return o;
};
function compile(/** @type {any} */ gl,/** @type {any} */ type,/** @type {any} */ src){const sh=gl.createShader(type);
gl.shaderSource(sh,src);
gl.compileShader(sh);
if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
return sh;
}
function program(/** @type {any} */ gl,/** @type {any} */ v,/** @type {any} */ f){const p=gl.createProgram();
gl.attachShader(p,compile(gl,gl.VERTEX_SHADER,v));
gl.attachShader(p,compile(gl,gl.FRAGMENT_SHADER,f));
gl.linkProgram(p);
if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
return p;
}

// The thread shadows alone: the same vertex shader as the threads, and a fragment shader that only computes the shadow's alpha.
// It mirrors the thread shader's flat readout and its end cuts, so the shadow pass draws the same pixels as the thread shader's shadow branch.
const SHADOW_FRAG=`#version 300 es
precision highp float;
in vec2 v_across;in vec3 v_color;in float v_len;in float v_geo;in vec2 v_cap;in vec2 v_tip;in float v_w;in float v_tube;
uniform float u_flat;uniform float u_towel;uniform vec3 u_keep;uniform float u_keepOn;
out vec4 o;
void main(){
  float s=v_across.x;
  float hw=v_w*.5,toEnd=v_len-v_geo;
  // A stitch shorter than the thread's width, with a real end at both sides, is one round bead: a disc of the half-width about its
  // middle. Clipping each end with its own disc would leave a pointed lens there.
  if(v_tube<.5){
    if(v_cap.x>.5&&v_cap.y>.5&&v_len<v_w){if(length(vec2(v_geo-v_len*.5,s*hw))>hw)discard;}
    else{
      if(v_cap.x>.5&&v_geo<hw&&length(vec2(v_geo-hw,s*hw))>hw)discard;
      if(v_cap.y>.5&&toEnd<hw&&length(vec2(toEnd-hw,s*hw))>hw)discard;
    }
  }
  if(u_flat>.5){float edge=v_tube>.5?1.:1.-smoothstep(.9,1.,abs(s));if(u_keepOn>.5&&distance(v_color,u_keep)>.002)discard;if(edge<.5)discard;o=vec4(v_color,1.);return;}
  float falloff=u_towel>.5?1.-smoothstep(-.3,1.,abs(s)):1.-smoothstep(.2,1.,abs(s));
  vec3 tint=u_towel>.5?vec3(.3,.22,.14):vec3(0.);
  o=vec4(tint,.22*falloff*clamp(min(v_tip.x,v_tip.y),0.,1.));
}`;
// The warm-up's plan: a jump and two stitches, one of them satin, so every thread pass has geometry. Its hoop, view and size are
// fixed; only the pipelines it builds are kept, and the view is never shown.
const WARM_PLAN={colors:['#527461'],objects:[],stitches:[{cmd:'jump',x:-4,y:0},{cmd:'stitch',x:4,y:0},{cmd:'stitch',x:4,y:6,satin:true}]};
const WARM_HOOP={w:110,h:110};
const WARM_PX=64;
const WARM_VP=new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
// Where a design point (mm) at height z lands under a view matrix m, in CSS pixels from the canvas's top-left. Null when the point is
// behind the eye. Tests use it to aim a close-up at a stitch end, and check the result against the camera they set.
export function screenPointOf(/** @type {ArrayLike<number>} */ m,/** @type {number} */ x,/** @type {number} */ y,/** @type {number} */ z,/** @type {number} */ width,/** @type {number} */ height){
  const cx=m[0]*x+m[4]*y+m[8]*z+m[12],cy=m[1]*x+m[5]*y+m[9]*z+m[13],cw=m[3]*x+m[7]*y+m[11]*z+m[15];
  if(cw<=0)return null;
  return {x:(cx/cw+1)/2*width,y:(1-cy/cw)/2*height};
}

// onReset() runs when a double-click puts the camera back at its start, so the caller can stop the turntable as Reset does.
export function createThreadPreview(/** @type {any} */ canvas, /** @type {() => void} */ onReset, /** @type {(size: {hoopW: number, hoopH: number}) => import('./clothSurface.js').ClothSurface} */ makeCloth){
  /** @type {WebGL2RenderingContext} */
  let gl=/** @type {WebGL2RenderingContext} */(/** @type {unknown} */(null));
  try{gl=/** @type {WebGL2RenderingContext} */(canvas.getContext('webgl2',{antialias:true,alpha:false,preserveDrawingBuffer:true,stencil:true}));
  }catch{}
  if(!gl)return {available:false};
  // The GL objects below are rebuilt by initGl, so they are held untyped here.
  /** @type {any} */ let threadProg=null;
  /** @type {any} */ let shadowProg=null;
  /** @type {any} */ let fabricProg=null;
  /** @type {any} */ let dipTex=null;
  /** @type {any} */ let quadBuf=null;
  /** @type {any} */ let pieceIdxBuf=null;
  /** @type {any} */ let pieceBuf=null;
  /** @type {Float32Array|null} */ let lastCaps=null;
  /** @type {Float32Array|null} */ let lastGrooves=null;
  /** @type {Float32Array|null} */ let lastWidths=null;
  /** @type {Float32Array|null} */ let lastFlats=null;
  /** @type {Float32Array|null} */ let lastUnders=null;
  /** The overhang past each piece's joint, in mm; 0 keeps the default push (see the vertex shader). */
  /** @type {Float32Array|null} */ let lastReaches=null;
  /** @type {any} */ let ringBuf=null;
  /** Per-piece values for the vertex shader: the static ones, and the ride (the cloth point under each end, rewritten as the cloth moves). */
  /** @type {any} */ let pieceTex=null;
  /** @type {any} */ let rideTex=null;
  let pieceTexRows=0,rideTexRows=0,arcTexRows=0;
  /** @type {any} */ let arcTex=null;
  /** The bends' centre line vertices and the per-piece bend values (see uploadPieceData), set with the pieces. */
  /** @type {Float32Array|null} */ let lastArcVerts=null;
  /** @type {Float32Array|null} */ let lastPieceArc=null;
  /** @type {Float32Array} */ let rideTexData=new Float32Array(0);
  /** @type {Uint8Array|null} */ let lastTubes=null;
  /** The index count of the first k pieces, for every k (see trianglesFor). */
  /** @type {Uint32Array} */ let pieceIndexEnd=new Uint32Array(1);
  /** @type {Float32Array|null} */ let lastRests=null;
  /** Cloth height under each segment's two ends, rebuilt whenever the cloth moves. */
  /** @type {Float32Array} */
  let rideVals=new Float32Array(0);
  /** @type {any} */ let fabBuf=null;
  /** @type {any} */ let vao=null;
  /** @type {any} */ let fabVao=null;
  /** @type {any} */ let pullTex=null;
  /** @type {any} */ let pullDirTex=null;


  /** Each real stitch end's (x, y) in mm, with the start of each stitch too. */
  let endXY=new Float32Array(0);
  /** The piece each entry of endXY belongs to, so only the stitches sewn so far dip the cloth. */
  let endPiece=new Int32Array(0);
  /** Whether each entry of endXY ends a satin stitch. A satin end's dip is lighter (see SATIN_DIP_SCALE). */
  let endSatin=new Uint8Array(0);
  /** @type {Array<{x:number,y:number,ux:number,uy:number}>} */ let endSpots=[];/** @type {any} */ let taggedEnds={objects:[],ends:[]};
  /** @type {any} */ let u=null;
  /** @type {any} */ let su=null;
  /** Set by a test: draws the shadows with the thread shader's shadow branch, to compare against the shadow shader. */
  let shadowLegacy=false;
  /** @type {any} */ let ffabric=null;let fweave=null;let fkey=null;/** @type {any} */ let fdip=null;/** @type {any} */ let fdipRect=null;/** @type {any} */ let fdipTexel=null;/** @type {any} */ let fdipStep=null;/** @type {any} */ let fpress=null;/** @type {any} */ let fstiff=null;/** @type {any} */ let fheld=null;
  /** @type {any} */ let fpull=null;
  /** @type {any} */ let fpullRect=null;
  /** @type {any} */ let fpullOn=null;
  /** @type {any} */ let fpullDir=null;
  /** @type {any} */ let talpha=null;
  /** Flat readout mode (see flatPixels): no cloth, no shadows, each thread in its own colour. */
  let flatMode=false,keepColour=null,uFlat=null,uKeep=null,uKeepOn=null;
  /** @type {any} */ let flight=null;
  /** @type {any} */ let feye=null;
  /** The fabric's height field, through the cloth interface. The editor's default hoop until a design sets its own. */
  /** @type {import('./clothSurface.js').ClothSurface} */
  let cloth=makeCloth({hoopW:110,hoopH:110});
  /** @type {any} */ let fabIdx=null;
  /** @type {Float32Array} */
  let clothVerts=new Float32Array(cloth.count*6);
  let clothIdxCount=0;
  // Creates the programs, buffers, vertex arrays, uniform locations and textures. It runs again when the browser restores a lost context.
  function initGl(){
    threadProg=/** @type {WebGLProgram} */(program(gl,VERT,FRAG));
    shadowProg=/** @type {WebGLProgram} */(program(gl,VERT,SHADOW_FRAG));
    fabricProg=/** @type {WebGLProgram} */(program(gl,FABRIC_VERT,FABRIC_FRAG));
    // Twelve vertices make a strip across six stations: the two pushes past a piece's ends, its start, its two bend points and its end, one row each side.
    quadBuf=gl.createBuffer();pieceBuf=gl.createBuffer();ringBuf=gl.createBuffer();fabBuf=gl.createBuffer();
    // The per-piece textures are read by texelFetch, so they need no mipmaps or filtering: nearest sampling with clamped edges.
    pieceTex=gl.createTexture();rideTex=gl.createTexture();arcTex=gl.createTexture();pieceTexRows=0;rideTexRows=0;arcTexRows=0;
    for(const t of [pieceTex,rideTex,arcTex]){gl.bindTexture(gl.TEXTURE_2D,t);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);}
    dipTex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,dipTex);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);fabIdx=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,fabBuf);
    pieceIdxBuf=gl.createBuffer();
    vao=gl.createVertexArray();gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,quadBuf);gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
    // Each corner holds only its station, its ring and its piece's index. Everything else about a piece comes from the textures.
    gl.bindBuffer(gl.ARRAY_BUFFER,pieceBuf);gl.enableVertexAttribArray(12);gl.vertexAttribPointer(12,1,gl.FLOAT,false,0,0);
    gl.bindBuffer(gl.ARRAY_BUFFER,ringBuf);gl.enableVertexAttribArray(11);gl.vertexAttribPointer(11,3,gl.FLOAT,false,0,0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,pieceIdxBuf);
    gl.bindBuffer(gl.ARRAY_BUFFER,fabBuf);
    // Each fabric vertex is x, y, z, then its normal's x, y, z: six floats, 24 bytes.
    fabVao=gl.createVertexArray();gl.bindVertexArray(fabVao);gl.bindBuffer(gl.ARRAY_BUFFER,fabBuf);
      gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0);
      gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,24,12);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,fabIdx);
    gl.bindVertexArray(null);
    const U=(/** @type {any} */ p,/** @type {any} */ n)=>gl.getUniformLocation(p,n);
    u={pass:U(threadProg,'u_pass'),vp:U(threadProg,'u_vp'),twist:U(threadProg,'u_twist'),joint:U(threadProg,'u_joint'),shadow:U(threadProg,'u_shadow'),shadowPass:U(threadProg,'u_shadowPass'),towel:U(threadProg,'u_towel'),
      light:U(threadProg,'u_light'),eye:U(threadProg,'u_eye'),fvp:U(fabricProg,'u_vp'),frect:U(fabricProg,'u_rect')};
    su={vp:U(shadowProg,'u_vp'),pass:U(shadowProg,'u_pass'),shadow:U(shadowProg,'u_shadow'),flat:U(shadowProg,'u_flat'),towel:U(shadowProg,'u_towel'),keep:U(shadowProg,'u_keep'),keepOn:U(shadowProg,'u_keepOn')};
    // Both thread programs share the vertex shader, so both read the piece textures from the units drawScene binds them to.
    for(const p of [threadProg,shadowProg]){gl.useProgram(p);gl.uniform1i(U(p,'u_piece'),3);gl.uniform1i(U(p,'u_ride'),4);gl.uniform1i(U(p,'u_arc'),5);}
    ffabric=U(fabricProg,'u_fabric');fweave=U(fabricProg,'u_weave');fkey=U(fabricProg,'u_key');fdip=U(fabricProg,'u_dip');fdipRect=U(fabricProg,'u_dipRect');fdipTexel=U(fabricProg,'u_dipTexel');fdipStep=U(fabricProg,'u_dipStep');fpress=U(fabricProg,'u_press');fstiff=U(fabricProg,'u_stiff');fheld=U(fabricProg,'u_held');fpull=U(fabricProg,'u_pull');fpullRect=U(fabricProg,'u_pullRect');fpullOn=U(fabricProg,'u_pullOn');fpullDir=U(fabricProg,'u_pullDir');
    talpha=U(threadProg,'u_alpha');uFlat=U(threadProg,'u_flat');uKeep=U(threadProg,'u_keep');uKeepOn=U(threadProg,'u_keepOn');flight=U(fabricProg,'u_light');feye=U(fabricProg,'u_eye');
    pullTex=gl.createTexture();pullDirTex=gl.createTexture();
    uploadCloth();
  }
  // Sends the fabric mesh: every point's position and normal, and (when the grid is new) its triangles.
  function uploadCloth(){
    clothVerts=new Float32Array(cloth.count*6);cloth.vertices(clothVerts);
    // The fabric's vertex array holds its element buffer, so it is bound first: no other array's binding changes.
    gl.bindVertexArray(fabVao);gl.bindBuffer(gl.ARRAY_BUFFER,fabBuf);gl.bufferData(gl.ARRAY_BUFFER,clothVerts,gl.DYNAMIC_DRAW);
    const idx=cloth.indices();clothIdxCount=idx.length;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,fabIdx);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,idx,gl.STATIC_DRAW);
  }
  // Sends which piece ends are a stitch's real ends, so the shader darkens only those.
  // The number of pieces in the scene: each piece is eight values in the sent segments.
  function pieceCount(){return lastSegs?lastSegs.length/8:0;}
  // Writes every piece's static values into the piece texture: five texels a piece, the block of rows the shader reads.
  function uploadPieceData(){
    if(!lastSegs||!lastCaps||!lastRests||!lastWidths||!lastGrooves||!lastUnders||!lastReaches||!lastPieceArc)return;
    const {data,rows}=packPieceTexture(lastSegs,lastCaps,lastRests,lastWidths,lastGrooves,lastUnders,lastReaches,lastPieceArc,lastFlats);
    gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,pieceTex);
    if(pieceTexRows===rows)gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,PIECE_COLS,rows,gl.RGBA,gl.FLOAT,data);
    else{gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,PIECE_COLS,rows,0,gl.RGBA,gl.FLOAT,data);pieceTexRows=rows;}
    gl.activeTexture(gl.TEXTURE0);
  }
  // Writes the bends' centre line vertices into the arc texture, one texel each, in the order the pieces name them.
  function uploadArcData(){
    const {data,rows}=packArcTexture(lastArcVerts||[]);
    gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,arcTex);
    if(arcTexRows===rows)gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,PIECE_COLS,rows,gl.RGBA,gl.FLOAT,data);
    else{gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,PIECE_COLS,rows,0,gl.RGBA,gl.FLOAT,data);arcTexRows=rows;}
    gl.activeTexture(gl.TEXTURE0);
  }
  // Sends every piece's corners and triangles, and its values for the vertex shader. A satin stitch is a tube; any other piece is a ribbon.
  function uploadPieces(){
    if(!lastSegs||!lastTubes||!lastCaps||!lastPieceArc)return;
    const {corners,ring,owner,indices,end}=packThreadBuffers(lastTubes,lastCaps,lastPieceArc);pieceIndexEnd=end;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,quadBuf);gl.bufferData(gl.ARRAY_BUFFER,corners,gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER,ringBuf);gl.bufferData(gl.ARRAY_BUFFER,ring,gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER,pieceBuf);gl.bufferData(gl.ARRAY_BUFFER,owner,gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,pieceIdxBuf);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
    uploadPieceData();uploadArcData();uploadRide();
  }
  // Reads the cloth height under every stitch's ends and sends it, so the stitches lie on the moving fabric.
  // Each piece's ride is its start point then its end point, three values each, in the ride texture's two texels.
  function uploadRide(){
    if(!lastSegs)return;
    rideVals=cloth.threadPoints(lastSegs,1,rideVals);
    let rise=0;
    for(let k=2;k<rideVals.length;k+=3)if(rideVals[k]>rise)rise=rideVals[k];
    threadTopMm=riseTopMm+Math.max(.18*widestRibbonMm,tubeWidestMm)+rise;
    const n=pieceCount(),rows=textureRows(n,2);
    if(rideTexData.length!==PIECE_COLS*rows*4)rideTexData=new Float32Array(PIECE_COLS*rows*4);
    for(let p=0;p<n;p++){
      const block=Math.floor(p/PIECE_COLS)*2,col=p%PIECE_COLS;
      for(let e=0;e<2;e++){const o=((block+e)*PIECE_COLS+col)*4,r=p*6+e*3;rideTexData[o]=rideVals[r];rideTexData[o+1]=rideVals[r+1];rideTexData[o+2]=rideVals[r+2];}
    }
    gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,rideTex);
    if(rideTexRows===rows)gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,PIECE_COLS,rows,gl.RGBA,gl.FLOAT,rideTexData);
    else{gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,PIECE_COLS,rows,0,gl.RGBA,gl.FLOAT,rideTexData);rideTexRows=rows;}
    gl.activeTexture(gl.TEXTURE0);
  }
  // Moves the cloth on by the time since the last frame, and sends its mesh again while it moves.
  let lastSimTime=0;
  // How far the dent's shade is held: 1 while a press or tap is held, falling to 0 over the cloth's release time after it.
  let pressHold=0;
  // The cloth's release time, in cloth seconds: the same 1.5 s a release allows for the dent to spring back.
  const RELEASE_S=1.5;
  // Seconds the cloth has been simulated, as the cloth's own clock (a frame counts at most 1/30 s): what a test reads when the frame rate is low.
  let simClock=0;
  function stepCloth(){
    const now=performance.now(),dt=lastSimTime?Math.min(1/30,(now-lastSimTime)/1000):0;lastSimTime=now;
    // At rest the dent is zero, so the shade is cleared then: a later wave never finds a stale hold.
    if(!cloth.active){pressHold=0;return;}
    pressHold=(drag&&drag.pressing)||tapLeft>0?1:Math.max(0,pressHold-dt/RELEASE_S);
    simClock+=dt;
    if(tapLeft>0&&!(drag&&drag.pressing)){tapLeft-=dt;if(tapLeft<=0){tapLeft=0;cloth.release();}}
    if(drag&&drag.pressing){const p=designUnder(drag.x,drag.y);if(p){clothPoint=p;cloth.press(p[0],p[1]);}}
    cloth.step(dt);
    cloth.vertices(clothVerts);gl.bindBuffer(gl.ARRAY_BUFFER,fabBuf);gl.bufferSubData(gl.ARRAY_BUFFER,0,clothVerts);uploadRide();
  }
  try{initGl();}catch(error){console.warn('Thread preview disabled:',/** @type {any} */(error).message);
  return {available:false};
  }
  let count=0,shown=-1,hoop={w:110,h:110},extent=120,yaw=0,tilt=.95,zoom=1,visible=false,raf=0;
  // Set once the view has been shown: the warm-up is only for a view that has never been drawn. planArgs is the last real plan.
  let everShown=false;
  /** @type {{plan: any, hoopSize: any}|null} */ let planArgs=null;
  // The share of the view's tighter axis the design's bounds fill at rest: a 14 % margin to each edge.
  const FRAME_FILL=.72;
  let viewAspect=1;
  /** @type {number[]} */
  let segEnd=[];
  let widestRibbonMm=THREAD_MM,spin=false,design={cx:0,cy:0,size:110,x0:-55,x1:55,y0:-55,y1:55},fabricKey='woven',loupeOn=false;
  /** @type {{x: number, y: number}|null} */
  let hover=null;
  /** @type {HTMLCanvasElement|null} */
  let loupeCanvas=null;
  // The camera's target is the hoop's centre moved by a pan, in mm. Gestures find the design point under a finger from the
  // camera itself, so the point stays under the finger at any zoom, orbit or tilt.
  let panX=0,panY=0;
  // Zoom stops where the view is three thread diameters tall, so a single stitch fills it. The limit follows the thread's width.
  // The camera's resting tilt: the hooped piece is seen from above.
  const REST_TILT=.95;
  // The camera starts at the hoop's centre; the pinch and wheel zoom in from there.
  const reset=()=>{yaw=0;tilt=REST_TILT;zoom=1;panX=0;panY=0;};
  // The camera never drops below the highest thread in the design plus CAMERA_CLEARANCE_MM, so every thread is seen from above.
  // threadTopMm is the highest thread's top: the highest stacked top (riseTopMm), plus 0.18 of the widest ribbon for its ridge, plus the cloth
  // under it, and the cloth may rise under it. It is refreshed whenever the design or the cloth moves.
  const CAMERA_CLEARANCE_MM=.1;
  let riseTopMm=0;
  let threadTopMm=.18*THREAD_MM;
  // The widest satin tube, whose top stands a whole width above its rise rather than a ridge's fifth.
  let tubeWidestMm=0;
  let camDist=200,camLens=1;
  let pullOn=false,pullRect=[0,0,1,1];
  // The camera orbits the hoop's centre (yaw around Z, tilt around X) from a distance set by the lens. The distance is solved
  // so the design's projected bounds fill FRAME_FILL of the view on whichever axis is tighter: the height in landscape, the
  // width in portrait. Tilt foreshortens the design, so the solve measures the projected box rather than the design's size.
  // The lens is 34°.
  function matrix(/** @type {any} */ aspect){
    const f=lensF();
    // The view's half-height in millimetres at this zoom: a larger zoom shows less of the design.
    const half=framedRadius(aspect)/zoom;
    // Zoom dollies the camera closer until MACRO_ZOOM, then the camera stops at MACRO_DISTANCE_MM and the lens narrows instead. The
    // change is blended over MACRO_ZOOM..MACRO_BLEND_END, so the view does not jump where the lens changes.
    const dn=f*half;
    const t=smoothstep(MACRO_ZOOM,MACRO_BLEND_END,zoom);
    // Never closer than the threads' clearance, which the camera keeps above the highest thread.
    const D=Math.max(dn+(MACRO_DISTANCE_MM-dn)*t,(threadTopMm+CAMERA_CLEARANCE_MM)/Math.cos(tilt));
    // The lens's scale is the distance over the half-height, so the view covers the same millimetres at any zoom.
    const fl=D/half;
    // The camera's distance is this zoom's distance: the readouts and the lighting read it, so it is set only here.
    camDist=D;camLens=fl;
    return cameraFor(fl,aspect,half);
  }
  // Above MACRO_ZOOM the camera stays about MACRO_DISTANCE_MM back and zooms by narrowing its lens (see matrix).
  const MACRO_ZOOM=9,MACRO_BLEND_END=27,MACRO_DISTANCE_MM=10;
  const smoothstep=(/** @type {number} */ a,/** @type {number} */ b,/** @type {number} */ x)=>{const k=Math.min(1,Math.max(0,(x-a)/(b-a)));return k*k*(3-2*k);};
  // The smallest distance (in the lens's units) that keeps the eye CAMERA_CLEARANCE_MM above the highest thread at this tilt.
  function clearanceRadius(/** @type {number} */ f){return (threadTopMm+CAMERA_CLEARANCE_MM)/(f*Math.cos(tilt));}
  // The 1 / tan(half the lens angle) scale for the 34° lens.
  function lensF(){const FOV=34*Math.PI/180;return 1/Math.tan(FOV/2);}
  // The distance at zoom 1 that frames the design's projected bounds for this aspect.
  // The design is solved around its own centre, as it always was, and then the radius grows if the design, seen from the aim the
  // camera draws from, still reaches past FRAME_FILL on the height. That is the landscape case: the design's centre is off the
  // hoop's centre, so its lower edge can overrun the canvas while the solve above says it fits.
  function framedRadius(/** @type {any} */ aspect,/** @type {boolean} */ designOnly=false){
    const f=lensF();
    // Returns null when the design has no extent seen from this aim (a flat stitch on the aim's line): there is nothing to fill.
    const solve=(/** @type {number[]} */ aim,/** @type {(s: {w: number, h: number}) => number} */ worstOf)=>{
      let r=design.size*.5/FRAME_FILL;
      let vp=cameraFor(f,aspect,r,aim);
      for(let i=0;i<8;i++){
        const worst=worstOf(designSpan(vp));
        if(!(worst>1e-6))return null;
        if(Math.abs(worst-FRAME_FILL)<1e-4)break;
        r*=worst/FRAME_FILL;vp=cameraFor(f,aspect,r,aim);
      }
      return r;
    };
    const r=solve(centreAim(),s=>Math.max(s.w,s.h))??design.size*.5/FRAME_FILL;
    if(designOnly)return r;
    const landscape=solve(drawnAim(),s=>s.farH);
    return landscape===null?r:Math.max(r,landscape);
  }
  // The zoom limit is the three-diameter view across the design's widest ribbon, or the zoom where the eye reaches the threads' clearance, whichever is smaller.
  function zoomCap(/** @type {number} */ aspect){
    const r=framedRadius(aspect,true),f=lensF();
    return Math.min(maxZoom(r,widestRibbonMm),r/clearanceRadius(f));
  }
  // The view-projection matrix for a camera at distance f*r from the aim point.
  // The aim defaults to the current target (the pan included); framing passes the hoop's centre so it does not move with the pan.
  function cameraFor(/** @type {number} */ f,/** @type {number} */ aspect,/** @type {number} */ r,/** @type {number[]} */ aim=target()){
    const cy=Math.cos(yaw),sy=Math.sin(yaw),ct=Math.cos(tilt),st=Math.sin(tilt);
    const [tx,ty,tz]=aim;
    const D=f*r,near=D*.08,far=D*4;
    const rz=new Float32Array([cy,sy,0,0,-sy,cy,0,0,0,0,1,0,0,0,0,1]),rx=new Float32Array([1,0,0,0,0,ct,st,0,0,-st,ct,0,0,0,0,1]),back=
      new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,-D,1]);
    const proj=new Float32Array([f/aspect,0,0,0,0,-f,0,0,0,0,(far+near)/(near-far),-1,0,0,2*far*near/(near-far),0]),shift=
      new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,-tx,-ty,-tz,1]);
    return mul(proj,mul(back,mul(rx,mul(rz,shift))));
  }
  // The camera aims at the hoop's centre (the origin, where the cloth and the table are centred) plus the pan.
  function target(){return [panX,panY,0];}
  // The aim that framing solves the distance around: the design's centre with no pan, so the framing and zoom limit are the
  // same as before the camera moved to the hoop's centre. The camera itself still orbits target().
  function centreAim(){return [design.cx,design.cy,0];}
  // The aim the camera draws from by default: the hoop's centre with no pan.
  function drawnAim(){return [0,0,0];}
  // The design point (mm, on the fabric plane) drawn under a client-space spot, or null when the spot's ray misses the plane.
  // The camera maps the plane to clip space with a 3x3 homography: each clip coordinate is linear in the design x and y, so
  // the spot's NDC gives two linear equations, solved here for x and y.
  // At height z (mm) the same holds: the plane is z above the fabric, so the z terms move into the constants.
  function designUnder(/** @type {number} */ clientX,/** @type {number} */ clientY,/** @type {number} */ z=0){
    const r=canvas.getBoundingClientRect(),vp=matrix(r.width/Math.max(1,r.height));
    const u=2*(clientX-r.left)/Math.max(1,r.width)-1,v=1-2*(clientY-r.top)/Math.max(1,r.height);
    const a0=vp[0]-u*vp[3],b0=vp[4]-u*vp[7],c0=vp[12]+z*vp[8]-u*(vp[15]+z*vp[11]);
    const a1=vp[1]-v*vp[3],b1=vp[5]-v*vp[7],c1=vp[13]+z*vp[9]-v*(vp[15]+z*vp[11]);
    const det=a0*b1-b0*a1;
    if(Math.abs(det)<1e-12)return null;
    const x=(b0*c1-c0*b1)/det,y=(a1*c0-a0*c1)/det;
    // A point behind the camera (w <= 0) is the mirror image of the ray's hit, not the point under the spot.
    if(!(vp[3]*x+vp[7]*y+vp[11]*z+vp[15]>0))return null;
    return [x,y];
  }
  // The height (mm) of the drawn thread under a client-space spot: each thread's top is projected with the current camera, and the
  // thread whose drawn line is nearest the spot is the one under it. Its top is the cloth under it, plus the piece's rise and its
  // top above the rise (a satin tube's diameter, a plain thread's ridge). Null when no thread is drawn. A zoom anchors there, so the
  // thread stays under the pointer. Searching on screen, not on the fabric plane, finds the thread that is drawn under the spot.
  function threadHeightUnder(/** @type {number} */ clientX,/** @type {number} */ clientY){
    if(!lastSegs||!lastRests||!lastWidths||!lastTubes)return null;
    const r=canvas.getBoundingClientRect(),vp=matrix(r.width/Math.max(1,r.height));
    // Projects a design point at height z to client pixels, or null when it is behind the camera.
    const toClient=(/** @type {number} */ x,/** @type {number} */ y,/** @type {number} */ z)=>{
      const w=vp[3]*x+vp[7]*y+vp[11]*z+vp[15];if(!(w>0))return null;
      return [r.left+(1+(vp[0]*x+vp[4]*y+vp[8]*z+vp[12])/w)/2*r.width,r.top+(1-(vp[1]*x+vp[5]*y+vp[9]*z+vp[13])/w)/2*r.height];
    };
    let bestZ=null,bestD=Infinity;
    for(let p=0;p<lastSegs.length/8;p++){
      const o=p*8,ax=lastSegs[o],ay=lastSegs[o+1],bx=lastSegs[o+2],by=lastSegs[o+3];
      const w=lastWidths[p];
      const z=cloth.heightAt((ax+bx)/2,(ay+by)/2)+(lastRests[2*p]+lastRests[2*p+1])/2+(lastTubes[p]?w:.18*w);
      const A=toClient(ax,ay,z),B=toClient(bx,by,z);
      if(!A||!B)continue;
      const dx=B[0]-A[0],dy=B[1]-A[1],l2=dx*dx+dy*dy;
      const t=l2>0?Math.max(0,Math.min(1,((clientX-A[0])*dx+(clientY-A[1])*dy)/l2)):0;
      const d=Math.hypot(A[0]+dx*t-clientX,A[1]+dy*t-clientY);
      if(d<bestD){bestD=d;bestZ=z;}
    }
    return bestZ;
  }
  // Moves the target until the design point X is drawn under the spot. The camera is not linear in the target, so the move
  // repeats until the point lands; each pass only corrects what perspective left over.
  function keepUnder(/** @type {number} */ clientX,/** @type {number} */ clientY,/** @type {number[]} */ X,/** @type {number} */ z=0){
    for(let i=0;i<4;i++){
      const Q=designUnder(clientX,clientY,z);
      if(!Q)return;
      const ex=X[0]-Q[0],ey=X[1]-Q[1];
      if(Math.abs(ex)<1e-7&&Math.abs(ey)<1e-7)return;
      panX+=ex;panY+=ey;
    }
  }
  // One camera move: the design point under (fromX, fromY) is found, the zoom is multiplied by k, and the target is moved so
  // that point sits under (toX, toY). A drag, a pinch and a wheel step are all this move: k = 1 pans, a pinch's k zooms about
  // its midpoint while the midpoint moves. The zoom is clamped; if the point is off the plane, only the zoom changes.
  // A zoom holds the point at the height of the thread under it, where the thread is drawn; a pan holds it on the cloth.
  /** @type {{x: number, y: number, z: number}|null} */ let anchor=null;
  function moveView(/** @type {number} */ fromX,/** @type {number} */ fromY,/** @type {number} */ toX,/** @type {number} */ toY,/** @type {number} */ k){
    // The zoom holds the point where the spot's ray meets the top of the thread drawn under the spot.
    let X=designUnder(fromX,fromY),z=0;
    if(k!==1&&X){
      // The anchor from the last zoom is kept while it is still the point under the spot: another thread can be nearer the spot at a
      // higher zoom, and re-picking the thread would move the point the finger holds by the height difference between the two.
      let h=null;
      if(anchor){const at=designUnder(fromX,fromY,anchor.z);if(at&&Math.hypot(at[0]-anchor.x,at[1]-anchor.y)<1e-3)h=anchor.z;}
      if(h===null)h=threadHeightUnder(fromX,fromY);
      if(h!==null){const at=designUnder(fromX,fromY,h);if(at){z=h;X=at;}}
    }
    // The cap is the one the frame reports: the same aspect the draw uses, so a zoom can land exactly on the limit.
    zoom=Math.max(.5,Math.min(zoomCap(viewAspect),zoom*k));
    if(X)keepUnder(toX,toY,X,z);
    anchor=k!==1&&X?{x:X[0],y:X[1],z}:null;
  }
  // The spot a pinch or a gesture scales about: the midpoint of the pressed pointers, or the canvas centre without them.
  function scaleCentre(){
    const [a,b]=[...pressed.values()];
    if(a&&b)return {x:(a.x+b.x)/2,y:(a.y+b.y)/2};
    const r=canvas.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};
  }
  // The loupe draws the scene again through a camera magnified LOUPE_ZOOM times around the pointer, so thread and fabric gain
  // detail rather than screen pixels. The loupe's own buffer is multisampled and resolved before it is read back.
  function showLoupe(){
    if(!loupeOn||!hover||drag||!visible||!lastVp){hideLoupe();return;}
    const dpr=Math.min(MAX_DPR,devicePixelRatio||1),s=Math.round(LOUPE_PX*dpr);
    if(!loupeCanvas){
      loupeCanvas=document.createElement('canvas');loupeCanvas.id='preview3dLoupe';
      loupeCanvas.hidden=true;document.body.append(loupeCanvas);
    }
    if(loupeCanvas.width!==s){loupeCanvas.width=loupeCanvas.height=s;}
    loupeCanvas.style.width=loupeCanvas.style.height=`${LOUPE_PX}px`;
    const r=canvas.getBoundingClientRect(),span=LOUPE/LOUPE_ZOOM,sx=r.width/span,sy=r.height/span;
    const cx=2*(hover.x-r.left)/r.width-1,cy=1-2*(hover.y-r.top)/r.height;
    // Maps the NDC point under the pointer to the centre and scales the square loupe area up to fill the buffer.
    const magnify=new Float32Array([sx,0,0,0, 0,sy,0,0, 0,0,1,0, -sx*cx,-sy*cy,0,1]);
    loupeTargets(s);
    gl.bindFramebuffer(gl.FRAMEBUFFER,loupeMsFbo);drawScene(mul(magnify,lastVp),s,s);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,loupeMsFbo);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,loupeOutFbo);
    gl.blitFramebuffer(0,0,s,s,0,0,s,s,gl.COLOR_BUFFER_BIT,gl.NEAREST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,loupeOutFbo);
    const px=new Uint8Array(s*s*4);gl.readPixels(0,0,s,s,gl.RGBA,gl.UNSIGNED_BYTE,px);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    // readPixels returns the bottom row first; the 2D canvas wants the top row first.
    const ctx=/** @type {CanvasRenderingContext2D} */(loupeCanvas.getContext('2d')),img=ctx.createImageData(s,s);
    for(let y=0;y<s;y++)img.data.set(px.subarray((s-1-y)*s*4,(s-y)*s*4),y*s*4);
    ctx.putImageData(img,0,0);
    loupeCanvas.style.left=`${hover.x+16}px`;loupeCanvas.style.top=`${hover.y+16}px`;loupeCanvas.hidden=false;
  }
  function hideLoupe(){if(loupeCanvas)loupeCanvas.hidden=true;}
  // Framebuffers for the loupe: a multisampled one it draws into, and a plain texture-backed one it is resolved into and read from.
  let loupeSize=0;
  /** @type {WebGLFramebuffer|null} */
  let loupeMsFbo=null;
  /** @type {WebGLFramebuffer|null} */
  let loupeOutFbo=null;
  /** @type {WebGLRenderbuffer[]} */
  let loupeRbs=[];
  /** @type {WebGLTexture|null} */
  let loupeTex=null;
  function loupeTargets(/** @type {number} */ s){
    if(s===loupeSize)return;
    loupeSize=s;
    // Release the buffers of the previous size before making new ones, so resizes do not leak GPU memory.
    for(const rb of loupeRbs)gl.deleteRenderbuffer(rb);
    if(loupeTex)gl.deleteTexture(loupeTex);
    if(loupeMsFbo)gl.deleteFramebuffer(loupeMsFbo);
    if(loupeOutFbo)gl.deleteFramebuffer(loupeOutFbo);
    const samples=Math.min(4,gl.getParameter(gl.MAX_SAMPLES));
    loupeMsFbo=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,loupeMsFbo);
    const colour=gl.createRenderbuffer(),depth=gl.createRenderbuffer();loupeRbs=[colour,depth];
    gl.bindRenderbuffer(gl.RENDERBUFFER,colour);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,samples,gl.RGBA8,s,s);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,colour);
    gl.bindRenderbuffer(gl.RENDERBUFFER,depth);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,samples,gl.DEPTH_COMPONENT16,s,s);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
    loupeOutFbo=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,loupeOutFbo);
    const out=gl.createTexture();loupeTex=out;gl.bindTexture(gl.TEXTURE_2D,out);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,s,s,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,out,0);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  }
  // The shares of the view's width and height the design's bounds cover, from the same matrix the design is drawn with (1 is the
  // full width or height).
  /** @param {Float32Array} vp */
  function designSpan(vp){
    /** @type {(x: number, y: number) => [number, number]} */
    const ndc=(x,y)=>[(vp[0]*x+vp[4]*y+vp[12])/(vp[3]*x+vp[7]*y+vp[15]),(vp[1]*x+vp[5]*y+vp[13])/(vp[3]*x+vp[7]*y+vp[15])];
    const pts=[design.x0,design.x1].flatMap(x=>[design.y0,design.y1].map(y=>ndc(x,y)));
    const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
    // The solve measures the design's own extent (max minus min). From the drawn aim, the far side is the one that matters, so
    // the drawn-aim solve uses the larger distance from the view's middle instead.
    const far=(/** @type {number[]} */ v)=>Math.max(...v.map(Math.abs));
    return {w:(Math.max(...xs)-Math.min(...xs))/2,h:(Math.max(...ys)-Math.min(...ys))/2,farW:far(xs),farH:far(ys)};
  }
  // The main view's buffer is the canvas's CSS size times the screen's pixel ratio, so a 3x phone draws every thread at full density.
  const MAX_DPR=4;
  /** @type {Float32Array|null} */
  let lastVp=null;
  let weaveShown=1,keyFabric=false,twistShown=1,jointShown=1;
  function draw(){
    raf=0;if(!visible||lost)return;
    // A stopped turntable holds its angle and stops the frame loop; a gesture or a change still draws it through schedule().
    if(spin&&!drag)yaw+=SPIN_STEP;
    stepCloth();if(spin||cloth.active)raf=requestAnimationFrame(draw);
    const dpr=Math.min(MAX_DPR,devicePixelRatio||1),w=Math.max(2,Math.round(canvas.clientWidth*dpr)),h=Math.max(2,Math.round(canvas.clientHeight*dpr));
    viewAspect=w/h;
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);lastVp=matrix(w/h);
    canvas.dataset.zoomLimit=zoomCap(w/h).toFixed(3);drawScene(lastVp,w,h);
    canvas.dataset.pull=pullOn?'on':'off';canvas.dataset.instances=String(count);canvas.dataset.yaw=yaw.toFixed(3);canvas.dataset.turn=spin?'on':'off';canvas.dataset.tilt=tilt.toFixed(3);
      canvas.dataset.zoom=zoom.toFixed(3);const [tx,ty]=target();canvas.dataset.targetX=tx.toFixed(3);canvas.dataset.targetY=ty.toFixed(3);canvas.dataset.distance=camDist.toFixed(3);canvas.dataset.lens=camLens.toFixed(4);canvas.dataset.cameraHeight=(camDist*Math.cos(tilt)).toFixed(3);canvas.dataset.threadTop=threadTopMm.toFixed(3);const span=designSpan(lastVp);canvas.dataset.designSpan=span.w.toFixed(3);canvas.dataset.designHeight=span.h.toFixed(3);
      canvas.dataset.designFill=(Math.max(span.w*w,span.h*h)/Math.min(w,h)).toFixed(3);canvas.dataset.stage=stage?'drawn':'none';canvas.dataset.fabric=fabricKey;canvas.dataset.loupe=loupeOn?'on':'off';canvas.dataset.dent=cloth.low().toFixed(3);canvas.dataset.active=cloth.active?'on':'off';canvas.dataset.dip=endXY.length&&(shown<0?count:Math.min(shown,count))>0?'on':'off';canvas.dataset.hoopW=hoop.w.toFixed(3);canvas.dataset.hoopH=hoop.h.toFixed(3);showLoupe();
  }
  // The studio backdrop behind the design: a maker that builds it on this context (see setStage). It is drawn with the same camera
  // as the design, so the camera, the cloth and the thread are the same whatever is behind them.
  /** @type {((gl: WebGL2RenderingContext) => {draw: (vp: Float32Array, eye: number[], hoop: {w: number, h: number}) => void}) | null} */
  let stageMaker=null;
  /** @type {{draw: (vp: Float32Array, eye: number[], hoop: {w: number, h: number}) => void} | null} */
  let stage=null;
  function drawStage(/** @type {Float32Array} */ vp,/** @type {number[]} */ eye){
    if(!stageMaker)return;
    try{stage=stage||stageMaker(gl);stage.draw(vp,eye,hoop);}
    catch(err){stageMaker=null;stage=null;console.error('The studio backdrop could not be drawn',err);}
  }
  // Set while a test reads the thread shadows alone: the fabric and the shadows are drawn, the thread itself is not.
  let shadowOnly=false;
  // Draws the fabric and the visible thread into the bound framebuffer, w by h pixels, through the view-projection matrix vp.
  function drawScene(/** @type {Float32Array} */ vp,/** @type {number} */ w,/** @type {number} */ h,withThreads=true,withShadows=true){
    gl.disable(gl.CULL_FACE);
    gl.viewport(0,0,w,h);if(flatMode)gl.clearColor(1,0,1,1);else gl.clearColor(.906,.914,.894,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT|gl.STENCIL_BUFFER_BIT);
    const {eye,light}=lightAndEye();
      // The flat readout is the thread's own pixels over a plain background, so the studio set is left out of it; the on-screen view keeps it.
      if(!flatMode)drawStage(vp,eye);
      gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.useProgram(fabricProg);gl.bindVertexArray(fabVao);refreshDips(shown<0?count:Math.min(shown,count));gl.uniformMatrix4fv(u.fvp,false,vp);gl.uniform3fv(feye,eye);gl.uniform3fv(flight,light);
      gl.uniform4f(u.frect,-hoop.w/2-3,-hoop.h/2-3,hoop.w+6,hoop.h+6);gl.uniform1f(ffabric,FABRIC_INDEX[fabricKey]);gl.uniform1f(fweave,weaveShown);gl.uniform1f(fkey,keyFabric?1:0);gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D,pullTex);gl.uniform1i(fpull,0);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,pullDirTex);
      gl.uniform1i(fpullDir,1);gl.activeTexture(gl.TEXTURE0);gl.uniform4f(fpullRect,pullRect[0],pullRect[1],pullRect[2],pullRect[3]);
      gl.uniform1f(fpullOn,pullOn?1:0);gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,dipTex);gl.uniform1i(fdip,2);
      gl.uniform4f(fdipRect,-hoop.w/2-3,-hoop.h/2-3,hoop.w+6,hoop.h+6);const pressed=pressUniform();gl.uniform3f(fpress,pressed[0],pressed[1],pressed[2]);gl.uniform1f(fstiff,pressed[3]);gl.uniform1f(fheld,pressHold);gl.activeTexture(gl.TEXTURE0);if(!flatMode)gl.drawElements(gl.TRIANGLES,clothIdxCount,gl.UNSIGNED_INT,0);
    const drawn=shown<0?count:Math.min(shown,count);if(!drawn||!withThreads)return;const drawnIdx=pieceIndexEnd[Math.min(drawn,pieceIndexEnd.length-1)];// Threads are wound so their visible side is clockwise: a satin tube's far half and a ribbon's underside face away and are not drawn.
      gl.enable(gl.CULL_FACE);gl.cullFace(gl.BACK);gl.frontFace(gl.CCW);gl.useProgram(threadProg);gl.bindVertexArray(vao);
      // The vertex shader reads each piece's values from these two textures (units 3 and 4, as set in initGl).
      gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,pieceTex);gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,rideTex);gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,arcTex);gl.activeTexture(gl.TEXTURE0);gl.uniformMatrix4fv(u.vp,false,vp);
      gl.uniform1f(talpha,pullOn?.5:1);gl.uniform1f(uFlat,flatMode?1:0);gl.uniform1f(uKeepOn,keepColour?1:0);if(keepColour)gl.uniform3fv(uKeep,keepColour);gl.uniform1f(u.twist,twistShown);gl.uniform1f(u.joint,jointShown);gl.uniform3fv(u.eye,eye);gl.uniform3fv(u.light,light);
    gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);gl.uniform1f(u.pass,0);
      if(shadowLegacy){gl.uniform1f(u.shadowPass,1);gl.uniform2f(u.shadow,.14,.2);gl.uniform1f(u.towel,fabricKey==='towel'?1:0);}
      else{gl.useProgram(shadowProg);gl.uniformMatrix4fv(su.vp,false,vp);gl.uniform1f(su.pass,0);gl.uniform2f(su.shadow,.14,.2);gl.uniform1f(su.flat,flatMode?1:0);gl.uniform1f(su.towel,fabricKey==='towel'?1:0);gl.uniform1f(su.keepOn,keepColour?1:0);if(keepColour)gl.uniform3fv(su.keep,keepColour);}
      // The stencil marks each pixel once: the first shadow at a pixel marks it and later shadows fail the test, so overlapping threads shade it once.
      if(withShadows){gl.enable(gl.STENCIL_TEST);gl.stencilFunc(gl.EQUAL,0,0xff);gl.stencilOp(gl.KEEP,gl.KEEP,gl.INCR);gl.drawElements(gl.TRIANGLES,drawnIdx,gl.UNSIGNED_INT,0);}
    gl.useProgram(threadProg);
    gl.disable(gl.STENCIL_TEST);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.depthMask(true);gl.uniform1f(u.shadowPass,0);gl.uniform2f(u.shadow,0,0);
      // Threads are drawn in sewing order and each one that is not under lies at or above every earlier one it overlaps, so the sewing
      // order decides which shows where two sit at the same height: no depth test, which two equal depths would fight over. The under
      // threads (underlay and travel) then keep to the depth test, so the fill above them hides them.
      if(!shadowOnly){gl.uniform1f(u.pass,1);gl.depthFunc(gl.ALWAYS);gl.drawElements(gl.TRIANGLES,drawnIdx,gl.UNSIGNED_INT,0);
        gl.uniform1f(u.pass,2);gl.depthFunc(gl.LEQUAL);gl.drawElements(gl.TRIANGLES,drawnIdx,gl.UNSIGNED_INT,0);gl.uniform1f(u.pass,0);}
  }
  // Each sewn stitch end's dip, as a texture over the hoop (one byte per texel: 0 is flat cloth, 255 the full 0.2 mm dip). Rebuilt when the sewn stitches, the hoop or the cloth's ends change.
  const DIP_RES=1024,DIP_MM=.3,DIP_DEPTH=.2;
  // A satin stitch's real end dips to this share of the usual depth. Its tube already shades the end, so less dip keeps the cloth beside it from going dark.
  const SATIN_DIP_SCALE=.28;
  let dipKey='';
  function refreshDips(/** @type {number} */ drawnPieces){
    const rx=-hoop.w/2-3,ry=-hoop.h/2-3,rw=hoop.w+6,rh=hoop.h+6,key=[endXY.length,drawnPieces,rw,rh,endXY[0],endXY[1],endXY[endXY.length-1]].join();
    if(key===dipKey)return;dipKey=key;
    const m=Math.max(rw,rh),W=Math.max(2,Math.round(DIP_RES*rw/m)),H=Math.max(2,Math.round(DIP_RES*rh/m));
    const px=new Uint8Array(W*H),sx=W/rw,sy=H/rh,n=endXY.length/2;
    for(let k=0;k<n;k++){
      if(endPiece[k]>=drawnPieces)continue;
      const cx=(endXY[2*k]-rx)*sx,cy=(endXY[2*k+1]-ry)*sy,scale=endSatin[k]?SATIN_DIP_SCALE:1;
      const i0=Math.max(0,Math.floor(cx-DIP_MM*sx)),i1=Math.min(W-1,Math.ceil(cx+DIP_MM*sx));
      const j0=Math.max(0,Math.floor(cy-DIP_MM*sy)),j1=Math.min(H-1,Math.ceil(cy+DIP_MM*sy));
      for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
        const d=Math.hypot((i+.5-cx)/sx,(j+.5-cy)/sy),b=Math.round(255*scale*Math.max(0,1-d/DIP_MM));
        if(b>px[j*W+i])px[j*W+i]=b;
      }
    }
    gl.bindTexture(gl.TEXTURE_2D,dipTex);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,W,H,0,gl.RED,gl.UNSIGNED_BYTE,px);
    gl.uniform2f(fdipTexel,1/W,1/H);gl.uniform2f(fdipStep,rw/W,rh/H);
  }
  // The eye and the light, in mm, for the current yaw and tilt. The light turns with the cloth.
  function lightAndEye(){
    const [tx,ty]=target(),c=Math.cos(yaw),sn=Math.sin(yaw),lx=-.35,ly=-.45;
    return {eye:[tx+Math.sin(yaw)*Math.sin(tilt)*camDist,ty+Math.cos(yaw)*Math.sin(tilt)*camDist,Math.cos(tilt)*camDist],light:[c*lx+sn*ly,-sn*lx+c*ly,.82]};
  }
  const schedule=()=>{if(!raf&&visible&&!lost)raf=requestAnimationFrame(draw);};
  // The last stitches' instance data, kept so a restored context can upload them again.
  /** @type {Float32Array|null} */
  let lastSegs=null;let lost=false;
  // A lost context draws nothing until the browser restores it; the restored one gets every GL object rebuilt and the scene redrawn.
  canvas.addEventListener('webglcontextlost',(/** @type {any} */ e)=>{e.preventDefault();lost=true;cancelAnimationFrame(raf);raf=0;hideLoupe();});
  canvas.addEventListener('webglcontextrestored',()=>{
    lost=false;initGl();stage=null;dipKey='';pullOn=false;loupeSize=0;loupeMsFbo=null;loupeOutFbo=null;loupeRbs=[];loupeTex=null;
    uploadPieces();
    schedule();
  });
  // Every pointer pressed on the canvas, by id, with its latest client position. One pointer orbits (or pans, with the right
  // button or Shift), wherever it starts; two pointers pinch: their midpoint pans and their distance zooms about that midpoint.
  /** @type {Map<number, {x: number, y: number}>} */
  const pressed=new Map();
  /**
   * A drag. `tap` is the design point (mm) under a press that starts on the cloth; such a press stays put until it moves past
   * SLOP px, and presses the cloth only if it is held still for HOLD_MS or lifted quickly (a tap). Moving past SLOP orbits.
   * @typedef {{x: number, y: number, sx: number, sy: number, id: number, pan: boolean, pressing: boolean, moved: boolean, tap: number[]|null, timer: any}} Drag
   */
  /** @type {Drag|null} */
  let drag=null;
  /** The design point (mm) a held press is on, reprojected each frame while the press is held. */
  /** @type {number[]|null} */
  let clothPoint=null;
  // HOLD_MS: how long a finger must stay still to press. TAP_S: how long a tap dents the cloth, in simulated seconds, so the
  // tap is shown in full however few frames the browser draws. SLOP: how far a press may wander before it becomes an orbit.
  const HOLD_MS=180,TAP_S=.25,SLOP=6;
  let tapLeft=0;
  /** @returns {Drag} */
  function newDrag(/** @type {number} */ id,/** @type {number} */ x,/** @type {number} */ y,/** @type {boolean} */ pan){
    return {x,y,sx:x,sy:y,id,pan,pressing:false,moved:false,tap:null,timer:0};
  }
  // A press on the cloth: a finger held still dents it under the finger after HOLD_MS; a quick tap dents it for TAP_S on release.
  function armPress(/** @type {Drag} */ d){
    const p=designUnder(d.x,d.y);if(!p||!onCloth(p))return;
    d.tap=p;
    d.timer=setTimeout(()=>{
      d.timer=0;
      if(drag!==d||d.moved||d.pressing)return;
      const q=designUnder(d.x,d.y);if(!q||!onCloth(q))return;
      d.pressing=true;clothPoint=q;cloth.press(q[0],q[1]);schedule();
    },HOLD_MS);
  }
  function tapCloth(/** @type {number[]} */ p){
    clothPoint=p;cloth.press(p[0],p[1]);tapLeft=TAP_S;schedule();
  }
  // The press point, its dent in mm (zero when flat or never pressed) and the stiffness under it, for the fabric shader. The
  // dent keeps its point after release, so the weave springs back as the cloth does.
  function pressUniform(){
    if(!clothPoint)return [0,0,0,1];
    const dent=Math.max(0,-cloth.heightAt(clothPoint[0],clothPoint[1]));
    const stiff=cloth.stiffnessAt?cloth.stiffnessAt(clothPoint[0],clothPoint[1]):1;
    return [clothPoint[0],clothPoint[1],dent,stiff];
  }
  // Whether a design point (mm) lies on the visible cloth: the hoop and its rim. A press beside it orbits instead.
  function onCloth(/** @type {number[]} */ p){
    const hx=hoop.w/2+cloth.rim,hy=hoop.h/2+cloth.rim;return Math.abs(p[0])<=hx&&Math.abs(p[1])<=hy;
  }
  // Ends a press, if one is held: the cloth springs back from the tip.
  function endPress(){
    if(!drag)return;
    clearTimeout(drag.timer);drag.timer=0;
    if(drag.pressing){drag.pressing=false;cloth.release();}
    schedule();
  }
  /** @type {{dist: number, x: number, y: number}|null} */
  let pinch=null;
  canvas.addEventListener('contextmenu',(/** @type {any} */ e)=>e.preventDefault());
  canvas.addEventListener('pointerdown',(/** @type {any} */ e)=>{
    pressed.set(e.pointerId,{x:e.clientX,y:e.clientY});
    // Capture can fail for a pointer the browser did not create (a synthetic event); the gesture still works without it.
    try{canvas.setPointerCapture?.(e.pointerId);}catch{}
    hideLoupe();
    if(tapLeft>0){tapLeft=0;cloth.release();}
    if(pressed.size===2){
      endPress();drag=null;const [a,b]=[...pressed.values()];
      pinch={dist:Math.hypot(b.x-a.x,b.y-a.y),x:(a.x+b.x)/2,y:(a.y+b.y)/2};
    }else if(pressed.size===1){
      drag=newDrag(e.pointerId,e.clientX,e.clientY,e.button===2||e.shiftKey);
      if(!drag.pan)armPress(drag);
    }
  });
  // Safari on iPhone sends its own gesture events for a two-finger pinch, and may also send pointer events for the same fingers.
  // While a gesture is running its scale does the zooming and the pointers only pan, so a pinch never zooms twice.
  let gesturing=false,gestureScale=1;
  canvas.addEventListener('pointermove',(/** @type {any} */ e)=>{
    const p=pressed.get(e.pointerId);
    if(!p){hover={x:e.clientX,y:e.clientY};showLoupe();return;}
    let px=p.x,py=p.y;p.x=e.clientX;p.y=e.clientY;
    if(pinch&&pressed.size===2){
      const [a,b]=[...pressed.values()],mx=(a.x+b.x)/2,my=(a.y+b.y)/2,dist=Math.hypot(b.x-a.x,b.y-a.y);
      const k=!gesturing&&pinch.dist>0&&dist>0?dist/pinch.dist:1;
      moveView(pinch.x,pinch.y,mx,my,k);
      pinch={dist,x:mx,y:my};schedule();return;
    }
    if(!drag||drag.id!==e.pointerId)return;
    // A press on the cloth waits while the finger stays within SLOP px of where it went down; past that it is an orbit, from
    // the spot the finger went down, so none of the drag is lost. stepCloth reprojects a held press each frame.
    if(drag.tap&&!drag.moved){
      if(Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)<=SLOP){drag.x=e.clientX;drag.y=e.clientY;schedule();return;}
      drag.moved=true;endPress();px=drag.sx;py=drag.sy;
    }
    const dx=e.clientX-px,dy=e.clientY-py;
    if(drag.pan)moveView(px,py,e.clientX,e.clientY,1);
    else{yaw-=dx*.008;tilt=Math.max(0,Math.min(1.3,tilt-dy*.006));}
    drag.x=e.clientX;drag.y=e.clientY;schedule();
  });
  const end=(/** @type {any} */ e)=>{
    pressed.delete(e.pointerId);
    if(pinch&&pressed.size<2)pinch=null;
    if(drag&&drag.id===e.pointerId){
      // A quick tap on the cloth, lifted without a move, dents it for a moment.
      if(e.type==='pointerup'&&drag.tap&&!drag.moved&&!drag.pressing)tapCloth(drag.tap);
      endPress();drag=null;
    }
    if(pressed.size===0)gesturing=false;
    // A finger left on the canvas after a pinch carries on orbiting from where it is, without a jump, and does not press.
    if(!drag&&pressed.size===1){const [id,p]=[...pressed.entries()][0];drag=newDrag(id,p.x,p.y,false);}
  };
  canvas.addEventListener('pointerup',end);
  // The browser cancels a pointer when it takes the touch for its own pinch: the finger's state is released, so none is left stuck.
  canvas.addEventListener('pointercancel',end);
  // Safari's pinch: the page must not zoom, and the 3D camera zooms by the gesture's scale about the pinch midpoint.
  canvas.addEventListener('gesturestart',(/** @type {any} */ e)=>{
    e.preventDefault();gesturing=true;gestureScale=1;hideLoupe();
    if(drag){endPress();drag=null;}
  },{passive:false});
  canvas.addEventListener('gesturechange',(/** @type {any} */ e)=>{
    e.preventDefault();
    if(!gesturing||!(e.scale>0))return;
    const k=e.scale/gestureScale;gestureScale=e.scale;
    if(k===1)return;
    const c=scaleCentre();moveView(c.x,c.y,c.x,c.y,k);schedule();
  },{passive:false});
  canvas.addEventListener('gestureend',(/** @type {any} */ e)=>{e.preventDefault();gesturing=false;},{passive:false});
  canvas.addEventListener('pointerleave',()=>{hover=null;hideLoupe();});
  canvas.addEventListener('wheel',(/** @type {any} */ e)=>{
    e.preventDefault();
    const k=Math.exp(-e.deltaY*.0015);moveView(e.clientX,e.clientY,e.clientX,e.clientY,k);schedule();
  },{passive:false});
  canvas.addEventListener('dblclick',()=>{reset();onReset();schedule();});
  // The observer calls back once when it starts watching, and again whenever the box changes size. A draw already leaves the
  // backing store at the box's size, so a callback that finds it there has nothing new to show and must not draw the scene again.
  new ResizeObserver(()=>{
    const dpr=Math.min(MAX_DPR,devicePixelRatio||1);
    if(canvas.width===Math.max(2,Math.round(canvas.clientWidth*dpr))&&canvas.height===Math.max(2,Math.round(canvas.clientHeight*dpr)))return;
    schedule();
  }).observe(canvas);
  const api={
    available:true,
    setPlan(/** @type {any} */ plan,/** @type {any} */ hoopSize,remember=true){
      if(remember)planArgs={plan,hoopSize};
      hoop=hoopSize;
      // The stitches become pieces, bends and their rises, in threadBuffers.js; the scene keeps what it draws and what tests read.
      const T=planThreadPieces(plan);
      const {segs,pieces,caps,pieceWidths,pieceFlats,pieceGrooves,pieceUnders,pieceRests,pieceReaches,pieceArc,arcVerts,pieceTubes}=T;
      const b=T.bounds;
      design=b?{cx:(b.x0+b.x1)/2,cy:(b.y0+b.y1)/2,size:Math.max(b.x1-b.x0,b.y1-b.y0,10),x0:b.x0,x1:b.x1,y0:b.y0,y1:b.y1}:{cx:0,cy:0,size:Math.max(hoopSize.w,hoopSize.h),x0:-hoopSize.w/2,x1:hoopSize.w/2,y0:-hoopSize.h/2,y1:hoopSize.h/2};
      segEnd=T.segEnd;count=T.count;riseTopMm=T.riseTopMm;widestRibbonMm=T.widestRibbonMm;tubeWidestMm=T.tubeWidestMm;
      endXY=T.endXY;endPiece=T.endPiece;endSatin=T.endSatin;endSpots=T.endSpots;taggedEnds=T.taggedEnds;
      // A new hoop makes a new cloth; the thread's density sets how stiff each part of it is.
      cloth=makeCloth({hoopW:hoopSize.w,hoopH:hoopSize.h});cloth.setThreadDensity(segs);clothPoint=null;uploadCloth();
      lastSegs=new Float32Array(pieces);lastCaps=new Float32Array(caps);lastWidths=new Float32Array(pieceWidths);lastFlats=new Float32Array(pieceFlats);lastGrooves=new Float32Array(pieceGrooves);lastUnders=new Float32Array(pieceUnders);lastReaches=new Float32Array(pieceReaches);lastRests=new Float32Array(pieceRests);lastTubes=new Uint8Array(pieceTubes);lastPieceArc=new Float32Array(pieceArc);lastArcVerts=new Float32Array(arcVerts);uploadPieces();schedule();
    },
    setLimit(/** @type {any} */ idx){const v=idx==null?-1:(idx<=0?0:(segEnd[Math.min(idx,segEnd.length-1)]??count));if(v!==shown){shown=v;schedule();}},
    show(/** @type {any} */ on){visible=on;if(on)everShown=true;canvas.hidden=!on;if(!on)hideLoupe();if(on)schedule();},
    // Sets the studio backdrop behind the design: a maker that builds it on this canvas's context. The camera is not touched.
    setStage(/** @type {any} */ maker){stageMaker=maker||null;stage=null;schedule();},
    // Starts or stops the turntable's spin. Stopping holds the angle it is at, and starting again resumes from it.
    setSpinning(/** @type {any} */ on){spin=Boolean(on);schedule();},
    setLoupe(/** @type {any} */ on){if(on===loupeOn)return;loupeOn=on;if(!on){hover=null;hideLoupe();}else showLoupe();schedule();},
    setFabric(/** @type {any} */ key){const next=key in FABRIC_INDEX?key:'woven';if(next===fabricKey)return;fabricKey=next;schedule();},
    setPull(/** @type {any} */ grid){
      pullOn=Boolean(grid);
      if(grid){const data=new Uint8Array(grid.cols*grid.rows*4);
        for(let i=0;i<grid.values.length;i++){const f=grid.values[i],k=i*4;data[k]=Math.round(255*(1-f)+196*f);data[k+1]=Math.round(236*(1-f)+36*f);data[k+2]=
        Math.round(160*(1-f)+28*f);data[k+3]=Math.round(255*.9*f);}
        gl.bindTexture(gl.TEXTURE_2D,pullTex);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
          gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,grid.cols,grid.rows,0,gl.RGBA,gl.UNSIGNED_BYTE,data);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
        const dirData=new Uint8Array(grid.cols*grid.rows*4);
          for(let i=0;i<grid.cols*grid.rows;i++){const k=i*4;dirData[k]=Math.round((grid.dirs[i*2]*.5+.5)*255);dirData[k+1]=
          Math.round((grid.dirs[i*2+1]*.5+.5)*255);dirData[k+3]=255;}
        gl.bindTexture(gl.TEXTURE_2D,pullDirTex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,grid.cols,grid.rows,0,gl.RGBA,gl.UNSIGNED_BYTE,dirData);
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
        pullRect=[grid.x0,grid.y0,grid.cols*grid.cell,grid.rows*grid.cell];}
      schedule();
    },
    reset(){reset();schedule();},
    /** The height (mm) of the drawn thread under a client-space spot, or null when none is drawn; a zoom held there keeps it under the pointer. */
    threadHeightAt(/** @type {number} */ clientX,/** @type {number} */ clientY){return threadHeightUnder(clientX,clientY);},
    /** Client-space point under a design point (mm) at height z (mm, zero on the cloth's rest plane), from the last frame's camera. */
    projectMm(/** @type {number} */ x,/** @type {number} */ y,/** @type {number} */ z=0){
      if(!lastVp||!canvas)return null;const r=canvas.getBoundingClientRect(),m=lastVp;
      const cx=m[0]*x+m[4]*y+m[8]*z+m[12],cy=m[1]*x+m[5]*y+m[9]*z+m[13],cw=m[3]*x+m[7]*y+m[11]*z+m[15];
      return {x:r.left+(cx/cw+1)/2*r.width,y:r.top+(1-cy/cw)/2*r.height};
    },
    // The stitch ends in design millimetres (on the cloth's plane), as x, y pairs in the order the plan sews them.
    endsMm(){return endXY;},
    /** Screen points (CSS px from the canvas's top-left) of each satin stitch's real end, at the cloth's rest height, from the last frame's camera. Empty when the 3D view is not showing or the plan has no satin. Read by tests only. */
    satinEndScreen(){
      if(!visible||!lastVp||!canvas)return [];
      if(!lastSegs||!lastCaps||!lastTubes)return [];
      const r=canvas.getBoundingClientRect(),out=[];
      // A satin piece whose start or end is a real end (its first or last piece of a stitch) contributes that end's point.
      for(let p=0;p<lastTubes.length;p++){if(lastTubes[p]!==1)continue;
        if(lastCaps[p*2]===1){const q=screenPointOf(lastVp,lastSegs[p*8],lastSegs[p*8+1],0,r.width,r.height);if(q)out.push(q);}
        if(lastCaps[p*2+1]===1){const q=screenPointOf(lastVp,lastSegs[p*8+2],lastSegs[p*8+3],0,r.width,r.height);if(q)out.push(q);}}
      return out;
    },
    coverage(){
      if(!lastVp||!canvas)return null;
      const w=canvas.width,h=canvas.height,n=w*h;
      const read=()=>{const b=new Uint8Array(n*4);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,b);return b;};
      keyFabric=true;drawScene(lastVp,w,h,true,false);keyFabric=false;const keyed=read();
      const mask=new Uint8Array(n);let thread=0;
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;if(Math.abs(keyed[i]-255)+keyed[i+1]+Math.abs(keyed[i+2]-255)>=24){mask[(h-1-y)*w+x]=1;thread++;}}
      drawScene(lastVp,w,h,true,true);const on=read();
      weaveShown=0;drawScene(lastVp,w,h,true,true);const off=read();weaveShown=1;
      let fabric=0,shown=0;
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4,m=(h-1-y)*w+x;if(mask[m])continue;fabric++;
        const lum=j=>.299*on[j]+.587*on[j+1]+.114*on[j+2]-(.299*off[j]+.587*off[j+1]+.114*off[j+2]);if(Math.abs(lum(i))>=3)shown++;}
      drawScene(lastVp,w,h,true);
      return {thread:thread/n,fabric:1-thread/n,weave:fabric?shown/fabric:0,mask};
    },
    /** The cloth with only the thread shadows on it (or, with shadows false, the bare cloth), as RGBA pixels, bottom row first. */
    shadowAlone(shadows=true,legacy=false){
      if(!lastVp||!canvas)return null;const w=canvas.width,h=canvas.height;shadowOnly=true;shadowLegacy=legacy;try{drawScene(lastVp,w,h,true,shadows);}finally{shadowOnly=false;shadowLegacy=false;}
      const b=new Uint8Array(w*h*4);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,b);drawScene(lastVp,w,h);return {w,h,pixels:b};
    },
    /** The whole frame as RGBA pixels, bottom row first, with the shadows drawn by the shadow shader (or by the thread shader when legacy). */
    framePixels(legacy=false){
      if(!lastVp||!canvas)return null;const w=canvas.width,h=canvas.height;shadowLegacy=legacy;try{drawScene(lastVp,w,h);}finally{shadowLegacy=false;}
      const b=new Uint8Array(w*h*4);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,b);return {w,h,pixels:b};
    },
    /**
     * The thread's twist is measured as a pair of frames of the same view: the shipped frame, then the same frame with the thread's
     * plies switched off. Returns both as luminance, image order (top row first), so a test can take what the plies add.
     */
    twistPair(grooveOffset=1){
      if(!lastVp||!canvas)return null;
      const w=canvas.width,h=canvas.height,n=w*h;
      const read=()=>{const b=new Uint8Array(n*4);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,b);
        const lum=new Float32Array(n);for(let i=0;i<n;i++)lum[i]=.299*b[i*4]+.587*b[i*4+1]+.114*b[i*4+2];return lum;};
      jointShown=grooveOffset;
      drawScene(lastVp,w,h,true,true);const on=read();
      twistShown=0;drawScene(lastVp,w,h,true,true);const off=read();twistShown=1;
      drawScene(lastVp,w,h,true,true);jointShown=1;
      return {w,h,on,off};
    },
    /**
     * Test readout: the thread pixels with no cloth and no shading, each in its thread's own colour. Where no thread is, the pixel is magenta
     * (255, 0, 255), a colour no thread uses. Heights are the same as the shaded view. With keepHex, only that colour is drawn, still at the
     * full plan's heights. Rows are bottom first.
     */
    flatPixels(/** @type {string|null} */ keepHex=null){
      if(!lastVp||!canvas)return null;const w=canvas.width,h=canvas.height;
      flatMode=true;keepColour=keepHex?hex(keepHex):null;
      try{drawScene(lastVp,w,h,true,false);const b=new Uint8Array(w*h*4);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,b);return {w,h,pixels:b};}
      finally{flatMode=false;keepColour=null;drawScene(lastVp,w,h);}
    },
    /** The design point (mm) under a screen point inside the hoop, or null elsewhere: the cloth past the hoop is held flat, so a press there barely dents. */
    clothUnder(/** @type {number} */ x,/** @type {number} */ y){const p=designUnder(x,y);return p&&Math.abs(p[0])<=hoop.w/2&&Math.abs(p[1])<=hoop.h/2?p:null;},
    /**
     * Test readout: the cloth height (mm, zero at rest, negative in a dent) drawn at a screen point, or null where no cloth is under it.
     * The spot's ray is walked onto the surface: the point under it sits at the height there, so the height is read where it is drawn,
     * not on the flat plane under the spot. Read only; nothing is drawn.
     */
    clothHeight(/** @type {number} */ x,/** @type {number} */ y){
      let p=designUnder(x,y,0);if(!p)return null;
      for(let i=0;i<4;i++){const q=designUnder(x,y,cloth.heightAt(p[0],p[1]));if(!q)return null;p=q;}
      return cloth.heightAt(p[0],p[1]);
    },
    /** Real stitch ends (mm) with the unit direction pointing away from their stitch. */
    stitchEnds(){return endSpots.map(e=>({...e}));},
    /** The design's centre (mm): the middle of its stitch points, which is where the default view used to aim. */
    designCentre(){return [design.cx,design.cy];},
    objectEnds(){return {objects:taggedEnds.objects.map((/** @type {any} */ o)=>({...o,bounds:{...o.bounds}})),ends:taggedEnds.ends.map((/** @type {any} */ e)=>({...e}))};},
    /**
     * Builds every pass's GPU pipeline (studio sky and set, cloth, shadows, both thread passes) by drawing a tiny plan through them on this
     * canvas, then flushes. It runs only before the view has been shown, never draws the design, and restores the real plan if one was
     * set. Resolves with the milliseconds until the GPU has finished, polled without blocking the page (null if it cannot run).
     */
    warmUp(){
      if(everShown||visible||lost||!gl)return Promise.resolve(null);
      const saved=planArgs,savedShown=shown;
      api.setPlan(WARM_PLAN,WARM_HOOP,false);
      shown=-1;gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      drawScene(WARM_VP,WARM_PX,WARM_PX);
      shown=savedShown;
      if(saved)api.setPlan(saved.plan,saved.hoopSize,false);
      // The dip texture was written for the warm-up's plan, so it is rebuilt for the next real draw.
      dipKey='';
      gl.flush();
      const sync=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
      if(!sync)return Promise.resolve(null);
      const t0=performance.now();
      return new Promise(resolve=>{
        let polls=0;
        const poll=()=>{
          polls++;
          if(gl.getSyncParameter(sync,gl.SYNC_STATUS)===gl.SIGNALED){gl.deleteSync(sync);const ms=performance.now()-t0;canvas.dataset.warmMs=ms.toFixed(1);canvas.dataset.warmPolls=String(polls);resolve(ms);}
          else setTimeout(poll,8);
        };
        poll();
      });
    },
    /** Seconds the cloth has been simulated. */
    clock(){return simClock;},
    /** Sets the whole piece travelling in one swell, which then settles. */
    wave(){cloth.wave();schedule();},
  };
  // Exposed on the canvas so tests can locate stitch ends on screen.
  /** @type {any} */ (canvas).threadPreview=api;
  return api;
}
