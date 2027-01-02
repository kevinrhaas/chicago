// SPDX-License-Identifier: GPL-3.0-or-later
// T-4739 (People H26 follow-up: "the 1904 ridden horse floats above the road"). Every ridden
// horse's hooves on the ground riding.js stands it on, in every riding year, not only 1904.
//
// The real horse (the driven teams' current26 GLB, CPU-skinned) is walked and trotted along
// every town rider's whole round in 1812, 1835 and 1904 (a stride every ~15 m, 12 frames a
// stride), and stood at every saddle horse's spot, placed with riding.js placeSaddleHorse on
// that year's saddle ground (riding.js saddleGround: the drawn carriageway in 1904, the figure
// floor elsewhere). Each hoof's skinned vertices near its bottom are read against the ground
// under each vertex. Per year (LIMITS):
//
//  - at a walk or a stand the lowest hoof touches (stands no more than `float` clear: the horse
//    does not float), and no hoof the gait has down stands more than `planted` clear;
//  - no hoof, at any pace, goes more than `sink` into the ground;
//  - in 1904 every rider's hoof is on the drawn carriageway (lay_town_riders.mjs: 1.5 m right of the
//    carriage, not 2.5, where the groom rode 30 m of the parkway and both cut the kerb corners).
//
// Before T-4739 (dev 51c1561862): 1904 hooves up to 229 mm into a kerb corner and a trot's
// lowest hoof 49 mm clear of the road; 1835 up to 34 mm in and a walk's lowest hoof 14 mm clear.
//
// Limits, said plainly: Node only. 1812 and 1835 are read on the terrain heightfield alone:
// the decks, plank walks and yards' laid earth that main.js's figure floor adds are not built
// here, so a horse half on a plank walk is not exercised. 1835's worst is a rigid horse across
// an 8% cross-fall (no roll). 1904's carriageway is the drawn street triangles (street-grid.js),
// as the game reads them. No browser, GPU or device.
//
//   node tools/test_saddle_hoof_ground.mjs            check (gate)
//   node tools/test_saddle_hoof_ground.mjs --report   print the measured numbers as JSON
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';

const here = new URL('../', import.meta.url);
const read = rel => fs.readFileSync(new URL(rel, here));
const vendor = new URL('renderers/web/vendor/three-0.185.1/', here).href;
const hooks = registerHooks({ resolve: (s, c, next) => s === 'three' ? { url: vendor + 'three.module.js', shortCircuit: true }
  : s.startsWith('three/addons/') ? { url: vendor + 'addons/' + s.slice(13), shortCircuit: true } : next(s, c) });
const THREE = await import(vendor + 'three.module.js');
const { clone } = await import(vendor + 'addons/utils/SkeletonUtils.js');
const { createHorseGait, clipFromJson } = await import('../renderers/web/js/horse-rig.js');
const riding = await import('../renderers/web/js/riding.js');
const { gltfLoader, geometryOnly } = await import('./horse_walk_v2.mjs');
const { routeFor } = await import('../renderers/web/js/transport-loop.js');
const { Heightfield } = await import('../renderers/web/js/terrain.js');
const { createStreetGrid } = await import('../renderers/web/js/street-grid.js');
const { figureGroundHeight } = await import('../renderers/web/js/deck-surface.js');
hooks.deregister();

const REPORT = process.argv.includes('--report');
const LIMITS = { 1812: { float: .01, planted: .015, sink: .015 }, 1835: { float: .01, planted: .04, sink: .035 },
  1904: { float: .005, planted: .005, sink: .005 } };
const config = JSON.parse(read('data/transport/riding/saddle_horses.json'));
const loops = JSON.parse(read('data/transport/driven/loops.json'));
const spec = loops.horse_models[config.horse_model];
const R = config.ride;
const loader = await gltfLoader();
const near = await loader.parseAsync(geometryOnly(read('renderers/web/' + spec.file)), '');
const clip = f => clipFromJson(JSON.parse(read('renderers/web/' + f)));
const walk = clip(spec.walk_clip_file), trot = clip(spec.trot_clip_file);

