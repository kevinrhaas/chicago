#!/usr/bin/env node
// The smoke over the 1871 works' stacks (T-4629): every stack data/landmarks/1871.json lists as
// smoking is a tower some scene structure's record marks so, with its top where the record puts it;
// the works the ticket names smoke; a column is whole from its first frame, stays over its stack,
// rises and goes down the wind, and fades out; a paused clock holds it still; nothing is drawn
// beyond the tier's range, when hidden (the fire), or past the draw's cap.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);

const THREE = await import('three');
const { RANGE_M, PUFFS, MIN_PUFFS, LIFE_S, WIND_TO_DEG, CAP, puffsOf, puffAt, createStackSmoke1871 } =
  await import('../renderers/web/js/stack-smoke-1871.js');

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const doc = read('data/landmarks/1871.json');
const stacks = doc.smoke_stacks ?? [];

// ---- the data: each listed stack is a tower its structure's record marks as smoking ---------------
assert.ok(stacks.length >= 3, 'the scene lists smoking stacks');
const scene = new Set(read('data/scenes/1871.json').structure_ids);
const DATUM = [447072.7, 4637395.8];
for (const s of stacks) {
  assert.ok(scene.has(s.structure), `${s.id}: its structure is in the 1871 scene`);
  const rec = read(`data/structures/${s.structure}.json`), ph = rec.phases.at(-1);
  const t = ph.form.composition.value.towers[Number(s.id.split(':')[1])];
  assert.ok(t?.smoke, `${s.id}: the record's tower is marked as smoking`);
  assert.equal(s.rate, t.smoke.rate);
  assert.ok(s.rate > 0 && s.rate <= 1, `${s.id}: rate ${s.rate}`);
  const th = (ph.position.rotation_deg ?? 0) * Math.PI / 180, [u, v] = t.at;
  const e = ph.position.utm_e - DATUM[0] + u * Math.cos(th) + v * Math.sin(th);
  const n = ph.position.utm_n - DATUM[1] - u * Math.sin(th) + v * Math.cos(th);
  assert.ok(Math.hypot(e - s.e, n - s.n) < 0.02, `${s.id}: stands where its record puts the tower`);
  const top = (t.z0 ?? 0) + t.stages.reduce((a, st) => a + st.h, 0);
  assert.ok(Math.abs(top - s.top_m) < 0.02 && s.top_m > 6, `${s.id}: its top is the tower's, ${s.top_m} m`);
}
for (const id of ['mccormick_reaper_works_1871', 'north_chicago_rolling_mill_1871']) {
  assert.ok(stacks.some((s) => s.structure === id), `${id} smokes`);
}
// the blast furnaces smoke hardest: they are never let go out, and the day is a Sunday
const furnace = stacks.filter((s) => /blast furnace$/.test(s.what));
assert.ok(furnace.length === 2 && furnace.every((s) => s.rate === 1), 'two blast furnaces at full smoke');
assert.ok(stacks.filter((s) => s.structure === 'mccormick_reaper_works_1871').every((s) => s.rate < 0.5), 'the reaper works\' fires are banked');

