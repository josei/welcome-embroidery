import {test} from 'node:test';
import assert from 'node:assert/strict';
import {STUDIO_TABLE} from '../src/studio.js';
import {CLOTH_RIM} from '../src/clothSim.js';
import {HOOP_PRESETS} from '../src/hoops.js';

// The Studio table is centred on the hoop's centre, the origin. Each hoop's cloth, with the rim the cloth shows past the hoop,
// must lie inside the table with the same margin on the left as on the right, and on the near and far sides too.

test('the work table is centred on the origin, where the hoop is centred', () => {
  assert.equal(STUDIO_TABLE.x0, -STUDIO_TABLE.x1, 'the table is as wide to the left as to the right');
  assert.equal(STUDIO_TABLE.y0, -STUDIO_TABLE.y1, 'the table is as deep toward the viewer as away from it');
});

for (const preset of HOOP_PRESETS) {
  test(`the cloth for a ${preset.key} hoop sits on the table with equal margins`, () => {
    const hx = preset.w / 2 + CLOTH_RIM, hy = preset.h / 2 + CLOTH_RIM;
    const cloth = {x0: -hx, x1: hx, y0: -hy, y1: hy};
    assert.ok(cloth.x0 > STUDIO_TABLE.x0 && cloth.x1 < STUDIO_TABLE.x1, 'the cloth is inside the table across');
    assert.ok(cloth.y0 > STUDIO_TABLE.y0 && cloth.y1 < STUDIO_TABLE.y1, 'the cloth is inside the table along');
    const left = cloth.x0 - STUDIO_TABLE.x0, right = STUDIO_TABLE.x1 - cloth.x1;
    assert.equal(left, right, 'the margin on the left equals the margin on the right');
    const near = STUDIO_TABLE.y1 - cloth.y1, far = cloth.y0 - STUDIO_TABLE.y0;
    assert.equal(near, far, 'the margin toward the viewer equals the margin away from it');
  });
}
