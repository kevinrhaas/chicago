#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Inspect each Court elevation in isolation, so a neighbouring hall cannot
// stand in for a missing wall. Heights are in metres above a nonzero grade.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { createFairDistricts } = await import('../renderers/web/js/fair-districts.js');
const { createAdministrationBuilding, ADMINISTRATION_1893: PLATES } = await import('../renderers/web/js/administration-building-1893.js');
const city = JSON.parse(await readFile(new URL('../data/context/1893.json', import.meta.url)));
const sites = city.fair_districts.flatMap(d => d.buildings);
const grade = 2;
const ground = () => grade;

function near(value, expected, tolerance, label) {
  assert.ok(Math.abs(value - expected) <= tolerance, `${label}: got ${value}, expected ${expected} ± ${tolerance} m`);
}

// Stand outside a traced edge, looking inward. x runs right from its
// midpoint. Measure the first visible surface relative to the trace.
function elevation(mesh, [e,n], [u,v]) {
  const width = Math.hypot(u-e, v-n);
  const along = new THREE.Vector3((u-e)/width, 0, (n-v)/width);
  const inward = new THREE.Vector3(along.z, 0, -along.x);
  function point(x, y, depth) {
    return new THREE.Vector3((e+u)/2, grade+y, -(n+v)/2)
      .addScaledVector(along, x).addScaledVector(inward, depth);
  }
  // With a setback, sight up from eye height to (x,y) on the trace.
  // Otherwise use a horizontal section to probe the mouldings directly.
  function depth(x, y, setback = 0) {
    const origin = setback ? point(x,1.65,-setback) : point(x,y,-5);
    const target = point(x,y,0);
    const ray = new THREE.Raycaster(origin, target.clone().sub(origin).normalize());
    const [hit] = ray.intersectObject(mesh);
    assert.ok(hit, `${mesh.name} missing surface at ${x}, ${y}`);
    return hit.point.sub(target).dot(inward);
  }
  return { depth, point, width, inward };
}

function administration(mesh, site) {
  // Measure across the flats of the dark band, below the hanging
  // garlands. Both ends of each ray are in the landmark's local frame.
  // The plates give 39.2 m there; Flinn's 120 ft is the structure inside the staff.
  const band = PLATES.Y.band + .12;
  for (let i = 0; i < 8; i++) {
    const direction = new THREE.Vector3(Math.cos(i*Math.PI/4),0,Math.sin(i*Math.PI/4));
    const from = direction.clone().multiplyScalar(25).setY(band);
    const ray = new THREE.Raycaster(mesh.localToWorld(from), direction.negate().transformDirection(mesh.matrixWorld));
    const [hit] = ray.intersectObject(mesh);
    assert.ok(hit, 'Administration dome face ' + i);
    near(2*(25-hit.distance), site.dimensions_m.dome_diameter, .3, 'Administration dome diameter');
  }
  const { pts } = site.footprints[0];
  // The landmark outline runs clockwise. Look in from the Basin.
  const { depth } = elevation(mesh, pts[14], pts[13]);
  assert.ok(depth(1.5,5,35) - depth(8,5,35) > .5, 'Administration entrance reveal');
  // Eight shafts to a front, 3.41 m apart.
  for (let j = 0; j < 8; j++) {
    const x = (j - 3.5)*PLATES.BAY;
    assert.ok(depth(x + (j < 4 ? 1 : -1)*PLATES.BAY/2,30) - depth(x,30) > 4, 'open colonnade between the shafts');
  }
  // Three roundels on the face of the drum above the entrance.
  for (const x of [-5.25,0,5.25]) {
    assert.ok(depth(x+1.5,49.02) - depth(x,49.02) > .12, 'Administration roundel at ' + x);
  }
  // Plates 23 and 25: a splayed pier ends each front, and behind it a bowed bay stands
  // back in the corner with two shafts and open space between them.
  for (const s of [-1,1]) {
    near(depth(s*15,37.5), .42, .1, 'Administration front entablature');
    near(depth(s*17,37.5), 1.5, .2, 'Administration splayed corner');
    near(depth(s*19.5,37.5), 4, .3, 'Administration bowed entablature');
    assert.ok(depth(s*19.9,30) - depth(s*18.89,30) > 3, 'open corner colonnade');
  }
  // The entrance columns stand 9.7 m back from the pavilions, Flinn's 32 ft recess.
  near(site.span_m/2 - (site.dimensions_m.rotunda/2 - depth(PLATES.ENTRY.column,10)) + .7, 32*.3048, .2, 'Administration recess');
}

