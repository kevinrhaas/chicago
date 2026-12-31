// T-4484. From chicago/4d run node docs/RESEARCH/paving-hardware-1871-4484/contact.mjs.
// Check a straight section of an actual October 8 route in both detail levels.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
const root = pathToFileURL(process.cwd() + '/');
register(new URL('tools/horse_support_vendor_loader.mjs', root));
const THREE = await import('three');
const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
const { roadHeightOf } = await import(new URL('renderers/web/js/town-1871.js', root));
const { walkEdgeGeometry } = await import(new URL('renderers/web/js/street-surfaces-1871.js', root));
const read = file => JSON.parse(readFileSync(file));
const city = read('data/context/1871.json');
assert.equal(city.target_date, '1871-10-08');
const grade = city.surface_heights_m;
const road = roadHeightOf(city.walk_surfaces);
const loop = read('data/transport/driven/loops.json').rows.find(r => r.id === 'express_wagon_state_madison_1871');
const [[x, y], [x1, y1]] = loop.route.points_enu_m;
const e = (x + x1) / 2, n = (y + y1) / 2;
assert.equal(road(e, n), grade.road);
const check = (value, expected) => assert.ok(Math.abs(value - expected) < 0.001, value + ' versus ' + expected);
check(grade.walk - grade.road, 0.15);
check(grade.crossing - grade.road, 0.04);
const furniture = read('data/street_furniture/1871.json');
const walks = new Map(city.walk_surfaces.filter(w => w.kind === 'walk').map(w => [w.id, w]));
for (const light of [false, true]) {
  const file = light ? loop.vehicle_file_light : loop.vehicle_file;
  const data = readFileSync('renderers/web/' + file);
  // The tyre minima require vertices and transforms only. Skip image decoding in Node.
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register(() => ({
    name: 'geometryOnly', loadMaterial: async () => new THREE.MeshBasicMaterial(),
  }));
  const { scene } = await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.length), '');
  scene.position.set(e, road(e, n), -n);
  scene.rotation.y = Math.atan2(x1 - x, y - y1);
  scene.updateMatrixWorld(true);
  let tyres = 0;
  scene.traverse(obj => {
    if (!obj.name.startsWith('vehicle_wheel_')) return;
    const axle = obj.getWorldPosition(new THREE.Vector3());
    const bottom = new THREE.Box3().setFromObject(obj, true).min.y;
    const level = road(axle.x, -axle.z);
    check(bottom, level);
    console.log(file, obj.name, 'bottom minus road (mm)', ((bottom - level) * 1000).toFixed(3));
    tyres++;
  });
  assert.equal(tyres, 4);
  // T-4509 adds a station and five hydrants and moves the Lake Street hydrant.
  // 2026-12-25: the hydrant at Sherman and Harrison stood on the freight track, so the ids after it step down one.
  const ids = [49, 51, 156, 173, 182, 327, 272].map(n => 'firebox.' + String(n).padStart(3, '0'));
  for (const id of [...ids, ...[49,70,71,72,73,74].map(n => 'hydrant.' + String(n).padStart(4,'0'))]) {
    const post = furniture.items.find(i => i.id === id);
    assert.ok(post, 'missing post ' + id);
    const walk = walks.get(post.face);
    if (!light) {
      // At an angled junction there may be a second ribbon at the same height.
      const supports = [...walks.values()].filter(w => {
        const dx = w.b[0] - w.a[0], dn = w.b[1] - w.a[1], length = Math.hypot(dx, dn);
        const x = post.e - w.a[0], n = post.n - w.a[1];
        const along = (x * dx + n * dn) / length;
        return along >= 0 && along <= length && w.y === post.y_m &&
          Math.abs(n * dx - x * dn) / length <= w.width_m / 2;
      });
      assert.ok(supports.includes(walk));
      assert.ok(supports.every(w => w.y === grade.walk));
      console.log(id, 'on', supports.map(w => w.id).join(', '));
    }
    const edge = walkEdgeGeometry([walk], { light });
    edge.computeBoundingBox();
    check(edge.boundingBox.max.y, post.y_m);
    check(edge.boundingBox.max.y - grade.road, 0.15);
    if (light) check(edge.boundingBox.min.y, grade.road - 0.02);
    edge.dispose();
  }
}
