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
 *   7. the same dresses on the Intramural benches, up close in Full and Light.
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
const RECT = new Set(['balustrade', 'rope', 'flowerbed', 'hedge', 'solid']);
// The Court as the scene sets it out: its furnishings, its monuments and the quay's promenades.
const { basinQuay1893 } = await js('basin-quay-1893.js');
const { insideDeck } = await js('deck-surface.js');
const court = basinQuay1893(doc.fair_furnishings, () => 1.718, doc.fair_basin, null, 'light');
const promenades = court.decks.filter((d) => d.kind === 'terrace');
ok(court.solids.length > 20, `the pool, the landing groups, the columns and the lawns are kept clear of (${court.solids.length})`);
const solids = [...court.rows, ...court.solids].filter(([, e, n]) => e > 4700 && e < 5360 && n > -12150 && n < -11680);
const inSolid = (e, n) => solids.some(([kind, x, y, , yaw, , width, depth]) => {
  if (RECT.has(kind) && width > 0) {
    const r = (yaw - 90) * Math.PI / 180, ue = Math.sin(r), un = Math.cos(r);
    const s = (e - x) * ue + (n - y) * un, t = (e - x) * un - (n - y) * ue;
    return Math.abs(s) <= width / 2 && Math.abs(t) <= Math.max(0.1, depth || 0.4) / 2;
  }
  return ROUND[kind] ? Math.hypot(e - x, n - y) <= ROUND[kind] : false;
});
const footing = (e, n) => (T.insideFair(e, n) && paving.at(e, n) > 0) || onBridge(e, n) || promenades.some((d) => insideDeck(e, n, d.pts));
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
  const load = (id,lod=3) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(geometryOnly(fs.readFileSync(new URL(`../assets/humans/web/${id}.lod${lod}.glb`, import.meta.url))), '');
  const clip = (await load('anonymous_working_driver_1904')).animations.find((c) => c.name === 'sit_drive_look_v2');
  ok(clip, 'the seated clip loads');
  // the seat's front half and its apron (chairGeometry), and the footboard's board
  const front = [[-0.27, 0.21, 0.25], [0.27, 0.45, 0.43]], board = [[-0.22, 0.215, 0.57], [0.22, 0.24, 0.93]];
  const inside = (x, y, z, [a, b]) => x > a[0] && x < b[0] && y > a[1] && y < b[1] && z > a[2] && z < b[2];
  const benchFits = new Map();
  for (const id of FF.RIDER_DRESSES) {
    const { geometry } = FF.bakeFigure(await load(id), clip, true, { calf: FF.FOOTBOARD.calf });
    const P = geometry.attributes.position;
    let cut = 0, sunk = 0, bench = 0;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i) + C.SEAT[0], y = P.getY(i) + C.SEAT[1], z = P.getZ(i) + C.SEAT[2];
      if (inside(x, y, z, front)) cut++;
      if (inside(x, y, z, board)) sunk++;
    }
    const { geometry: g60,fit } = FF.bakeFigure(await load(id), clip, true);
    benchFits.set(id,fit);
    for (let i = 0; i < g60.attributes.position.count; i++) {
      if (inside(g60.attributes.position.getX(i) + C.SEAT[0], g60.attributes.position.getY(i) + C.SEAT[1], g60.attributes.position.getZ(i) + C.SEAT[2], front)) bench++;
    }
    ok(cut === 0, `${id}: no leg through the seat's front (${cut} points; a bench's pose would put ${bench} there)`);
    ok(sunk <= 16, `${id}: soles on the footboard, not through it (${sunk} points within its 2.5 cm)`);
  }

  // T-4566. The same four people on a nearby Intramural bench get
  // separate live skeletons. Real assets, including both near levels.
  const { createBenchRiders } = await js('intramural-riders-1893.js');
  for (const light of [false,true]) {
    const parent = new THREE.Group(), dresses = FF.RIDER_DRESSES;
    let aboard=null;
    const bench = createBenchRiders({parent,dresses,light,visitorSeat:()=>aboard});
    const assets = new Map(), refs = new Set();
    const store = {
      acquire(id,lod) {
        ok(lod === (light ? 1 : 0) && !refs.has(id),'one detailed asset per dress');
        refs.add(id);
        return Promise.resolve(assets.get(id));
      },
      release(id,lod) { ok(lod === (light ? 1 : 0) && refs.delete(id),'matching lease'); },
    };
    for (const dress of dresses) {
      assets.set(dress,await load(dress,light ? 1 : 0));
      bench.register(dress,store,clip,benchFits.get(dress));
    }
    const camera = {position:new THREE.Vector3(0,1,0)};
    const seats = Array.from({length:12},(_,i)=>({i,m:new THREE.Matrix4().makeTranslation((i%4-1.5)*.59,0,Math.floor(i/4))}));
    const far = {i:20,m:new THREE.Matrix4().makeTranslation(0,0,50)};
    const all = [...seats,far];
    const step = dt => {
      const keep = bench.place(all,camera,dt);
      ok(keep.length === 1 && keep[0] === far,'distant bench stays batched, no duplicate up close');
      parent.updateMatrixWorld(true);
    };
    step(0);
    await Promise.resolve();
    for (let i=0;i<9;i++) step(1/30);
    ok(parent.children.length === (light ? 4 : 8),'bounded live rigs');
    const people = parent.children.map(root=>{
      const bone = n=>root.getObjectByName(n);
      const at = n=>bone(n).getWorldPosition(new THREE.Vector3()).sub(root.position);
      const head = bone('head'), chest = bone('spine_02');
      let face, sole=Infinity;
      root.traverse(o=>{
        if (!o.isMesh || !o.visible) return;
        ok(!/market_basket|basket_cloth/.test(o.name),'carry basket set aside');
        if (o.morphTargetDictionary?.eyeBlinkLeft != null) face=o;
        if (/closed_shoes/.test(o.name)) {
          o.skeleton.update();
          for (let k=0;k<o.geometry.attributes.position.count;k++) {
            const p = o.getVertexPosition(k,v).applyMatrix4(o.matrixWorld);
            sole=Math.min(sole,p.y-root.position.y);
          }
        }
      });
      ok(face && Math.abs(sole+.451)<.012,'blink targets and soles at the floor: '+sole);
      if (/frances|christine/.test(root.name)) {
        // Check the actual posed skin under the skirt on both flanks.
        // The standing garment alone exposed a wedge by the hip when
        // the legs were bent and the waist was pulled forward.
        const panel=root.getObjectByName('intramural:skirt-yoke');
        ok(panel && panel.visible,'seated skirt follows the hip');
        const ray=new THREE.Raycaster(), inward=new THREE.Vector3(), local=new THREE.Vector3();
        let covered=0;
        face.skeleton.update();
        for (let k=0;k<face.geometry.attributes.position.count;k++) {
          face.getVertexPosition(k,v).applyMatrix4(face.matrixWorld);
          const {x,y,z}=local.subVectors(v,root.position);
          if (y<.145 || y>.275 || z<.16 || z>.38 || Math.abs(x)<.09) continue;
          inward.set(-Math.sign(x),0,0);
          ray.set(v.addScaledVector(inward,-.3),inward);
          const hit=ray.intersectObject(panel)[0];
          ok(hit && hit.distance<.3,'cloth covers seated skin at '+[x,y,z]);
          covered++;
        }
        ok(covered>8,'hip regression samples both skirted bodies');
      }
      const hand=at('hand_l'), knee=at('calf_l');
      ok(hand.y>knee.y+.04 && hand.y<knee.y+.22 && hand.z<knee.z,'hand above the thigh');
      return {head,chest,face,at,start:head.quaternion.clone(),rest:chest.quaternion.clone(),hip:at('thigh_l'),blink:0,look:0,breath:0};
    });
    for (let i=0;i<180;i++) {
      step(1/30);
      for (const a of people) {
        a.blink=Math.max(a.blink,a.face.morphTargetInfluences[a.face.morphTargetDictionary.eyeBlinkLeft]);
        a.look=Math.max(a.look,a.head.quaternion.angleTo(a.start));
        a.breath=Math.max(a.breath,a.chest.quaternion.angleTo(a.rest));
      }
    }
    for (const a of people) {
      ok(a.blink>.5 && a.look>.02 && a.breath>.001,'blink, glance and breathe independently');
      ok(a.hip.distanceTo(a.at('thigh_l'))<.002,'seated pelvis stays on the bench');
    }
    ok(people[0].head.quaternion.angleTo(people[1].head.quaternion)>.01,'different gazes');
    // During the context update the rider's provisional camera can be
    // more than seven metres below the elevated bench (Mount Vernon).
    aboard={e:0,n:0,y:-.451,seated:true};
    camera.position.y=-7;
    step(.02);
    ok(parent.children.every(r=>r.visible),'the moving seat keeps its neighbours above street level');
    aboard=null;
    camera.position.y=1;
    const still=people[0].head.quaternion.clone();
    step(0);
    ok(still.angleTo(people[0].head.quaternion)<.00001,'a held frame keeps the pose');
    camera.position.y=100;
    ok(bench.place(all,camera,16).length===all.length && !refs.size && !parent.children.length,'leave the trains in the distance');
    bench.dispose();
  }
}

console.log(`rolling chairs 1893: ${line.trains.length} chairs on a ${round.L.toFixed(0)} m round, ${riders.length} riding, closest ${closest.toFixed(1)} m apart: ${checks} checks PASS`);
