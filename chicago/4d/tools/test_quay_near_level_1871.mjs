// SPDX-License-Identifier: GPL-3.0-or-later
// The 1871 smooth sweep, third round (2026-12-24): the docks' casks, sacks, bales, dray wheels, posts
// and piles are drawn round near the eye (river-front-1871.js nearLevel) and plain in the merged cells.
//   node tools/test_quay_near_level_1871.mjs [--self-test]
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if (s==='three') return { url:'${vendor}three.module.js',shortCircuit:true };
  if (s.startsWith('three/addons/')) return { url:'${vendor}addons/'+s.slice(13),shortCircuit:true };
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { buildRiverFront, NEAR_CAP } = await import('../renderers/web/js/river-front-1871.js');
const read = (file) => JSON.parse(readFileSync(new URL('../data/context/' + file, import.meta.url)));
const decks = read('1871.json').walk_decks, { props } = read('1871/river_front_1871.json');
const all = new THREE.Frustum();
const eye = (e, n, y = 4.92) => { const c = new THREE.PerspectiveCamera(); c.position.set(e, y, -n); c.updateMatrixWorld(); return c; };
const live = (g) => { const a = g.index.array, out = []; for (let k = 0; k < Math.min(a.length, g.drawRange.count); k += 3) if (a[k] !== a[k + 1]) out.push([a[k], a[k + 1], a[k + 2]]); return out; };
const at = (attr, i) => new THREE.Vector3().fromBufferAttribute(attr, i);

// T-4922. Isolate a yard wagon facing along +x and probe the actual
// triangles. Its two bolsters must reach the underside from the hubs.
function checkDray(detail) {
  const dray = { ...props.yard.find(d => d.kind === 'wagon'), e: 0, n: 0, y: 0, heading_deg: 0 };
  const front = buildRiverFront({ props: { yard: [dray] }, detail });
  function checkMesh(g) {
    const p = g.attributes.position;
    const faces = live(g).map(face => face.map(i => at(p, i)));
    const hits = (origin, dir, distance) => {
      const ray = new THREE.Ray(new THREE.Vector3(...origin), new THREE.Vector3(...dir));
      return faces.some(face => {
        const q = ray.intersectTriangle(...face, true, new THREE.Vector3());
        return q && q.distanceTo(ray.origin) < distance;
      });
    };
    assert.ok(hits([0, .94, 0], [0, 1, 0], .011), 'closed floor from below');
    for (const [x, hub] of [[-1.15, .62], [1.2, .52]]) {
      for (const h of [hub, .8, .949]) {
        assert.ok(hits([x - .2, h, 0], [1, 0, 0], .2), 'bolster reaches the bed');
      }
      for (const s of [-1, 1]) {
        assert.ok(hits([x - .2, hub, s * .78], [1, 0, 0], .2), 'axle reaches each hub');
      }
    }
    for (const s of [-1, 1]) {
      assert.ok(faces.some(face => face.some(q => q.x > 4) && face.some(q =>
        q.x < 1.7 && q.y > .95 && q.y < 1.09 && Math.abs(q.z - s * .5) < .05)), 'shaft enters the floor');
    }
  }
  checkMesh(front.meshes[0].geometry);
  if (front.near) for (const d of [18, 3]) {
    front.update(eye(d, 0, 1.5), all);
    checkMesh(front.near.meshes[0].geometry);
  }
}

