// SPDX-License-Identifier: GPL-3.0-or-later
// T-4388. The frame storefront, including its entrance and window lettering.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import test from 'node:test';

const three = new URL('../renderers/web/vendor/three-0.185.1/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export function resolve(s, c, next) {
  return s === 'three' ? { url: '${three}', shortCircuit: true } : next(s, c);
}`), import.meta.url);
const F = await import('../renderers/web/js/city-fronts.js');
const kit = JSON.parse(readFileSync(new URL('../data/context/1871/kit.json', import.meta.url)));
const value = (row, key, fallback) => row[key] ?? fallback;
const rings = { rings: [{ points: [[0, 0]] }], radius_m: { light: 100 } };
const materials = new Map([...Object.keys(kit.fronts.materials), 'sign0'].map(name => [name, {}]));
const t = kit.templates.find(x => x.id === 'frame_shop');
const shop = (id, w, n) => ({ id, t, row: {}, wall: { awning: false }, e: 0, n, w,
  h: t.eave_m, d: t.depth_m, base: 0, cos: 1, sin: 0 });
const near = (x, y) => Math.abs(x - y) < .0001;

function build(r, detail, extra = []) {
  const signs = ['glass', 'pier', 'fascia', ...extra].map(kind => ({
    kind, wM: kind === 'glass' ? 1.35 : 2, hM: .3, page: 0, uv: [.1, .1, .9, .9],
  }));
  const f = F.buildFronts({ rows: [r], rings, value, detail, fronts: kit.fronts, materials,
    signs: { plans: new Map([[r.id, { signs }]]) } });
  const mesh = f.meshes.find(m => m.userData.part === 'parts');
  const { position, normal, color, uv } = mesh.geometry.attributes;
  const door = F.shopDoorOf(r), panes = [];
  let boarding = 0, corner = 0, rails = 0, bars = 0, blocks = 0;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), out = -position.getZ(i) - r.d / 2 - r.n;
    // the feet of the evenly spaced cornice brackets (two corners each)
    if (normal.getY(i) < -.2 && normal.getZ(i) < -.2 && [.6, .88].some(d => Math.abs(y - (r.h - d)) < .002)) blocks++;
    if (uv.getY(i) < .25 && uv.getX(i) < .5) {
      panes.push([x, y, out, uv.getX(i), uv.getY(i), color.getY(i), color.getZ(i)]);
    }
    if (uv.getY(i) <= .75 || Math.floor(uv.getX(i) * 4) !== 1) continue;
    if (near(out, .12) && y < 1) boarding++;
    if (near(out, .185) && y > 3) corner++;
    if (near(out, .069)) rails++;
    if (near(out, .066)) bars++;
    if (out > .06 && y < 2.4) assert.ok(Math.abs(x - door.x) >= door.half - .0001, 'clear door');
  }
  assert.deepEqual(mesh.userData.ranges.map(({ row, v0, v1 }) => [row.id, v0, v1]),
    [[r.id, 0, position.count - 1]], 'all joinery is in the fire range');
  const sign = f.meshes.find(m => m.userData.part === 'sign0');
  const letters = sign.geometry.attributes.position;
  assert.ok(near(-letters.getZ(sign.userData.signRanges.find(s => s.kind === 'glass').v0) - r.d / 2 - r.n, .072), 'window lettering stands over the bars');
  return { boarding, corner, rails, bars, panes, letters: letters.array,
    draws: f.meshes.length, triangles: f.census.triangles, blocks: blocks / 2 };
}

for (const [detail, n] of [['full', 0], ['light', 0], ['light', 85]]) {
  test(detail + ' frame shops at ' + n + ' m preserve trading windows and fit the old allowance', () => {
    const counts = new Set();
    for (let i = 0; i < 18; i++) {
      const r = shop('frame-' + i, [5.8, 7.5, 9.5][i % 3], n);
      // Same frame material, style seed and dimensions outside the frame_shop family.
      const control = build({ ...r, t: { ...t, id: 'control' } }, detail);
      const front = build(r, detail);
      assert.equal(control.boarding, 0);
      assert.equal(front.boarding, 8);
      assert.equal(front.corner, n ? 0 : 8);
      assert.equal(front.rails, n ? 0 : 8);
      counts.add(front.bars);
      assert.deepEqual(front.panes, control.panes, 'glass, door and room seeds');
      assert.deepEqual(front.letters, control.letters);
      assert.equal(front.draws, control.draws);
      // 2026-12-24 (the third smooth sweep): the allowance is the eight triangles a bracket cost when
      // the joinery was priced; past the near level it costs four, and the joinery costs what it did.
      assert.ok(control.blocks > 2 && front.blocks === 0);
      assert.ok(front.triangles <= control.triangles + 4 * control.blocks);
    }
    assert.deepEqual(counts, new Set(n ? [0] : [0, 16]));
  });
}

test('keep recorded fronts, frieze lettering, one-storey forms and masonry unchanged', () => {
  const r = shop('corner', 7.5, 0);
  for (const change of [{ wall: { building: {} } }, { wall: { cornice: 'heavy' } },
    { t: t.variants.find(v => v.half_storey), h: 4.2 }, { t: { ...t, material: 'brick' }, row: { facade: 'brick' } }]) {
    assert.equal(build({ ...r, ...change }, 'full').boarding, 0);
  }
  // Kevin, 2026-12-25: a frame store is boarded whatever face its placement kept from the form it
  // had before the Sanborn sheet's (city-fronts.js facadeOf)
  assert.equal(build({ ...r, row: { ...r.row, facade: 'brick' } }, 'full').boarding, 8);
  assert.equal(build(r, 'full', ['frieze']).boarding, 0);
});
