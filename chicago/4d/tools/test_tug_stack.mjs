#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4853. The red band on the 1871 steam tug should wrap its stack in one skin.
import assert from 'node:assert/strict';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export async function resolve(s, c, n) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return n(s, c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { buildFleetTemplate } = await import('../renderers/web/js/fleet-model.js');
const { SURF } = await import('../renderers/web/js/vessel-model.js');

for (const coarse of [false, true]) {
  const { geometry, lines, dims } = buildFleetTemplate('tug:steam', { coarse });
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const { aKind, color, normal, aSurf, position } = geometry.attributes;
  const band = new Set();
  const ray = new THREE.Raycaster();
  ray.far = 0.9;
  const floor = dims.deckY - 0.06;
  // Shoot from inside the tilted funnel just above and below both paint
  // edges, and at mid-band. The separate sleeve used to intersect the iron.
  for (const h of [2.16, 2.3, 3.2, 4.1, 4.26]) {
    const painted = !coarse && h > 2.2 && h < 4.2;
    const x = 0.03 * dims.L - 0.35 * (h - 1.5) / (dims.air - floor - 1.5);
    ray.ray.origin.set(x, floor + h, 0);
    for (let i = 0; i < 72; i++) {
      const angle = (i + 0.37) * Math.PI / 36; // avoid hitting triangle edges
      ray.ray.direction.set(Math.cos(angle), 0, Math.sin(angle));
      const hits = ray.intersectObject(mesh, false);
      assert.equal(hits.length, 1, `stack must have one wall at height ${h}, sample ${i}`);
      const { face, distance } = hits[0];
      assert.ok(distance > (coarse ? 0.51 : 0.59) && distance < 0.63, 'changed the stack profile');
      for (const j of [face.a, face.b, face.c]) {
        assert.equal(aKind.getX(j), painted ? SURF.paint : SURF.iron);
        assert.equal(color.getX(j) > 2 * color.getY(j), painted, 'broken red band');
        const n = new THREE.Vector3().fromBufferAttribute(normal, j);
        assert.ok(face.normal.dot(n) > (coarse ? 0.7 : 0.97), 'stack normal disagrees with winding');
        if (painted) band.add(j);
      }
    }
  }
  if (!coarse) {
    // Both boundaries must share positions, normals and wear coordinates.
    const seam = (i) => [position.getX(i), position.getY(i), position.getZ(i),
      normal.getX(i), normal.getY(i), normal.getZ(i), aSurf.getX(i), aSurf.getY(i)].join(',');
    const iron = new Set();
    for (let i = 0; i < position.count; i++) if (aKind.getX(i) === SURF.iron) iron.add(seam(i));
    for (const i of band) assert.ok(iron.has(seam(i)), 'crack or shading seam at the paint');
  }
  geometry.dispose();
  lines?.dispose();
  mesh.material.dispose();
}
console.log('test_tug_stack: OK — one wall all round at both details, continuous paint edges');
