#!/usr/bin/env node
/** The 1871 swing bridges' bowed chords, rods and lamp posts are drawn as curves (bridge-curves-1871.js).
 *
 * Held on the real bridges.glb and 1871.json: every bridge's members are found whole and taken out of
 * the merged timber and iron, nothing else is; the far level has the triangles that were taken, on the
 * baked members' own corners, and no more; each arch corner is lit square to the arch and each rod's
 * straight out from its axis, wound to face the way it is lit; only bridges in view are sent, and
 * only the nearest within reach are finer, with Light's near bridge no dearer than its figure below.
 *
 *   node tools/test_bridge_curves_1871.mjs [--self-test]    (exit 0 when every break fires)
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url);
registerHooks({ resolve(s, c, next) {
  if (s === 'three') return { url: new URL('three.module.js', vendor).href, shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: new URL(s.slice(6), vendor).href, shortCircuit: true };
  return next(s, c);
} });
const THREE = await import('three');
const { mergeGeometries } = await import('three/addons/utils/BufferGeometryUtils.js');
const { takeBridgeCurves, bridgeCurveMesh, bridgeCurves, bowstring, BRIDGE_CURVES } = await import('../renderers/web/js/bridge-curves-1871.js');
const { swingBridgeRows, buildSpanGeometry } = await import('../renderers/web/js/swing-bridges-1871.js');

const doc = JSON.parse(fs.readFileSync(new URL('../data/context/1871.json', import.meta.url), 'utf8'));
const rows = swingBridgeRows(doc);
const glb = fs.readFileSync(new URL('../data/context/1871/bridges.glb', import.meta.url));
const jsonLength = glb.readUInt32LE(12), gltf = JSON.parse(glb.subarray(20, 20 + jsonLength).toString('utf8')), bin = glb.subarray(28 + jsonLength);
const TYPES = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }, SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3 };
const accessor = (i) => {
  const a = gltf.accessors[i], at = (gltf.bufferViews[a.bufferView].byteOffset ?? 0) + (a.byteOffset ?? 0), T = TYPES[a.componentType], n = a.count * SIZE[a.type];
  return new THREE.BufferAttribute(new T(bin.buffer.slice(bin.byteOffset + at, bin.byteOffset + at + n * T.BYTES_PER_ELEMENT)), SIZE[a.type]);
};
/** The whole file's `kind`, merged as city-context.js merges it (every layer but the shadow-casting decks). */
function merged(kind) {
  const parts = [];
  for (const node of gltf.nodes) {
    if (node.mesh == null || node.extras?.layer === 'bridges') continue;
    for (const prim of gltf.meshes[node.mesh].primitives) {
      if (gltf.materials[prim.material].name !== `1871_${kind}`) continue;
      const g = new THREE.BufferGeometry(), A = prim.attributes;
      for (const [name, i] of [['position', A.POSITION], ['normal', A.NORMAL], ['uv', A.TEXCOORD_0], ['_confidence', A._CONFIDENCE]]) g.setAttribute(name, accessor(i));
      parts.push(g.setIndex(accessor(prim.indices)));
    }
  }
  return mergeGeometries(parts, false);
}
const tris = (g) => (g.drawRange.count === Infinity ? g.index.count : g.drawRange.count) / 3;
const baked = Object.fromEntries(['timber', 'iron'].map((k) => [k, merged(k)]));