function electricity(mesh, site) {
  const [a,b,c,d] = site.parts[0].pts;
  const south = elevation(mesh, b, c);
  assert.ok(south.depth(3,5,35) - south.depth(10,5,35) > 10, 'Electricity hemicycle');
  // Just below the lantern arch's crown the centre is open and
  // the sides curve in. A rectangular opening would miss the sides.
  const [,left,right] = site.parts[5].pts;
  const lantern = elevation(mesh, left, right);
  const opening = new THREE.Raycaster(lantern.point(0,33.85,-1), lantern.inward, 0, 15);
  assert.equal(opening.intersectObject(mesh).length, 0, 'Electricity open corner lantern');
  for (const x of [-.94,.94]) near(lantern.depth(x,33.85), 4.5, .3, 'Electricity lantern arch');

  const north = elevation(mesh, d, a);
  // Plate 29. The restaurant screens sit behind five arches, with
  // single columns and divided fanlights on the adjoining wings.
  for (let i=-2;i<=2;i++) {
    const x=6.9*i;
    assert.ok(north.depth(x,4)-north.depth(x+2.87,4)>3,'restaurant arcade');
  }
  for (const side of [-1,1]) for (const bay of [20.74,27.72,34.7]) {
    const x=side*bay;
    assert.ok(north.depth(x+1,4)-north.depth(x,4)>.75,'lagoon column');
    for (const dx of [-.96,.96])
      assert.ok(north.depth(x,11.6)-north.depth(x+dx,11.6)>.1,'three-part fanlight');
  }
  assert.ok(north.depth(1.2,21) - north.depth(1.2,22.3) > .15, 'Electricity lunette transom');
  // Sight down onto the canvas at two depths. Both rays would hit
  // the same arcade cornice if the awning vanished.
  for (const [z,y] of [[.7,12.65],[2.6,13.98]]) {
    const ray = new THREE.Raycaster(north.point(.5,16,z), new THREE.Vector3(0,-1,0));
    const [hit] = ray.intersectObject(mesh);
    near(hit?.point.y - grade, y, .15, 'Electricity restaurant awning');
  }
}

function agriculture(mesh, site, detail) {
  const [a,b] = site.parts[0].pts;
  const { depth } = elevation(mesh, a, b);
  for (const s of [-1,1]) {
    assert.ok(depth(s*6.9,5,35) - depth(s*3.6,5,35) > 5, 'Agriculture recessed doors');
    assert.ok(depth(s*12,5,35) - depth(s*15,5,35) > 2, 'narrow bay by Agriculture portico');
    if (detail === 'full') {
      // Sight through a wreath to the drum, then onto its raised rim.
      assert.ok(depth(s*1.2,30.85) - depth(s*1.2,31.34) > .8, 'Agriculture open wreath');
    }
  }
  // Count separate high hoists, excluding rigid flagpoles and the lower
  // flags along the wings. Wind data stores zero run at the attachment.
  const { position, aFairCloth } = mesh.geometry.attributes;
  assert.ok(aFairCloth, 'Agriculture flag attachments');
  const hoists = new Set();
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) > grade+37 && aFairCloth.getW(i) > 0 && aFairCloth.getZ(i) === 0)
      hoists.add([position.getX(i), position.getZ(i)].join(','));
  }
  assert.equal(hoists.size, 2, 'Agriculture portico flags');
  // T-4576: Diana is turned, not ringed posts and flat strips. Through her
  // waist the gilt faces look out all round: twelve ways on Full, six on Light.
  const { color, normal } = mesh.geometry.attributes;
  const gilt = new THREE.Color('#ac7936'), waist = grade + site.parts[5].height_m + .86 + 3.1;
  const ways = new Set();
  for (let i = 0; i < position.count; i += 3) {
    if (Math.abs(color.getX(i)-gilt.r) + Math.abs(color.getY(i)-gilt.g) + Math.abs(color.getZ(i)-gilt.b) > .002) continue;
    const y = (position.getY(i) + position.getY(i+1) + position.getY(i+2)) / 3;
    if (Math.abs(y - waist) > .3 || Math.abs(normal.getY(i)) > .7) continue;
    ways.add(Math.round(Math.atan2(normal.getZ(i), normal.getX(i)) * 12 / Math.PI));
  }
  assert.ok(ways.size >= (detail === 'full' ? 12 : 6), 'Agriculture Diana turned round: ' + ways.size);
}