/** Every rule on one built front; `break_` spoils it first, for the self-test. */
function check(detail, spoil = null) {
  const front = buildRiverFront({ decks, props, detail });
  const cells = front.meshes.filter((m) => !m.userData.nearLevel), goods = cells.filter((m) => m.name.endsWith(':goods'));
  const before = goods.map((m) => m.geometry.index.array.slice());
  const same = () => goods.every((m, i) => m.geometry.index.array.every((v, k) => v === before[i][k]));
  assert.ok(front.near && front.near.meshes.length === 2 && front.near.meshes.every((m) => !m.visible), 'two near meshes, empty before the eye comes');
  const freight = [...props.freight.filter((f) => f.goods !== 'crates' && f.goods !== 'bales').slice(0, 60), ...props.yard.filter((y) => y.kind === 'wagon').slice(0, 20)];
  let most = 0, rounded = 0;
  for (const f of freight) {
    const cam = eye(f.e + 2.5, f.n + 2.5);
    front.update(cam, all, false);
    if (spoil === 'cap') front.near.meshes[0].userData.triangles += 1e6;
    if (spoil === 'fold') goods.forEach((m, i) => m.geometry.index.array.set(before[i]));
    const tri = front.near.meshes.reduce((s, m) => s + (m.visible ? m.userData.triangles : 0), 0);
    most = Math.max(most, tri);
    assert.ok(tri <= NEAR_CAP[detail], `the near level's cap: ${tri}`);
    if (front.near.shown.some((s) => s.level === 'close' && !s.dock)) rounded++;
    assert.ok(!same(), 'the pieces drawn near are folded out of their cells');
  }
  assert.equal(rounded, freight.length, 'a piece beside the eye is at its finest');
  // every near face looks out, on the side its corners' normals do
  let faces = 0, wrong = 0;
  for (const m of front.near.meshes) {
    const { position, normal } = m.geometry.attributes;
    for (const [a, b, c] of live(m.geometry)) {
      const A = at(position, a), nn = at(position, b).sub(A).cross(at(position, c).sub(A));
      if (nn.length() < 1e-7) continue;
      faces++; if (nn.dot(at(normal, a).add(at(normal, b)).add(at(normal, c))) < 0) wrong++;
    }
  }
  assert.ok(faces > 1000 && wrong / faces < 0.002, `near faces turned inside out: ${wrong} of ${faces}`);
  // the fire: a piece whose cell it has charred goes back to the cell; once restored, it is round again
  const f = freight[0], cam = eye(f.e + 2.5, f.n + 2.5);
  front.update(cam, all, false);
  const first = front.near.shown.filter((s) => !s.dock).length;
  const paint = goods.map((m) => m.geometry.attributes.color.array.slice());
  if (spoil !== 'fire') for (const m of goods) for (let i = 0; i < m.geometry.attributes.color.array.length; i++) m.geometry.attributes.color.array[i] *= 0.2;
  front.update(cam, all, true);
  assert.equal(front.near.shown.filter((s) => !s.dock).length, 0, 'a charred piece is left to the fire');
  assert.ok(same(), 'and its cell draws it');
  goods.forEach((m, i) => m.geometry.attributes.color.array.set(paint[i]));
  front.update(cam, all, false); front.update(eye(f.e + 4, f.n + 4), all, false); front.update(cam, all, false);
  assert.ok(first > 0 && front.near.shown.filter((s) => !s.dock).length > 0, 'the paint restored, the near level is back');
  front.update(eye(9000, 9000), all, false);
  assert.ok(same() && front.near.meshes.every((m) => !m.visible), 'away from the docks every cell is as it was laid');
  return { triangles: front.census.triangles, most };
}

if (process.argv.includes('--self-test')) {
  for (const spoil of ['cap', 'fold', 'fire']) assert.throws(() => check('full', spoil), undefined, `${spoil} not caught`);
  console.log('self-test: a burst cap, an unfolded cell and an unseen fire each fail');
} else {
  for (const detail of ['light', 'balanced', 'full']) checkDray(detail);
  // The merged cells draw less than before the second round (689,958 Full, 607,523 Balanced):
  // 854,934 and 680,030 after it, 567,499 now. The round shapes cost only what is near.
  for (const detail of ['full', 'balanced']) {
    const got = check(detail);
    assert.ok(got.triangles <= 568000, `${detail}: ${got.triangles} always-drawn triangles`);
    console.log(`${detail}: cells ${got.triangles} triangles, near level at most ${got.most} of ${NEAR_CAP[detail]}`);
  }
  const light = buildRiverFront({ decks, props, detail: 'light' });
  assert.equal(light.near, null);
  // 145,255 when this was written; T-4629 stood the reaper works and the rolling mill on the bank,
  // three more bank buildings for the river front to dress (521 of 518), which makes it 145,771.
  // The goods on railway tracks taken off, and the yards re-laid round the tracks (2026-12-25): 146,505.
  assert.equal(light.census.triangles, 146505, 'Light draws what it drew');
  console.log(`light: ${light.census.triangles} triangles, no near level`);
}
