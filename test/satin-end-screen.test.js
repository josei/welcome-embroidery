import test from 'node:test';
import assert from 'node:assert/strict';
import {screenPointOf} from '../src/preview3d.js';

// A camera 100 mm above the cloth, looking straight down, with a lens of 2: column-major, w = 100 - z.
const F=2,D=100;
const VIEW=new Float32Array([F,0,0,0, 0,F,0,0, 0,0,0,-1, 0,0,0,D]);
const W=390,H=844;

// Expected position, worked out by hand from the same camera: x_ndc = F*x/(D-z), y_ndc = F*y/(D-z), mapped to the canvas with y down.
function expected(x,y){return {x:(F*x/D+1)/2*W,y:(1-F*y/D)/2*H};}

test('a satin real end projects to its screen point within 1 px', () => {
  // A satin stitch ends at (4, 6) mm, the real end the warm-up plan sews.
  const satinEnd={x:4,y:6};
  const p=screenPointOf(VIEW,satinEnd.x,satinEnd.y,0,W,H);
  const want=expected(satinEnd.x,satinEnd.y);
  assert.ok(p, 'the end is in front of the camera');
  assert.ok(Math.abs(p.x-want.x)<=1, `x ${p.x} vs ${want.x}`);
  assert.ok(Math.abs(p.y-want.y)<=1, `y ${p.y} vs ${want.y}`);
});

test('a point at the centre of the view projects to the canvas centre', () => {
  const p=screenPointOf(VIEW,0,0,0,W,H);
  assert.deepEqual(p,{x:W/2,y:H/2});
});

test('a point behind the camera has no screen position', () => {
  assert.equal(screenPointOf(VIEW,0,0,150,W,H),null);
});
