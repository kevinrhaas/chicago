#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4311 round 9 (People H26). The independent review of dev (build-server pictures,
 * riders/glessner-brougham-passenger-kerbside and -streetside) found the Glessner brougham's
 * window beside the seat drawn solid black, so Mr. Glessner could not be seen, and a bright
 * seam line across the cab body; round 8 (#3349) left the cab's inside panels in the outside
 * paint. This checks renderers/web/js/cab-door.js showCabInside with the row's `cab_inside`, on
 * the real brougham-v20-near.glb and -mid.glb, against the same assembly as dev drew it (the
 * door cut, glass.js plainTransmissiveGlass, showCabInside without the spec):
 *
 *   - glass: the rear quarter's material, opaque before; after, the coach's own cabin glass
 *     (blended, light, no transmission, no depth write, drawn from outside (round 10), so three draws it after
 *     every opaque thing and the seated figure behind it is never hidden);
 *   - the passenger seen: rays from the review's two cameras (2.3 m off his head bone, level,
 *     aimed 0.2 m under it, 40 degree lens) and from walk-height eyes to points over Mr.
 *     Glessner's head, shoulders and chest at his seat: how many reach him passing only glass;
 *   - the seam: how many pixels long, along the waist in the two review frames, a line of
 *     glossy up-facing body faces mirrors the sky at a glance (Schlick F > 0.15 with the
 *     drawn, interpolated normal): the waist rail's flat cap, a hairline across the body;
 *   - the lining: from the two cab-seat eyes, of the rays whose first surface is the lacquered
 *     body inside the glazing line, how many see the outside paint, and how many the lining;
 *   - and dispose puts every geometry and material back.
 *
 * Node evidence: geometry, materials and ray casts only. No GPU, no device, no picture.
 */
import fs from 'node:fs';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return next(s, c);
}`)}`, import.meta.url);
const THREE = await import('three');
const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
const { createCabDoor, showCabInside, cabInsideSpec } = await import('../renderers/web/js/cab-door.js');
const { plainTransmissiveGlass } = await import('../renderers/web/js/glass.js');

const ROOT = new URL('../', import.meta.url);
const row = JSON.parse(fs.readFileSync(new URL('data/transport/driven/loops.json', ROOT), 'utf8')).rows
  .find(r => r.id === 'prairie_driven_brougham_glessner_1904');
let failures = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'} ${msg}`); if (!cond) failures++; };

ok(row?.cab_door && row.cab_inside, 'the Glessner brougham row carries its cab door and cab_inside');
const S = cabInsideSpec(row.cab_inside);
let threw = false; try { cabInsideSpec({ ...row.cab_inside, glazing_x_m: undefined }); } catch { threw = true; }
ok(threw, 'a cab_inside without its glazing line is refused');

async function coach(file, withSpec) {
  const b = fs.readFileSync(new URL(`renderers/web/${file}`, ROOT));
  const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '');
  plainTransmissiveGlass(g.scene);               // as driven-assembly-loader.js parses it
  const door = createCabDoor(g.scene, row.cab_door); door.set(0);
  const inside = withSpec ? showCabInside(g.scene, row.cab_inside) : showCabInside(g.scene);
  g.scene.updateMatrixWorld(true);
  const solids = []; g.scene.traverse(o => { if (o.isMesh && o.visible) solids.push(o); });
  return { scene: g.scene, door, inside, solids };
}
const matOf = h => Array.isArray(h.object.material) ? h.object.material[h.face.materialIndex] : h.object.material;
const isGlass = m => m.transparent && m.opacity < .5;
const ray = new THREE.Raycaster();

// Mr. Glessner as he sits (the row's seat; his head bone 0.73 m over the cushion, the review's
// reading of dev: head 5.885 m against the coachman's 6.624 m on a box 0.668 m higher).
const P = row.passengers[0].seat_local_m;
const head = new THREE.Vector3(P[0], 1.83, P[2]);
const targets = [];
for (const dx of [-.1, 0, .1]) for (let y = 1.35; y <= 1.9001; y += .05) for (const dz of [.04, .1]) targets.push(new THREE.Vector3(P[0] + dx, y, P[2] + dz));
const review = side => {
  const cam = new THREE.PerspectiveCamera(40, 960 / 600, .05, 100);
  cam.position.set(head.x + side * 2.3, head.y, head.z); cam.lookAt(head.x, head.y - .2, head.z); cam.updateMatrixWorld(true);
  return cam;
};
// Walk-height eyes (the walk 0.15 m up, a 1.6 m eye) 2.5-4 m out, square on and 30 degrees off.
const eyes = [];
for (const side of [1, -1]) for (const d of [2.5, 4]) for (const off of [0, .5, -.5]) eyes.push(new THREE.Vector3(head.x + side * d, 1.75, head.z + off * d * .6));

