#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Walk from the South Side Elevated approach around the Terminal Station,
// between the Administration and Electricity buildings, then along the
// southern arm of the lagoon to the Water Gate. Then cross the Basin promenade.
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
const { createWalker } = await import('../renderers/web/js/walker.js');
const dataBase = new URL('../data/', import.meta.url);
const scene = JSON.parse(await readFile(new URL('scenes/1893.json', dataBase), 'utf8'));
const field = await loadHeightfield(scene.terrain_epoch);
const dry = (e, n) => field.contains(e, n) && field.sample(e, n) > field.meta.water_surface_m;
const terrain = { surfaceHeight: field.sample, walkHeight: field.sample, isWater: (e, n) => !dry(e, n) };
const move = { forward: 1, strafe: 0, flying: false, yawDelta: 0, pitchDelta: 0, clearLook() {} };
const start = scene.anchors.find(a => a.id === 'south_side_elevated_fair_approach');
const finish = scene.anchors.find(a => a.id === 'jaunt_peristyle_water_gate_bank');
const basin = scene.anchors.find(a => a.id === 'grand_basin_west_bank');
for (const key of ['local_e', 'local_n']) assert.equal(scene.spawn[key], basin[key]);

// Bends in local metres. The route follows dry land west of the canal,
// rounds its southern tip north of the assembly hall, then heads back up.
const route = [
  [4413.125, -11987.571], [4454.772, -11977.243], [4500.649, -11981.064],
  [4522.185, -12002.775], [4581.814, -12018.909], [4642.036, -12034.448],
  [4674.639, -11998.777], [4745.436, -11980.568],
  // south of the north bandstand, which plate 23 sets ten metres nearer the axis than the plan
  [4778.368, -11962.265], [basin.local_e, basin.local_n],
  [4800.204, -11974.285],
  // round the west of the Columbian Fountain, where the photographs place it
  [4787.699, -11989.796], [4802.963, -12028.937], [4832.697, -12050.865],
  // round the south of the prow column's pedestal, which plates 21 and 22 set at the bridge's foot
  [4866.997, -12069.382], [4874.846, -12072.606], [4879.825, -12068.266],
  // and round the rostral column at the bridge's foot
  [4877.463, -12073.681], [4883.629, -12088.445],
  // between Machinery's east porch and the balustrade that steps back beside it (plate 21)
  [4904.592, -12136.043], [4911.242, -12139.768], [4918.950, -12158.223], [4914.987, -12166.380], [4921.154, -12181.144],
  [4940.814, -12216.281], [4958.982, -12232.535], [4969.347, -12236.334],
  [4997.843, -12226.970], [5019.202, -12207.919], [5023.563, -12192.557], [5008.223, -12154.532], [4966.986, -12055.797],
  [4954.768, -12044.712], [4957.040, -12019.292], [5179.315, -11909.065],
  [5219.175, -11898.748], [finish.local_e, finish.local_n],
];