const root = clone(near.scene);
// Each hoof's vertices (any skin weight on a bone named *_hoof), by hoof.
const hooves = new Map();
root.traverse(m => {
  if (!m.isSkinnedMesh) return;
  const { skinIndex, skinWeight } = m.geometry.attributes;
  for (let i = 0; i < skinIndex.count; i++) for (let c = 0; c < 4; c++) {
    const bone = m.skeleton.bones[skinIndex.getComponent(i, c)];
    if (skinWeight.getComponent(i, c) > 0 && bone.name.endsWith('_hoof')) {
      if (!hooves.has(bone.name)) hooves.set(bone.name, []);
      hooves.get(bone.name).push([m, i]); break;
    }
  }
});
assert.equal(hooves.size, 4, `four hooves on the horse (found ${[...hooves.keys()]})`);

async function groundOf(year) {
  const epoch = JSON.parse(read(`data/scenes/${year}.json`)).terrain_epoch;
  const field = new Heightfield(), path = `data/terrain/epochs/${epoch}/heightfield.`;
  const bin = read(path + 'bin');
  field.adopt(JSON.parse(read(path + 'json')), bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length));
  const terrain = { surfaceHeight: (e, n) => field.sample(e, n), isWater: () => false };
  if (year !== '1904') {
    const floor = (e, n) => figureGroundHeight(terrain, [], e, n, 0, null);
    return { ground: riding.saddleGround(year, null, floor), offRoad: null, dispose() {} };
  }
  const saved = globalThis.fetch, problems = [];
  let streets;
  try {
    globalThis.fetch = async url => new Response(fs.readFileSync(url));
    streets = await createStreetGrid({ sceneId: '1904', dataBase: new URL('data/', here), terrain, problems });
  } finally { globalThis.fetch = saved; }
  assert.deepEqual(problems, []);
  const floor = (e, n) => figureGroundHeight(terrain, [], e, n, 0, streets.pedestrianHeight(e, n));
  return { ground: riding.saddleGround('1904', streets, floor), offRoad: (e, n) => streets.carriagewayHeight(e, n) == null,
    dispose: () => streets.dispose() };
}

/**
 * How each hoof meets the ground: the least, over its skinned vertices within 3 cm of its lowest,
 * of the vertex's height over the ground under that vertex (below 0 where it is in the ground).
 * Returns the least of the four (the lowest hoof's clearance, or the deepest sink), and the most
 * that a planted hoof (its lowest vertex within 6 mm, in the horse's own frame, of the lowest
 * hoof's) stands clear of the ground: a hoof the gait has down but the ground does not reach.
 */
const rootInv = new THREE.Matrix4();
let offRoad = null;   // 1904: (e, n) => true where no carriageway is drawn
function hoofGaps(ground) {
  root.updateMatrixWorld(true);
  rootInv.copy(root.matrixWorld).invert();
  const each = [];
  let off = false;
  for (const list of hooves.values()) {
    const pts = list.map(([m, i]) => m.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(m.matrixWorld));
    const lo = Math.min(...pts.map(q => q.y));
    let gap = Infinity, own = Infinity;
    for (const q of pts) {
      own = Math.min(own, q.clone().applyMatrix4(rootInv).y);
      if (q.y >= lo + .03) continue;
      gap = Math.min(gap, q.y - ground(q.x, -q.z));
      if (offRoad?.(q.x, -q.z)) off = true;
    }
    each.push({ gap, own });
  }
  const low = Math.min(...each.map(h => h.own));
  return { least: Math.min(...each.map(h => h.gap)), planted: Math.max(...each.filter(h => h.own < low + .006).map(h => h.gap)), off };
}

