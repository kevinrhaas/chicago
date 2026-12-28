#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4311 round 13 (People H26). The round 12 recheck of dev (people review run 52185195268,
 * riders/glessner-brougham-passenger-streetside) drew a white edge down the left side and over the
 * top of the rounded seat back beside Mr. Glessner, not in round 11's frame. The round 12 diagnosis
 * frames colour that part as the leather upholstery (surface_vehicle_body_2). Its cause is the
 * Interact use outline (use-outline.js): the team is the thing the key names beside the coach, and
 * the outline draws the lamp-white silhouette line on the team's MAX_PARTS largest meshes. Round 12
 * marked the cab's two linings userData.noUseOutline (their sills drew the window line); that freed
 * two places, and the upholstery, the next mesh in size (1.17 m in bounding radius), took one, so the seat back's
 * rounded edge (n.v passing 0) lit as the line. The upholstery is the cab's inside too, seen only
 * through its glass: cab-door.js showCabInside now marks it (cab_inside.no_outline_of).
 *
 * On the real brougham-v20-near.glb and -mid.glb, assembled as driven-assembly-loader.js does
 * (glass.js, the door cut, coachwork.js, cab-door.js showCabInside with the row's cab_inside):
 *   - the meshes of the coach the outline could draw (outlineMeshes, every size), and whether any is
 *     the cab's inside (lining or seat upholstery): as dev draws it and now;
 *   - where the upholstery stood among the coach's parts, by the size the outline ranks by;
 *   - dispose takes the mark off again.
 * Which of the team's parts (horses, coachman, passenger) fill the 12 places is read in the picture
 * run's note (tools/people_review_shots.mjs, "H26 r13 outline"), not here.
 *
 * Node evidence only: geometry and materials on the CPU. No GPU, no device, no picture.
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
const { applyCoachwork } = await import('../renderers/web/js/coachwork.js');
const { outlineMeshes, MAX_PARTS } = await import('../renderers/web/js/use-outline.js');

const ROOT = new URL('../', import.meta.url);
const row = JSON.parse(fs.readFileSync(new URL('data/transport/driven/loops.json', ROOT), 'utf8')).rows
  .find(r => r.id === 'prairie_driven_brougham_glessner_1904');
let failures = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'} ${msg}`); if (!cond) failures++; };
const S = cabInsideSpec(row.cab_inside);
const inner = o => /:lining$/.test(o.name) || new RegExp(S.no_outline_of).test([].concat(o.material)[0]?.name ?? '');

ok(S.no_outline_of === 'upholstery|leather', `cab_inside.no_outline_of defaults to the coach's upholstery (${S.no_outline_of})`);
for (const file of [row.vehicle_file, row.vehicle_file_light].filter(Boolean)) {
  const tag = file.split('/').pop();
  const b = fs.readFileSync(new URL(`renderers/web/${file}`, ROOT));
  const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '');
  plainTransmissiveGlass(g.scene);
  const door = createCabDoor(g.scene, row.cab_door); door.set(0);
  applyCoachwork(g.scene, row.vehicle_finish, { wheelRadius_m: row.wheel_radii_m[0] });
  const inside = showCabInside(g.scene, row.cab_inside);
  const scene = new THREE.Scene(); scene.add(g.scene); scene.updateMatrixWorld(true);
  const seats = [];
  g.scene.traverse(o => { if (o.isMesh && /^surface_vehicle_body/.test(o.name) && new RegExp(S.no_outline_of).test([].concat(o.material)[0]?.name ?? '')) seats.push(o); });
  const now = outlineMeshes([g.scene], { max: 999 });
  // dev (round 12): the linings marked, the upholstery not
  for (const s of seats) delete s.userData.noUseOutline;
  const dev = outlineMeshes([g.scene], { max: 999 });
  for (const s of seats) s.userData.noUseOutline = true;
  const devIn = dev.filter(x => inner(x.mesh)), nowIn = now.filter(x => inner(x.mesh));
  const rank = dev.findIndex(x => seats.includes(x.mesh));
  ok(seats.length >= 1 && inside.unoutlined?.length === seats.length && seats.every(s => s.userData.noUseOutline === true),
    `${tag}: the seat upholstery (${seats.map(s => s.name).join(', ')}) is marked no edge of the coach for the use outline`);
  ok(devIn.length >= 1 && nowIn.length === 0,
    `${tag}: parts of the cab's inside the use outline could draw: dev ${devIn.length} (${devIn.map(x => `${x.mesh.name} ${(2 * x.size).toFixed(2)} m`).join(', ')}) -> now ${nowIn.length}`);
  ok(rank >= 0 && rank < MAX_PARTS && now.length === dev.length - seats.length,
    `${tag}: on dev the upholstery is the coach's part ${rank + 1} by size, inside the outline's ${MAX_PARTS} places; now ${now.length} of the coach's meshes can be outlined, the upholstery not among them`);
  inside.dispose();
  ok(seats.every(s => !('noUseOutline' in s.userData)), `${tag}: dispose takes the mark off the upholstery`);
  console.log(`${tag}: cab-inside parts the outline could draw: dev ${devIn.length} -> now ${nowIn.length}; upholstery was part ${rank + 1} of ${dev.length} by size`);
}
if (failures) { console.error(`test_brougham_use_outline_seat: ${failures} failed`); process.exit(1); }
console.log('test_brougham_use_outline_seat: PASS');
