#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Inspect the three sculptural groups independently of the electric beds.
// See GRAND-BASIN.md for the views, scales and placement uncertainties.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { grandBasin } = await import('../renderers/web/js/grand-basin-1893.js');
const { fair_basin } = JSON.parse(await readFile(new URL('../data/context/1893.json', import.meta.url)));
const targets = {
  republic: { summit: 38.4, check: republic },
  columbia: { summit: 18.55, check: columbia },
  obelisk: { summit: 60*.3048, check: obelisk },
};
const sites = fair_basin.sites.filter(s => Object.hasOwn(targets, s.model));
const water = fair_basin.water_m;

function near(value, target, tolerance, label) {
  assert.ok(Math.abs(value-target) <= tolerance, `${label}: got ${value}, expected ${target} ± ${tolerance} m`);
}

const { rowingPose } = await import('../renderers/web/js/columbian-fountain-1893.js');
// Independent neutral arm lengths from lady_1812. Both banks of oars
// should take the same skeleton, including the hands high on the shafts.
for (const side of [-1,1]) {
  for (const tilt of [.54,.35,.42,.32]) {
    for (const outer of [true,false]) {
      const gripH = outer ? 4.88 : 5.62;
      const grip = [side*(3.46+(4.88-gripH)*1.19), gripH, .36+(gripH-4.88)*1.42];
      const shoulder = [side*(2.49+(outer?.393:-.374)), 5.62-tilt*.38, tilt+(outer?.109:.12)];
      const { a,b,c } = rowingPose(shoulder,grip,side,outer);
      assert.deepEqual(a.toArray(),shoulder);
      assert.deepEqual(c.toArray(),grip);
      near(a.distanceTo(b), .5802, .001, 'rower upper arm');
      near(b.distanceTo(c), .6354, .001, 'rower elbow to palm');
      const angle = a.clone().sub(b).angleTo(c.clone().sub(b));
      assert.ok(angle > 1.5 && angle < 2.2, 'rower elbow angle');
      assert.ok(b.y < a.y, 'rower elbow below shoulder');
    }
  }
}
assert.throws(()=>rowingPose([0,0,0],[2,0,0],1,true),RangeError);

function checkGeometry({ mesh }) {
  const { attributes, index } = mesh.geometry;
  const { position, normal, color, _confidence } = attributes;
  assert.ok(position && normal && color && _confidence, mesh.name);
  for (const [key, attr] of Object.entries(attributes)) {
    assert.equal(attr.count, position.count, mesh.name + ' ' + key);
    assert.ok(attr.array.every(Number.isFinite), mesh.name + ' ' + key);
  }
  const a = new THREE.Vector3(), b = a.clone(), c = a.clone();
  for (let i = 0; i < normal.count; i++) {
    if (Math.abs(a.fromBufferAttribute(normal, i).lengthSq() - 1) > .01)
      assert.fail(mesh.name + ' invalid normal at vertex ' + i);
  }
  // A collapsed second triangle in a quad can still have a unit normal.
  assert.ok(index?.count && index.count % 3 === 0, mesh.name + ' indexed triangles');
  assert.ok(index.array.every(i => i < position.count), mesh.name + ' vertex index');
  for (let i = 0; i < index.count; i += 3) {
    a.fromBufferAttribute(position, index.getX(i));
    b.fromBufferAttribute(position, index.getX(i+1)).sub(a);
    c.fromBufferAttribute(position, index.getX(i+2)).sub(a);
    if (b.cross(c).lengthSq() < 1e-18) assert.fail(mesh.name + ' collapsed triangle ' + i/3);
  }
  return index.count / 3;
}

// First surface seen through a horizontal section at y metres above water.
// Reverse the view for the stern and mantle, turn 45° for the lions.
function view(mesh, site, angle = 0) {
  const up = new THREE.Vector3(0,1,0);
  const yaw = THREE.MathUtils.degToRad(180-site.bearing) + angle;
  const dir = new THREE.Vector3(0,0,-1).applyAxisAngle(up, yaw);
  return (x, y) => {
    const origin = new THREE.Vector3(x,y,30).applyAxisAngle(up, yaw).add(mesh.position);
    const [hit] = new THREE.Raycaster(origin, dir).intersectObject(mesh);
    assert.ok(hit, `${site.id} missing surface at ${x}, ${y} (angle ${angle})`);
    return 30 - hit.distance;
  };
}

