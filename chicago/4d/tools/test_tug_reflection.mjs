#!/usr/bin/env node
// T-4839. A moving tug paints its reflection on the existing wake ribbon.
import assert from 'node:assert/strict';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export async function resolve(s, c, n) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return n(s, c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { createWakes, MAX_WAKES } = await import('../renderers/web/js/wakes-1871.js');

for (const detail of ['full', 'light']) {
  const light = { value: 1 }, layer = createWakes({ detail, light });
  const { mesh, census } = layer, { geometry, material } = mesh;
  const shader = { ...THREE.ShaderLib.lambert, uniforms: {} };
  material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.uWakeDay, light);
  assert.match(shader.fragmentShader, /vHull\.w < 0\.0 && vWake\.x < L/);
  assert.match(shader.fragmentShader, /churn = abs\(vHull\.w\)/);
  assert.match(shader.fragmentShader, /paint \* reflected/);
  assert.equal(material.depthWrite, false);
  const { aHull, aWake, aTrack } = geometry.attributes;
  const stride = aHull.count / MAX_WAKES;
  const camera = { position: new THREE.Vector3(0, 4, 12) };
  const pair = ['tug', 'propeller'].map((kind, i) => ({
    kind, L: i ? 40 : 24, present: true, pose: { e: 0, n: 20 * i, bearing: 90 }, rec: { route: 'river' }
  }));
  function advance(dt, speed) {
    for (const v of pair) v.pose.e += dt * speed;
    layer.update(dt, camera, pair, () => speed > 0);
  }
  advance(0, 0);
  assert.equal(mesh.visible, false);
  for (let i = 0; i < 40; ++i) advance(.1, 3.2);
  assert.equal(census.wakes, 2);
  assert.equal(geometry.drawRange.count, 2 * geometry.index.count / MAX_WAKES);
  assert.equal(geometry.attributes.aHull, aHull);
  for (let i = 0; i < stride; ++i) {
    assert.equal(aHull.getW(i), -1);
    assert.equal(aHull.getW(i + stride), Math.fround(.95));
  }
  assert(aHull.getZ(0) > 0 && aWake.getX(0) === 0);
  assert(aWake.getX(stride - 1) > pair[0].L);
  assert(Math.abs(aTrack.getX(0) - 1) < 1e-6);
  camera.position.x = 5000;
  advance(0, 0);
  assert.equal(mesh.visible, false);
  camera.position.x = 0;
  advance(1, 0);
  assert.equal(census.wakes, 2, 'old wake lasts after the hull stops');
  assert.equal(aHull.getZ(0), 0, 'no fresh reflection at rest');
  advance(80, 0);
  assert.equal(census.wakes, 0);
  let disposed = 0;
  for (const part of [geometry, material]) part.addEventListener('dispose', () => ++disposed);
  layer.dispose();
  assert.equal(disposed, 2);
}
// T-4940: change detail at a fixed viewpoint. A fading hull must not
// leave a missing wake, even when interrupted or asked for Light twice.
{
  const layer = createWakes({ routeAt: (_, s) => ({ e: 0, n: s }) });
  const camera = { position: new THREE.Vector3(1900, 3, 0) };
  const tug = { kind: 'tug', L: 24, s: 0, present: true, rec: { route: 'river', speed_m_s: 3.2 },
    pose: { e: 0, n: 0, bearing: 0 } };
  const track = layer.mesh.geometry.attributes.aTrack;
  function opacity(dt) {
    layer.update(dt, camera, [tug], () => true);
    return layer.mesh.visible ? track.getW(0) : 0;
  }
  assert.equal(opacity(0), 1);
  layer.setDetail('light');
  assert.equal(opacity(0), 1, 'tier switch does not erase the first frame');
  const mid = opacity(.6);
  assert(mid > 0 && mid < 1);
  layer.setDetail('balanced');
  assert.equal(opacity(0), mid, 'an interrupted fade continues where it left off');
  assert(opacity(.2) > mid);
  assert.equal(opacity(1), 1);
  layer.setDetail('light');
  for (let i = 0; i < 72; i++) {
    layer.setDetail('light');
    const prev = opacity(0), next = opacity(1 / 60);
    assert(prev >= next && prev - next < .06, 'bounded fade on repeated Light requests');
  }
  assert(Math.abs(opacity(0) - 2 / 27) < .0001);
  camera.position.x = 2000;
  assert.equal(opacity(0), 0);
  layer.setDetail('full');
  assert.equal(opacity(0), 0);
  assert.equal(opacity(1.2), 1);
  assert.equal(layer.mesh.geometry.attributes.aTrack, track);
  layer.dispose();
}
console.log('OK: tug and propeller ribbons, stopped and distant hulls, shader and disposal at both details');
