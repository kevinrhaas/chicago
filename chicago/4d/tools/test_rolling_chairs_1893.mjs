#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * test_rolling_chairs_1893.mjs — T-4415: the 1893 fair's rolling chairs go round the Court of
 * Honor, and the visitor can ride one or push it.
 *
 * The owner, 2026-12-18 ("Almost nobody is there"), and his rule for every year: "everything you
 * could board or drive you should be able to do both". Checks, on the published context:
 *   1. a chair on the round (rolling-chairs-1893-route.js; its own gate step asks that it is what
 *      tools/lay_rolling_chairs_1893.mjs lays), out and back, its wheels and its attendant, stands on the fair's paving
 *      or a canal bridge's carriageway, never on a furnishing, in the water or in a building;
 *   2. the chairs run: each calls at the stations, none closes on the one ahead, wheels turn;
 *   3. hire one at every station and ride to the next; take the push bar, push it on, hand it
 *      back and the attendant takes it on;
 *   4. its people: most chairs carry someone, never two in the visitor's place, an attendant at
 *      every chair (behind it at the bar, or beside it while the visitor pushes), stepping in
 *      time; on a shut day the chairs stand empty at their stations;
 *   5. the attendants' uniform: light blue, with a cap; the people on foot keep out of a chair's way
 *   6. the riders' legs (Kevin, 2026-12-19: "His legs appear to slice through the bottom of the
 *      seat"): every rider dress, baked as `footboard`, keeps its shins out of the seat's front and
 *      its soles on, not through, the footboard
 *      (team-bodies.js bodies).
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  if(s.startsWith('three/addons/'))return {url:'${vendor}addons/'+s.slice(13),shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const js = (f) => import(new URL('../renderers/web/js/' + f, import.meta.url).href);
const C = await js('rolling-chairs-1893.js');
const T = await js('fair-throng-1893.js');
const { canalCrossings } = await js('fair-crossings-1893.js');
const { fairTransit1933 } = await js('fair-transit-1933.js');
const { wearFor } = await js('human-wear.js');
const THREE = await import('three');
const doc = JSON.parse(await readFile(new URL('../data/context/1893.json', import.meta.url), 'utf8'));
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

// 1. The round on the paving.
const paving = T.pavingOf(doc.fair_walks);
const onBridge = (e, n) => canalCrossings.some(({ a, b, width }) => {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), de = (b[0] - a[0]) / L, dn = (b[1] - a[1]) / L;
  const x = (e - a[0]) * de + (n - a[1]) * dn, z = -(e - a[0]) * dn + (n - a[1]) * de;
  return x >= 0 && x <= L && Math.abs(z) <= width / 2 - 0.5;
});
const ROUND = { bandstand: 6.4, kiosk: 2.1, awning: 2.6, urn: 0.75, planter: 0.8, palm: 0.7, lantern: 0.3, flag: 0.35,
  us_flag: 0.45, banner: 0.35, globe: 1.6, deciduous: 0.5, bench: 1.0 };