function machinery(mesh, site) {
  const [a,b] = site.parts[0].pts;
  const { width, depth } = elevation(mesh, a, b);
  // Three lower arches on each corner facing the Court. Probe the
  // recessed doors and the intervening piers separately.
  for (const s of [-1,1]) {
    const center = s*(width/2-10);
    for (const dx of [-5.8,0,5.8]) near(depth(center+dx,2.55,25), 5.2, .5, 'Machinery door');
    for (const dx of [-2.9,2.9]) near(depth(center+dx,2.55,25), 1.2, .5, 'Machinery pier');
    near(depth(center,9), 5.2, .5, 'Machinery open gallery above central arch');
    for (const dx of [-7.28,-2.9,2.9,7.28]) near(depth(center+dx,9), 1.3, .4, 'Machinery gallery column');
    // Louvres and inset upper eave of the broadened roof monitor, at the heights plate 24 gives the roofs.
    near(depth(s*70,25.1), 13, .35, 'Machinery roof louvres');
    near(depth(s*70,27.86), 15.1, .35, 'Machinery upper eave');
  }
}

function manufactures(mesh, site) {
  // Official Views 1, 2, 3, 5 and 21 and Campbell, fitted together, put the ridge
  // at 67.84 m and the lantern's eave at 62.34 m (MANUFACTURES-VIEWS.md). Verify the
  // slope on both sides so a flat roof with the right peak would still fail this check.
  const nave = site.parts[1];
  const ridge = 67.84;
  near(nave.height_m, ridge, .001, 'Manufactures survey height');
  const [a,b,,d] = nave.pts;
  const {point} = elevation(mesh,a,b);
  const halfWidth = Math.hypot(d[0]-a[0],d[1]-a[1])/2;
  for (const offset of [-20,20]) {
    const origin = point(0,80,halfWidth+offset);
    const [hit] = new THREE.Raycaster(origin,new THREE.Vector3(0,-1,0)).intersectObject(mesh);
    assert.ok(hit, 'Manufactures clerestory');
    near(hit.point.y-grade, ridge-Math.abs(offset)*5.5/22.3, .2, 'Manufactures roof section');
  }
  // The plates show the same gate on all the fronts they reach: four shafts at 7.9 and
  // 17.08 m from the middle, standing forward of the wall on pedestals.
  for (const [part,i] of [[8,0],[7,1],[9,2],[6,3]]) {
    const pts = site.parts[part].pts;
    const { width, depth } = elevation(mesh, pts[i], pts[(i+1)%4]);
    for (const s of [-1,1]) {
      for (const x of [s*17.08,s*7.9]) near(depth(x,10), -3.46, .1, 'Manufactures shaft ' + part);
      near(depth(s*17.08,3), -3.93, .05, 'Manufactures pedestal ' + part);
      near(depth(s*17.08,34.4), -2.9, .25, 'Manufactures eagle ' + part);
      assert.ok(depth(s*12.85,9,35) > 8, 'Manufactures side arch ' + part);
    }
    assert.ok(depth(0,9,35) - depth(8.4,9,35) > 7, 'Manufactures vaulted entrance ' + part);
    // Plate 3. Look past the upper rail into a recessed round light,
    // above its head at the plaster field, then below at the transom.
    const glass=depth(.49,11.97);
    near(glass-depth(1.91,11.97),.42,.03,'Manufactures inner arch reveal');
    near(glass-depth(.49,14.9),.42,.03,'Manufactures frieze above arches');
    assert.ok(depth(.49,4.15)-depth(.49,3.51)>.16,'Manufactures door transom');
    assert.ok(depth(.49,1.65)>11,'Manufactures hall visible through doorway');
  }
  // First run south from the west gate. Read a bay near the middle,
  // away from corner returns, to catch a flattened Light arcade.
  const arcade=elevation(mesh,site.parts[8].pts[1],site.parts[4].pts[1]);
  const middle=-11; // a bay's middle; the corner pavilion takes the last 20 m of the run
  const pane=arcade.depth(middle+1.2,2);
  near(pane,5.78,.05,'Manufactures ground glazing');
  near(pane-arcade.depth(middle,2),.136,.025,'Manufactures ground pier');
  near(pane-arcade.depth(middle+1,5),3.45,.08,'Manufactures arcade reveal');
}

