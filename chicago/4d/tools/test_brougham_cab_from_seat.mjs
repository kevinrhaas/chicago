#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4736. The Glessners' brougham from the visitor's own seat (cab-door.js showCabInside), on the
 * real near and mid models put together as driven-assembly-loader.js does:
 *
 *   - no line from the eye leaves the cab but through glass (closeCab): every direction round the
 *     seat, and close rays over the seat's ends, where the street showed past the cushion;
 *   - the pieces that close it hang on what they belong to (the door's frame on the door's leaf),
 *     are few, and dispose takes them away with the marks on the glass;
 *   - the glass is clear and mirrors by its own rule (cabGlassSees): every face that looks into
 *     the cab is marked so, and the reflection fades from street to sky with no edge.
 *
 * Node evidence only: geometry and numbers, no GPU and no picture (tools/cab_inside_study.html draws it).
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
const { createCabDoor, showCabInside, cabInsideSpec, cabGlassSees } = await import('../renderers/web/js/cab-door.js');
const { plainTransmissiveGlass } = await import('../renderers/web/js/glass.js');

const ROOT = new URL('../', import.meta.url);
const row = JSON.parse(fs.readFileSync(new URL('data/transport/driven/loops.json', ROOT), 'utf8')).rows.find(r => r.id === 'prairie_driven_brougham_glessner_1904');
const S = cabInsideSpec(row.cab_inside), [sx, sy, sz] = row.cab_seat_local_m, eye = [sx, sy + row.cab_eye_m, sz];
let failures = 0, checks = 0;
const ok = (cond, msg) => { checks++; console.log(`${cond ? 'PASS' : 'FAIL'} ${msg}`); if (!cond) failures++; };

async function coach(file, inside = row.cab_inside) {
  const b = fs.readFileSync(new URL(`renderers/web/${file}`, ROOT));
  const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '');
  plainTransmissiveGlass(g.scene);
  const door = createCabDoor(g.scene, row.cab_door); door.set(0);
  const cab = showCabInside(g.scene, inside);
  g.scene.updateMatrixWorld(true);
  return { scene: g.scene, door, cab };
}
/** Every triangle of the coach's body as the seat sees it: corners, edges, and which side draws. */
function soup(scene) {
  const rows = [], v = new THREE.Vector3();
  scene.traverse(o => {
    if (!o.isMesh || !/^surface_vehicle_(body|root)/.test(o.name)) return;
    const P = o.geometry.getAttribute('position'), I = o.geometry.index, mats = [].concat(o.material);
    const at = i => v.fromBufferAttribute(P, I ? I.getX(i) : i).applyMatrix4(o.matrixWorld).toArray();
    const groups = mats.length > 1 ? o.geometry.groups : [{ start: 0, count: I ? I.count : P.count, materialIndex: 0 }];
    for (const g of groups) for (let i = g.start; i < g.start + g.count; i += 3) {
      const a = at(i), b = at(i + 1), c = at(i + 2);
      rows.push([...a, b[0] - a[0], b[1] - a[1], b[2] - a[2], c[0] - a[0], c[1] - a[1], c[2] - a[2], mats[g.materialIndex].side]);
    }
  });
  const T = new Float64Array(rows.length * 10); rows.forEach((r, i) => T.set(r, i * 10));
  return T;
}
function blocked(T, o, d) {
  for (let k = 0; k < T.length; k += 10) {
    const ax = T[k + 3], ay = T[k + 4], az = T[k + 5], bx = T[k + 6], by = T[k + 7], bz = T[k + 8];
    const px = d[1] * bz - d[2] * by, py = d[2] * bx - d[0] * bz, pz = d[0] * by - d[1] * bx, det = ax * px + ay * py + az * pz;
    if (Math.abs(det) < 1e-12 || (T[k + 9] === THREE.FrontSide && det < 0) || (T[k + 9] === THREE.BackSide && det > 0)) continue;
    const f = 1 / det, x = o[0] - T[k], y = o[1] - T[k + 1], z = o[2] - T[k + 2], u = f * (x * px + y * py + z * pz);
    if (u < 0 || u > 1) continue;
    const qx = y * az - z * ay, qy = z * ax - x * az, qz = x * ay - y * ax, w = f * (d[0] * qx + d[1] * qy + d[2] * qz);
    if (w >= 0 && u + w <= 1 && f * (bx * qx + by * qy + bz * qz) > 1e-4) return true;
  }
  return false;
}
const round = n => Array.from({ length: n }, (_, i) => { const y = 1 - 2 * (i + .5) / n, r = Math.sqrt(1 - y * y), p = i * 2.399963229728653; return [r * Math.cos(p), y, r * Math.sin(p)]; });
const toward = p => { const d = p.map((x, k) => x - eye[k]), l = Math.hypot(...d); return d.map(x => x / l); };
const ends = []; for (const s of [1, -1]) for (let y = .7; y < 1.1; y += .025) for (let z = -1.06; z < -.4; z += .025) ends.push(toward([s * .53, y, z]));
const escapes = (T, dirs) => dirs.filter(d => !blocked(T, eye, d)).length;

