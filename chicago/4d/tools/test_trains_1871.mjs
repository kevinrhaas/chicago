#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/** T-3945: the 1871 trains (renderers/web/js/trains-1871.js and data/transport/trains_1871.json,
 * written by tools/lay_trains_1871.py from data/transport/trains_1871_spec.json).
 *
 * Holds: every source the file names resolves; every road with a way has the trains its time-table
 * reads; each way starts at its depot's stop and ends past the terrain's edge; the run tables start
 * and stop where they should; a mounted layer places its trains from the clock, shows none where the
 * eye can see one appear, keeps the standing cars, and is solid to the walker; the stock's shapes are
 * small enough to draw by the hundred. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';

const here = new URL('../', import.meta.url);
const vendor = new URL('renderers/web/vendor/three-0.185.1/', here).href;
registerHooks({ resolve: (s, c, next) => s === 'three' ? { url: vendor + 'three.module.js', shortCircuit: true }
  : s.startsWith('three/addons/') ? { url: vendor + 'addons/' + s.slice(13), shortCircuit: true } : next(s, c) });
const THREE = await import(vendor + 'three.module.js');
const T = await import(new URL('renderers/web/js/trains-1871.js', here).href);

const doc = JSON.parse(fs.readFileSync(new URL('data/transport/trains_1871.json', here), 'utf8'));
const ctx = JSON.parse(fs.readFileSync(new URL('data/context/1871.json', here), 'utf8'));

// sources resolve
for (const id of doc.sources) assert.ok(fs.existsSync(new URL(`data/sources/${id}.json`, here)), id);

// every way runs from its depot's stop to past the terrain's edge
const ext = ctx.extent;
for (const [rid, r] of Object.entries(doc.routes)) for (const d of ['out', 'in']) {
  const w = { ...r[d], ...doc.ways[r[d].way] }, end = w.pts.at(-1);
  const outside = end[0] < ext.e[0] || end[0] > ext.e[1] || end[1] < ext.n[0] || end[1] > ext.n[1];
  // a way the drawn track stops short of the city's edge ends at a portal, which the file reports
  if (w.portal) assert.ok(doc.problems.some(p => p.startsWith(`${rid} ${d}:`)), `${rid} ${d}: its portal is reported`);
  else {
    assert.ok(outside, `${rid} ${d}: the way ends past the terrain's edge (${end})`);
    assert.ok(w.city_end_s > 0 && w.city_end_s < w.length_m, `${rid} ${d}: it leaves the city limits on its way`);
  }
  assert.equal(w.pts.length, w.y.length, `${rid} ${d}: a height per point`);
}
// the trips: each road's read trains are there, each consist starts with a locomotive and its tender
const read = doc.trips.filter(x => x.basis === 'read');
assert.ok(read.length >= 8, 'the time-table read is laid');
for (const x of doc.trips) {
  assert.ok(doc.routes[x.road], `${x.id}: its road has a way`);
  assert.deepEqual(x.consist.slice(0, 2), ['loco', 'tender'], `${x.id}: a locomotive and its tender lead`);
  assert.ok(x.t >= 0 && x.t < 1440);
}

// run tables
const tb = T.runTable(0, 1000, () => 5, { accel: 0.25, brake: 0.35, fromRest: true, toRest: true });
assert.equal(tb.sAt(0), 0); assert.equal(tb.sAt(tb.T + 1), 1000);
assert.ok(tb.T > 200 && tb.T < 260, `a 1 km run at 5 m/s takes ${tb.T.toFixed(0)} s`);
assert.ok(Math.abs(tb.speedAt(tb.T / 2) - 5) < 0.01);
assert.equal(T.daySpan(86000, 400), 800);

