#!/usr/bin/env node
/**
 * T-3944 — the owner, 2026-12-01, under the State Street viaduct: "i cant walk under this
 * either and i would think i could?"
 *
 * The viaduct's deck is a context floor (sloped ribbons) and was the highest floor at every point
 * under it, so a walker on the street below met a 4.5 m step and stopped. A ribbon with a head's
 * height under it now says so (`clear_below_m`) and a walker below it is not lifted onto it; the
 * bents' posts are solid. Here, on the street's own height: along the North-Western's track from
 * west of State Street to east of it, under the high deck, the walk goes through; up the ramp from
 * the bridge the walk still climbs onto the deck; and walking into a bent's post line is held off
 * the posts.
 *
 *   node tools/test_viaduct_walk_1871.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return next(s, c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
const { createWalker } = await import('../renderers/web/js/walker.js');
const { createIntent } = await import('../renderers/web/js/controls/intent.js');
const { createCityContext, createContextFloorIndex } = await import('../renderers/web/js/city-context.js');
const { buildViaducts, profileAt } = await import('../renderers/web/js/viaduct-1871.js');

const doc = JSON.parse(fs.readFileSync(new URL('../data/context/1871/viaducts_1871.json', import.meta.url), 'utf8'));
const ROAD = 3.23;
const built = buildViaducts(doc, { roadY: ROAD, trackLaid: true });
assert.ok(built.floors.some((f) => f.clear_below_m > 0), 'the high deck says it can be walked under');
assert.ok(built.posts.length > 0, 'the tall bents hand their posts on as solid');
assert.equal(built.census.tracks, 1, 'the viaduct still counts its track');
assert.equal(built.meshes.filter((m) => m.name.endsWith(':iron')).length, 0,
  'with the railways laid, the viaduct draws no rails of its own');

const floors = createContextFloorIndex([...built.floors]);
const ground = { walkHeight: () => ROAD, surfaceHeight: () => ROAD, isWater: () => false };
const postRows = built.posts.map((p) => ({ id: 'post', pts: [[p.e - p.half, p.n - p.half], [p.e + p.half, p.n - p.half], [p.e + p.half, p.n + p.half], [p.e - p.half, p.n + p.half]] }));

// Exercise the city loader that actually adds those posts to the walker's index.
const urls = new Map([
  ['kit.json', { templates: [{ id: 'fixture', nodes: { far: 'far' } }], fronts: true }],
  ['rings.json', { viaducts: 'viaducts.json' }],
  ['viaducts.json', doc],
]);
const base = 'https://viaduct-test.invalid/';
const realFetch = globalThis.fetch;
const realLoad = GLTFLoader.prototype.loadAsync;
globalThis.fetch = (url) => {
  const response = urls.get(new URL(url).pathname.slice(1));
  return Promise.resolve(response ? Response.json(response) : new Response(null, { status: 404 }));
};
GLTFLoader.prototype.loadAsync = async () => {
  const scene = new THREE.Group();
  const geometry = new THREE.BoxGeometry();
  geometry.setAttribute('_confidence', new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count), 1));
  const far = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial());
  far.name = 'far';
  scene.add(far);
  return { scene };
};
try {
  const problems = [];
  const city = await createCityContext({ doc: { kit_definition: 'kit.json',
    detail_rings: 'rings.json', surface_heights_m: { road: ROAD } },
    dataBase: base, terrain: ground, detail: 'light', problems, trackLaid: true });
  assert.deepEqual(problems, [], 'the assembled city loads the viaduct without an initialization error');
  assert.equal(city.census.viaducts.tracks, 1);
  for (const { e, n, half } of built.posts) {
    assert.ok(city.footprintsNear(e, n).some(r => r.viaductPost && r.e === e && r.n === n));
    assert.ok(city.routeFeatures({ e0: e - half, e1: e + half, n0: n - half, n1: n + half })
      .footprints.some(r => r.id === 'viaduct-post'), 'the route planner sees each solid post');
  }
  city.dispose();
} finally {
  globalThis.fetch = realFetch;
  GLTFLoader.prototype.loadAsync = realLoad;
}

function walk(from, yawDeg, seconds) {
  const w = createWalker({ camera: new THREE.PerspectiveCamera(), terrain: ground, spawn: { local_e: from[0], local_n: from[1], yaw_deg: yawDeg } });
  w.setContextFloor((e, n, fromY) => floors.heightAt(e, n, fromY));
  w.setContextFootprints(() => postRows);
  w.resettle?.();
  const intent = createIntent();
  let top = -Infinity;
  for (let i = 0; i < seconds * 60; i++) { intent.forward = 1; w.update(1 / 60, intent); top = Math.max(top, w.state.groundY); }
  return { w, top };
}

const v = doc.viaducts[0];
// T-4921: look into each run from just beyond the final post, just above
// its head. The first visible timber must be a closed end over that post.
const light = buildViaducts(doc, { roadY: ROAD, lite: true, trackLaid: true });
for (const [mesh, pitch] of [[built.meshes[0], 2.4], [light.meshes[0], 3.6]]) {
  const [p, q] = v.axis, along = new THREE.Vector3(q[0] - p[0], 0, p[1] - q[1]);
  const len = along.length(), stops = [];
  along.normalize();
  for (let s = 0; s <= len; s += pitch) if (profileAt(v.profile, s) >= ROAD + 0.3) stops.push(s);
  for (const [s, dir] of [[stops[0], 1], [stops.at(-1), -1]]) for (const side of [-1, 1]) {
    const o = side * (v.width_m / 2 - 0.08);
    const end = new THREE.Vector3(p[0] - along.z * o, profileAt(v.profile, s) + 1.13, -p[1] + along.x * o);
    const eye = end.addScaledVector(along, s - dir * 2.1);
    const hit = new THREE.Raycaster(eye, along.clone().multiplyScalar(dir)).intersectObject(mesh)[0];
    assert.ok(hit && Math.abs(hit.distance - 2.1) < 0.01, `rail end at post ${s} m, side ${side}, pitch ${pitch}`);
  }
}

// 1. along the track at the street's height, under the deck, from west of State Street to east of it
const t = doc.tracks[0];
const n0 = t.line[0][1];
const [a] = v.axis;
{
  const { w, top } = walk([a[0] - 30, n0], 90, 30);
  assert.ok(w.state.e > a[0] + 25, `the walk under the viaduct goes through (reached E ${w.state.e.toFixed(1)})`);
  assert.ok(top < ROAD + 0.5, `the walker stays on the street under the deck (highest ${top.toFixed(2)} m)`);
}
// 2. up State Street from the bridge's end, the ramp still carries the walker onto the deck
{
  const [p, q] = v.axis; const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const yaw = (Math.atan2(q[0] - p[0], q[1] - p[1]) * 180) / Math.PI;
  const { top } = walk([p[0] + (q[0] - p[0]) / L * 1, p[1] + (q[1] - p[1]) / L * 1], yaw, 40);
  assert.ok(top > 7.0, `walking up the ramp still reaches the deck (highest ${top.toFixed(2)} m)`);
}
// 3. no walker ends inside a post
{
  const { w } = walk([a[0] - 30, n0 + 5.5], 90, 30);
  for (const p of built.posts) {
    assert.ok(Math.max(Math.abs(w.state.e - p.e), Math.abs(w.state.n - p.n)) > p.half - 1e-6, 'the walker is never inside a post');
  }
}
// 3. Kevin, 2026-12-11 (North State and North Water streets): "i saw this smokestack just penerate the
// walkway as i came over it". Every train way and switching run that passes under a viaduct clears its
// deck's underside, the tallest stack (train-stock-1871.js LOCO.stackTop) and a margin over its rail.
const { LOCO } = await import('../renderers/web/js/train-stock-1871.js');
const trains = JSON.parse(fs.readFileSync(new URL('../data/transport/trains_1871.json', import.meta.url), 'utf8'));
const STACK = Math.max(...Object.values(LOCO.stackTop)), MARGIN = 0.3, HALF_W = 1.4;
const paths = [...Object.entries(trains.ways ?? {}).map(([id, w]) => ({ id, ...w })), ...(trains.locals ?? [])];
let under = 0, tightest = Infinity;
for (const v of doc.viaducts) {
  const [a, b] = v.axis, len = Math.hypot(b[0] - a[0], b[1] - a[1]), ue = (b[0] - a[0]) / len, un = (b[1] - a[1]) / len;
  const deckD = v.deck_depth_m ?? 0.55;
  for (const p of paths) {
    for (let i = 1; i < (p.pts?.length ?? 0); i++) {
      const [p0, p1] = [p.pts[i - 1], p.pts[i]], seg = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      for (let k = 0; k <= Math.ceil(seg / 0.5); k++) {
        const f = seg > 0 ? Math.min(1, k * 0.5 / seg) : 0;
        const e = p0[0] + (p1[0] - p0[0]) * f, n = p0[1] + (p1[1] - p0[1]) * f, rail = p.y[i - 1] + (p.y[i] - p.y[i - 1]) * f;
        const s = (e - a[0]) * ue + (n - a[1]) * un, across = -(e - a[0]) * un + (n - a[1]) * ue;
        if (Math.abs(across) > v.width_m / 2 + HALF_W || s < -HALF_W || s > len + HALF_W) continue;
        let low = Infinity;
        for (let d = -HALF_W; d <= HALF_W; d += 0.35) low = Math.min(low, profileAt(v.profile, Math.max(0, Math.min(len, s + d))) - deckD);
        if (low <= ROAD + 0.05) continue;   // the deck is down at the street here: no train runs there
        under++;
        tightest = Math.min(tightest, low - rail - STACK);
        assert.ok(low >= rail + STACK + MARGIN,
          `${v.id}: ${p.id}'s track at (${e.toFixed(1)}, ${n.toFixed(1)}) passes ${(low - rail).toFixed(2)} m under its deck, short of a stack ${STACK} m tall and ${MARGIN} m to spare`);
      }
    }
  }
}
assert.ok(under > 0, 'the North Water Street run is measured under the State Street viaduct');
// Test the drawn timber too. A girder hung below the deck can strike a stack
// even when the bare profile clears it. The North Water run is east-west.
const local = trains.locals.find((l) => l.id === 'cnw_north_water');
const railY = Math.max(...local.y);
for (const mesh of [built.meshes[0], light.meshes[0]]) {
  for (let e = a[0] - 10; e <= a[0] + 10; e += 0.1) {
    if (built.heightAt(e, n0) === null) continue;
    const ray = new THREE.Raycaster(new THREE.Vector3(e, railY, -n0), new THREE.Vector3(0, 1, 0));
    const hit = ray.intersectObject(mesh)[0];
    assert.ok(hit && hit.distance >= STACK + MARGIN, `the drawn span clears the stack at E ${e}`);
    tightest = Math.min(tightest, hit.distance - STACK);
  }
}

console.log(`viaduct walk 1871 OK — ${built.posts.length} posts solid, ${built.floors.filter((f) => f.clear_below_m > 0).length} deck strips walkable under; ${under} track samples under a deck, the tightest stack ${tightest.toFixed(2)} m under its timbers`);
