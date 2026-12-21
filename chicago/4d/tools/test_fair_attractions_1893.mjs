#!/usr/bin/env node
// T-4427: the 1893 fair's small attractions (renderers/web/js/fair-attractions-1893.js): the model
// Eiffel Tower, the Royal Pavilion of Siam, the Australian squatter's hut, the Ferris Wheel's power
// house and the Rolling Chair office. Each stands on its traced plan, faces out of its front edge,
// keeps within the plan (the walker's wall) and has the size its source gives.
//   node tools/test_fair_attractions_1893.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';

const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if(s==='three')return {url:'${vendor}three.module.js',shortCircuit:true};
  return next(s,c);
}`)}`, import.meta.url);
const THREE = await import('three');
const A = await import('../renderers/web/js/fair-attractions-1893.js');
const districts = await readFile(new URL('../renderers/web/js/fair-districts.js', import.meta.url), 'utf8');
const doc = JSON.parse(await readFile(new URL('../data/context/1893.json', import.meta.url)));

const records = [];
(function walk(o) {
  if (Array.isArray(o)) return o.forEach(walk);
  if (!o || typeof o !== 'object') return;
  if (A.ATTRACTIONS_1893.includes(o.custom) && o.parts) records.push(o);
  Object.values(o).forEach(walk);
})(doc);
const byCustom = Object.fromEntries(records.map((r) => [r.custom, r]));
assert.deepEqual(Object.keys(byCustom).sort(), [...A.ATTRACTIONS_1893].sort(), 'every attraction has one traced record');
for (const key of A.ATTRACTIONS_1893) assert.match(districts, new RegExp(`${key}: \\(\\) => import\\('./fair-attractions-1893.js'\\)`), `${key} is a specialist`);
for (const r of records) {
  assert.ok(r.sources?.length || r.source_ids?.length || r.note, `${r.id} cites`);
  assert.match(r.note, /\((?:Rand McNally Handbook|Barrett)/, `${r.id} note names its source`);
}

const flat = () => 180;
const inside = (pts, e, n) => {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ei, ni] = pts[i], [ej, nj] = pts[j];
    if ((ni > n) !== (nj > n) && e < (ej - ei) * (n - ni) / (nj - ni) + ei) hit = !hit;
  }
  return hit;
};
const near = (pts, e, n) => Math.min(...pts.map((p, i) => {
  const q = pts[(i + 1) % pts.length], dx = q[0] - p[0], dy = q[1] - p[1];
  const t = Math.max(0, Math.min(1, ((e - p[0]) * dx + (n - p[1]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(e - p[0] - t * dx, n - p[1] - t * dy);
}));
const report = [];
for (const detail of ['full', 'light']) {
  for (const r of records) {
    const [mesh] = A.createCustom(r, flat, null, detail);
    assert.equal(mesh.name, `context:fair:${r.id}`);
    mesh.updateMatrixWorld(true);
    const pos = mesh.geometry.getAttribute('position'), v = new THREE.Vector3();
    let top = -Infinity, out = 0, worst = 0, low = Infinity;
    const pts = r.parts[0].pts;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      const e = v.x, n = -v.z;
      top = Math.max(top, v.y - 180); low = Math.min(low, v.y - 180);
      if (!inside(pts, e, n)) { out++; worst = Math.max(worst, near(pts, e, n)); }
    }
    // Everything but a flag's fly stays inside the plan the walker meets as a wall.
    if (process.env.VERBOSE) console.log(r.id, detail, worst.toFixed(2), top.toFixed(2), low.toFixed(2));
    assert.ok(worst < .25, `${r.id} (${detail}) reaches ${worst.toFixed(2)} m out of its plan`);
    assert.ok(low > -.15, `${r.id} stands on the ground (leaning feet bed in a little)`);
    if (detail === 'full') report.push(`${r.custom} ${top.toFixed(1)} m`);
    const f = A.attractionFrame(r, flat);
    // The front faces out of the first edge.
    const [a, b] = pts, me = (a[0] + b[0]) / 2 - f.e, mn = (a[1] + b[1]) / 2 - f.n;
    const front = new THREE.Vector3(0, 0, 1).applyEuler(mesh.rotation);
    assert.ok(front.x * me + -front.z * mn > 0, `${r.id} faces its front edge`);
    if (detail === 'full') {
      if (r.custom === 'eiffel_model') assert.ok(Math.abs(top - 6.0) < .05, `Eiffel model 1/50 of 300 m (${top})`);
      if (r.custom === 'siam_pavilion') {
        assert.ok(Math.abs(f.width - 26 * .3048) < .05 && Math.abs(f.depth - 26 * .3048) < .05, 'Siam 26 ft square');
        assert.ok(top > 32 * .3048 && top < 32 * .3048 + 3, 'Siam front 32 ft, the standard above');
      }
      if (r.custom === 'ferris_power_house') assert.ok(top > 25, 'the power house stack');
    }
  }
}
// Eiffel's model scale: platforms where the 1889 tower has them.
assert.ok(Math.abs(A.eiffelHalf(0) - 1.25) < 1e-9 && Math.abs(A.eiffelHalf(1.15) - .7) < 1e-9 && Math.abs(A.eiffelHalf(2.31) - .4) < 1e-9);

// T-4431: Buffalo Bill's audience. The stands hold about the Tribune's 18,000 (seats every half metre on
// each tread); the Sunday afternoon of 7 May fills them, its evening about 2,000; nobody between shows,
// before 3 April or after 31 October; each sitter on a tread, facing the arena.
const WG = await import('../renderers/web/js/west-grounds-1893.js');
const WA = await import('../renderers/web/js/wild-west-audience-1893.js');
const seats = WG.wildWestSeats();
assert.ok(seats.length > 14000 && seats.length < 19000, `${seats.length} seats`);
for (const s of seats.filter((_, i) => i % 97 === 0)) {
  const out = s.bay <= 10 ? [-1, 0] : s.bay > 40 ? [1, 0] : null;
  const face = [Math.sin(s.yaw), Math.cos(s.yaw)];
  assert.ok(out ? face[0] * out[0] + face[1] * out[1] < -.99 : face[0] * -s.x + face[1] * -s.z > 0, `seat ${s.bay}/${s.row} faces the arena`);
  assert.ok(s.y > .5 && s.y < 7, `seat ${s.bay}/${s.row} on a tread (${s.y.toFixed(2)} m)`);
}
assert.ok(Math.abs(WA.houseAt('15:00', '1893-05-07') - 1) < 1e-9, 'Sunday 7 May: the afternoon full');
assert.ok(Math.abs(WA.houseAt('21:00', '1893-05-07') * 18000 - 2000) < 200, 'that evening about 2,000');
assert.equal(WA.houseAt('12:00', '1893-07-08'), 0, 'nobody between shows');
assert.equal(WA.houseAt('15:00', '1893-04-01'), 0, 'not before 3 April');
assert.equal(WA.houseAt('15:00', '1893-11-02'), 0, 'not after 31 October');
assert.ok(WA.houseAt('15:00', '1893-07-04') === 1 && WA.houseAt('15:00', '1893-07-05') < 1, 'the Fourth full, a weekday less');
const audience = WA.wildWestAudience({ ground: () => 180, detail: 'full' });
audience.update('15:00', '1893-05-07');
const sat = audience.riders({ e: WG.WILD_WEST_ORIGIN.e, n: WG.WILD_WEST_ORIGIN.n - 60 }, 320);
assert.ok(sat.length > 1000 && sat.length <= WA.CAP.full, `${sat.length} drawn from inside the arena`);
assert.deepEqual(audience.riders({ e: WG.WILD_WEST_ORIGIN.e, n: WG.WILD_WEST_ORIGIN.n - 60 }, 320).map((r) => r.i), sat.map((r) => r.i), 'the same sitters while the eye stays');
audience.update('12:00', '1893-05-07');
assert.equal(audience.riders({ e: WG.WILD_WEST_ORIGIN.e, n: WG.WILD_WEST_ORIGIN.n }, 320).length, 0, 'empty between shows');
report.push(`Wild West ${seats.length} seats, ${sat.length} drawn at a full house`);

// T-4431: the rolling chair stations stand on the fair's paving, outside every building, clear of the
// walkers' lanes, each with its booth's footprint and two attendants' posts.
const CS = await import('../renderers/web/js/chair-stations-1893.js');
const { pavingData } = await import('../renderers/web/js/paving-data.js');
const tris = [];
for (const w of doc.fair_walks) { const { coords, indices } = pavingData(w); for (let i = 0; i < indices.length; i += 3) tris.push([0, 1, 2].map((k) => [coords[indices[i + k] * 2] / 100, coords[indices[i + k] * 2 + 1] / 100])); }
const inTri = (p, [a, b, c]) => { const x = (u, v, w) => (u[0] - w[0]) * (v[1] - w[1]) - (v[0] - w[0]) * (u[1] - w[1]); const d1 = x(p, a, b), d2 = x(p, b, c), d3 = x(p, c, a); return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0)); };
const polys = doc.fair_districts.flatMap((d) => d.buildings).flatMap((b) => b.parts.map((p) => p.pts).filter(Boolean));
const people = await readFile(new URL('../renderers/web/js/fair-people-1893.js', import.meta.url), 'utf8');
const lanes = JSON.parse('[' + people.slice(people.indexOf('const lanes = [') + 15, people.indexOf('];', people.indexOf('const lanes = ['))).replace(/\/\/.*$/gm, '').replace(/,\s*$/, '') + ']');
const segD = (p, [a, b, c, d]) => { const vx = c - a, vy = d - b, t = Math.max(0, Math.min(1, ((p[0] - a) * vx + (p[1] - b) * vy) / (vx * vx + vy * vy))); return Math.hypot(a + vx * t - p[0], b + vy * t - p[1]); };
const stations = CS.createChairStations({ ground: () => 180 });
assert.equal(stations.footprints.length, CS.CHAIR_STATIONS_1893.length);
assert.equal(stations.posts.length, 2 * CS.CHAIR_STATIONS_1893.length);
// two attendants wait at their chairs' bars, out of the booth, and only within reach of the eye
for (const [id, , e, n] of CS.CHAIR_STATIONS_1893) {
  const near = stations.attendants({ e, n }, 30);
  assert.equal(near.length, 2, `${id}: two attendants waiting`);
  for (const a of near) {
    assert.ok(Math.hypot(a.p.e - e, a.p.n - n) < 4, `${id}: an attendant by the booth`);
    assert.ok(!inside(stations.footprints.find((f) => f.id === `rolling_chair_station_${id}`).pts, a.p.e, a.p.n), `${id}: an attendant outside the booth`);
    assert.equal(a.bar, true);
  }
}
assert.equal(stations.attendants({ e: 0, n: 0 }, 300).length, 0, 'none drawn beyond reach');
for (const [id, , e, n] of CS.CHAIR_STATIONS_1893) {
  for (const [dx, dn] of [[0, 0], [-4, -3], [4, 3], [-4, 3], [4, -3]]) {
    const p = [e + dx, n + dn];
    assert.ok(tris.some((t) => inTri(p, t)), `${id}: on the fair's paving at ${p}`);
    assert.ok(!polys.some((q) => inside(q, ...p)), `${id}: outside every building at ${p}`);
  }
  assert.ok(lanes.every((l) => segD([e, n], l) >= 5), `${id}: clear of the walkers' lanes`);
}

// T-4495: the booth is solid, but the parked chairs are scenery. Keep the
// entire station, including their wheels, clear of the walk and pier stair.
const { createLandingPier } = await import('../renderers/web/js/landing-pier-1893.js');
const { features } = JSON.parse(await readFile(new URL('../data/traces/fairgrounds/1893/honor-walks.json', import.meta.url)));
const terrace = features.find(f => f.name === 'Casino south terrace').line;
const station = CS.CHAIR_STATIONS_1893.findIndex(([id]) => id === 'casino');
assert.ok(station >= 0);
const frame = new THREE.Matrix4();
stations.meshes[0].getMatrixAt(station, frame);
const rank = new THREE.Box3().setFromBufferAttribute(stations.meshes[0].geometry.attributes.position).applyMatrix4(frame);
const plan = new THREE.Box2(new THREE.Vector2(rank.min.x, -rank.max.z), new THREE.Vector2(rank.max.x, -rank.min.z));
const steps = createLandingPier('light').decks.filter(d => d.id.includes(':casino-step:'));
assert.equal(steps.length, 3);
for (const step of steps) {
  const tread = new THREE.Box2().setFromPoints(step.pts.map(p => new THREE.Vector2(...p)));
  assert.ok(!plan.intersectsBox(tread), 'Casino station clear of ' + step.id);
}
for (let i = 1; i < terrace.length; i++) {
  const a = new THREE.Vector2(...terrace[i - 1]), b = new THREE.Vector2(...terrace[i]);
  const count = Math.ceil(a.distanceTo(b) / .1);
  for (let j = 0; j <= count; j++) {
    assert.ok(plan.distanceToPoint(a.clone().lerp(b, j / count)) > .5, 'terrace clears the waiting chairs');
  }
}
report.push(`${CS.CHAIR_STATIONS_1893.length} chair stations`);
console.log(`fair attractions 1893 OK: ${report.join(', ')}`);