const RECT = new Set(['balustrade', 'rope', 'flowerbed', 'hedge']);
const solids = doc.fair_furnishings.filter(([, e, n]) => e > 4700 && e < 5360 && n > -12150 && n < -11680);
const inSolid = (e, n) => solids.some(([kind, x, y, , yaw, , width, depth]) => {
  if (RECT.has(kind) && width > 0) {
    const r = (yaw - 90) * Math.PI / 180, ue = Math.sin(r), un = Math.cos(r);
    const s = (e - x) * ue + (n - y) * un, t = (e - x) * un - (n - y) * ue;
    return Math.abs(s) <= width / 2 && Math.abs(t) <= Math.max(0.1, depth || 0.4) / 2;
  }
  return ROUND[kind] ? Math.hypot(e - x, n - y) <= ROUND[kind] : false;
});
const footing = (e, n) => (T.insideFair(e, n) && paving.at(e, n) > 0) || onBridge(e, n);
const round = C.chairRound();
let offFooting = 0, inside = 0, samples = 0;
for (let u = 0; u < round.length; u += 0.5) {
  const p = round.at(u), re = p.fn, rn = -p.fe;
  // the chair's corners (half its width out, the casters ahead, the bar behind) and the attendant
  for (const [x, z] of [[-0.45, 0], [0.45, 0], [-0.2, C.CASTER_Z], [0.2, C.CASTER_Z], [0, C.BAR_Z], [0, C.PUSHER_Z]]) {
    const e = p.e + re * x + p.fe * z, n = p.n + rn * x + p.fn * z;
    samples++;
    if (!footing(e, n)) offFooting++;
    if (inSolid(e, n)) inside++;
  }
}
ok(offFooting === 0, `every chair and attendant on the round stands on paving or a bridge: ${offFooting} of ${samples} off`);
ok(inside === 0, `none in a balustrade, bed, urn, lamp or bench: ${inside} of ${samples}`);
ok(round.L > 900 && round.L < 1200, `the round of the Court is about a kilometre each way: ${round.L.toFixed(0)} m`);

// 2. The chairs run.
const material = new THREE.MeshBasicMaterial();
const chairs = C.rollingChairs({ material });
const line = chairs.line;
ok(line.trains.length === 18 && chairs.stops.length === 10, `18 chairs, 6 stations (10 stops out and back): ${line.trains.length}, ${chairs.stops.length}`);
const ft = fairTransit1933([chairs.service], () => false, { year: '1893' });
const calls = line.trains.map(() => new Set()), rolls = line.trains.map((t) => t.roll);
let closest = Infinity;
for (let t = 0; t < 1800; t++) {
  ft.update(1);
  for (const tr of line.trains) if (tr.at) calls[tr.i].add(tr.at.id);
  const us = line.trains.map((tr) => tr.u).sort((a, b) => a - b);
  for (let k = 0; k < us.length; k++) closest = Math.min(closest, ((us[(k + 1) % us.length] - us[k]) % line.length + line.length) % line.length);
}
ok(closest > C.LENGTH_M, `no chair closes on the one ahead: closest head to head ${closest.toFixed(2)} m > ${C.LENGTH_M} m`);
for (const tr of line.trains) {
  ok(calls[tr.i].size >= 4, `chair ${tr.i} called at ${calls[tr.i].size} stops in 30 minutes`);
  ok(tr.roll - rolls[tr.i] > 300, `chair ${tr.i} went ${(tr.roll - rolls[tr.i]).toFixed(0)} m, its wheels turning with it`);
}