// ---- a column ---------------------------------------------------------------------------------------
const s0 = { id: 'x:0', e: 100, n: 200, top_m: 30, w_m: 2, rate: 1 };
const wind = [Math.sin(WIND_TO_DEG * Math.PI / 180), Math.cos(WIND_TO_DEG * Math.PI / 180)];
for (const tier of Object.keys(PUFFS)) {
  const n = puffsOf(1, tier);
  assert.equal(n, PUFFS[tier]);
  assert.equal(puffsOf(0.01, tier), MIN_PUFFS);
  for (const t of [0, 3.7, 500.25]) {
    const col = Array.from({ length: n }, (_, j) => puffAt(s0, 0, j, n, t, 40));
    // whole at any clock: puffs of every age, the youngest at the mouth, the oldest high and down the wind
    const young = col.reduce((a, b) => (a.shade < b.shade ? a : b)), old = col.reduce((a, b) => (a.shade > b.shade ? a : b));
    assert.ok(young.shade < 1.5 / n + 0.05 && old.shade > 1 - 1.5 / n - 0.05, `${tier}: ages span the column at t=${t}`);
    assert.ok(Math.hypot(young.x - 100, -young.z - 200) < 4 && young.y - 40 < 8, `${tier}: the youngest puff is at the stack's mouth`);
    const along = (old.x - 100) * wind[0] + (-old.z - 200) * wind[1];
    assert.ok(along > 20 && old.y - 40 > 15, `${tier}: the oldest puff has risen and gone down the wind (${along.toFixed(1)} m, ${(old.y - 40).toFixed(1)} m up)`);
    for (const q of col) {
      assert.ok(q.y >= 40 && q.y < 40 + 80, 'no puff below its stack\'s top or lost in the sky');
      assert.ok(q.alpha >= 0 && q.alpha <= 0.9 && q.size > 1 && q.size < 20);
      assert.ok(q.shade > 0.9 ? q.alpha < 0.05 : true, 'a puff is gone by the end of its life');
    }
    assert.ok(young.size < old.size, 'a puff widens as it ages');
  }
}
// a thin smoke is thinner and gone sooner than a furnace's
const thin = puffAt({ ...s0, rate: 0.25 }, 0, 0, 8, 2, 40), thick = puffAt(s0, 0, 0, 8, 2, 40);
assert.ok(thin.alpha < thick.alpha || thin.shade !== thick.shade);
assert.ok(LIFE_S > 8 && LIFE_S < 60);

// ---- the layer --------------------------------------------------------------------------------------
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }) }) };
let hidden = false, tier = 'full';
const layer = createStackSmoke1871({ stacks: () => stacks, groundAt: () => 180, detail: () => tier, hidden: () => hidden });
const mesh = layer.group.children[0];
assert.equal(layer.group.children.length, 1, 'one draw');
assert.ok(mesh.isInstancedMesh && !mesh.castShadow && mesh.material.depthWrite === false && mesh.material.transparent);
const camera = new THREE.PerspectiveCamera();
const mill = stacks.find((s) => s.structure === 'north_chicago_rolling_mill_1871');
camera.position.set(mill.e - 150, 182, -mill.n); camera.updateMatrixWorld();
layer.update(0.016, camera);
const full = layer.census();
assert.ok(full.near >= 5 && full.puffs > 0 && full.puffs <= CAP, `near the mill: ${full.near} stacks, ${full.puffs} puffs`);
assert.equal(mesh.count, full.puffs);
// every puff drawn stands over the terrain's height plus its stack's
const M = new THREE.Matrix4(), P = new THREE.Vector3();
for (let i = 0; i < mesh.count; i += 1) { mesh.getMatrixAt(i, M); P.setFromMatrixPosition(M); assert.ok(P.y > 180 + 14, 'a puff over its stack'); }
// paused: the column holds still
const before = Float32Array.from(mesh.instanceMatrix.array.slice(0, mesh.count * 16));
layer.update(0.5, camera, { paused: true });
assert.deepEqual(Float32Array.from(mesh.instanceMatrix.array.slice(0, mesh.count * 16)), before, 'a paused clock moves no smoke');
layer.update(0.1, camera);
assert.notDeepEqual(Float32Array.from(mesh.instanceMatrix.array.slice(0, mesh.count * 16)), before, 'a running clock does');