const out = {};
for (const year of ['1812', '1835', '1904']) {
  const { ground, offRoad: off, dispose } = await groundOf(year);
  offRoad = off;
  // A walk and a stand always have a hoof down, so their lowest hoof must touch; a trot has a
  // moment with all four off the ground, so only its sinking is held to account.
  const res = out[year] = { frames: 0, worst_float_m: -Infinity, worst_sink_m: Infinity, planted_clear_m: -Infinity, trot_most_lift_m: -Infinity,
    off_carriageway: [], where_float: null, where_sink: null, where_planted: null };
  const note = ({ least, planted, off }, where, trotting) => {
    res.frames++;
    if (off && res.off_carriageway.length < 20) res.off_carriageway.push(where);
    if (trotting) res.trot_most_lift_m = Math.max(res.trot_most_lift_m, least);
    else {
      if (least > res.worst_float_m) { res.worst_float_m = least; res.where_float = where; }
      if (planted > res.planted_clear_m) { res.planted_clear_m = planted; res.where_planted = where; }
    }
    if (least < res.worst_sink_m) { res.worst_sink_m = least; res.where_sink = where; }
  };
  for (const row of config.riders.filter(r => r.scene === year)) {
    const route = routeFor(row.route);
    for (const [name, speed, cycle] of [['walk', row.speed_m_s, spec.stride_m], ['trot', R.trot_m_s, spec.trot_stride_m]]) {
      const gait = createHorseGait(root, { walk, walkCycle_m: spec.stride_m, trot, trotCycle_m: spec.trot_stride_m });
      // A stride every ~15 m of the round, 12 frames a stride (the trot held fully in its gait).
      const step = cycle / 12, strides = Math.max(8, Math.round(route.length / 15));
      for (let k = 0; k < strides * 12; k++) {
        const d = (row.initial_distance_m ?? 0) + Math.floor(k / 12) * route.length / strides + (k % 12) * step;
        const p = route.at(((d % route.length) + route.length) % route.length);
        p.bearing = Math.atan2(p.forwardE, p.forwardN) * 180 / Math.PI;
        for (let s = 0; s < (name === 'trot' && k === 0 ? 30 : 1); s++) gait.advance(k ? step : 0, speed, .1);
        riding.placeSaddleHorse(root, p, R.footprint_m, ground);
        note(hoofGaps(ground), `${row.id} ${name} at ${p.e.toFixed(1)},${p.n.toFixed(1)}`, name === 'trot');
      }
      gait.dispose();
    }
  }
  // The standing saddle horses, in their rest pose, where the data stands them (by their stables
  // and camps, off the carriageway, so only their ground is read).
  offRoad = null;
  const still = createHorseGait(root, { walk, walkCycle_m: spec.stride_m, rest: true });
  for (const row of config.rows.filter(r => r.scene === year)) {
    const p = { e: row.at[0], n: row.at[1], bearing: row.bearing_deg ?? 0 };
    riding.placeSaddleHorse(root, p, R.footprint_m, ground);
    note(hoofGaps(ground), `${row.id} standing`, false);
  }
  still.dispose();
  dispose();
  for (const k of ['worst_float_m', 'worst_sink_m', 'planted_clear_m', 'trot_most_lift_m']) res[k] = +res[k].toFixed(4);
}

if (REPORT) console.log(JSON.stringify(out, null, 1));
for (const [year, r] of Object.entries(out)) {
  const L = LIMITS[year];
  assert(r.worst_float_m <= L.float, `${year}: a walking or standing horse's lowest hoof is ${r.worst_float_m} m clear of its ground (${r.where_float}); limit ${L.float} m`);
  assert(r.planted_clear_m <= L.planted, `${year}: a hoof the gait has down stands ${r.planted_clear_m} m clear of its ground (${r.where_planted}); limit ${L.planted} m`);
  assert(r.worst_sink_m >= -L.sink, `${year}: a hoof goes ${-r.worst_sink_m} m into the ground (${r.where_sink}); limit ${L.sink} m`);
  assert.deepEqual(r.off_carriageway, [], `${year}: hooves off the drawn carriageway`);
}
console.log(`saddle hooves on the ground (T-4739): ${Object.entries(out).map(([y, r]) => `${y} ${r.frames} frames, lowest hoof at a walk or stand at most ${(r.worst_float_m * 1000).toFixed(1)} mm clear, a planted one ${(r.planted_clear_m * 1000).toFixed(1)} mm, none more than ${(-r.worst_sink_m * 1000).toFixed(1)} mm in`).join('; ')} PASS`);
