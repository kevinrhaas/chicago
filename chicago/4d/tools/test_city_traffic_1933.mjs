// T-4421. The 1933 South Side traffic keeps its rules with the Chicago Motor Coach buses and the
// cars that turn at corners: builds the real 1933 context in Node, runs the traffic five simulated
// minutes, and checks that
//   - double-deck buses run on Michigan Avenue and South Park Avenue, and cars turn at corners;
//   - no motor coach, car or truck overlaps another, moving or parked;
//   - T-4425: no streetcar overlaps anything either: streetcars hold for each other at the
//     corners, crossings and terminal crossovers (block signals), and no car is parked where a
//     streetcar's or a motor coach's body swings;
//   - nothing stands jammed: no vehicle is held more than 130 s (out of sight the round-1 traffic
//     moves a vehicle held two minutes on along its street; in sight nothing moves it, so a jam
//     in view is a deadlock and fails here).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { loadHeightfield } from './measure_anchors.mjs';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { createContext } = await import('../renderers/web/js/context.js');

const MINUTES = 5;
const dataBase = new URL('../data/', import.meta.url);
const scene = JSON.parse(await readFile(new URL('scenes/1933.json', dataBase), 'utf8'));
const field = await loadHeightfield(scene.terrain_epoch);
const dry = (e, n) => field.contains(e, n) && field.sample(e, n) > field.meta.water_surface_m;
const terrain = { surfaceHeight: field.sample, walkHeight: field.sample, isWater: (e, n) => !dry(e, n) };
const original = globalThis.fetch;
let city;
try {
  globalThis.fetch = async (url) => new Response(await readFile(url));
  city = await createContext({ sceneId: '1933', dataBase, terrain, detail: 'full' });
} finally { globalThis.fetch = original; }
const traffic = city.cityTraffic;
assert.ok(traffic, 'the 1933 city traffic is built');
const census = traffic.census();
const movers = traffic.vehicles.filter((v) => !v.parked);
const buses = movers.filter((v) => v.kind === 'bus');
for (const street of ['Michigan Avenue', 'South Park Avenue'])
  assert.ok(buses.filter((v) => v.label === street).length >= 3, `motor coaches on ${street}`);
assert.ok(census.turning >= 40, `cars turning at corners (${census.turning} routes)`);
assert.equal(movers.filter((v) => v.turns).length, census.turning, 'one car on each turning route');

// Two bodies overlap: oriented rectangles, by separating axes.
const corners = (v) => { const h = v.length / 2, w = v.half; return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => [v.e + a * h * v.u + b * w * v.v, v.n + a * h * v.v - b * w * v.u]); };
function overlap(a, b) {
  if (Math.hypot(a.e - b.e, a.n - b.n) > (a.length + b.length) / 2 + 3) return false;
  const A = corners(a), B = corners(b);
  for (const P of [A, B]) for (let i = 0; i < 2; i++) {
    const ax = P[i + 1][0] - P[i][0], ay = P[i + 1][1] - P[i][1];
    const pa = A.map((p) => p[0] * ax + p[1] * ay), pb = B.map((p) => p[0] * ax + p[1] * ay);
    if (Math.max(...pa) < Math.min(...pb) - 0.05 || Math.max(...pb) < Math.min(...pa) - 0.05) return false;
  }
  return true;
}
const camera = new THREE.PerspectiveCamera();
camera.position.set(1150, 2, 3700); camera.updateMatrixWorld();
const bad = new Map(), streetcar = new Set();
let worst = { stuck: 0 };
for (let i = 0; i < MINUTES * 60 * 5; i++) {
  traffic.update(0.2, camera);
  if (i % 5) continue;
  const grid = new Map();
  for (const v of traffic.vehicles) { const k = Math.floor(v.e / 30) + ',' + Math.floor(v.n / 30); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(v); }
  for (const v of movers) {
    if ((v.stuck ?? 0) > worst.stuck) worst = { stuck: v.stuck, where: `${v.id} at ${v.e.toFixed(0)}, ${v.n.toFixed(0)}` };
    const cx = Math.floor(v.e / 30), cy = Math.floor(v.n / 30);
    for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++) for (const o of grid.get(x + ',' + y) ?? []) {
      if (o === v || (!o.parked && o.id < v.id) || !overlap(v, o)) continue;
      const key = [v.id, o.id].sort().join(' & ');
      if (v.kind === 'streetcar' || o.kind === 'streetcar') streetcar.add(key);
      if (!bad.has(key)) bad.set(key, `${key} at ${v.e.toFixed(0)}, ${v.n.toFixed(0)} (${v.street})`);
    }
  }
}
assert.deepEqual([...bad.values()], [], 'no streetcar, motor coach, car or truck overlaps another');
assert.ok(traffic.blocks.length >= 20 && traffic.blocks.every((b) => b.fouls.size > 0), `streetcar blocks at the corners, crossings and crossovers (${traffic.blocks.length})`);
const jammed = movers.filter((v) => v.stuck > 60).map((v) => `${v.id} at ${v.e.toFixed(0)}, ${v.n.toFixed(0)}`);
assert.ok(worst.stuck <= 130, `no vehicle held over 130 s: ${worst.where} held ${worst.stuck?.toFixed(0)} s`);
// T-4572: the vehicles' budget. The near models were made rounder (wheels of 24 and 14 sides,
// spares, lamps, rounded radiator shells); the far and distant forms must stay as they were.
{
  const { vehicleModel1933 } = await import('../renderers/web/js/city-traffic-1933.js');
  const count = (kind, detail) => vehicleModel1933(kind, detail).getAttribute('position').count / 3;
  const ceiling = { sedan: [3700, 1600, 96, 36], coupe: [3700, 1600, 96, 36], truck: [4400, 1700, 96, 24], bus: [4400, 1650, 144, 96], streetcar: [2000, 1450, 72, 72] };
  for (const [kind, limits] of Object.entries(ceiling)) ['full', 'light', 'far', 'distant'].forEach((detail, i) => {
    const n = count(kind, detail);
    assert.ok(n > 0 && n <= limits[i], `${kind} ${detail}: ${n} triangles, at most ${limits[i]}`);
  });
}
city.dispose?.();
console.log(`test_city_traffic_1933: ${buses.length} motor coaches on Michigan and South Park, ${census.turning} cars turning at corners, `
  + `${movers.length} moving, ${traffic.blocks.length} streetcar blocks; ${MINUTES} min: nothing overlaps (${streetcar.size} streetcar overlaps); `
  + `longest hold ${worst.stuck.toFixed(0)} s; ${jammed.length} held a minute at the end`);