// 3. Ride from every station; push one.
function ride(stop, seconds = 1200) {
  const offer = ft.boardable(stop.e, stop.n, 12, stop.y).find((o) => o.station.stop.id === stop.id);
  ok(offer, `${stop.id} offers a chair`);
  const car = ft.prepare(offer);
  ok(car && Math.hypot(car.e - stop.e, car.n - stop.n) < 3, `${stop.id}: a chair stands at the station, the seat beside the visitor`);
  ft.hold(car.id, false);
  const first = ft.seat(car.id);
  ok(first.seated, `${stop.id}: the visitor sits in it`);
  let moved = 0, alighted = null;
  for (let t = 0; t < seconds; t++) {
    ft.update(1);
    const s = ft.seat(car.id);
    moved = Math.max(moved, Math.hypot(s.e - first.e, s.n - first.n));
    if (moved > 20 && s.stop) { alighted = s.stop; break; }
  }
  ft.release(car.id);
  return { car, alighted };
}
for (const stop of chairs.stops) {
  const { alighted } = ride(stop);
  ok(alighted && alighted.id !== stop.id, `ride from ${stop.name} to ${alighted?.name}`);
}
{
  const stop = chairs.stops[1];
  const car = ft.prepare(ft.boardable(stop.e, stop.n, 12, stop.y).find((o) => o.station.stop.id === stop.id));
  ft.hold(car.id, false);
  ok(ft.controls(car.id)?.label === 'Push it yourself', 'the attendant offers the push bar');
  const i = Number(car.id.split(':')[1]), tr = line.trains[i];
  const others = chairs.riders().length;
  chairs.service.riding(car.id, true);
  ok(chairs.riders().length <= others, 'the visitor\'s chair has no other rider');
  ok(ft.take(car.id), 'take the push bar');
  const pushing = ft.seat(car.id);
  ok(!pushing.seated, 'pushing, the visitor stands behind the chair');
  const u0 = tr.u;
  for (let t = 0; t < 40; t++) { ft.drive(car.id, { throttle: 1 }, 1); ft.update(1); }
  const pushed = ((tr.u - u0) % line.length + line.length) % line.length;
  ok(pushed > 20, `the visitor pushes it on ${pushed.toFixed(1)} m`);
  const att = chairs.attendants().find((a) => !a.bar);
  ok(att, 'the attendant walks beside the visitor, hands off the bar');
  for (let t = 0; t < 30; t++) { ft.drive(car.id, { throttle: 0 }, 1); ft.update(1); }
  ok(tr.v === 0, 'let go of the keys and the chair stands');
  ft.give(car.id);
  const u1 = tr.u;
  for (let t = 0; t < 120; t++) ft.update(1);
  ok(((tr.u - u1) % line.length + line.length) % line.length > 20, 'handed back, the attendant pushes it on');
  ok(chairs.attendants().every((a) => a.bar), 'and every attendant is at a bar again');
  ft.release(car.id);
}

// 4. The people.
const riders = chairs.riders();
ok(riders.length >= 10 && riders.length <= line.trains.length, `most chairs carry someone: ${riders.length} of ${line.trains.length}`);
const atts = chairs.attendants();
ok(atts.length === line.trains.length, `an attendant at every chair: ${atts.length}`);
const v = new THREE.Vector3();
for (const [k, a] of atts.entries()) {
  const tr = line.trains[k];
  v.setFromMatrixPosition(a.m);
  const bar = new THREE.Vector3(0, C.BAR_Y, C.BAR_Z);
  const f = new THREE.Matrix4();
  chairs.meshes[0].getMatrixAt(k, f);
  bar.applyMatrix4(f);
  const d = Math.hypot(bar.x - v.x, bar.z - v.z);
  ok(d > 0.25 && d < 0.65, `attendant ${k} within an arm of the bar: ${d.toFixed(2)} m`);
  ok(Number.isInteger(a.step) && a.step >= -1 && a.step < C.STEPS, `attendant ${k} at a step of the walk (${a.step})`);
  if (tr.v > 0.05) ok(a.step >= 0, `attendant ${k} walks while the chair goes`);
}
{
  const bodies = chairs.bodies();
  ok(bodies.length === line.trains.length, `every chair is a body the people on foot keep out of: ${bodies.length}`);
  for (const [k, b] of bodies.entries()) {
    const p = round.at(line.trains[k].u - C.CASTER_Z);
    ok(Math.hypot(b.e - p.e, b.n - p.n) < 1e-6 && Math.abs(Math.sin(b.yaw) - p.fe) < 1e-6 && Math.abs(-Math.cos(b.yaw) - p.fn) < 1e-6
      && b.env[1] <= C.PUSHER_Z - 0.2 && b.env[3] >= C.CASTER_Z, `chair ${k}'s body: at its axle, its way ahead, chair and attendant inside`);
  }
}
{
  const shut = C.rollingChairs({ material });
  shut.park(true);
  ok(!shut.riders().length && !shut.attendants().length && !shut.service.cars().length && !shut.bodies().length, 'a shut day: the chairs stand empty, nobody to hire');
  const before = shut.line.trains.map((t) => t.u);
  shut.service.update(60);
  ok(shut.line.trains.every((t, i) => t.u === before[i]), 'and they do not move');
}