for (const detail of ['full', 'light']) {
  const originalFetch = globalThis.fetch;
  let city;
  try {
    globalThis.fetch = async url => {
      assert.equal(url.href, new URL('context/1893.json', dataBase).href);
      return new Response(await readFile(url), { headers: { 'content-type': 'application/json' } });
    };
    city = await createContext({ sceneId: '1893', dataBase, terrain, detail });
  } finally {
    globalThis.fetch = originalFetch;
  }
  // A missing district would make the walk deceptively easy.
  const { footprints } = city.routeFeatures({ e0: 4350, e1: 5350, n0: -12450, n1: -11500 });
  for (const id of ['fair_railway_terminal', 'electricity_building', 'agriculture_hall', 'machinery_hall']) {
    assert.ok(footprints.some(f => f.id.startsWith(id + ':')), 'missing boundary for ' + id);
  }
  assert.equal(footprints.filter(f => f.id.startsWith('peristyle:')).length, 2);

  // Plate 13 and the Union News plan put about 13 m between jambs.
  // Project the rendered gate and the height field onto the same line.
  const gate = city.group.getObjectByName('context:fair:peristyle-1893');
  assert.ok(gate);
  const point = (along, depth = 0, y = 6) => new THREE.Vector3(
    5267.9085 + .394989252 * along - .918685741 * depth, y,
    11813.07225 + .918685741 * along + .394989252 * depth
  );
  const towardLake = point(0).sub(point(0, 1)).normalize();
  const up = new THREE.Vector3(0, 1, 0);
  gate.updateMatrixWorld();
  const hits = (from, direction) => new THREE.Raycaster(from, direction).intersectObject(gate).length;
  for (const offset of [-6.6, 0, 6.6]) {
    for (const along of [-7, 0, 7]) {
      const p = point(along, offset);
      assert.equal(dry(p.x, -p.z), along !== 0, 'channel and bank at ' + [along, offset]);
    }
  }
  for (const along of [-8, -6.25, 0, 6.25, 8]) {
    assert.equal(hits(point(along, 12), towardLake) > 0, Math.abs(along) > 6.5, 'jamb at ' + along);
    assert.ok(hits(point(along), up), 'vault or pier over ' + along);
  }
  // Two distinct spans. The inner bridge meets closed doors. The outer
  // promenade carries the public path. Test the open water beneath both.
  const water = field.meta.water_surface_m;
  for (const u of [-3.75, 0, 3.75]) {
    assert.equal(hits(point(u, 38, water + 1.45), towardLake), 0, 'blocked channel at ' + u);
  }
  for (let depth = -7; depth <= 38; depth++) {
    const p = point(0, depth);
    assert.ok(!dry(p.x, -p.z), 'water interrupted at ' + depth);
  }
  const landing = point(-23, 30);
  assert.ok(dry(landing.x, -landing.z), 'dry northern approach');
  const grade = field.sample(landing.x, -landing.z);
  const down = up.clone().negate();
  const paving = (u, depth) => {
    const hit = new THREE.Raycaster(point(u, depth, grade + 4), down).intersectObject(gate)[0];
    assert.ok(hit, 'missing paving at ' + [u, depth]);
    return hit.point.y;
  };
  for (const sign of [-1, 1]) {
    assert.ok(Math.abs(paving(sign * 6.1, 0) - grade - 1.46) < .02, 'inner approach');
    assert.ok(Math.abs(paving(sign * 5.2, 30) - grade - 1.66) < .01, 'outer springing');
  }
  for (const depth of [0, 30]) {
    assert.ok(Math.abs(paving(0, depth) - grade - 1.92) < .01, 'bridge crown at ' + depth);
  }

  gate.geometry.computeBoundingBox();
  const summit = gate.geometry.boundingBox.max.y - field.meta.water_surface_m;
  assert.ok(Math.abs(summit - 150 * .3048) < .02, 'Quadriga summit above the lake');

  const camera = new THREE.PerspectiveCamera(65, 1, .1, 5000);
  const walker = createWalker({ camera, terrain, spawn: start });
  walker.setContextFootprints((e, n) => city.footprintsNear(e, n));
  walker.teleport(start);
  const { state } = walker;
  assert.ok(dry(state.e, state.n));
  let metres = 0;
  for (const [e, n] of route) {
    const distance = () => Math.hypot(e - state.e, n - state.n);
    // Change only the heading at each bend. Never jump past an obstacle.
    walker.teleport({ yaw_deg: Math.atan2(e - state.e, n - state.n) * 180 / Math.PI });
    while (distance() > .2) {
      const before = distance();
      walker.update(.05, move);
      assert.ok(!state.flying && dry(state.e, state.n), `left dry ground near ${state.e}, ${state.n}`);
      assert.ok(before - distance() > .01, `walk blocked before ${e}, ${n}`);
      metres += before - distance();
    }
  }
  assert.ok(metres > 1480 && metres < 1520, `the walk measures ${metres} m`);

  // Walk each approach, crossing and descent continuously. Compare the
  // walker's floor with the actual mesh, independent of the deck profile.
  assert.equal(footprints.filter(fp => fp.id.startsWith('peristyle_promenade:')).length, 2);
  assert.equal(city.decks.filter(d => d.id === 'peristyle_promenade').length, 1);
  const bridge = createWalker({ camera, terrain, decks: city.decks, spawn: start });
  bridge.setContextFootprints((e, n) => city.footprintsNear(e, n));
  const foot = bridge.state;
  const axis = point(1).sub(point(0)).normalize();
  const origin = point(0, 30);
  const along = () => (foot.e - origin.x) * axis.x - (foot.n + origin.z) * axis.z;
  const offset = () => -(foot.e - origin.x) * axis.z - (foot.n + origin.z) * axis.x;
  const bearing = Math.atan2(axis.x, -axis.z) * 180 / Math.PI;
  const begin = u => {
    const p = point(u, 30);
    bridge.teleport({ local_e: p.x, local_n: -p.z, yaw_deg: bearing });
  };
  const cross = goal => {
    const direction = Math.sign(goal - along());
    bridge.teleport({ yaw_deg: bearing + (direction < 0 ? 180 : 0) });
    while (direction * (goal - along()) > .1) {
      const last = along(), y = foot.groundY;
      bridge.update(.04, move);
      assert.ok(!foot.flying && direction * (along() - last) > .01, 'bridge blocked at ' + last);
      assert.ok(Math.abs(offset()) < .01 && Math.abs(foot.groundY - y) < .04, 'uneven ramp at ' + last);
    }
    if (goal) assert.ok(dry(foot.e, foot.n) && Math.abs(foot.groundY - grade) < .01, 'dry landing');
  };
  for (const u of [-21, -13, -5.4, -4.9, -2.1, 0, 2.1, 4.9, 5.4, 13, 21]) {
    const p = point(u, 30);
    assert.ok(Math.abs(bridge.surfaceAt(p.x, -p.z) - paving(u, 30)) < .005, 'floor at ' + u);
  }
  // Check the four bank aprons and the rail at the water’s edge.
  for (const side of [-1, 1]) {
    for (const depth of [18, 41]) {
      const p = point(side * 10, depth);
      bridge.teleport({ local_e: p.x, local_n: -p.z, yaw_deg: bearing + (side > 0 ? 180 : 0) });
      assert.ok(Math.abs(bridge.surfaceAt(p.x, -p.z) - paving(side * 10, depth)) < .005);
      for (let i = 0; i < 42; i++) bridge.update(.05, move);
      assert.ok(side * along() > 4.4 && side * along() < 5.1, 'quay rail at ' + [side, depth]);
    }
  }
  begin(-23);
  cross(23);
  cross(-23);
  cross(0);
  bridge.update(.1, { ...move, forward: 0 });
  assert.ok(Math.abs(foot.groundY - grade - 1.92) < .01 && !dry(foot.e, foot.n), 'stop at crest');
  cross(-23);
  for (const u of [-12, 0, 12]) {
    for (const strafe of [-1, 1]) {
      begin(u);
      for (let i = 0; i < 32; i++) bridge.update(.05, { ...move, forward: 0, strafe });
      assert.ok(strafe * offset() > 3.3 && strafe * offset() < 4.1, 'rail at ' + [u, strafe]);
    }
  }
  console.log(`1893 ${detail}: clear channel, two spans, promenade round trip, crest and rails`);
  city.dispose();
  console.log(`1893 ${detail}: ${metres.toFixed(1)} m dry from the Elevated through the Court to the Water Gate`);
}
