// SPDX-License-Identifier: GPL-3.0-or-later
// T-4789. The factory chimney bears on stone outside the gable footprint.
// Measure the actual packed mesh and generated pier against the placed cases.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
register('./horse_support_vendor_loader.mjs', import.meta.url);
const T = await import('three');
const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
const { Heightfield, bearingToYaw } = await import('../renderers/web/js/terrain.js');
const { addFeet, feetPoints } = await import('../renderers/web/js/building-feet.js');
const { underpinnedHeight, groundInFrame, underpinningPieces } = await import('../renderers/web/js/underpinning.js');

const read = path => readFileSync(new URL('../' + path, import.meta.url));
const json = path => JSON.parse(read(path));
const bytes = path => {
  const b = read(path);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};
const id = 'first_fort_outer_factory';
const sc = json('data/sidecars/1812/' + id + '.json');
const epoch = json('data/scenes/1812.json').terrain_epoch;
const root = 'data/terrain/epochs/' + epoch + '/';
const meta = json(root + 'heightfield.json');
const field = new Heightfield().adopt(meta, bytes(root + meta.bin));
const terrain = { surfaceHeight: (e,n) => field.sample(e,n) };
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const { scene } = await loader.parseAsync(bytes('assets/web/' + sc.asset.slice(5)), '');
scene.updateMatrixWorld(true);
const contacts = new Map();
scene.traverse(mesh => {
  if (!mesh.isMesh) return;
  // Promote before transforming. The web derivative stores normalized Int16s.
  const g = mesh.geometry, p = g.getAttribute('position');
  const xyz = new T.BufferAttribute(new Float32Array(p.count * 3), 3);
  const v = new T.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);
    xyz.setXYZ(i,v.x,v.y,v.z);
  }
  addFeet(contacts, new T.BufferGeometry().setAttribute('position', xyz).setIndex(g.index));
});
const feet = feetPoints(contacts);
const { local_e: e, local_n: n, rotation_deg: angle, underpinning } = sc.placement;
const { polygon } = sc.footprint;
const frame = new T.Matrix4().makeRotationY(bearingToYaw(angle)).setPosition(e,0,-n);
const heights = [...feet, [0,0], ...polygon.map(([x,y]) => [x,-y])].map(([x,z]) => {
  const p = new T.Vector3(x,0,z).applyMatrix4(frame);
  return field.sample(p.x,-p.z);
});
const y = underpinnedHeight(Math.min(...heights), Math.max(...heights), underpinning.sill_clear_m);
frame.setPosition(e,y,-n);
const { boxes, steps } = underpinningPieces({
  polygon, feet, doors: underpinning.doors, frontV: underpinning.front_v_m,
  ground: groundInFrame(terrain,e,n,angle,y),
});
assert(boxes.length > polygon.length + steps, 'the chimney pier must be present');
const stone = boxes.map(b => new T.Box3().setFromPoints(b.corners.flatMap(([x,z]) =>
  [b.y0,b.y1].map(h => new T.Vector3(x,h,z).applyMatrix4(frame)))));
const goods = json('data/yard/1812/yard_goods_1812.json');
const cases = goods.lots.find(l => l.structure_id === id).items.filter(i => i.kind === 'crate');
assert.equal(cases.length, 3);
const [l,w,h] = goods.form.crate_size_m.value;
let gap = Infinity;
for (const item of cases) {
  const [x,north] = item.at_local_enu_m;
  const matrix = new T.Matrix4().makeRotationY(bearingToYaw(item.bearing_deg))
    .setPosition(x,field.sample(x,north)+h/2,-north);
  const cargo = new T.Box3().setFromCenterAndSize(new T.Vector3(), new T.Vector3(l+.036,h,w)).applyMatrix4(matrix);
  for (const b of stone) {
    const distance = Math.max(b.min.x-cargo.max.x, cargo.min.x-b.max.x,
      b.min.z-cargo.max.z, cargo.min.z-b.max.z);
    assert(distance >= .12, 'packing case too close to the factory stone at ' + item.at_local_enu_m);
    gap = Math.min(gap, distance);
  }
}
console.log('Factory cases clear the stone by at least', gap.toFixed(3), 'm');