function seen(c) {
  let clear = 0;
  const from = [review(1).position, review(-1).position, ...eyes];
  for (const o of from) for (const t of targets) {
    const dir = t.clone().sub(o), dist = dir.length();
    ray.set(o, dir.normalize()); ray.far = dist - .005;
    const blocked = ray.intersectObjects(c.solids, false).some(h => !isGlass(matOf(h)));
    if (!blocked) clear++;
  }
  return { clear, of: from.length * targets.length };
}
function seam(c) {
  // The line's length: in each review frame (960x600), the rows a few pixels either side of the
  // waist (its cap projected), every 6th column; a column counts when some ray there first meets
  // (past any glass) a glossy, up-facing face of the body whose clearcoat mirrors the sky at a
  // glance with the drawn, vertex-interpolated normal (Schlick F0 0.04, F > 0.15; a normal that
  // faces away from the eye, as on the cap's inner edge, mirrors fully).
  let cols = 0, worst = 0, faces = new Set();
  for (const side of [1, -1]) {
    const cam = review(side);
    const rows = [-1.1, -.4, .5].map(z => new THREE.Vector3(side * .61, S.sill_y_m, z).project(cam).y).map(y => Math.round((1 - y) * 300));
    const r0 = Math.max(0, Math.min(...rows) - 8), r1 = Math.min(599, Math.max(...rows) + 8);
    for (let col = 0; col < 960; col += 6) {
      let lit = false;
      for (let r = r0; r <= r1; r++) {
        ray.setFromCamera(new THREE.Vector2((col + .5) / 480 - 1, 1 - (r + .5) / 300), cam); ray.far = 8;
        const h = ray.intersectObjects(c.solids, false).find(x => !isGlass(matOf(x)));
        if (!h || !/^surface_vehicle_body/.test(h.object.name)) continue;
        const m = matOf(h); if (!(m.roughness < .5) || m.metalness > .5) continue;
        // An up-facing face (its triangle), shaded by its own vertex normals as drawn: not the
        // ray caster's, which turns a normal that faces away from the eye back toward it.
        if (h.face.normal.clone().transformDirection(h.object.matrixWorld).y < .9) continue;
        const nor = h.object.geometry.getAttribute('normal'); if (!nor || !h.barycoord) continue;
        const nrm = new THREE.Vector3();
        [h.face.a, h.face.b, h.face.c].forEach((k, j) => nrm.addScaledVector(new THREE.Vector3().fromBufferAttribute(nor, k), h.barycoord.getComponent(j)));
        nrm.transformDirection(h.object.matrixWorld);
        const cos = Math.max(0, -nrm.dot(ray.ray.direction)), F = .04 + .96 * (1 - cos) ** 5;
        worst = Math.max(worst, F);
        if (F > .15) { lit = true; faces.add(`${h.object.name}#${h.faceIndex}`); }
      }
      if (lit) cols++;
    }
  }
  return { n: cols, worst, faces: faces.size };
}
function lining(c) {
  const seats = [-1, 1].map(k => new THREE.Vector3(k * Math.abs(row.cab_seat_local_m[0]), row.cab_seat_local_m[1] + row.cab_eye_m, row.cab_seat_local_m[2]));
  let paint = 0, cloth = 0;
  for (const eye of seats) for (let i = 0, N = 2000; i < N; i++) {
    const y = 1 - 2 * (i + .5) / N, r = Math.sqrt(1 - y * y), t = i * 2.399963;
    ray.set(eye, new THREE.Vector3(Math.cos(t) * r, y, Math.sin(t) * r)); ray.far = 4;
    const h = ray.intersectObjects(c.solids, false)[0];
    if (!h || isGlass(matOf(h))) continue;
    const name = matOf(h).name;
    if (Math.abs(h.point.x) >= S.glazing_x_m) continue;   // outside the glass: the coach's outside, seen out of a window
    if (/lacquer/.test(name)) paint++; else if (name === S.name) cloth++;
  }
  return { paint, cloth };
}

