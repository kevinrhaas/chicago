/** T-4915. Both ends of each split log close, and the seven later decks carry their own fitted timber. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export async function resolve(s, c, n) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return n(s, c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { buildWharfDeck } = await import('../renderers/web/js/crossings.js');
const { createWharves } = await import('../renderers/web/js/wharves.js');
const { createConfidenceView } = await import('../renderers/web/js/confidence.js');
const dataBase = new URL('../data/', import.meta.url);
const read = url => JSON.parse(fs.readFileSync(url, 'utf8'));
const wharf = read(new URL('boats/crossings_1812.json', dataBase)).wharves[0];
const theta = wharf.rotation_deg * Math.PI / 180;
const out = new THREE.Vector3(Math.sin(theta), 0, -Math.cos(theta));
const origin = new THREE.Vector3(wharf.e, 0, -wharf.n);
for (const coarse of [false, true]) {
  const { pos, nrm, col, conf } = buildWharfDeck(wharf, { coarse });
  const edges = new Map();
  let bank = 0, river = 0, bottom = 0;
  for (let i = 0; i < pos.length; i += 9) {
    const p = [0, 3, 6].map(j => new THREE.Vector3().fromArray(pos, i + j));
    const n = new THREE.Triangle(...p).getNormal(new THREE.Vector3());
    assert.ok(n.dot(new THREE.Vector3().fromArray(nrm, i)) > .999);
    if (Math.abs(n.dot(out)) > .999) {
      const v = p[0].clone().sub(origin).dot(out);
      if (v > wharf.v[1]) {
        assert.ok(n.dot(out) > 0, 'river end faces out');
        river++;
      } else {
        assert.ok(n.dot(out) < 0, 'heel faces the bank');
        bank++;
      }
    }
    if (n.y < -.7) {
      assert.ok(col[i] < .08, 'underside in shade');
      bottom++;
    }
    // Matching vertex coordinates alone can miss a reversed face or a T-junction.
    const keys = p.map(vertex => vertex.toArray().join(','));
    for (let j = 0; j < 3; j++) {
      const key = keys[j] + '/' + keys[(j + 1) % 3];
      assert.ok(!edges.has(key), 'edge used twice in the same direction');
      edges.set(key, keys[(j + 1) % 3] + '/' + keys[j]);
    }
  }
  for (const reverse of edges.values()) assert.ok(edges.has(reverse), 'open board edge');
  assert.ok(bank > 0 && bank === river && bottom >= bank);
  assert.ok(conf.every(level => level === 1));
  assert.ok(pos.length / 9 < (coarse ? 2000 : 6000));
  console.log('1812', coarse ? 'coarse' : 'fine', pos.length / 9, 'triangles', { bank, river, bottom });
}

const problems = [];
const originalFetch = globalThis.fetch;
let layer;
try {
  globalThis.fetch = async url => ({ ok: true, json: async () => read(url) });
  layer = await createWharves({ dataBase, terrain: { surfaceHeight: () => 0 },
    problems, confidence: createConfidenceView() });
} finally {
  globalThis.fetch = originalFetch;
}
assert.deepEqual(problems, []);
assert.equal(layer.wharves.length, 7);
assert.equal(layer.group.children.length, 1);
const [mesh] = layer.group.children;
const { position, wharfTimber: wood, _confidence } = mesh.geometry.attributes;
assert.equal(position.count, wood.count);
assert.equal(_confidence.count, position.count);
assert.ok(wood.array.every(Number.isFinite));
const shader = { ...THREE.ShaderLib.standard, uniforms: {} };
mesh.material.onBeforeCompile(shader);
assert.match(shader.vertexShader, /dockWood = wharfTimber/);
assert.match(shader.fragmentShader, /fwidth\(across\)/);
assert.match(shader.fragmentShader, /dockHeight/);
assert.match(shader.fragmentShader, /uConfMode/);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-4, `${a} vs ${b}`);
const distance = ([x, y], [u, v]) => Math.hypot(x - u, y - v);
let first = 0, count = 0;
for (const w of layer.wharves) {
  const { vertices, bents, deck_top_m: top, stair_treads: steps } = w._drawn;
  assert.equal(vertices, 36 * (1 + bents + 3 + steps), 'no extra faces');
  const quad = w.deck_quad_local_enu_m;
  const boards = Math.round(distance(quad[0], quad[1]) / .30);
  const span = distance(quad[0], quad[3]);
  count += boards;
  const joints = new Set();
  for (let j = 12; j < 30; j++) {
    const i = first + j;
    assert.equal(wood.getZ(i), +(j < 24), 'end grain only on cuts');
    joints.add(wood.getY(i));
    if (j >= 24) {
      near(Math.abs(wood.getX(i)), span / 2);
      near(position.getY(i), top);
    }
  }
  assert.deepEqual(joints, new Set([0, boards]));
  for (let k = 1; k <= bents; k++) {
    const i = first + k * 36;
    for (let j = i; j < i + 24; j++) near(wood.getY(j) * .24, position.getY(first + 30) - position.getY(j));
  }
  for (let k = 1; k <= 3; k++) {
    const i = first + (bents + k) * 36;
    near(wood.getX(i + 1) - wood.getX(i), position.getY(i + 1) - position.getY(i));
    assert.equal(wood.getZ(i), 0);
    assert.equal(wood.getZ(i + 24), 1);
  }
  const deck = layer.decks.find(d => d.id === w.structure_id + '__wharf');
  assert.deepEqual(deck.pts, quad);
  near(deck.y, top);
  const camera = new THREE.PerspectiveCamera();
  const x = (quad[0][0] + quad[2][0]) / 2, z = -(quad[0][1] + quad[2][1]) / 2;
  camera.position.set(x, 8, z);
  camera.up.set(0, 0, -1);
  camera.lookAt(x, 0, z);
  camera.updateMatrixWorld();
  const pick = layer.pickAt(null, camera);
  assert.equal(pick.id, w.structure_id);
  near(pick.point.y, top);
  first += vertices;
}
assert.equal(first, position.count);
console.log('1835 seven wharves, one draw,', count, 'boards,', first / 3, 'triangles');
layer.dispose();