// 5. The uniform.
const wear = wearFor('chair_1893');
ok(wear?.hat?.kind === 'cap', 'the attendant wears a cap');
const blue = wear.colours.garment_outer__frock_coat_black;
ok(blue[2] > blue[1] && blue[1] > blue[0] && blue[2] > 0.5, `in light blue: ${blue}`);

// 6. The riders' legs: in front of the seat, feet on the footboard.
{
  const fs = await import('node:fs');
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
  const FF = await js('fair-figures-1893.js');
  globalThis.self ??= globalThis;
  await MeshoptDecoder.ready;
  // the GLB without its textures (node has no image decoder)
  const geometryOnly = (bytes) => {
    const n = bytes.readUInt32LE(12), d = JSON.parse(bytes.subarray(20, 20 + n));
    for (const m of d.materials ?? []) {
      delete m.normalTexture; delete m.occlusionTexture; delete m.emissiveTexture;
      if (m.pbrMetallicRoughness) { delete m.pbrMetallicRoughness.baseColorTexture; delete m.pbrMetallicRoughness.metallicRoughnessTexture; }
      if (m.extensions) delete m.extensions.KHR_texture_transform;
    }
    delete d.textures; delete d.images; delete d.samplers;
    const j0 = Buffer.from(JSON.stringify(d)), j = Buffer.concat([j0, Buffer.alloc(-j0.length & 3, 32)]);
    const bin = bytes.subarray(28 + n), out = Buffer.alloc(28 + j.length + bin.length);
    out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(out.length, 8);
    out.writeUInt32LE(j.length, 12); out.writeUInt32LE(0x4e4f534a, 16); j.copy(out, 20);
    out.writeUInt32LE(bin.length, 20 + j.length); out.writeUInt32LE(0x004e4942, 24 + j.length); bin.copy(out, 28 + j.length);
    return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
  };
  const load = (id) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(geometryOnly(fs.readFileSync(new URL(`../assets/humans/web/${id}.lod3.glb`, import.meta.url))), '');
  const clip = (await load('anonymous_working_driver_1904')).animations.find((c) => c.name === 'sit_drive_look_v2');
  ok(clip, 'the seated clip loads');
  // the seat's front half and its apron (chairGeometry), and the footboard's board
  const front = [[-0.27, 0.21, 0.25], [0.27, 0.45, 0.43]], board = [[-0.22, 0.215, 0.57], [0.22, 0.24, 0.93]];
  const inside = (x, y, z, [a, b]) => x > a[0] && x < b[0] && y > a[1] && y < b[1] && z > a[2] && z < b[2];
  for (const id of FF.RIDER_DRESSES) {
    const { geometry } = FF.bakeFigure(await load(id), clip, true, { calf: FF.KINDS.footboard.calf });
    const P = geometry.attributes.position;
    let cut = 0, sunk = 0, bench = 0;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i) + C.SEAT[0], y = P.getY(i) + C.SEAT[1], z = P.getZ(i) + C.SEAT[2];
      if (inside(x, y, z, front)) cut++;
      if (inside(x, y, z, board)) sunk++;
    }
    const { geometry: g60 } = FF.bakeFigure(await load(id), clip, true);
    for (let i = 0; i < g60.attributes.position.count; i++) {
      if (inside(g60.attributes.position.getX(i) + C.SEAT[0], g60.attributes.position.getY(i) + C.SEAT[1], g60.attributes.position.getZ(i) + C.SEAT[2], front)) bench++;
    }
    ok(cut === 0, `${id}: no leg through the seat's front (${cut} points; a bench's pose would put ${bench} there)`);
    ok(sunk <= 16, `${id}: soles on the footboard, not through it (${sunk} points within its 2.5 cm)`);
  }
}

console.log(`rolling chairs 1893: ${line.trains.length} chairs on a ${round.L.toFixed(0)} m round, ${riders.length} riding, closest ${closest.toFixed(1)} m apart: ${checks} checks PASS`);