function check(make, say = console.log) {
  for (const kind of ['timber', 'iron']) {
    const whole = baked[kind], took = takeBridgeCurves(whole, rows, kind);
    assert.ok(took, `${kind}: members found`);
    const bowed = rows.filter((r) => !r.iron), want = kind === 'timber' ? bowed.length : rows.length;
    assert.equal(took.taken.size, want, `${kind}: every bridge that has them (${took.taken.size} of ${want})`);
    const expected = kind === 'timber' ? bowed.reduce((s, r) => s + 16 * bowstring(r.span).panels, 0)
      : rows.length * 32 + bowed.reduce((s, r) => s + 16 * (bowstring(r.span).panels - 1), 0);
    assert.equal(took.triangles, expected, `${kind}: exactly the chords, or the rods and lamp posts, are taken`);
    assert.equal(tris(took.geometry), tris(whole) - expected, `${kind}: every other face stays`);
    for (const detail of ['full', 'balanced', 'light']) {
      const mesh = make(took.taken, kind, new THREE.MeshBasicMaterial(), detail), g = mesh.geometry, P = g.attributes.position, N = g.attributes.normal, lv = BRIDGE_CURVES[detail];
      const all = mesh.selectBridges(null, { x: 1e6, y: 0, z: 1e6 });
      assert.equal(all, expected, `${detail} ${kind}: far off, no triangle more than was baked`);
      // each far corner stands on a baked one (the emitter's upright bars lie square to the map, these to the deck)
      const cells = new Map(), W = whole.attributes.position, q = (x, y, z) => `${Math.round(x * 4)},${Math.round(y * 4)},${Math.round(z * 4)}`;
      for (let i = 0; i < W.count; i++) { const k = q(W.getX(i), W.getY(i), W.getZ(i)); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(i); }
      let worst = 0;
      for (let k = 0; k < g.drawRange.count; k += 7) {
        const v = g.index.getX(k), a = [P.getX(v), P.getY(v), P.getZ(v)];
        let d = Infinity;
        for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) for (const i of cells.get(q(a[0] + x / 4, a[1] + y / 4, a[2] + z / 4)) ?? []) d = Math.min(d, Math.hypot(W.getX(i) - a[0], W.getY(i) - a[1], W.getZ(i) - a[2]));
        worst = Math.max(worst, d);
      }
      assert.ok(worst < (kind === 'iron' ? 0.045 : 0.03), `${detail} ${kind}: the far level stands on the baked corners (${worst.toFixed(3)} m)`);
      // on a bridge: it and at most `near` are finer
      const clark = rows.find((r) => r.id === 'clark_street_bridge');
      const on = mesh.selectBridges(null, { x: clark.c[0], y: clark.y + 1.6, z: -clark.c[1] });
      assert.equal(mesh.userData.near >= 1 && mesh.userData.near <= lv.near, true, `${detail}: ${mesh.userData.near} near`);
      let lone = 0;
      bridgeCurves(clark, (k, p) => { if (k === kind) lone += p.length - 2; }, { ...lv, caps: true });
      assert.ok(on - all <= lv.near * lone, `${detail} ${kind}: at most ${lv.near} finer`);
      assert.ok(detail !== 'light' || on - all <= 400, `light ${kind}: +${on - all}`);
      // every face is wound the way it is lit, and its normals are unit
      for (let k = 0; k < g.drawRange.count; k += 3) {
        const [a, b, c] = [0, 1, 2].map((j) => new THREE.Vector3().fromBufferAttribute(P, g.index.getX(k + j)));
        const f = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
        for (let j = 0; j < 3; j++) {
          const n = new THREE.Vector3().fromBufferAttribute(N, g.index.getX(k + j));
          assert.ok(Math.abs(n.length() - 1) < 0.02 && n.dot(f) > (kind === 'iron' ? 0.7 : 0.98), `${detail} ${kind}: a corner lit off its face (${n.dot(f).toFixed(2)})`);
        }
      }
      if (kind === 'timber' && lv.sub > 1) {
        // the near arch bends no more than a third of a panel's kink at any joint
        const turn = (sub) => { const b = bowstring(clark.span), s = 2 * b.half / (b.panels * sub); return Math.atan((b.at(-s) + b.at(s) - 2 * b.at(0)) / -s); };
        assert.ok(turn(lv.sub) < turn(1) / (lv.sub * 0.9), `${detail}: the arch is cut finer near`);
      }
      // out of view, nothing is sent
      const away = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().makePerspective(-1, 1, 1, -1, 1, 5));
      assert.equal(mesh.selectBridges(away, { x: 0, y: 500, z: 0 }), 0, `${detail} ${kind}: no bridge in view, nothing drawn`);
      assert.equal(mesh.visible, false);
      say(`${detail} ${kind}: ${took.taken.size} bridges, ${all} triangles far, +${on - all} standing on Clark Street bridge`);
    }
  }
}
if (process.argv.includes('--self-test')) {
  const breaks = [
    ['a far level finer than what was baked', (r, k, m) => bridgeCurveMesh(new Set([...r, [...r][0]].map((x, i) => (i ? x : { ...x }))), k, m, 'full')],
    ['a mesh lit one way', (...a) => { const m = bridgeCurveMesh(...a); const n = m.geometry.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); return m; }],
    ['bridges sent out of view', (...a) => { const m = bridgeCurveMesh(...a), f = m.selectBridges; m.selectBridges = (_, e) => f(null, e); return m; }],
  ];
  let ok = true;
  for (const [what, make] of breaks) {
    let fired = null;
    try { check(make, () => {}); } catch (e) { fired = String(e.message).split('\n')[0]; }
    console.log(fired ? `  fires: ${what}: ${fired}` : `FAIL: self-test: ${what} did not fail the check`);
    ok &&= !!fired;
  }
  process.exit(ok ? 0 : 1);
}
// T-4943. All four lamps must stay put when the moving span replaces the baked deck.
// Check the post tip and each tier of bridge_dress's lantern in the span's local frame.
for (const r of rows) {
  const g = buildSpanGeometry(r), p = g.attributes.position;
  for (const end of [-1, 1]) for (const side of [-1, 1]) {
    const t = end * (r.span / 2 - 0.6), off = side * (r.W / 2 - 0.35), corners = new Set();
    let ring = 0;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) - t, z = p.getZ(i) - off, h = p.getY(i) - r.y;
      if (Math.abs(x) > 0.2 || Math.abs(z) > 0.2 || h < 3) continue;
      if (Math.abs(h - 3.1) < 0.001) ring = Math.max(ring, Math.hypot(x, z));
      corners.add([x, h, z].map(v => Math.round(v * 1000)).join());
    }
    assert.ok(ring > 0 && ring < 0.06, `${r.id}: lamp post ends inside the foot`);
    for (const [base, top, halfWidth] of [[3050, 3170, 160], [3170, 3590, 130], [3590, 3690, 180]]) {
      for (const x of [-halfWidth, halfWidth]) for (const z of [-halfWidth, halfWidth]) for (const y of [base, top])
        assert.ok(corners.has([x, y, z].join()), `${r.id}: lamp at ${t}, ${off} missing a corner at ${y} mm`);
    }
  }
  g.dispose();
}
check(bridgeCurveMesh);
console.log('bridge curves 1871: PASS');