function mines(mesh, site) {
  const [a,,,d]=site.parts[0].pts;
  const { depth, point }=elevation(mesh,d,a);
  // Official Views 34. The small pediment stands ahead of the rail,
  // between two open gallery bays. The vault shelters a deeper door.
  near(depth(0,8.54),5.43,.07,'Mines inner pediment');
  near(depth(3.28,8.35),5.85,.08,'Mines portal rail');
  near(depth(0,2.1),6.97,.04,'Mines recessed entrance');
  const right=point(1,0,0).sub(point(0,0,0)).normalize();
  for (const s of [-1,1]) {
    near(depth(.4,11.42)-depth(s*1.78,11.42),.09,.02,'Mines upper mullions');
    // Plate 35. Shoot across the landing at both returned jambs.
    const across=(z,y=4)=>new THREE.Raycaster(point(0,y,z),right.clone().multiplyScalar(s))
      .intersectObject(mesh)[0].distance;
    near(across(1.46)-across(1.2),.21,.03,'Mines inset jamb');
    assert.ok(across(2.7,.72+1.65)>4.54,'Mines clear landing');
    for (const x of [s*17.37,s*29.12]) {
      near(depth(x,3),2.92,.08,'Mines single loggia column');
      for (const offset of [-1.86,1.86]) {
        // At eye height above the landing, see all the way to the door.
        near(depth(x+offset,.72+1.65),6.01,.03,'Mines loggia stair clearance');
        const fan=depth(x+offset,6.26);
        near(fan,6.05,.03,'Mines transom light');
        near(fan-depth(x+offset+1.17,6.26),.16,.03,'Mines fan rim');
      }
      near(depth(x,8.35),2.63,.04,'Mines gallery post');
      near(depth(x+1.45,8.31),2.76,.05,'Mines horizontal spoke');
      // Look through a triangular opening on each side of the post.
      for (const sign of [-1,1])
        assert.ok(depth(x+sign*.45,8.54)>5,'Mines pierced gallery');
    }
  }
}

// Model summits include finials and standards above the mapped roof heights.
for (const [id, summit, inspect] of [
  ['administration_building_1893', 82.3, administration],
  ['electricity_building', 51.51, electricity],
  ['agriculture_hall', 46.13, agriculture],
  ['machinery_hall', 69.8, machinery], // towers 69.8 m in Official Views plate 24, fitted to the surveyed walls; they were drawn at 60
  ['mines_mining', 43.43, mines],
  ['manufactures_liberal_arts', 67.84, manufactures],
]) {
  const site = [city.fair_landmark, ...sites].find(s => s.id === id);
  assert.ok(site, id);
  const pts = (site.parts ?? site.footprints)[0].pts;
  const plan = new THREE.Box3().setFromPoints(pts.map(([e,n]) => new THREE.Vector3(e,grade,-n)));
  let full;
  for (const detail of ['full','light']) {
    const label = id + ' ' + detail;
    let mesh;
    if (site === city.fair_landmark) {
      [mesh] = createAdministrationBuilding(site, ground, null, detail);
    } else {
      const layer = await createFairDistricts([{ year:'1893', buildings:[site] }], ground, null, detail);
      assert.equal(layer.pieces.length, 1, label);
      mesh = layer.pieces[0].piece;
    }
    const g = mesh.geometry;
    const { position, normal } = g.attributes;
    assert.ok(g.hasAttribute('color') && g.hasAttribute('_confidence'), label + ' vertex attributes');
    if (site !== city.fair_landmark) assert.ok(g.hasAttribute('uv') && mesh.material.map, label + ' atlas');
    for (const [name, attr] of Object.entries(g.attributes)) {
      assert.equal(attr.count, position.count, label + ' ' + name);
      assert.ok(attr.array.every(Number.isFinite), label + ' ' + name);
    }
    for (let i = 0; i < normal.count; i++) {
      if (Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) < .98)
        assert.fail(label + ' degenerate normal at vertex ' + i);
    }
    const triangles = (g.index ?? position).count / 3;
    if (detail === 'full') full = triangles;
    else assert.ok(triangles < full, id + ' Light should simplify the mesh');
    // Administration is indexed and also has a local map transform.
    // Measure the actual vertices in world space for all halls.
    const bounds = new THREE.Box3().setFromObject(mesh, true);
    near(bounds.min.y, grade, .2, label + ' foundation');
    near(bounds.max.y, grade+summit, .25, label + ' summit');
    // Electricity's rounded lagoon corners fall about 4 m inside the plan.
    for (const edge of ['min','max']) for (const axis of ['x','z']) {
      near(bounds[edge][axis], plan[edge][axis], 5, label + ' ' + edge + ' ' + axis);
    }
    inspect(mesh, site, detail);
    console.log(label, triangles, 'triangles');
    g.dispose();
    mesh.material.dispose();
  }
}