function republic(mesh, site, detail) {
  const front = view(mesh, site);
  near(front(-2.85,32.56), 3.9, .2, 'Republic globe');
  near(front(3.08,37.05), 2.8, .2, 'Republic liberty cap');
  if (detail === 'full') {
    // Alternating projecting teeth and gaps beneath the pier cornice.
    for (const s of [-1,1]) {
      assert.ok(front(.05*s,9.24) - front(.1*s,9.24) > .07, 'Republic dentils');
    }
  }
  // Plate 17. Eight ridges on the back with a visible trough between
  // each pair, the folds shallower near the foot. Sample just off axis.
  const rear = view(mesh, site, Math.PI);
  const ridges = [20.09,20.95,21.84,23.22,24.55,25.71,26.5,27.2].map(y => rear(.03,y));
  const troughs = [20.5,21.35,22.56,23.93,25.22,26.12,26.84];
  for (const [i,y] of troughs.entries()) {
    const relief = Math.min(ridges[i], ridges[i+1]) - rear(.03,y);
    assert.ok(relief > .1, 'Republic mantle fold at ' + y + ' m');
  }
}

function columbia(mesh, site) {
  const front = view(mesh, site);
  for (const x of [-22.86,22.86]) near(front(x,18.2), .68, .2, 'eagle on flanking column');
  near(front(0,14.6), -1.66, .3, 'seated Columbia');
  const stern = view(mesh, site, Math.PI);
  // Jackson's rear view. Both curled edges project past the hull.
  near(stern(.04,5.13), 7.81, .18, 'Columbia lower stern scroll');
  near(stern(.04,7.16), 8.39, .18, 'Columbia upper stern scroll');
  for (const x of [-.67,.67]) near(stern(x,7.38), 8.1, .2, 'sea horses above stern');
}

function obelisk(mesh, site) {
  for (let i = 0; i < 4; i++) {
    const face = view(mesh, site, i*Math.PI/2);
    const corner = view(mesh, site, i*Math.PI/2 + Math.PI/4);
    near(corner(.1,2.9), 4.74, .25, 'lion muzzle');
    for (const x of [-.12,.12]) near(corner(x,1.74), 4.89, .14, 'lion overhanging paw');
    near(corner(.1,6.35), 1.65, .2, 'eagle above lion');
    // The festoons stand clear of the stone backing below the tablet.
    for (const x of [-.58,.58]) {
      assert.ok(face(x,2.06) - face(x,2.35) > .38, 'projecting festoon on face ' + i);
    }
    near(face(.19,.91), 5.8, .15, 'rail between trough posts');
    assert.ok(face(.19,.82) < 3, 'open gap below trough rail');
  }
}

// Before the sculptural pass the three solids plus Columbia's spray cost
// 105,217 / 28,869 triangles. Allow 20% for carving and tessellation changes.
const baseline = { full: 105217, light: 28869 };
const full = new Map();
for (const detail of ['full','light']) {
  const { pieces } = grandBasin({ sites, water_m: water }, detail);
  assert.equal(pieces.length, 4, 'three solids and one spray');
  assert.deepEqual(pieces.filter(p => p.site).map(p => p.site.model).sort(), Object.keys(targets).sort());
  const counts = pieces.map(checkGeometry);
  const total = counts.reduce((a,b) => a+b, 0);
  assert.ok(total <= baseline[detail]*1.2, detail + ' triangle count ' + total);
  for (const [i,{ mesh, site }] of pieces.entries()) {
    assert.ok(mesh.visible, mesh.name);
    if (detail === 'full') full.set(mesh.name, counts[i]);
    else assert.ok(counts[i] < full.get(mesh.name), mesh.name + ' Light should simplify the mesh');
    mesh.geometry.computeBoundingBox();
    const { min, max } = mesh.geometry.boundingBox;
    if (!site) {
      assert.equal(mesh.name, 'context:fair:basin:grand_basin_columbia:spray');
      assert.ok(mesh.material.transparent && !mesh.material.depthWrite);
      near(max.y, 8, .5, 'Columbia spray crest');
      continue;
    }
    assert.deepEqual(mesh.position.toArray(), [site.e, water, -site.n]);
    assert.equal(mesh.castShadow, detail === 'full', site.id);
    mesh.updateMatrixWorld();
    // The Republic has a square foot. Columbia's 3 m square column
    // bases extend past the 150 ft diameter of the fountain.
    const width = site.radius_m + (site.model === 'columbia' ? 1.5 : 0);
    for (const x of [-min.x,max.x]) near(x, width, .05, site.id + ' half-width');
    for (const z of [-min.z,max.z]) near(z, site.radius_m, .05, site.id + ' half-depth');
    assert.ok(min.y < 0 && min.y > -.6, site.id + ' footing at waterline');
    const { summit, check } = targets[site.model];
    near(max.y, summit, .1, site.id + ' summit');
    check(mesh, site, detail);
  }
  console.log('1893 basin', detail, total, 'triangles including spray');
  for (const { mesh } of pieces) mesh.geometry.dispose();
  for (const material of new Set(pieces.map(p => p.mesh.material))) material.dispose();
}