// T-4913: keep a visible part of the sparse Light column over the rim between releases.
// Isolate each stack without changing its index, which seeds the order of its puffs.
const size = new THREE.Vector3(), rimCamera = new THREE.PerspectiveCamera();
for (const [i, s] of stacks.entries()) {
  const isolated = [];
  isolated[i] = s;
  const top = 180 + s.top_m;
  rimCamera.position.set(s.e, 182, -s.n + 75);
  for (const detail of Object.keys(PUFFS)) {
    const plume = createStackSmoke1871({ stacks: () => isolated, groundAt: () => 180, detail: () => detail });
    const [draw] = plume.group.children, count = puffsOf(s.rate, detail);
    assert.equal(plume.group.children.length, 1);
    const dt = detail === 'light' ? 0.125 : 0.25;
    for (let t = 0; t <= LIFE_S; t += dt) {
      plume.update(t ? dt : 0, rimCamera);
      assert.equal(draw.count, count);
      let covered = false;
      for (let j = 0; j < count; j++) {
        draw.getMatrixAt(j, M);
        P.setFromMatrixPosition(M);
        size.setFromMatrixScale(M);
        const q = puffAt(s, i, j, count, t, top);
        const alpha = draw.geometry.getAttribute('aAlpha').getX(j);
        assert.equal(alpha, Math.fround(q.alpha), 'preserve puff opacity');
        assert.equal(size.x, Math.fround(q.size), 'preserve puff width');
        assert.ok(P.y >= top && size.y > 0 && size.y <= 2 * size.x, 'confine the stretch to two widths');
        if (detail !== 'light' || q.shade >= 0.5) {
          assert.ok(Math.hypot(P.x - q.x, P.y - q.y, P.z - q.z) < 0.001 && size.y === size.x,
            `${s.id}: only young Light puffs can change`);
        }
        // Worst side view. Exclude transparent corners and the soft outer edge of the radial map.
        const overhang = Math.max(0, Math.hypot(P.x - s.e, P.z + s.n) - s.w_m / 2);
        if (alpha > 0.05 && Math.hypot(overhang / size.x, (P.y - top) / size.y) < 0.45) covered = true;
      }
      if (detail === 'light') assert.ok(covered, `${s.id}: Light smoke detached from its rim at ${t} s`);
    }
    plume.dispose();
  }
}
// the lighter tiers keep fewer puffs, and nothing is drawn beyond a tier's range
tier = 'light'; layer.update(0.016, camera);
assert.ok(layer.census().puffs < full.puffs && layer.census().puffs > 0, 'Light keeps fewer puffs');
camera.position.set(mill.e - RANGE_M.light - 400, 182, -mill.n); layer.update(0.016, camera);
assert.equal(layer.census().puffs, 0, 'nothing beyond the range');
assert.equal(mesh.visible, false);
// hidden (the fire, the burnt district, reconstructions switched off): nothing
tier = 'full'; camera.position.set(mill.e - 150, 182, -mill.n); hidden = true; layer.update(0.016, camera);
assert.equal(layer.census().puffs, 0, 'no works smoke during the fire');
hidden = false; layer.update(0.016, camera);
assert.ok(layer.census().puffs > 0);
// T-4888: moving the eye across the cutoff should lose the column gradually, even with time held.
for (const tier of Object.keys(RANGE_M)) {
  const edge = createStackSmoke1871({ stacks: () => [furnace[0]], detail: () => tier });
  const plume = edge.group.children[0];
  const opacity = (distance) => {
    camera.position.set(furnace[0].e + distance, 2, -furnace[0].n);
    edge.update(0, camera, { paused: true });
    assert.equal(plume.count, distance > RANGE_M[tier] ? 0 : PUFFS[tier]);
    return plume.geometry.getAttribute('aAlpha').array.slice(0, plume.count);
  };
  const range = RANGE_M[tier], near = opacity(100);
  assert.ok(Math.max(...near) > 0.5);
  assert.deepEqual(opacity(0.9 * range), near, `${tier}: no dimming before the fade`);
  const midway = opacity(0.95 * range), last = opacity(range - 1);
  assert.ok(midway.every((a, i) => Math.abs(a - near[i] / 2) < 1e-6), `${tier}: half opacity halfway through`);
  assert.ok(Math.max(...last) < 0.002, `${tier}: no visible step in the final metre`);
  assert.ok(opacity(range).every((a) => a === 0), `${tier}: transparent before culling`);
  assert.equal(opacity(range + 0.01).length, 0);
  assert.deepEqual(opacity(100), near, `${tier}: the column returns on approach`);
  edge.dispose();
}
// the cap holds whatever the list
const many = createStackSmoke1871({ stacks: () => Array.from({ length: 80 }, (_, i) => ({ id: `m:${i}`, e: i, n: 0, top_m: 20, w_m: 1, rate: 1 })), groundAt: () => 0 });
many.update(0.016, Object.assign(new THREE.PerspectiveCamera(), {}));
assert.equal(many.census().puffs, CAP);
console.log(`stack smoke 1871: ${stacks.length} smoking stacks, ${full.puffs} puffs near the mill on Full: PASS`);
