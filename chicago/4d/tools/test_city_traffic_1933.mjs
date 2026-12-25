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
// T-4610: private cars pass the fair on the Inner Drive and use the Outer Drive; no truck does.
const boulevard = movers.filter((v) => v.drive);
assert.ok(boulevard.filter((v) => v.street === 'Inner Drive').length >= 90, 'cars on the Inner Drive');
assert.ok(boulevard.filter((v) => /^Outer Drive/.test(v.street)).length >= 35, 'cars on the Outer Drive');
assert.ok(boulevard.every((v) => v.kind !== 'truck' && !v.official), 'private cars only on the boulevards');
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
  // T-4589: the Light bodies' corners are turned in three steps, not two (two showed as flat
  // chamfers on a phone), their headlamps in 12 sides, and a wing gets a point where it creased:
  // a Light sedan is 1,783 (was 1,535), a truck 1,793 (1,645), the coach 1,735 (1,597). The
  // streetcar and the coach lost their box riders (the streetcar 1,548 and 1,100; the coach
  // 3,571 on Full).
  const ceiling = { sedan: [3700, 1800, 96, 36], coupe: [3700, 1800, 96, 36], truck: [4400, 1800, 96, 24], bus: [4400, 1750, 144, 96], streetcar: [2000, 1450, 72, 72] };
  for (const [kind, limits] of Object.entries(ceiling)) ['full', 'light', 'far', 'distant'].forEach((detail, i) => {
    const n = count(kind, detail);
    assert.ok(n > 0 && n <= limits[i], `${kind} ${detail}: ${n} triangles, at most ${limits[i]}`);
  });
}
// T-4589: people are never boxes. A near car, coupe or truck has its windows cut and glazed
// in a geometry of its own (the transparent draw) and a cabin behind them; the streetcar and
// the motor coach keep their dark panes and carry no box riders; and the drivers are figures
// of the shared people layer, drawn only once the people's store has been handed over.
{
  const { vehicleModel1933, vehicleGlass1933, lapUp, DRIVER_SEAT, DRIVERS } = await import('../renderers/web/js/city-traffic-1933.js');
  const T = await import('three');
  const panes = { sedan: 6, coupe: 4, truck: 3 };
  for (const detail of ['full', 'light']) {
    for (const [kind, n] of Object.entries(panes)) {
      const glass = vehicleGlass1933(kind, detail);
      assert.equal(glass?.getAttribute('position').count / 6, n, `${kind} ${detail}: ${n} panes of glass`);
      // nothing of the body stands in the windscreen's opening
      const P = vehicleModel1933(kind, detail).getAttribute('position'), G = glass.getAttribute('position');
      const x = G.getX(0), mid = [0, (G.getY(0) + G.getY(2)) / 2];   // the first pane is the windscreen: (x, z up, -y)
      let blocked = 0;
      for (let i = 0; i < P.count; i += 3) {
        const t = [0, 1, 2].map((k) => [P.getX(i + k), -P.getZ(i + k), P.getY(i + k)]);
        if (!t.every((v) => Math.abs(v[0] - x) < 0.03)) continue;
        const s = (a, b) => (b[1] - a[1]) * (mid[1] - a[2]) - (b[2] - a[2]) * (mid[0] - a[1]);
        const d = [s(t[0], t[1]), s(t[1], t[2]), s(t[2], t[0])];
        if (d.every((v) => v >= 0) || d.every((v) => v <= 0)) blocked++;
      }
      assert.equal(blocked, 0, `${kind} ${detail}: the windscreen's opening is cut`);
      assert.ok(DRIVER_SEAT[kind], `${kind}: a driver's seat`);
    }
    for (const kind of ['streetcar', 'bus']) assert.equal(vehicleGlass1933(kind, detail), null, `${kind}: dark panes`);
  }
  assert.ok(traffic.figures && typeof traffic.figures.attach === 'function' && !traffic.figures.ready, 'the drivers wait for the people');
  assert.ok(!traffic.group.children.some((m) => /drivers$/.test(m.name)), 'no box drivers');
  for (const kind of Object.keys(panes)) {
    const near = traffic.group.children.find((m) => m.name === `context:fair:city-traffic:${kind}:near`);
    const glass = traffic.group.children.find((m) => m.name === `context:fair:city-traffic:${kind}:near:glass`);
    assert.ok(glass && glass.instanceMatrix === near.instanceMatrix && glass.material.transparent && glass.count === near.count, `${kind}: its glass rides on the body's instances`);
  }
  assert.ok(DRIVERS.cap.light <= 4 && DRIVERS.reach.light <= 40, 'few figures on the phones');
  // lapUp keeps what reaches over the door and drops the rest with its material
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 0.1, 0, 0, 0.3, 0, 1, 0.3, 0, 0, 0.5, 0, 0, 0.1, 0, 1, 0.1, 0, 0, 0.25, 0], 3));
  g.setIndex([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  g.addGroup(0, 3, 0); g.addGroup(3, 3, 1); g.addGroup(6, 3, 2);
  const cut = lapUp({ geometry: g, materials: [{ name: 'legs' }, { name: 'coat' }, { name: 'lap' }] }, 0.2);
  assert.deepEqual(cut.materials.map((m) => m.name), ['coat', 'lap']);
  assert.deepEqual(cut.geometry.groups.map((x) => [x.start, x.count, x.materialIndex]), [[0, 3, 0], [3, 3, 1]]);
}
city.dispose?.();
console.log(`test_city_traffic_1933: ${buses.length} motor coaches on Michigan and South Park, ${census.turning} cars turning at corners, `
  + `${movers.length} moving, ${traffic.blocks.length} streetcar blocks; ${MINUTES} min: nothing overlaps (${streetcar.size} streetcar overlaps); `
  + `longest hold ${worst.stuck.toFixed(0)} s; ${jammed.length} held a minute at the end`);
