// SPDX-License-Identifier: GPL-3.0-or-later
// T-4854. Walk a dusk, a night and a dawn with the two early light tables.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export function resolve(s,c,next) {
  return s === 'three' ? { url: '${vendor}', shortCircuit:true } : next(s,c);
}`), import.meta.url);
const THREE = await import('three');
const { createNightLights } = await import('../renderers/web/js/night-lights.js');
const { publishDaylight, gradeAt } = await import('../renderers/web/js/time-of-day.js');
const { setMotionChoice } = await import('../renderers/web/js/motion.js');

const dataBase = new URL('../data', import.meta.url).href;
globalThis.fetch = async url => new Response(await readFile(new URL(url)));
globalThis.document = { createElement: () => ({ getContext: () => ({
  createRadialGradient: () => ({ addColorStop() {} }), fillRect() {},
}) }) };
for (const sceneId of ['1812', '1835']) {
  const data = JSON.parse(await readFile(new URL(dataBase + '/night_lights/' + sceneId + '.json')));
  const gate = new THREE.Group();
  gate.position.set(25, 3, -42);
  gate.rotation.y = sceneId === '1812' ? 0 : -8 * Math.PI / 180;
  for (const sign of [1, -1]) {
    const pivot = new THREE.Object3D();
    pivot.position.x = sign * (sceneId === '1812' ? .945 : 1.8);
    gate.add(pivot);
  }
  const anchor = () => ({ at: [25, 42], outline: () => gate.children });
  const lamps = await createNightLights({ dataBase, sceneId, terrain: { surfaceHeight: () => 3 }, anchor });
  const find = name => lamps.group.getObjectByName(name);
  const relight = elevation => publishDaylight({ grade: gradeAt(elevation), sunTime: '22:00' });
  relight(45);
  assert.equal(lamps.group.visible, false);
  assert.equal(lamps.lights.length, data.lights.length);
  assert.equal(lamps.group.children.filter(o => o.isLight).length, 0);
  const released = [];
  for (const light of data.lights) {
    const lantern = light.kind === 'lantern';
    const flame = find('night-light:' + light.id), source = find('night-light-source:' + light.id);
    const pool = find('night-light-pool:' + light.id);
    assert.ok(source.isMesh && source.material.forceSinglePass && !source.material.map);
    assert.ok(source.position.equals(flame.position));
    assert.ok(flame.renderOrder < source.renderOrder, 'halo must stay behind the cage');
    assert.deepEqual(source.position.toArray(), lantern ? [26.4, 5.1, -41.1] : [light.local_e, 13, -light.local_n]);
    assert.equal(Boolean(pool), lantern);
    assert.equal(lamps.lights.find(l => l.id === light.id).poolM, lantern ? 4.5 : 0);
    const geo = source.geometry;
    assert.ok(geo.index.count / 3 < (lantern ? 600 : 1100));
    const pos = geo.attributes.position;
    assert.equal(pos.count, geo.attributes.color.count);
    assert.ok(pos.array.every(Number.isFinite) && geo.index.array.every(i => i < pos.count));
    if (lantern) {
      const hinge = gate.children[0].getWorldPosition(new THREE.Vector3()).sub(flame.position);
      const strap = new THREE.Vector3(.1, 0, .167).applyQuaternion(gate.quaternion).add(hinge);
      assert.ok(pos.array.some((x, i) => i % 3 === 0 && Math.hypot(x - strap.x, pos.array[i + 2] - strap.z) < .022));
    } else {
      geo.computeBoundingBox();
      const b = geo.boundingBox;
      assert.ok(b.min.y <= -1 && b.max.y < .2);
      assert.ok(b.min.x > -.7 && b.max.x < .7 && b.min.z > -.7 && b.max.z < .7);
    }
    const initial = pos.array.slice();
    setMotionChoice('full');
    relight(-12);
    assert.equal(source.material.opacity, 1);
    let last = source.material.color.r;
    for (let i = 0; i < 120; i++) {
      gate.children[0].rotation.y = i * Math.PI / 240;
      lamps.update(1 / 15);
      const next = source.material.color.r;
      assert.ok(Math.abs(next - last) <= (lantern ? .01 : 0));
      last = next;
    }
    assert.deepEqual(pos.array, initial);
    setMotionChoice('reduce');
    lamps.update(0);
    const colour = flame.material.color.clone();
    lamps.update(2.1);
    assert.ok(flame.material.color.equals(colour));
    publishDaylight({ grade: { fillK: .475, sunK: 0 }, sunTime: '19:30' });
    assert.ok(Math.abs(source.material.opacity - .5) < .001);
    relight(25);
    assert.equal(lamps.group.visible, false);
    for (const resource of [geo, source.material]) resource.addEventListener('dispose', () => released.push(resource));
  }
  lamps.dispose();
  assert.equal(released.length, 2 * data.lights.length);
}
console.log('PASS gate suspension, beacon clearance, light reach, dusk, reduced motion and disposal');
