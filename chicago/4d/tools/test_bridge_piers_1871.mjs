#!/usr/bin/env node
/** The 1871 swing bridges' round stone pivot piers are drawn round (bridge-piers-1871.js).
 *
 * city_1871_emit.py writes each as a sixteen-sided prism with one normal a face; the renderer
 * re-turns it when the city's infrastructure is assembled. Held here, on the real bridges.glb and
 * the real 1871.json: every bridge's drum is found (so a change to the emitter's radius or layer
 * cannot silently leave them faceted), keeps its centre, radius, foot and top, has every wall
 * corner's normal straight out from its axis, a flat top, and the stone's world UVs; the rest piers
 * in the same part are not touched; `light` keeps the emitter's sixteen sides and its triangles.
 *
 *   node tools/test_bridge_piers_1871.mjs [--self-test]
 *
 * --self-test: the check must fail on drums left as baked, on a drum missed, and on walls whose
 * corners are not lit straight out from the axis. Exit 0 when every break fires.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { mergeGeometries } = await import('three/addons/utils/BufferGeometryUtils.js');
const { roundPivotPiers, PIER_SIDES, PIER_R_M, PIER_BAKED_SIDES } = await import('../renderers/web/js/bridge-piers-1871.js');

const SELF = process.argv.includes('--self-test');
const doc = JSON.parse(fs.readFileSync(new URL('../data/context/1871.json', import.meta.url), 'utf8'));
const pivots = doc.bridges.map((b) => b.center);
const glb = fs.readFileSync(new URL('../data/context/1871/bridges.glb', import.meta.url));
assert.equal(glb.readUInt32LE(0), 0x46546c67, 'bridges.glb is a GLB');
const jsonLength = glb.readUInt32LE(12);
const gltf = JSON.parse(glb.subarray(20, 20 + jsonLength).toString('utf8'));
const bin = glb.subarray(20 + jsonLength + 8);
const TYPES = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array };
const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3 };
function accessor(i) {
  const a = gltf.accessors[i], view = gltf.bufferViews[a.bufferView], T = TYPES[a.componentType];
  assert.ok(T, `accessor ${i}: a component type this test reads`);
  assert.ok(!view.byteStride, 'the emitter writes tight views');
  const offset = (view.byteOffset ?? 0) + (a.byteOffset ?? 0), n = a.count * SIZE[a.type];
  return new T(bin.buffer.slice(bin.byteOffset + offset, bin.byteOffset + offset + n * T.BYTES_PER_ELEMENT));
}
// The stone parts of the pier layer, as city-context.js hands them over: world metres, indexed.
const parts = [];
for (const node of gltf.nodes) {
  if (node.mesh == null || node.extras?.layer !== 'bridge_piers') continue;
  assert.ok(!node.translation && !node.rotation && !node.scale && !node.matrix, 'the pier nodes carry no transform');
  for (const prim of gltf.meshes[node.mesh].primitives) {
    if (gltf.materials[prim.material].name !== '1871_stone') continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(accessor(prim.attributes.POSITION), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(accessor(prim.attributes.NORMAL), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(accessor(prim.attributes.TEXCOORD_0), 2));
    g.setAttribute('_confidence', new THREE.BufferAttribute(accessor(prim.attributes._CONFIDENCE), 1));
    g.setIndex(new THREE.BufferAttribute(accessor(prim.indices), 1));
    parts.push(g);
  }
}
assert.ok(parts.length >= 10, `the pier layer's stone parts were read (${parts.length})`);
// A pier on a 500 m tile line lies in two of the file's meshes; alone, neither half is a drum.
const split = parts.filter((g) => roundPivotPiers(g, pivots, 40) === null).length;
const layer = mergeGeometries(parts, false);
assert.ok(layer?.index, 'the parts merge as city-context.js merges them');

const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} against ${b}`);
/** Every drum in `g` (the faces whose corners all stand on one pivot's circle), measured about its own axis. */
function drums(g) {
  const P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv.array, I = g.index.array;
  const found = new Map();
  let other = 0;
  for (let t = 0; t < I.length; t += 3) {
    const ks = [0, 1, 2].map((c) => pivots.findIndex((p) => Math.abs(Math.hypot(P[3 * I[t + c]] - p[0], P[3 * I[t + c] + 2] + p[1]) - PIER_R_M) <= 0.03));
    if (ks[0] < 0 || ks[1] !== ks[0] || ks[2] !== ks[0]) { other += 1; continue; }
    let d = found.get(ks[0]);
    if (!d) found.set(ks[0], d = { k: ks[0], faces: [], verts: new Set() });
    d.faces.push(t);
    for (let c = 0; c < 3; c++) d.verts.add(I[t + c]);
  }
  for (const d of found.values()) {
    // the plan's centre is rounded to the centimetre: the drum's axis is its own corners' mean
    let sx = 0, sz = 0;
    for (const v of d.verts) { sx += P[3 * v]; sz += P[3 * v + 2]; }
    const cx = sx / d.verts.size, cz = sz / d.verts.size;
    near(Math.hypot(cx - pivots[d.k][0], cz + pivots[d.k][1]), 0, 0.011, 'the drum stands on its bridge\'s centre');
    Object.assign(d, { cx, cz, triangles: d.faces.length, wall: 0, top: 0, y0: Infinity, y1: -Infinity, radial: 0, flat: 0, rim: [], uvOff: 0 });
    const rim = new Map();
    for (const t of d.faces) {
      const ys = [0, 1, 2].map((c) => P[3 * I[t + c] + 1]);
      for (let c = 0; c < 3; c++) {
        const v = I[t + c];
        const rx = P[3 * v] - cx, rz = P[3 * v + 2] - cz, r = Math.hypot(rx, rz);
        near(r, PIER_R_M, 0.002, 'a drum corner stands on the circle');
        d.y0 = Math.min(d.y0, ys[c]); d.y1 = Math.max(d.y1, ys[c]);
        rim.set(`${Math.round(P[3 * v] * 200)},${Math.round(P[3 * v + 2] * 200)}`, [P[3 * v], P[3 * v + 2]]);
        d.uvOff = Math.max(d.uvOff, Math.abs(U[2 * v] - P[3 * v] / 2), Math.abs(U[2 * v + 1] - P[3 * v + 2] / 2));
        const dot = (N[3 * v] * rx + N[3 * v + 2] * rz) / r;
        if (Math.abs(N[3 * v + 1]) < 1e-3 && dot > 0.99999) d.radial += 1;
        if (N[3 * v + 1] > 0.9999) d.flat += 1;
      }
      // a wall face has a corner at the foot; a top face has all three at the top
      if (Math.max(...ys) - Math.min(...ys) > 0.5) d.wall += 1; else d.top += 1;
    }
    d.rim = [...rim.values()];
  }
  return { found, other };
}

