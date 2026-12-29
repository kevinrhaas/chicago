#!/usr/bin/env node
// T-4771. Measure each 1871 and 1904 line pole at both detailed levels.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return next(s, c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { poleGeometry } = await import('../renderers/web/js/street-furniture.js');
const count = g => g ? g.attributes.position.count / 3 : 0;
const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
// Probe along the line of a wire from outside the shaft. Return the first
// surface's distance from the centre plane, or zero for empty air.
function depth(mesh, y, z) {
  const ray = new THREE.Raycaster(new THREE.Vector3(1, y, z), new THREE.Vector3(-1, 0, 0));
  const hit = ray.intersectObject(mesh, false)[0];
  return hit ? 1 - hit.distance : 0;
}
for (const year of [1871, 1904]) {
  const doc = JSON.parse(readFileSync(new URL(`../data/street_furniture/${year}.json`, import.meta.url)));
  const models = doc.kinds.utility_pole.model_m;
  for (const [kind, m] of Object.entries(models)) {
    const parts = poleGeometry(m);
    assert.equal(parts.far.glass, null);
    assert.equal(count(parts.far.wood), 24 + 12 * m.arms, 'distant geometry unchanged');
    for (const tier of ['close', 'near']) {
      const { wood, glass } = parts[tier];
      const total = count(wood) + count(glass);
      const limit = (tier === 'close' ? 80 : 40) + m.arms * (12 + m.pins * (tier === 'close' ? 58 : 40));
      assert.ok(total <= limit, `${kind} ${tier} within original Light budget and two extra triangles per close pin`);
      assert.equal(Boolean(glass), m.arms > 0, 'no insulators on trolley poles');
      if (!m.arms) continue;
      const body = new THREE.Mesh(wood, material), bell = new THREE.Mesh(glass, material);
      for (let k = 0; k < m.arms; k++) {
        const top = m.height_m - m.arm_below_top_m - k * (m.arm_step_m ?? 0.6);
        for (const sign of [-1, 1]) {
          // A continuous diagonal from inside the shaft to inside the crossarm.
          for (let j = 0; j <= 16; j++) {
            const t = j / 16;
            assert.ok(depth(body, top - (1 - t) * 0.55 * (m.arm_step_m ?? 0.6), sign * m.arm_len_m * 0.29 * t) > 0.02,
              `${year} ${kind} ${tier} arm ${k}, knee ${sign}, sample ${j}`);
          }
          for (let j = 0; j < m.pins / 2; j++) {
            const z = sign * (0.30 + (m.arm_len_m / 2 - 0.35) * j / (m.pins / 2 - 1));
            for (const h of [0.054, 0.108, 0.16]) assert.ok(depth(body, top + h, z) > 0.012, 'pin bridges arm and glass');
            for (const h of [0.16, 0.20, 0.235, 0.24, 0.245]) assert.ok(depth(bell, top + h, z) > 0.016, 'glass surrounds the wire seat');
            assert.ok(depth(bell, top + 0.16, z) > depth(bell, top + 0.24, z) + 0.012, 'skirt flares below the neck');
          }
        }
      }
    }
    console.log('PASS', year, kind, m.arms, 'crossarms and', m.arms * m.pins, 'wire seats per pole');
  }
}