const lines = [];
for (const file of [row.vehicle_file, row.vehicle_file_light].filter(Boolean)) {
  const before = await coach(file, false), after = await coach(file, true);
  const tag = file.split('/').pop();
  const quarter = c => { let q = null; c.scene.traverse(o => { if (o.isMesh && /^surface_vehicle_body/.test(o.name) && !q && o.geometry.boundingBox && o.material && /quarter_surface|cabin_glass/.test(o.material.name) && (o.geometry.computeBoundingBox(), o.geometry.boundingBox.max.z < -.4)) q = o; }); return q; };
  const qb = quarter(before), qa = quarter(after);
  const mb = qb.material, ma = qa.material;
  ok(!mb.transparent && mb.opacity === 1, `${tag}: on dev the rear quarter is ${mb.name}, opaque (opacity ${mb.opacity}, colour ${mb.color.r.toFixed(3)}): the black window`);
  ok(after.inside.glazed >= 1 && ma.transparent && ma.opacity <= .35 && !(ma.transmission > 0) && ma.depthWrite === false && ma.side === THREE.FrontSide,
    `${tag}: glazed with the coach's cabin glass ${ma.name} (blended, opacity ${ma.opacity}, transmission ${ma.transmission}, no depth write, its outer face; round 10, test_brougham_passenger_sides.mjs): drawn after the opaque figure, never hiding him`);
  ok(after.inside.opened_m2 > .2, `${tag}: the inner wall behind the two quarters opened above the waist, ${after.inside.opened_m2.toFixed(3)} m2`);
  const sb = seen(before), sa = seen(after);
  ok(sb.clear <= sb.of * .02, `${tag}: on dev ${sb.clear} of ${sb.of} sight lines from the review cameras and walk eyes reach Mr. Glessner`);
  ok(sa.clear >= sa.of * .6, `${tag}: glazed, ${sa.clear} of ${sa.of} reach him through glass only (${(100 * sa.clear / sa.of).toFixed(0)}%)`);
  const eb = seam(before), ea = seam(after);
  ok(eb.n >= 50, `${tag}: on dev a sky-mirroring line runs along ${eb.n} sampled columns (every 6th px) of the waist in the two review frames (${eb.faces} faces, worst Schlick F ${eb.worst.toFixed(2)}): the seam`);
  ok(ea.n <= eb.n * .1, `${tag}: after, ${ea.n} columns (${ea.faces} faces, worst F ${ea.worst.toFixed(2)}): the waist cap is inner sill and moulding`);
  const lb = lining(before), la = lining(after);
  ok(lb.paint > 1000, `${tag}: on dev, from the cab-seat eyes ${lb.paint} rays meet the outside paint on the inside of the body`);
  ok(la.paint === 0 && la.cloth >= lb.paint * .7, `${tag}: lined, ${la.paint} rays meet paint and ${la.cloth} the lining (the rest now go out through the quarter lights)`);
  const sill = after.scene.getObjectByName('surface_vehicle_body_0:lining')?.userData.cabLining;
  ok(sill?.sill_faces >= 8, `${tag}: the waist cap's outer edge is shaded as a moulding on ${sill?.sill_faces} faces`);
  // Dispose gives back the body as loaded.
  after.inside.dispose();
  let lin = 0; after.scene.traverse(o => { if (/:lining$/.test(o.name)) lin++; });
  const tris = c => c.scene.getObjectByName('surface_vehicle_body_0').geometry.index.count / 3;
  ok(lin === 0 && qa.material.name === mb.name && /quarter/.test(qa.material.name) && tris(after) === tris(before),
    `${tag}: dispose takes the linings away and gives back the body (${tris(after)} triangles, as dev) and the quarter's own material`);
  lines.push(`${tag}: quarter opacity ${mb.opacity} -> ${ma.opacity}; passenger sight lines ${sb.clear}/${sb.of} -> ${sa.clear}/${sa.of}; sky-mirroring waist line ${eb.n} -> ${ea.n} sampled columns (every 6th px); paint seen inside ${lb.paint} -> ${la.paint} (lining ${la.cloth}); opened ${after.inside.opened_m2.toFixed(3)} m2`);
}
console.log(lines.join('\n'));
if (failures) { console.error(`test_brougham_cab_glass: ${failures} failed`); process.exit(1); }
console.log('test_brougham_cab_glass: PASS');
