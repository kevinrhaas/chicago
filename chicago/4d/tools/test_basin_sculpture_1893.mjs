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
const { OBELISK } = await import('../renderers/web/js/lion-fountain-1893.js');
const { fair_basin } = JSON.parse(await readFile(new URL('../data/context/1893.json', import.meta.url)));
const targets = {
  republic: { summit: 38.4, check: republic },
  columbia: { summit: 16.71, check: columbia },
  // Flinn prints sixty feet, but plates 19, 20 and 24 show it overtopping the Colonnade beside
  // it: about fifty metres above the water by plate 24's fitted camera.
  obelisk: { summit: 50, check: obelisk },
};
const sites = fair_basin.sites.filter(s => Object.hasOwn(targets, s.model));
const water = fair_basin.water_m;

function near(value, target, tolerance, label) {
  assert.ok(Math.abs(value-target) <= tolerance, `${label}: got ${value}, expected ${target} ± ${tolerance} m`);
}

const { rowingPose, roundCount } = await import('../renderers/web/js/columbian-fountain-1893.js');
// T-4570: a figure's rods and ovals are never the old hexagons on Full: a horse body takes
// 20 sides, a limb 16, a wrist 12, a rein 8; a finer count is kept; Light has its own floor.
assert.deepEqual(roundCount(1.5,9,5,false), [20,10], 'sea horse body');
assert.deepEqual(roundCount(.2,6,4,false), [16,8], 'limb');
assert.deepEqual(roundCount(.07,6,3,false), [12,6], 'wrist');
assert.deepEqual(roundCount(.024,6,0,false)[0], 8, 'rein');
assert.deepEqual(roundCount(.2,24,12,false), [24,12], 'a finer count is kept');
assert.deepEqual(roundCount(.2,4,3,true), [8,4], 'Light limb');
assert.deepEqual(roundCount(.05,4,3,true), [6,3], 'Light small piece');
// Carved staff wears a faint grain, not ashlar courses (fair-photo-1893.js); the
// Republic's gilding and the lion fountain's obelisk keep the staff surface.
const { familyOf, FAMILY } = await import('../renderers/web/js/fair-photo-1893.js');
for (const id of ['republic','lion_fountain','north','columbia']) assert.equal(familyOf('context:fair:basin:grand_basin_'+id), FAMILY.staff, id);
// ...and Columbia marks its own vertices: the basin staff, the fluted columns, the barge
// and every figure after them carved (checked per mesh below).
function carvedBarge(mesh) {
  const f = mesh.geometry.attributes.aFairFamily;
  assert.ok(f, 'Columbia carries its own surface byte');
  const a = f.array, n = a.length;
  assert.equal(a[0], FAMILY.staff, 'the basin is staff');
  const from = a.indexOf(FAMILY.carved);
  assert.ok(from > 0 && a.slice(from).every(v => v === FAMILY.carved) && a.slice(0, from).every(v => v === FAMILY.staff));
  assert.ok((n - from) / n > .6, 'the barge and figures are most of the fountain');
}
// Plates 15 and 17: the Republic's pier is smooth plaster; her figure above it keeps its gilding.
function smoothPier(mesh) {
  const f = mesh.geometry.attributes.aFairFamily, y = mesh.geometry.attributes.position;
  assert.ok(f, 'the Republic carries its own surface byte');
  // Her bare arms and neck stand on the smooth surface too; robe, wreath and eagle do not.
  const c = mesh.geometry.attributes.color, low = f.array.indexOf(FAMILY.staff);
  let flesh = 0;
  for (let i = 0; i < f.count; i++) {
    if (i < low) continue;
    if (f.getX(i) === FAMILY.carved) { flesh++; assert.ok(y.getY(i) > 24 && c.getZ(i) > c.getX(i) * .4, 'only bare skin is smooth above the pier'); }
  }
  for (let i = 0; i < low; i++) assert.equal(f.getX(i), FAMILY.carved, 'the pier is smooth');
  assert.ok(flesh > 200 && flesh < f.count * .2, 'bare skin ' + flesh);
}
// T-4576: the lion fountain marks its own too. The podium, pier and obelisk come first and
// stay staff (their courses); the lions, eagles, festoons and scrolls after them are carved.
function carvedLions(mesh) {
  const f = mesh.geometry.attributes.aFairFamily, y = mesh.geometry.attributes.position;
  assert.ok(f, 'the lion fountain carries its own surface byte');
  const a = f.array, from = a.indexOf(FAMILY.carved);
  assert.equal(a[0], FAMILY.staff, 'the podium is staff');
  assert.ok(from > 0 && a.slice(from).every(v => v === FAMILY.carved) && a.slice(0, from).every(v => v === FAMILY.staff));
  let shaft = 0;
  for (let i = 0; i < a.length; i++) {
    if (y.getY(i) > 7.2*OBELISK.tall) { shaft++; assert.equal(a[i], FAMILY.staff, 'the obelisk shaft keeps its courses'); }
    else if (a[i] === FAMILY.carved) assert.ok(y.getY(i) > 1.5*OBELISK.tall, 'carving stands on the podium');
  }
  assert.ok(shaft > 8 && (a.length - from) / a.length > .5, 'the lions and eagles are most of its vertices');
}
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