// the stock
const sizes = {};
for (const [k, f] of Object.entries({ loco: () => T.locoGeometry({ fuel: 'wood' }), loco_coal: () => T.locoGeometry({ fuel: 'coal' }),
  tender: () => T.tenderGeometry({ fuel: 'wood' }), coach: () => T.coachGeometry(), box: T.boxGeometry,
  flat: () => T.flatGeometry('lumber'), driver: T.driverGeometry, far: T.locoFarGeometry,
  coach_mid: () => T.coachMidGeometry(), box_mid: T.boxMidGeometry, flat_mid: () => T.flatMidGeometry('cordwood'),
  // T-4157: each road's own engines and cars: the diamond stack, the arched-roof coach
  loco_diamond: () => T.locoGeometry({ stack: 'diamond' }), far_diamond: () => T.locoFarGeometry({ stack: 'diamond' }),
  coach_arched: () => T.coachGeometry({ roof: 'arched' }), coach_arched_mid: () => T.coachMidGeometry({ roof: 'arched' }) })) {
  const g = f();
  const tris = g.getAttribute('position').count / 3;
  sizes[k] = tris;
  assert.ok(g.getAttribute('aLivery') && g.getAttribute('color') && g.getAttribute('_confidence'), `${k}: its attributes`);
  g.computeBoundingBox();
  if (k.startsWith('loco')) assert.ok(g.boundingBox.max.y > 4.2 && g.boundingBox.max.y < 4.8, `the stack's top ${g.boundingBox.max.y}`);
  if (k.startsWith('loco')) assert.ok(Math.abs(g.boundingBox.max.z - doc.stock.loco.length_m / 2) < 0.1, `the pilot's tip at the engine's front (${g.boundingBox.max.z})`);
  if (k === 'coach') assert.ok(Math.abs(g.boundingBox.max.z - doc.stock.coach.length_m / 2) < 0.2, 'the coach is its length');
}
// the owner's 2026-12-04 spoked truck wheels (weathering.js spokedWheelGeometry) cost ~120 triangles a wheel over
// the old solid discs; a car's eight are drawn only in the near tier (NEAR_M), as one instanced draw per kind.
// T-4121 (Kevin 2026-12-10, the 4-4-0 from No. 119's photographs and the period cars in their detail): the engine
// (moving trains only, a few near at once) may cost ~8,000; a standing car is in full only within MID_M and its
// middle-distance shape (a few hundred) out to NEAR_M, so the yards cost about what they did
assert.ok(sizes.loco < 8500 && sizes.loco_coal < 8500 && sizes.tender < 4200 && sizes.coach < 3200 && sizes.box < 2400,
  `triangles ${JSON.stringify(sizes)}`);
assert.ok(sizes.coach_mid < 400 && sizes.box_mid < 300 && sizes.flat_mid < 400, `middle-distance triangles ${JSON.stringify(sizes)}`);
assert.ok(sizes.loco_diamond < 8500 && sizes.coach_arched < 3200 && sizes.coach_arched_mid < 400 && sizes.far_diamond < 200,
  `T-4157 styles' triangles ${JSON.stringify(sizes)}`);
{
  // the 1871 smooth sweep, round 2 (2026-12-24): a hand brake's wheel is turned in BRAKE_WHEEL_SIDES sides where the
  // 1871 trains ask for it (a decagon against the sky before): six triangles a side more on each wheel, two wheels
  // on a coach, one on a box car and the tender; a builder not asked (1893's cars) keeps the count it had
  const S = T.BRAKE_WHEEL_SIDES, n = (g) => g.getAttribute('position').count / 3;
  assert.ok(S >= 16, `the brake wheels' sides (${S})`);
  assert.equal(n(T.coachGeometry({ brakeSides: S })) - sizes.coach, 2 * 6 * (S - 10), 'a coach: its two brake wheels');
  assert.equal(n(T.boxGeometry({ brakeSides: S })) - sizes.box, 6 * (S - 10), 'a box car: its brake wheel');
  assert.equal(n(T.tenderGeometry({ fuel: 'wood', brakeSides: S })) - sizes.tender, 6 * (S - 12), 'the tender: its brake wheel');
  assert.ok(n(T.coachGeometry({ roof: 'arched', brakeSides: S })) < 3200 && n(T.boxGeometry({ brakeSides: S })) < 2400
    && n(T.tenderGeometry({ fuel: 'wood', brakeSides: S })) < 4200, 'the cars stay inside their ceilings with the rounder wheels');
  const src = fs.readFileSync(new URL('renderers/web/js/trains-1871.js', here), 'utf8');
  assert.ok((src.match(/brakeSides \}/g) ?? []).length >= 7, 'trains-1871.js asks every near car and tender for the rounder brake wheel');
}
{
  // T-4157: every road runs its own stack and roof; the three stacks and both roofs are all run by someone
  const roads = doc.roads;
  const stacks = new Set(roads.map((r) => T.stackOfRoad(r, roads))), roofs = new Set(roads.map((r) => T.roofOfRoad(r, roads)));
  assert.deepEqual([...stacks].sort(), ['balloon', 'diamond', 'straight'], `the stacks run: ${[...stacks]}`);
  assert.deepEqual([...roofs].sort(), ['arched', 'clerestory'], `the roofs run: ${[...roofs]}`);
  const ic = roads.find((r) => r.id === 'ic');
  assert.equal(T.stackOfRoad(ic, roads), 'straight', 'the Illinois Central keeps No. 119\'s straight stack');
  assert.equal(T.stackOfRoad({ id: 'x', road: 'cnw' }, roads), T.stackOfRoad(roads.find((r) => r.id === 'cnw'), roads), 'a freight road runs its parent\'s engines');
}
assert.ok(T.MID_M.full < T.NEAR_M.full && T.MID_M.light < T.NEAR_M.light, 'the middle distance lies inside the near');

