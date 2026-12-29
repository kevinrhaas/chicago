// SPDX-License-Identifier: GPL-3.0-or-later
// T-4792. Inspect the two front assemblies as submitted by the fair builders.
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('./horse_support_vendor_loader.mjs', import.meta.url);
const THREE = await import('three');
const { sculpture } = await import('../renderers/web/js/basin-mesh.js');
const { drawTrain } = await import('../renderers/web/js/intramural-train-1893.js');
const { finishPhotoSurfaces1893, FAMILY } = await import('../renderers/web/js/fair-photo-1893.js');
const { addFairBuses } = await import('../renderers/web/js/fair-buses-1933.js');

const close = (x,y) => Math.abs(x-y) < 1e-5;
for (const detail of ['light','full']) {
  const light = detail === 'light';
  const draw = sculpture();
  drawTrain(draw, light, { car:'motor', wheels:false, gates:false });
  const motor = new THREE.Mesh(draw.geometry(), new THREE.MeshStandardMaterial({vertexColors:true}));
  motor.name = 'context:fair:rail:intramural-train';
  finishPhotoSurfaces1893(motor, {detail});
  const {position:p, aFairFamily:coat, normal} = motor.geometry.attributes;
  const front = 23*.3048 - .164;
  const rings = new Set();
  for (let i=0; i<p.count; i++) {
    const z = p.getZ(i) - front;
    if (z < .239 || Math.hypot(p.getX(i), p.getY(i)-1.458) > .229) continue;
    const r = Math.hypot(p.getX(i), p.getY(i)-1.458);
    rings.add(Math.round(z*1000) + '/' + Math.round(r*1000));
    if (r > .203 || r < .15) assert.equal(coat.getX(i), FAMILY.signpaint, 'no boards on polished rim or lens');
    if (r < .15) assert(normal.getZ(i) > (r < .001 ? .98 : .88), 'crown and sloping glass face ahead');
  }
  assert.deepEqual(rings,new Set(['240/228','302/204','282/182','311/0',...(light?[]:['303/142'])]));
  assert(motor.geometry.index.count/3 <= (light ? 2162 : 5828));
  assert(coat.array.includes(FAMILY.vehicle), 'retain the wood coat on the car');

  const result = {pieces:[], footprints:[]};
  addFairBuses(result, () => 0, null, detail);
  const buses = result.pieces.map(e=>e.piece).filter(m=>m.isSkinnedMesh);
  assert.equal(buses.length,14);
  const bus = buses[0];
  const {position:q, skinIndex, skinWeight, normal:n} = bus.geometry.attributes;
  assert(q.count/3 <= (light ? 3068 : 4732));
  const lenses = new Set(), bars = new Map();
  for (let i=0; i<q.count; i++) {
    const x=q.getX(i), y=q.getY(i), z=q.getZ(i);
    if (x < 7.41 || y < .4) continue;
    assert.equal(skinIndex.getX(i),1,'lamp and grille turn with the tractor');
    assert.equal(skinWeight.getX(i),1);
    if (close(x,7.4975)) {
      assert(close(y,.86) && close(Math.abs(z),.57));
      assert(n.getX(i) > .94);
      lenses.add(Math.sign(z));
    }
    if (close(x,7.512)) {
      const k = Math.round(z*1000);
      if (!bars.has(k)) bars.set(k,new Set());
      bars.get(k).add(Math.round(y*1000));
    }
  }
  assert.equal(lenses.size,2);
  assert.equal(bars.size,9);
  for (const ends of bars.values()) assert.deepEqual(ends,new Set([405,1175]));
  console.log(detail, 'motor car and coach triangles',motor.geometry.index.count/3,q.count/3);
}
