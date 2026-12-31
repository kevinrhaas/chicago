// T-4636: people at the South Side landmarks' doors, and on the Belgian Village's café chairs.
// The whole 1933 city is laid out and the people are measured against what is drawn: nobody within
// 0.25 m of a wall, step, rail, tree or lamp, nobody in a roadway, a way to every door left open,
// and every seated visitor on a chair that is drawn there.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { loadHeightfield } from './measure_anchors.mjs';

const root = new URL('../', import.meta.url), vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export function resolve(s,c,next){if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};return next(s,c);}`));
const T = await import('three');
const { createContext } = await import('../renderers/web/js/context.js');
const { createCityPeople1933, LANDMARK_DOORS } = await import('../renderers/web/js/city-people-1933.js');
const { villageTables1933, seatsOf, taken } = await import('../renderers/web/js/fair-sitters-1933.js');
const detail = process.argv.includes('--full') ? 'full' : 'light';
const dataBase = new URL('data/', root), scene = JSON.parse(await readFile(new URL('scenes/1933.json', dataBase)));
const field = await loadHeightfield(scene.terrain_epoch);
const terrain = { surfaceHeight: field.sample, walkHeight: field.sample, isWater: (e, n) => !field.contains(e, n) || field.sample(e, n) <= field.meta.water_surface_m };
const net = globalThis.fetch;
globalThis.fetch = async (u) => new Response(await readFile(u));
const city = await createContext({ sceneId: '1933', dataBase, terrain, detail });
globalThis.fetch = net;
city.group.updateMatrixWorld(true);

const crowd = createCityPeople1933(() => 9.25, city.cityTraffic);
const doors = crowd.people.filter((p) => p.cityKind === 'door');
const places = [...LANDMARK_DOORS.map((d) => [d.id, d.e, d.n]), ['victory', 1690, -6212]];
const count = {};
for (const [id] of places) {
  const mine = doors.filter((p) => new RegExp(`^door-${id}-[a-z\\d]`).test(p.record.id));
  count[id] = { standing: mine.filter((p) => !p.path).length, walking: mine.filter((p) => p.path).length };
}
console.log(JSON.stringify(count));

// The drawn triangles near a set of points, between the knee and the crown.
function* triangles(centres, reach) {
  const v = [0, 1, 2].map(() => new T.Vector3()), m = new T.Matrix4(), box = new T.Box3(), found = [];
  city.group.traverse((mesh) => {
    if (!mesh.isMesh || mesh.isSkinnedMesh || !mesh.geometry.attributes.position) return;
    const g = mesh.geometry, p = g.attributes.position;
    if (!g.boundingBox) g.computeBoundingBox();
    for (let i = 0; i < (mesh.isInstancedMesh ? mesh.count : 1); i++) {
      if (mesh.isInstancedMesh) { mesh.getMatrixAt(i, m); m.premultiply(mesh.matrixWorld); } else m.copy(mesh.matrixWorld);
      box.copy(g.boundingBox).applyMatrix4(m);
      const hit = centres.filter(([, e, n]) => box.max.x > e - reach && box.min.x < e + reach && -box.min.z > n - reach && -box.max.z < n + reach);
      if (!hit.length || box.max.y < 0.3) continue;
      for (let j = 0; j < (g.index?.count ?? p.count); j += 3) {
        for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(p, g.index ? g.index.getX(j + k) : j + k).applyMatrix4(m);
        const tri = v.map((q) => [q.x, -q.z]), x0 = Math.min(...tri.map((q) => q[0])), x1 = Math.max(...tri.map((q) => q[0])), y0 = Math.min(...tri.map((q) => q[1])), y1 = Math.max(...tri.map((q) => q[1]));
        if (!hit.some(([, e, n]) => x1 > e - reach && x0 < e + reach && y1 > n - reach && y0 < n + reach)) continue;
        found.push({ tri, x0, x1, y0, y1, lo: Math.min(v[0].y, v[1].y, v[2].y), hi: Math.max(v[0].y, v[1].y, v[2].y), name: mesh.name });
      }
    }
  });
  yield* found;
}
const far = (e, n, tri) => {
  let d = Infinity, side = 0, inn = true;
  for (let i = 0; i < 3; i++) {
    const [x, y] = tri[i], [u, w] = tri[(i + 1) % 3], ax = u - x, ay = w - y, f = Math.max(0, Math.min(1, ((e - x) * ax + (n - y) * ay) / (ax * ax + ay * ay || 1)));
    d = Math.min(d, Math.hypot(e - x - ax * f, n - y - ay * f));
    const c = Math.sign(ax * (n - y) - ay * (e - x)); if (c && side && c !== side) inn = false; if (c) side = c;
  }
  return inn && side ? 0 : d;
};

const cells = new Map(), key = (x, y) => x * 100000 + y;
for (const p of doors) {
  const path = p.path ?? [[p.at.e, p.at.n]];
  for (let i = 0; i < path.length; i++) {
    const [e, n] = path[Math.max(0, i - 1)], [x, y] = path[i], steps = i ? Math.ceil(Math.hypot(x - e, y - n) / 0.5) : 1;
    for (let j = 1; j <= steps; j++) {
      const q = [e + (x - e) * j / steps, n + (y - n) * j / steps, p.record.id], k = key(Math.floor(q[0] / 4), Math.floor(q[1] / 4));
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(q);
      assert.ok(!terrain.isWater(q[0], q[1]), q[2] + ' in the lake');
    }
  }
}
const hits = new Map();
for (const t of triangles(places, 48)) {
  if (t.x1 - t.x0 > 200 || t.y1 - t.y0 > 200) continue;
  for (let x = Math.floor((t.x0 - 0.25) / 4); x <= Math.floor((t.x1 + 0.25) / 4); x++) for (let y = Math.floor((t.y0 - 0.25) / 4); y <= Math.floor((t.y1 + 0.25) / 4); y++) {
    for (const [e, n, id] of cells.get(key(x, y)) ?? []) {
      const foot = field.sample(e, n);
      if (t.hi < foot + 0.35 || t.lo > foot + 1.8 || far(e, n, t.tri) >= 0.25) continue;
      const k = id + ' in ' + t.name;
      if (!hits.has(k)) hits.set(k, [e.toFixed(1), n.toFixed(1), t.lo.toFixed(2), t.hi.toFixed(2)].join(' '));
    }
  }
}
console.log(hits.size, 'hits');
for (const h of [...hits].slice(0, 40)) console.log(' ', h.join(' @ '));

// Nobody standing is in a roadway (5.25 m either side of the centreline).
const road = [];
for (const p of doors) if (!p.path) for (const s of city.cityTraffic.network.pieces) if (s.kind === 'public')
  for (const q of s.line.pts) if (Math.hypot(q[0] - p.at.e, q[1] - p.at.n) < 5.25) { road.push(p.record.id); break; }
console.log('in a road', [...new Set(road)].join(' ') || 'none');

// Every village chair is drawn where its sitter sits.
assert.equal(seatsOf([], [], detail).length, 0, 'no village tables without the fair');
const pergola = city.doc.fair_districts.flatMap((d) => d.buildings).filter((b) => b.id === 'leif_eriksen_concession');
const seats = seatsOf([], pergola, detail).filter((s) => s.key.startsWith('village:'));
const village = [];
{
  const n = detail === 'light' ? 3 : 4;
  for (const [i, [e, nn, spin]] of villageTables1933.entries()) for (let k = 0; k < n; k++) village.push([`${i}:${k}`, e + 0.92 * Math.cos(spin + 2 * Math.PI * k / n), nn + 0.92 * Math.sin(spin + 2 * Math.PI * k / n)]);
}
const floor = city.decks.find((d) => d.id === 'belgian_village_1933:floor').y, seated = new Set();
for (const t of triangles(village, 0.05)) if (t.hi - t.lo < 0.02 && Math.abs(t.hi - floor - 0.47) < 0.04)
  for (const [id, e, n] of village) if (far(e, n, t.tri) < 0.06) seated.add(id);
console.log(seated.size, 'of', village.length, 'village chairs found');

assert.equal(hits.size, 0, 'people in what is drawn');
assert.equal(road.length, 0, 'people in the road');
for (const [id, c] of Object.entries(count)) assert.ok(c.standing >= 2 && c.standing + c.walking >= 3, `${id} has ${JSON.stringify(c)}`);
assert.equal(seated.size, village.length, 'a sitter without a chair');
assert.equal(seats.length, village.length);
const sitting = taken(seats).length;
assert.ok(sitting >= 9 && sitting <= village.length - 6, sitting + ' at the village tables');
for (const s of seats) {   // each faces its own table
  const a = s.heading * Math.PI / 180, d = Math.hypot(s.at[0] - s.e, s.at[1] - s.n);
  assert.ok((Math.sin(a) * (s.at[0] - s.e) + Math.cos(a) * (s.at[1] - s.n)) / d > 0.99, s.key + ' turned away');
}
console.log(sitting, 'of', seats.length, 'chairs taken');
city.dispose();
console.log('PASS city doors 1933');
process.exit(0);