let seen = 0;
const bakedTriangles = 3 * PIER_BAKED_SIDES - 2;
/** The whole check, of `turn` (roundPivotPiers, or a broken one for the self-test). */
function check(turn, say = console.log) {
for (const level of ['full', 'balanced', 'light']) {
  const sides = PIER_SIDES[level];
  let piers = 0, delta = 0;
  for (const g of [layer]) {
    const before = drums(g);
    const made = turn(g, pivots, sides);
    if (!before.found.size) { assert.equal(made, null, 'a part with no drum is left alone'); continue; }
    assert.ok(made, 'a part with a drum is re-turned');
    const after = drums(made.geometry);
    assert.equal(after.other, before.other, `${level}: the rest piers keep their faces`);
    assert.equal(after.found.size, before.found.size);
    assert.equal(made.piers, before.found.size);
    for (const [k, b] of before.found) {
      const a = after.found.get(k);
      assert.equal(b.triangles, bakedTriangles, 'the emitter writes sixteen walls and their fan');
      assert.equal(b.radial, 0, 'as baked, no wall corner is shaded round (one normal a face)');
      assert.equal(a.wall, 2 * sides, `${level}: ${sides} walls`);
      assert.equal(a.top, sides - 2, `${level}: the top's fan`);
      assert.equal(a.rim.length, sides, `${level}: ${sides} corners round the rim`);
      assert.equal(a.radial, 6 * sides, `${level}: every wall corner's normal is straight out from the axis`);
      assert.equal(a.flat, 3 * (sides - 2), `${level}: the top keeps its flat normal`);
      near(a.y0, b.y0, 1e-4, 'the foot'); near(a.y1, b.y1, 1e-4, 'the top');
      assert.ok(a.uvOff < 1e-3 && b.uvOff < 1e-3, 'the stone keeps its world UVs');
      near(Math.hypot(a.cx - b.cx, a.cz - b.cz), 0, 1e-3, 'the axis');
      if (sides === PIER_BAKED_SIDES) for (const c of b.rim) assert.ok(a.rim.some((q) => Math.hypot(q[0] - c[0], q[1] - c[1]) < 2e-3), 'light keeps the emitter\'s own corners');
    }
    // every vertex is used, and the confidence channel is carried
    const used = new Set(made.geometry.index.array);
    assert.equal(used.size, made.geometry.attributes.position.count, 'no vertex is left over');
    assert.ok(made.geometry.attributes._confidence.array.every((v) => v === g.attributes._confidence.array[0]), 'confidence carried');
    // the new faces are wound to face out: each one's geometric normal agrees with its corners'
    const P = made.geometry.attributes.position.array, N = made.geometry.attributes.normal.array, I = made.geometry.index.array;
    for (let t = 0; t < I.length; t += 3) {
      const [a, b2, c] = [I[t], I[t + 1], I[t + 2]];
      const ux = P[3 * b2] - P[3 * a], uy = P[3 * b2 + 1] - P[3 * a + 1], uz = P[3 * b2 + 2] - P[3 * a + 2];
      const vx = P[3 * c] - P[3 * a], vy = P[3 * c + 1] - P[3 * a + 1], vz = P[3 * c + 2] - P[3 * a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      assert.ok(nx * N[3 * a] + ny * N[3 * a + 1] + nz * N[3 * a + 2] > 0, 'a face is wound to face the way its normal points');
    }
    piers += made.piers; delta += made.triangles;
  }
  assert.equal(piers, pivots.length, `${level}: every bridge's pivot pier is found (${piers} of ${pivots.length})`);
  assert.equal(delta, pivots.length * (3 * sides - 2 - bakedTriangles), `${level}: the triangles added`);
  seen = piers;
  say(`${level}: ${piers} pivot piers in ${sides} sides, ${delta >= 0 ? '+' : ''}${delta} triangles`);
}
}
assert.equal(PIER_SIDES.light, PIER_BAKED_SIDES, 'the phone tier keeps its triangles');
if (SELF) {
  // each break must fail the check: the drums left as the emitter wrote them; one bridge's drum
  // missed; the drums turned but lit one normal a face
  const breaks = [
    ['the drums left in their sixteen flat walls', (g) => ({ geometry: g.clone(), piers: pivots.length, triangles: 0 })],
    ['one bridge\'s drum missed', (g, p, sides) => roundPivotPiers(g, p.slice(1), sides)],
    ['the walls\' corners not lit straight out from the axis', (g, p, sides) => { const m = roundPivotPiers(g, p, sides); const n = m.geometry.attributes.normal.array; for (let k = 0; k < n.length; k += 3) { n[k] = 0; n[k + 1] = 1; n[k + 2] = 0; } return m; }],
  ];
  let ok = true;
  for (const [what, turn] of breaks) {
    let fired = null;
    try { check(turn, () => {}); } catch (error) { fired = String(error.message ?? error).split('\n')[0]; }
    if (fired) console.log(`  fires: ${what}: ${fired}`);
    else { console.error(`FAIL: self-test: ${what} did not fail the check`); ok = false; }
  }
  console.log(ok ? 'bridge piers 1871 self-test: every break fires' : 'bridge piers 1871 self-test: FAIL');
  process.exit(ok ? 0 : 1);
}
check(roundPivotPiers);
console.log(`bridge piers 1871: PASS (${seen} piers; ${split} of the file's ${parts.length} stone parts hold no whole drum)`);