/** Eight steps in two flights of four with a broad landing after each, read straight down (plate 24). */
function columbiaPlan(mesh) {
  const top = (z) => {
    const from = mesh.localToWorld(new THREE.Vector3(6, 9, z));
    const [hit] = new THREE.Raycaster(from, new THREE.Vector3(0,-1,0)).intersectObject(mesh);
    return hit ? mesh.worldToLocal(hit.point).y : null;
  };
  const at = (d) => top((20.5 + d) * Math.sqrt(1 - (6 / (22.7 + d)) ** 2));
  const treads = [-.2,.2,.62,1.04,2,3.16,3.58,4,5.5].map(at);
  for (let i = 1; i < treads.length; i++) near(treads[i-1] - treads[i], .155, .02, 'riser ' + i);
  near(at(1.4), at(2.8), .01, 'first landing');
  near(at(4.4), at(6.7), .01, 'second landing');
}

function columbia(mesh, site) {
  const front = view(mesh, site);
  for (const x of [-23.6,23.6]) near(front(x,15.95), -1.2, .2, 'eagle on flanking column');
  for (const x of [-23.6,23.6]) near(front(x,10), -1.02, .08, 'slender shaft of a flanking column');
  near(front(0,14.6), -1.66, .3, 'seated Columbia');
  const stern = view(mesh, site, Math.PI);
  // Jackson's rear view. Both curled edges project past the hull.
  near(stern(.04,5.13), 7.81, .18, 'Columbia lower stern scroll');
  near(stern(.04,7.16), 8.39, .18, 'Columbia upper stern scroll');
  for (const x of [-.67,.67]) near(stern(x,7.38), 8.1, .2, 'sea horses above stern');
}

function obelisk(mesh, site) {
  // The same probes as before the work was enlarged, in its own units.
  const own = (see) => (x, y) => see(x*OBELISK.scale, y*OBELISK.tall) / OBELISK.scale;
  for (let i = 0; i < 4; i++) {
    const face = own(view(mesh, site, i*Math.PI/2));
    const corner = own(view(mesh, site, i*Math.PI/2 + Math.PI/4));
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
// 105,217 / 28,869 triangles. T-4570 turned Columbia's figures round (every rod and
// oval at the sides its girth needs, roundCount; flat mane locks), restated as
// 231,437 / 43,663. T-4576 did the same for the lion fountain (its lions' masses and limbs
// at roundCount, lofted mane locks, feathered eagles on round globes, round festoons),
// restated as 275,427 / 45,551.
// Allow 10% for carving and tessellation changes.
// Round 2 against the plates: the barge's curved hull and the Republic's finely folded cape.
const baseline = { full: 290000, light: 45551 };
const full = new Map();
for (const detail of ['full','light']) {
  const { pieces } = grandBasin({ sites, water_m: water }, detail);
  assert.equal(pieces.length, 4, 'three solids and one spray');
  assert.deepEqual(pieces.filter(p => p.site).map(p => p.site.model).sort(), Object.keys(targets).sort());
  const counts = pieces.map(checkGeometry);
  const total = counts.reduce((a,b) => a+b, 0);
  assert.ok(total <= baseline[detail]*1.1, detail + ' triangle count ' + total);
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
    if (site.model === 'columbia') {
      // Plates 24 and 115: the steps reach 6.8 m past the pool toward the basin, where they end
      // against the stags' terrace (8 m along on the north bank, 5 m on the south). On the
      // paving the balustrade goes round the pool, and the columns' steps mark its two ends.
      const reach = (z) => 29.54 * Math.sqrt(1 - (z / 27.34) ** 2);
      near(max.x, reach(8), .1, 'north end of the steps');
      near(-min.x, reach(5), .1, 'south end of the steps');
      near(max.z, 27.34, .05, 'foot of the lakeward steps');
      near(-min.z, 21.06, .05, 'balustrade on the paving');
      columbiaPlan(mesh, site);
    } else {
      for (const x of [-min.x,max.x]) near(x, site.radius_m, .05, site.id + ' half-width');
      for (const z of [-min.z,max.z]) near(z, site.radius_m, .05, site.id + ' half-depth');
    }
    assert.ok(min.y < 0 && min.y > -.6, site.id + ' footing at waterline');
    const { summit, check } = targets[site.model];
    near(max.y, summit, .1, site.id + ' summit');
    check(mesh, site, detail);
    if (site.model === 'columbia') carvedBarge(mesh);
    else if (site.model === 'obelisk') carvedLions(mesh);
    else if (site.model === 'republic') smoothPier(mesh);
    else assert.ok(!mesh.geometry.attributes.aFairFamily, site.id + ' takes its family from its name');
  }
  console.log('1893 basin', detail, total, 'triangles including spray');
  for (const { mesh } of pieces) mesh.geometry.dispose();
  for (const material of new Set(pieces.map(p => p.mesh.material))) material.dispose();
}
