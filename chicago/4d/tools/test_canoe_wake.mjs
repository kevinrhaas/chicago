#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4838. Drive the two production canoe layers, including the real paddle poses.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, n) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return n(s, c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { createCrossings } = await import('../renderers/web/js/crossings.js');
const { createVessels } = await import('../renderers/web/js/vessels.js');
const { canoeWake } = await import('../renderers/web/js/canoe-wake.js');

globalThis.fetch = async url => new Response(fs.readFileSync(new URL(url)));
const dataBase = new URL('../data/', import.meta.url);
const camera = new THREE.PerspectiveCamera();
const terrain = { surfaceHeight: () => -3, isWater: () => true };

for (const light of [true, false]) for (const year of [1812, 1835]) {
  const opt = { terrain, dataBase, sceneId: String(year), detail: light ? 'light' : 'full', coarse: light, problems: [] };
  const layer = year === 1812 ? await createCrossings(opt) : await createVessels(opt);
  assert.deepEqual(opt.problems, []);
  const boat = year === 1812 ? layer.pilotCraft('camp_mouth_canoe_1812_a') : layer.craftOf('vessel_canoe_fort_1');
  assert.equal(layer.group.getObjectByName('canoe-wake'), undefined, 'nothing for beached craft');
  boat.begin();
  let { e, n } = boat.pose;
  function advance(speed) {
    e += speed / 60;
    boat.move({ e, n, bearing: 90 }, { speed });
    camera.position.set(e, 4, 5-n);
    camera.updateMatrixWorld();
    layer.update(1/60, camera);
  }
  function bladeHeight() {
    const m = layer.group.getObjectByName('vessel-vessel_canoe_fort_1').getObjectByName('paddle');
    return m.localToWorld(new THREE.Vector3(0, 0, .95)).y;
  }
  for (let i = 1; i <= 300; ++i) {
    advance(1.5);
    if (year === 1835 && i === 27) assert.ok(bladeHeight() < -.08, 'blade enters on pull');
    if (year === 1835 && i === 82) assert.ok(bladeHeight() > .06, 'blade clears on recovery');
  }
  const meshes = layer.group.children.filter(m => m.name === 'canoe-wake');
  assert.equal(meshes.length, 1);
  const [wake] = meshes;
  assert.ok(wake.visible && wake.material.depthTest && !wake.material.depthWrite && !wake.material.map);
  const geo = wake.geometry;
  const triangles = geo.drawRange.count / 3;
  // Two 4-second strips plus at least one ring, never exceeding the pool.
  assert.ok(triangles >= (light ? 300 : 508) && triangles <= (light ? 612 : 1008), String(triangles));
  const pos = geo.attributes.position;
  assert.ok(pos.array.every(Number.isFinite));
  for (let i = 0; i < geo.drawRange.count; i++) {
    const k = geo.index.getX(i);
    assert.ok(k < pos.count && Math.abs(pos.getY(k)) < .01, 'bounded, on river datum');
  }
  for (let i = 0; i < 250; ++i) advance(0);
  assert.ok(!wake.visible, 'no persistent foam when stopped');
  let disposed = 0;
  for (const obj of [geo, wake.material]) obj.addEventListener('dispose', () => ++disposed);
  layer.dispose();
  assert.ok(!wake.parent && disposed === 2);
  console.log(year, opt.detail, triangles, 'triangles, one wake draw');
}

// A carried dugout leaves water marks without needing visitor input. The
// oared skiff is a control, and landing or cancelling must free the wake.
const crossings = await createCrossings({ terrain, dataBase });
for (const id of ['kinzie_pirogue_1812_a', 'fort_wharf_skiff_1812']) {
  const crossing = crossings.carry(id);
  const { e, n } = crossing.seat();
  camera.position.set(e, 4, 3-n);
  camera.updateMatrixWorld();
  for (let i = 0; i < 120; ++i) crossings.update(.05, camera);
  const trace = crossings.group.getObjectByName('canoe-wake');
  if (id === 'fort_wharf_skiff_1812') assert.equal(trace, undefined);
  else assert.ok(trace?.visible);
  crossing.restore();
  assert.equal(crossings.group.getObjectByName('canoe-wake'), undefined);
}
crossings.dispose();

// An isolated catch stays in the water as the grip moves. The north half is dry.
const group = new THREE.Group(), paddle = new THREE.Group();
paddle.position.set(0, 1, 0);
const wake = canoeWake(group, { isWater: (e,n) => n <= 0 }, { length_m: 5, beam_m: 1 },
  paddle, new THREE.Vector3(0,-1.5,0), false);
const mesh = group.children[0];
camera.position.set(0,4,4);
function sample(e, drive) {
  paddle.position.x = e;
  wake.update(.05, camera, { e, n: 0, bearing: 90 }, drive);
}
sample(0, false);
sample(.1, true);
sample(.2, true);
const { position, color } = mesh.geometry.attributes;
assert.equal(mesh.geometry.drawRange.count, 24 * 18, 'one ring per pull before a second hull sample');
const xs = Array.from(mesh.geometry.index.array.slice(0, mesh.geometry.drawRange.count), i => position.getX(i));
assert.ok(Math.abs((Math.min(...xs) + Math.max(...xs)) / 2 - .1) < .001, 'fixed at entry');
for (let i = 3; i <= 32; ++i) sample(.1*i, false);
let wet = 0, dry = 0;
for (const i of mesh.geometry.index.array.slice(0, mesh.geometry.drawRange.count)) {
  if (position.getZ(i) < -.2) { assert.equal(color.getW(i), 0); dry++; }
  if (position.getZ(i) > .2 && color.getW(i) > 0) wet++;
}
assert.ok(wet && dry, 'dry bank clipped without losing wet flank');
sample(-8, false);
assert.ok(!mesh.visible, 'no bridge across a pose reset');
camera.position.set(300,4,0);
for (let i = 1; i < 10; ++i) sample(-8+.1*i, true);
assert.ok(!mesh.visible, 'no distant wake');
wake.dispose();