for (const [name, file] of [['near', row.vehicle_file], ['mid', row.vehicle_file_light]]) {
  const c = await coach(file), T = soup(c.scene), dirs = round(5000);
  if (name === 'near') {
    const open = await coach(file, { ...row.cab_inside, sash_m: null, seat_board_m: null }), T0 = soup(open.scene), was = [escapes(T0, dirs), escapes(T0, ends)];
    ok(was[0] > 10 && was[1] > 10, `near: as the model leaves it, lines from the seat that leave past the cab's own edges: ${was[0]} of ${dirs.length} all round, ${was[1]} of ${ends.length} by the seat's ends`);
  }
  const now = [escapes(T, dirs), escapes(T, ends)];
  ok(now[0] === 0 && now[1] === 0, `${name}: closed: ${now[0]} of ${dirs.length} all round, ${now[1]} of ${ends.length} by the seat's ends`);
  const added = []; c.scene.traverse(o => { if (/:(sash|closing)$/.test(o.name)) added.push(o); });
  const tris = added.reduce((n, o) => n + o.geometry.getAttribute('position').count / 3, 0);
  ok(added.length === 3 && tris < 700, `${name}: ${added.length} pieces, ${tris} triangles: ${added.map(o => o.name).join(', ')}`);
  const leaf = added.find(o => /:door:sash$/.test(o.name)), p = new THREE.Vector3(), at = () => { c.scene.updateMatrixWorld(true); return p.set(-.59, 1.5, .25).applyMatrix4(leaf.matrixWorld).clone(); };
  const shut = at(); c.door.set(1); const moved = at().distanceTo(shut); c.door.set(0);
  ok(moved > .4 && added.filter(o => o !== leaf).every(o => !/:door/.test(o.name)), `${name}: the door's frame swings with the door (${moved.toFixed(2)} m at its latch edge)`);
  // The marks: seen from the seat every pane shows a face that looks in; from the street, out.
  let faces = 0, wrong = 0; const marked = [];
  c.scene.traverse(o => {
    const m = o.geometry?.getAttribute('cabGlassOut'); if (!m) return; marked.push(o);
    const P = o.geometry.getAttribute('position'), I = o.geometry.index, v = [0, 1, 2].map(() => new THREE.Vector3());
    for (let i = 0; i < I.count; i += 3) {
      v.forEach((q, k) => q.fromBufferAttribute(P, I.getX(i + k)).applyMatrix4(o.matrixWorld));
      const n = v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0])), area = n.length() / 2; if (area < 1e-5) continue; n.normalize();
      const big = Math.max(Math.abs(n.x), Math.abs(n.z)) > .9 && area > 4e-3; if (!big) continue; faces++;
      const fromSeat = n.dot(new THREE.Vector3(...eye).sub(v[0])) > 0 ? 1 : -1;   // +1: its front is what the seat sees
      for (let k = 0; k < 3; k++) if (m.getX(I.getX(i + k)) * fromSeat > 0) { wrong++; break; }
    }
  });
  ok(marked.length >= 3 && faces > 20 && wrong === 0, `${name}: ${marked.length} glass meshes, ${faces} pane faces marked, ${wrong} the wrong way`);
  c.cab.dispose();
  let left = 0; c.scene.traverse(o => { if (/:(sash|closing|lining)$/.test(o.name) || o.geometry?.getAttribute('cabGlassOut') || [].concat(o.material ?? []).some(m => m.userData.cabGlass)) left++; });
  ok(left === 0, `${name}: put away, nothing of it is left on the coach`);
}
ok(S.clear_glass === true, 'the cab\'s glass is drawn clear');
ok(cabGlassSees(S, false, .5).cab === 1 && cabGlassSees(S, false, -.5).sky === 0, 'a pane seen from inside mirrors the cab, never the sky or the plain');
let step = 0, sum = 0; for (let r = -1; r < 1; r += .005) { const a = cabGlassSees(S, true, r), b = cabGlassSees(S, true, r + .005); step = Math.max(step, Math.abs(a.sky - b.sky)); sum = Math.max(sum, Math.abs(a.sky + a.street + a.cab - 1)); }
ok(step < .03 && sum < 1e-9 && cabGlassSees(S, true, -.3).street === 1 && cabGlassSees(S, true, .5).sky === 1, `from outside, the street fades into the sky with no edge (largest step in a third of a degree ${step.toFixed(3)})`);
for (const bad of [{ glass_street_y: [.3, .1] }, { seat_light: 0 }, { glass_street: [1, 1] }]) { let threw = false; try { cabInsideSpec({ ...row.cab_inside, ...bad }); } catch { threw = true; } ok(threw, `refused: ${JSON.stringify(bad)}`); }
console.log(failures ? `\n${failures} of ${checks} checks FAILED` : `\n${checks} checks passed`);
process.exit(failures ? 1 : 0);
