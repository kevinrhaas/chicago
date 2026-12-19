#!/usr/bin/env node
// T-4380. Verify the rendered trim against the kit and the walked door.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return next(s, c);
}`)}`, import.meta.url);
import { formOf, levels, exteriorOpenings, LANDING } from '../interiors/lib/exterior.mjs';
const THREE = await import('three');
const { buildFronts } = await import('../renderers/web/js/city-fronts.js');
const read = p => JSON.parse(fs.readFileSync(new URL('../data/context/' + p, import.meta.url)));
const { templates, fronts } = read('1871/kit.json');
const materials = new Map(Object.keys(fronts.materials).map(k => [k, new THREE.MeshStandardMaterial()]));
const homes = read('1871.json').buildings.filter(b => b.kit in LANDING && b.row !== 'attached');
const kitOf = b => formOf(templates.find(t => t.id === b.kit), b);
const close = (x, y) => assert.ok(Math.abs(x - y) < .001, `${x} differs from ${y}`);

function front(b, detail = 'full', yard = false) {
  const t = kitOf(b), row = yard ? b : { ...b, yard_m: 0 };
  const r = { id: b.id, t, row, e: 0, n: 0, base: 0, w: b.width_m, d: b.depth_m, h: b.eave_m, cos: 1, sin: 0 };
  const { meshes, census } = buildFronts({ rows: [r], rings: { rings: [{ points: [[0, 0]] }] },
    fronts, materials, detail, value: (row, key, fallback) => row[key] ?? fallback });
  assert.equal(census.houses, 1);
  assert.equal(meshes.length, 2, 'one wall and one parts buffer');
  for (const mesh of meshes) {
    const pos = mesh.geometry.attributes.position;
    assert.ok(pos.array.every(Number.isFinite));
    const [owner] = mesh.userData.ranges;
    assert.equal(owner.row, r);
    assert.deepEqual([owner.v0, owner.v1], [0, pos.count - 1], 'all vertices follow the house in the fire');
  }
  const { position: p, uv, normal } = meshes.find(m => m.userData.part === 'parts').geometry.attributes;
  const vertices = cell => {
    const [col, row] = fronts.cells[cell], out = [];
    for (let i = 0; i < uv.count; i++) {
      if (Math.floor(uv.getX(i) * 4) !== col || Math.floor(uv.getY(i) * 4) !== row) continue;
      out.push({ x: p.getX(i), y: p.getY(i), o: -p.getZ(i) - r.d / 2, up: normal.getY(i) > .99 });
    }
    return out;
  };
  return { vertices, triangles: census.triangles };
}

test('houses at the extremes of each 1871 form keep their door, landing, sash and half-storey light', () => {
  const forms = new Map();
  for (const b of homes) {
    const t = kitOf(b);
    if (!forms.has(t)) forms.set(t, []);
    forms.get(t).push(b);
  }
  for (const [t, buildings] of forms) {
    const extremes = new Set();
    for (const key of ['width_m', 'depth_m', 'eave_m']) {
      buildings.sort((a, b) => a[key] - b[key]);
      extremes.add(buildings[0]); extremes.add(buildings.at(-1));
    }
    for (const b of extremes) {
      const door = exteriorOpenings(t, b).openings.find(o => o.side === 0 && o.kind === 'door');
      const floor = levels(t, b.eave_m)[0];
      const { vertices, triangles } = front(b);
      const leaf = vertices('house_door');
      assert.equal(leaf.length, 4);
      close(Math.min(...leaf.map(v => v.x)), door.edge[0][0]);
      close(Math.max(...leaf.map(v => v.x)), door.edge[1][0]);
      close(Math.min(...leaf.map(v => v.y)), floor + .02);
      assert.equal(vertices('sash').length, 4 * (t.storeys * t.front_bays - 1 + Number(!!t.gable_window)));
      if (t.front_bays === 4) {
        const landing = vertices('trim').filter(v => v.up && Math.abs(v.y - floor) < .001);
        close(Math.min(...landing.map(v => v.x)), 1.05 * b.width_m / t.width_m);
        assert.ok(Math.max(...landing.map(v => v.x)) > door.edge[1][0]);
        close(Math.max(...landing.map(v => v.o)), 1.1 * b.depth_m / t.depth_m);
      }
      if (t.roof === 'gable') {
        const peak = b.eave_m * (1 + t.rise_m / t.eave_m);
        close(Math.max(...vertices('trim').map(v => v.y)), peak);
      }
      if (t.gable_window) {
        const sz = b.depth_m / t.depth_m;
        const light = vertices('sash').filter(v => v.y > b.eave_m);
        assert.equal(light.length, 4);
        assert.ok(light.every(v => v.o > .03 * sz), 'clear the underlying attic window');
        assert.ok(vertices('trim').some(v => v.y > b.eave_m && v.y < b.eave_m + 1 && v.o > .12 * sz),
          'the drawn sill is clear of the kit sill');
      }
      const lite = front(b, 'light');
      assert.ok(lite.triangles <= triangles);
      assert.deepEqual(lite.vertices('house_door'), leaf);
      if (t.material === 'timber' && !b.facade) assert.ok(triangles < 300 && lite.triangles < 230);
      // T-4183: a villa drawn at the three and a half storeys a Sanborn sheet reads (its half
      // storey lit in the gable) has a storey of sash more than any other masonry front
      else assert.ok(triangles < 900 && lite.triangles < (t.half_storey && t.storeys >= 3 ? 700 : 500), `${b.id}: ${triangles} / ${lite.triangles} triangles`);
    }
  }
});

test('a narrow North Side frame house opens its paired blinds clear of every pane', () => {
  const b = homes.find(b => b.id === 'context1871_core_0051_004_n_15');
  for (const detail of ['full', 'light']) {
    const { vertices } = front(b, detail);
    const shutters = vertices('boards').filter(v => Math.abs(v.o - .152) < .001);
    const sash = vertices('sash');
    assert.ok(shutters.length >= 2 * sash.length);
    for (const v of shutters) {
      assert.ok(Math.abs(v.x) < b.width_m / 2);
      for (let i = 0; i < sash.length; i += 4) {
        const opening = sash.slice(i, i + 4);
        assert.ok(opening.every(p => p.x < v.x) || opening.every(p => p.x > v.x));
      }
    }
  }
});

test('the Wabash villa has a gallery over the door and a walk centered on the steps', () => {
  const b = homes.find(b => b.id === 'context1871_wabash_0209_089'), t = kitOf(b);
  const rail = front(b).vertices('iron');
  assert.ok(rail.length && rail.every(v => v.y > levels(t, b.eave_m)[1]));
  const path = front(b, 'full', true).vertices('flags');
  close(Math.min(...path.map(v => v.x)), -.7);
  close(Math.max(...path.map(v => v.x)), .7);
  close(Math.min(...path.map(v => v.o)), (1.1 + .3 * 5) * b.depth_m / t.depth_m);
});