// T-4152 (Kevin 2026-12-11, riding behind a train: "small flickering of the border edge of the train"): the tender's
// tank top lay over its side walls' tops in one plane, two finishes fighting along each rim. No car seen from above
// (a chase view) has two faces of different finish up in one plane, overlapping
{
  const upFaces = (g) => {
    const p = g.getAttribute('position'), c = g.getAttribute('color'), f = g.getAttribute('aFinish'), out = [];
    for (let i = 0; i < p.count; i += 3) {
      const v = [0, 1, 2].map(k => [p.getX(i + k), p.getY(i + k), p.getZ(i + k)]);
      const ux = v[1][0] - v[0][0], uz = v[1][2] - v[0][2], wx = v[2][0] - v[0][0], wz = v[2][2] - v[0][2];
      const ny = uz * wx - ux * wz, len = Math.hypot(...[(v[1][1] - v[0][1]) * (v[2][2] - v[0][2]) - (v[1][2] - v[0][2]) * (v[2][1] - v[0][1]), (v[1][0] - v[0][0]) * (v[2][1] - v[0][1]) - (v[1][1] - v[0][1]) * (v[2][0] - v[0][0]), ny]);
      if (len < 1e-9 || ny / len < 0.999) continue;
      out.push({ y: v[0][1], key: [c.getX(i), c.getY(i), c.getZ(i), f.getX(i)].map(x => x.toFixed(3)).join(), t: v.map(q => [q[0], q[2]]) });
    }
    return out;
  };
  const side = (a, b, q) => (a[0] - q[0]) * (b[1] - q[1]) - (b[0] - q[0]) * (a[1] - q[1]);
  const inside = (q, [a, b, c]) => { const d = [side(a, b, q), side(b, c, q), side(c, a, q)]; return d.every(x => x >= -1e-9) || d.every(x => x <= 1e-9); };
  for (const [k, g] of Object.entries({ tender: T.tenderGeometry({ fuel: 'wood' }), tender_coal: T.tenderGeometry({ fuel: 'coal' }),
    coach: T.coachGeometry(), baggage: T.coachGeometry({ baggage: true }), box: T.boxGeometry() })) {
    const faces = upFaces(g);
    for (let i = 0; i < faces.length; i++) for (let j = i + 1; j < faces.length; j++) {
      const A = faces[i], B = faces[j];
      if (A.key === B.key || Math.abs(A.y - B.y) > 0.003) continue;
      const lo = (t, d) => Math.min(...t.map(q => q[d])), hi = (t, d) => Math.max(...t.map(q => q[d]));
      const x0 = Math.max(lo(A.t, 0), lo(B.t, 0)), x1 = Math.min(hi(A.t, 0), hi(B.t, 0)), z0 = Math.max(lo(A.t, 1), lo(B.t, 1)), z1 = Math.min(hi(A.t, 1), hi(B.t, 1));
      if (x1 - x0 < 0.004 || z1 - z0 < 0.004) continue;
      for (let a = 1; a < 6; a++) for (let b = 1; b < 6; b++) {
        const q = [x0 + (x1 - x0) * a / 6, z0 + (z1 - z0) * b / 6];
        assert.ok(!(inside(q, A.t) && inside(q, B.t)), `${k}: two finishes up in one plane at y ${A.y.toFixed(3)} near x ${q[0].toFixed(2)}, z ${q[1].toFixed(2)}`);
      }
    }
  }
}
// T-3994: the wear (weathering.js): a tile that tiles and fills its range, a patch that chains under
// the stock's own hook and keys its program by both, and spoked wheels whose faces face out
{
  const W = await import(new URL('renderers/web/js/weathering.js', here).href);
  const px = W.grimePixels(64, 7);
  for (let k = 0; k < 4; k++) {
    let lo = 255, hi = 0; for (let i = k; i < px.length; i += 4) { lo = Math.min(lo, px[i]); hi = Math.max(hi, px[i]); }
    assert.ok(lo === 0 && hi === 255, `wear lane ${k} spans 0..255`);
    // tileable: the last column runs on into the first as smoothly as any neighbour does
    let seam = 0, inner = 0;
    for (let y = 0; y < 64; y++) { seam += Math.abs(px[(y * 64 + 63) * 4 + k] - px[(y * 64) * 4 + k]); inner += Math.abs(px[(y * 64 + 31) * 4 + k] - px[(y * 64 + 32) * 4 + k]); }
    assert.ok(seam < inner * 3 + 64 * 12, `wear lane ${k} wraps (seam ${seam}, inner ${inner})`);
  }
  const m = new THREE.MeshStandardMaterial({ vertexColors: true });
  m.onBeforeCompile = (sh) => { sh.vertexShader = '// own\n' + sh.vertexShader; };
  m.customProgramCacheKey = () => 'own-key';
  W.weather(m, 'rolling');
  assert.equal(m.customProgramCacheKey(), 'chicago4d-weather:rolling|over:own-key');
  const sh = { vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader, uniforms: {} };
  m.onBeforeCompile(sh);
  assert.ok(sh.vertexShader.startsWith('// own') && sh.vertexShader.includes('vWxP = transformed;'), 'the stock\'s own hook runs, then the wear');
  assert.ok(sh.fragmentShader.includes('wxTap(') && sh.fragmentShader.includes('roughnessFactor = clamp(roughnessFactor + wxRough'), 'the wear is in the fragment');
  assert.ok(sh.uniforms.uWxGrime?.value?.isDataTexture, 'the wear tile is bound');
  const g = W.spokedWheelGeometry(0.42, 0.12, { spokes: 6, seg: 10, hubSides: 6 });
  const P = g.getAttribute('position').array, N = g.getAttribute('normal').array;
  let wrong = 0;
  for (let t = 0; t < P.length; t += 9) {
    const u = [P[t + 3] - P[t], P[t + 4] - P[t + 1], P[t + 5] - P[t + 2]], v = [P[t + 6] - P[t], P[t + 7] - P[t + 1], P[t + 8] - P[t + 2]];
    const c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (c[0] * N[t] + c[1] * N[t + 1] + c[2] * N[t + 2] < 0) wrong++;
  }
  assert.equal(wrong, 0, 'every spoked-wheel face is wound to face its normal');
  g.computeBoundingBox();
  assert.ok(Math.abs(g.boundingBox.max.y - 0.42) < 0.01 && Math.abs(g.boundingBox.max.x - 0.075) < 0.01, 'the wheel is its size, axle along x');
  assert.ok(P.length / 9 < 200, `a spoked truck wheel is cheap (${P.length / 9} triangles)`);
}
// Kevin, 2026-12-06 ("make sure all wheels rotate"): every truck's wheelsets are their own instances,
// turned by the train's roll wherever the car is drawn near, on every tier
{
  for (const [k, f] of Object.entries({ loco: T.locoGeometry, tender: T.tenderGeometry, coach: () => T.coachGeometry(), box: T.boxGeometry, flat: () => T.flatGeometry() })) {
    const axles = f().userData.axles;
    assert.equal(axles.length, k === 'loco' ? 2 : 4, `${k}: its wheelsets' places (${axles})`);
  }
  const ws = T.wheelsetGeometry(); ws.computeBoundingBox();
  assert.ok(ws.boundingBox.max.y > 0.415 && ws.boundingBox.max.y < 0.46 && ws.boundingBox.max.x > 0.7, 'a wheelset is two wheels (0.42 m, their flanges 0.455) on their axle, along x');
  // T-4121: the engine's own wheels: its truck's two axles (smaller wheels), the drivers turned by the motion
  const lg = T.locoGeometry({ fuel: 'coal' });
  assert.deepEqual(lg.userData.axleR.map(r => +r.toFixed(3)), [0.356, 0.356], 'the engine truck rolls on its 28 in wheels');
  // the motion: the crank pins at the crank's throw, the right side leading a quarter, the crosshead between its guides
  for (const roll of [0, 0.4, 1.3, 2.9, 7.7]) {
    const mo = T.locoMotion(roll);
    for (const o of mo.sides) {
      const dy = o.pinY - T.DRIVER_R, dz = o.pinZR - T.DRIVERS_Z[1];
      assert.ok(Math.abs(Math.hypot(dy, dz) - 0.305) < 1e-6, `the pin on its crank (${roll})`);
      assert.ok(Math.abs(o.pinZF - o.pinZR - (T.DRIVERS_Z[0] - T.DRIVERS_Z[1])) < 1e-6, 'the side rod keeps its length');
      const L = Math.hypot(o.zc - o.pinZR, T.LOCO.cylY - o.pinY);
      assert.ok(Math.abs(L - T.LOCO.mainL) < 1e-6, `the main rod keeps its length (${L})`);
    }
    const [a, b] = mo.sides;
    assert.ok(Math.abs(Math.abs(((a.a - b.a) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI / 2) - 0) < 1e-6
      || Math.abs(((a.a - b.a) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - 3 * Math.PI / 2) < 1e-6, 'the two sides a quarter apart');
  }
}

// a mounted layer, at 4 p.m., the eye over the Great Central Depot looking south
const layer = await T.mountTrains1871({ dataBase: new URL('data/', here), doc, hour: () => 16, document: null });
const cam = new THREE.PerspectiveCamera(60, 1.6, 0.5, 28000);
const gc = doc.stations.find(s => s.id === 'great_central');
cam.position.set(gc.e - 80, 40, -(gc.n + 120)); cam.lookAt(gc.e, 3, -(gc.n - 400)); cam.updateMatrixWorld();
layer.update(0.016, cam);
let snap = layer.snapshot();
assert.ok(snap.shown.length > 0, 'trains are on the road at four o\'clock');
assert.ok(snap.drawn['trains:far'] + snap.drawn['trains:box'] > 100, 'the standing cars are drawn');
const before = new Set(snap.shown.map(x => x.id));
// an hour on, a minute at a time: nothing new is shown where the eye looks
const seen = [];
for (let i = 0; i < 3600; i++) {
  layer.update(1, cam);
  const s = layer.snapshot();
  for (const x of s.shown) if (!before.has(x.id)) {
    before.add(x.id);
    const v = new THREE.Vector3(x.at[0], 4, -x.at[1]).project(cam);
    const d = Math.hypot(x.at[0] - cam.position.x, x.at[1] + cam.position.z);
    seen.push({ id: x.id, inView: Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && v.z < 1 && d < T.VANISH_M });
  }
}
assert.ok(seen.length > 0, 'more trains come on in an hour');
assert.ok(seen.every(x => !x.inView), `no train appears in view: ${JSON.stringify(seen.filter(x => x.inView))}`);
snap = layer.snapshot();
const moving = snap.shown.filter(x => x.speed > 0.5);
assert.ok(moving.length > 0, 'some are running');
// T-4141 (the owner's walkthrough, 2026-12-11: "the moving freight car passes through him"): where a
// moving car's body is, for the people to keep off (humans.js keepOff, crowd.js solid)
{
  layer.update(0.016, cam);
  const runs = layer.snapshot().shown.filter(x => x.speed > 0.5);
  assert.ok(runs.length > 0 && runs.every(x => layer.trainAt(x.at[0], x.at[1], 0.6)), 'a running train\'s body is where it is');
  assert.ok(runs.every(x => !layer.trainAt(x.at[0] + 40, x.at[1] + 40, 0.6) || layer.trackNear(x.at[0] + 40, x.at[1] + 40, 6)), 'and nowhere off its line');
  assert.ok(T.CAR_HALF_W >= 1.3 && T.CAR_HALF_W <= 1.6, 'half a car\'s width');
}
// T-4121: heard: each exhaust beat once (by id), harder as an engine works, from its stack; valves only on standing engines
{
  const kinds = {}, ids = new Set(), at = cam.position;
  for (let i = 0; i < 1200; i++) {
    layer.update(0.05, cam);
    const h = layer.heard(at.x, at.y, at.z);
    for (const s of h.sounds) {
      if (ids.has(s.id)) continue;
      ids.add(s.id); kinds[s.kind] = (kinds[s.kind] ?? 0) + 1;
      assert.ok(s.work > 0 && s.work <= 1 && s.ageMs >= 0 && Number.isFinite(s.d) && s.y > 3, `a heard ${s.kind}: ${JSON.stringify(s)}`);
    }
    for (const v of h.valves) assert.ok(v.y > 3.5 && Number.isFinite(v.d), 'a valve on a dome');
    assert.ok(h.sounds.length <= 48, 'a short ring of the last moments');
  }
  assert.ok(kinds.chuff > 20, `the engines near the depot are heard working: ${JSON.stringify(kinds)}`);
  assert.deepEqual(layer.heard(NaN, 0, 0), { sounds: [], valves: [] });
  console.log(`  heard in a minute by the depot: ${JSON.stringify(kinds)}`);
}
// solid: a standing car pushes the walker
const car = doc.standing[0];
assert.ok(layer.bodiesNear(car.e, car.n, 2.5, 3.2, 5).length > 0, 'a standing car is solid');
assert.equal(layer.bodiesNear(car.e + 50, car.n + 50, 2.5, 3.2, 5).filter(b => Math.hypot(b.e - car.e - 50, b.n - car.n - 50) < 1).length, 0);
// the switching engine under the State Street viaduct: always at work, and past the viaduct every few minutes
for (const l of doc.locals ?? []) {
  assert.ok(l.b_s - l.a_s > 20 && l.pts.length === l.y.length, `${l.id}: its beat`);
  const passes = [];
  for (let c = 16 * 3600; c < 16 * 3600 + 1200; c += 5) {
    layer.setClock(c); layer.update(0, cam);
    const x = layer.snapshot().shown.find(t => t.id === l.id);
    assert.ok(x, `${l.id} is always shown`);
    if (l.id === 'cnw_north_water' && Math.abs(x.at[0] - 824) < 30 && Math.abs(x.at[1] - 196) < 30) passes.push(c);
  }
  if (l.id === 'cnw_north_water') {
    const gaps = passes.slice(1).map((c, i) => c - passes[i]).filter(g => g > 5);
    assert.ok(passes.length > 0 && Math.max(0, ...gaps) <= 300, `${l.id}: its head is by the viaduct every few minutes (${gaps})`);
  }
}
// T-4923: back away from just the North Water engine, through the rod and
// body cutoffs. The far body has its own drivers. The near one needs all four.
{
  let tier = 'full';
  const local = doc.locals.find((l) => l.id === 'cnw_north_water');
  const one = await T.mountTrains1871({ doc: { ...doc, trips: [], standing: [], locals: [local] },
    document: null, hour: () => 16, detail: () => tier });
  const eye = cam.clone();
  eye.position.set(824, 5, -196);
  one.update(0, eye);
  const stack = T.stackOfRoad(doc.roads.find((r) => r.id === local.road), doc.roads);
  const body = `trains:loco_${stack}`, far = `trains:loco-far_${stack}`;
  const engine = one.group.children.find((m) => m.name.startsWith(body) && m.count);
  const pose = new THREE.Matrix4();
  engine.getMatrixAt(0, pose);
  for (tier of ['full', 'balanced', 'light']) {
    const rods = T.WHEEL_M[tier], near = T.NEAR_M[tier];
    for (const distance of [rods - 1, rods + 1, near - 1, near + 1]) {
      eye.position.setFromMatrixPosition(pose);
      eye.position.z += distance;
      one.update(0, eye);
      const { drawn } = one.snapshot();
      const label = `${tier}, ${distance} m`;
      assert.equal(drawn[body], +(distance < near), `near engine: ${label}`);
      assert.equal(drawn[far], +(distance >= near), `far engine: ${label}`);
      assert.equal(drawn['trains:drivers'], distance < near ? 4 : 0, `driving wheels: ${label}`);
      for (const item of ['side-rods', 'main-rods', 'crossheads']) {
        assert.equal(drawn[`trains:${item}`], distance < rods ? 2 : 0, `${item}: ${label}`);
      }
    }
  }
  one.dispose();
}
// T-4009: expand each phone stock template back into the builder's corners, including every
// colour, finish and normal bit. Then simulate the renderer's first upload, board a car
// and jump the clock with no stock vertex arrays left on the page.
{
  const { releaseAfterUpload } = await import(new URL('renderers/web/js/upload-release.js', here).href);
  const phone = await T.mountTrains1871({ dataBase: new URL('data/', here), doc, coarse: true, hour: () => 16, document: null });
  const stock = phone.group.children.filter(m => m.geometry?.attributes.aLivery);
  assert.ok(stock.length > 0 && stock.every(m => m.geometry.userData.uploadReleased));
  let beforeBytes = 0, afterBytes = 0;
  for (const mesh of stock) {
    const g = mesh.geometry, original = layer.group.getObjectByName(mesh.name).geometry;
    assert.equal(g.index?.count ?? g.attributes.position.count, original.attributes.position.count, mesh.name);
    const expanded = g.index ? g.toNonIndexed() : g;
    for (const [name, attr] of Object.entries(original.attributes)) {
      if (attr.isInstancedBufferAttribute) continue;
      assert.deepEqual(Buffer.from(expanded.attributes[name].array.buffer), Buffer.from(attr.array.buffer), mesh.name + ' ' + name);
      beforeBytes += attr.array.byteLength;
      afterBytes += g.attributes[name].array.byteLength;
    }
    afterBytes += g.index?.array.byteLength ?? 0;
    if (expanded !== g) expanded.dispose();
  }
  assert.ok(afterBytes < 0.65 * beforeBytes, 'the stock shares its repeated corners');
  releaseAfterUpload(phone.group); // the later scene sweep leaves those marks alone
  for (const mesh of stock) {
    const g = mesh.geometry;
    assert.ok(g.boundingBox && g.boundingSphere);
    assert.deepEqual(g.userData.confidenceRange, [1, 1]);
    for (const attr of [...Object.values(g.attributes), g.index].filter(Boolean)) {
      attr.onUploadCallback();
      if (attr.isInstancedBufferAttribute) assert.ok(attr.array, mesh.name + ' wear');
      else assert.equal(attr.array, null, mesh.name);
    }
    assert.ok(mesh.instanceMatrix.array && mesh.instanceColor.array);
  }
  assert.ok(phone.group.children.filter(m => !stock.includes(m)).every(m => !m.geometry?.userData.uploadReleased));
  phone.update(0.016, cam);
  const near = phone.carNear(car.e, car.n, 2, [car.kind]);
  assert.ok(near && phone.bodiesNear(car.e, car.n).length);
  phone.setInside(near.ref);
  phone.setClock(17 * 3600);
  phone.update(0.016, cam);
  assert.ok(phone.snapshot().shown.length > 0);
  phone.dispose();
  console.log('  phone rolling stock geometry bytes', { beforeBytes, afterBytes });
}
layer.dispose();
console.log(`trains 1871: ${Object.keys(doc.routes).length} roads, ${doc.trips.length} trips (${read.length} read), ${doc.standing.length} standing cars, ${doc.locals?.length ?? 0} switching engines; `
  + `${seen.length} trains came on unseen in an hour; triangles ${JSON.stringify(sizes)}`);
