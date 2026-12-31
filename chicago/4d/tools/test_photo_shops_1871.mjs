// SPDX-License-Identifier: GPL-3.0-or-later
// T-4380. Carbutt 55 and 139. Measure the actual triangles of a generic masonry front.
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
const t = kit.templates.find(x => x.id === 'commercial_4');
function shop(id, change = {}) {
  return { id, t, row: { facade: 'brick' }, wall: { awning: false }, e: 0, n: 0, w: t.width_m,
    h: t.eave_m, d: t.depth_m, base: 0, cos: 1, sin: 0, ...change };
}

function build(r, detail, board = false) {
  const signs = board ? [{ kind: 'frieze', wM: 8, page: 0, uv: [.1, .1, .9, .9] }] : [];
  const opts = { rows: [r], rings, value, detail };
  const f = F.buildFronts({ ...opts, fronts: kit.fronts, materials, signs: { plans: new Map([[r.id, { signs }]]) } });
  const mesh = f.meshes.find(m => m.userData.part === 'parts');
  const { position, normal, uv } = mesh.geometry.attributes;
  const [frame] = F.shopFrames(opts);
  const lip = (frame.gf - .7) * (1 - 202 / 256);
  const door = F.shopDoorOf(r);
  let brackets = 0, blocks = 0, lights = 0, sills = 0;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), o = -position.getZ(i) - r.d / 2 - r.n;
    // The feet of the consoles' sloped faces, dark attic panels, and the display sill's top.
    // 2026-12-24 (the third smooth sweep): every bracket is scrolled or tapered now, so a console is
    // told by its foot, 14 mm over the frieze's bottom edge where an evenly spaced bracket's is 20.
    if (normal.getY(i) < -.2 && normal.getZ(i) < -.2) for (const frieze of [.62, .9]) {
      if (Math.abs(y - (r.h - frieze + .014)) < .002) brackets++;
      if (Math.abs(y - (r.h - frieze + .02)) < .002) blocks++;
    }
    if (y > r.h - .95 && Math.abs(o - .23) < .001 && uv.getX(i) > .75) lights++;
    if (Math.abs(y - lip) < .001 && normal.getY(i) > .98) {
      sills++;
      assert.ok(Math.abs(door.x - x) >= door.half - 1e-5, 'no stone sill crosses the entrance');
      assert.ok(o <= .206, 'the sill stays behind the face of the pilaster');
    }
  }
  assert.deepEqual(mesh.userData.ranges.map(({ row, v0, v1 }) => [row.id, v0, v1]),
    [[r.id, 0, position.count - 1]], 'the fire can clear the whole front');
  return { brackets: brackets / 2, blocks: blocks / 2, lights: lights / 4, sills: sills / 4, triangles: f.census.triangles,
    draws: f.meshes.length, look: F.frontLooks(opts).get(r.id) };
}

for (const detail of ['full', 'light']) test(detail + ' combines consoles and sills without raising the allowance', () => {
  let paired = 0, lit = 0, plain = 0, compared = 0;
  for (let i = 0; i < 24; i++) {
    const id = 'parcel-' + i;
    const actual = build(shop(id), detail);
    if (!actual.brackets) { plain++; continue; }
    paired++;
    assert.equal(actual.brackets, t.front_bays * 2);
    assert.equal(actual.sills, t.front_bays - 1);
    if (actual.lights) {
      assert.equal(actual.lights, t.front_bays);
      lit++;
    }
    // Specifying the same cornice keeps its original evenly spaced brackets.
    // Compare only like with like, excluding a blocking course over the crown.
    if (actual.look.block > 0) continue;
    const original = build(shop(id, { wall: { awning: false, cornice: actual.look.cornice ?? 'plain' } }), detail);
    compared++;
    assert.equal(original.brackets, 0);
    assert.equal(actual.draws, original.draws);
    // The allowance is the eight triangles a plain bracket cost when the consoles were priced; it
    // costs four past the near level since the third smooth sweep, and the consoles still cost four.
    assert.ok(original.blocks > 2);
    assert.ok(actual.triangles <= original.triangles + 4 * original.blocks);
  }
  assert.ok(paired > lit && lit && plain && compared);
});

test('pictured, lettered, frame and distant phone fronts keep their former treatments', () => {
  const r = Array.from({ length: 16 }, (_, i) => shop('parcel-' + i)).find(r => build(r, 'light').lights);
  assert.ok(r);
  for (const opts of [{ wall: { building: {} } }, { wall: { attic: true } }, { t: { ...t, half_storey: true } },
    { row: { facade: 'frame' } }, { n: 85 }]) assert.equal(build({ ...r, ...opts }, 'light').brackets, 0);
  assert.equal(build(r, 'full', true).brackets, 0);
});
