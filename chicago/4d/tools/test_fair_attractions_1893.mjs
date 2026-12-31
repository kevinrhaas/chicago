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
  if(s.startsWith('three/addons/'))return {url:'${vendor}'+s.slice(6),shortCircuit:true};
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
audience.update('15:00', '1893-05-07');
const seatsAgain = () => audience.riders({ e: WG.WILD_WEST_ORIGIN.e, n: WG.WILD_WEST_ORIGIN.n - 60 }, 320).length;
assert.equal(seatsAgain(), sat.length, 'crowd returns for the same hour');
audience.riders({ e: 0, n: 0 }, 320);
assert.equal(seatsAgain(), sat.length, 'crowd returns after a trip across the fair');

const show = await import('../renderers/web/js/wild-west-show-1893.js');
for (const [date, time, open] of [
  ['04-02', '15:00', false], ['04-03', '14:59', false], ['04-03', '15:00', true],
  ['07-01', '17:14', true], ['07-01', '17:15', false], ['07-01', '19:59', false],
  ['10-31', '20:00', true], ['10-31', '22:00', false], ['11-01', '21:00', false],
]) assert.equal(!!show.performanceAt(time, '1893-' + date), open, date + ' ' + time);
// The card remains useful between shows. Its times are the show's start and
// end, not the earlier seating or later departure of the audience.
const { showtimesFor1893 } = await import('../renderers/web/js/showtimes-1893.js');
const [arena] = showtimesFor1893('wild_west_1893');
assert.match(arena.title, /advertised showtimes/);
assert.deepEqual(arena.lines.slice(0, 3), [
  'Daily, Apr 3–Oct 31, 1893', 'Afternoon · 3:00 pm–5:15 pm', 'Evening · 8:00 pm–10:00 pm',
]);
const [band, lake] = showtimesFor1893('lakefront_music_stand');
assert.deepEqual(lake.lines.slice(-3), ['Jun 8 · 9:00 pm–9:30 pm', 'Jul 4 · 8:55 pm–10:00 pm', 'Oct 9 · 7:30 pm–8:30 pm']);
assert.match(lake.lines[0], /Tue and Sat, Jul 1–Oct 30, 1893/);
assert.equal(showtimesFor1893('great_landing_pier')[0], lake);
assert.equal(showtimesFor1893('grand_basin_south')[1], band);
assert.match(showtimesFor1893('grand_basin_north')[0].lines[0], /dusk to 11:00 pm/);
for (const id of ['midway_16', 'midway_18', 'midway_24']) assert.match(showtimesFor1893(id)[0].title, /listening hours/);
assert.match(showtimesFor1893('midway_26')[0].lines[0], /four performances daily. Exact times are unknown/);
assert.deepEqual(showtimesFor1893('fisheries'), []);
const hunt = await import('../renderers/web/js/bison-1893.js');
const RUNNERS = 6, herdAt = (t) => Array.from({ length: RUNNERS }, (_, k) => hunt.runnerAt(k, t));
for (let t = 0; t <= show.PERIOD; t += .125) {
  const pos = Array.from({ length: show.CAST }, (_, i) => show.rideAt(i, t)), herd = herdAt(t);
  for (const [i, p] of pos.entries()) {
    assert.ok(Math.hypot(p.x, p.z) < 77 && p.z > -62.5, 'clear of stand, coach and scenery');
    // Two riders under way keep a horse's length apart; drawn up, they stand knee to knee.
    for (const q of pos.slice(i + 1)) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > (p.speed > 4 || q.speed > 4 ? 2.8 : 2.25), 'no rider crosses another');
    for (const b of herd) assert.ok(Math.hypot(p.x - b.x, p.z - b.z) > 2.6, 'no rider rides into a buffalo');
    // T-4633: no horse spins or leaps: it turns and changes pace as a ridden horse can.
    const next = show.rideAt(i, t + .125);
    if (t + .125 < show.PERIOD && (p.speed > .5 || next.speed > .5)) {
      const turn = Math.atan2(Math.sin(next.yaw - p.yaw), Math.cos(next.yaw - p.yaw));
      assert.ok(Math.abs(turn) / .125 < 1.6, 'a turn a horse can make');
    }
    assert.ok(p.speed < 19 && Math.abs(next.speed - p.speed) / .125 < 9, 'a pace a horse can keep');
  }
  // The six buffalo of the hunt keep clear of one another and never run through the scenery's wings.
  for (const [k, b] of herd.entries()) {
    for (const c of herd.slice(k + 1)) assert.ok(Math.hypot(b.x - c.x, b.z - c.z) > 1.6, 'no buffalo runs through another');
    assert.ok(Math.abs(b.z + 92) > 1 || Math.abs(b.x) < 9, 'through the opening in the scenery, not its canvas');
    assert.ok(b.mps < 11 && Number.isFinite(b.yaw));
  }
}
// T-4633: the programme's four moments. In review the file is led by the three bonnets and
// everyone rides; in the race only the four young Lakota riders are out, the rest drawn up;
// in the Buffalo Hunt Cody and the four racers ride beside the six buffalo; at the salute all
// stand in one line facing the closed end of the stand (south). The vaqueros, the twelve
// Cossacks and the cavalry ride behind the cowboys, and Cody last and apart: he halts before
// the line's opening for the Salute.
assert.equal(show.CAST, 33);
assert.equal(show.LAKOTA_RIDERS.length, 7);
assert.equal(show.VAQUEROS.length, show.COSSACKS_FROM - show.VAQUEROS_FROM);
assert.equal(show.COSSACKS.length, 12, 'the Tribune’s dozen Cossacks');
assert.equal(show.COSSACKS.length, show.CAVALRY_FROM - show.COSSACKS_FROM);
assert.equal(show.CAVALRY.length, show.CODY - show.CAVALRY_FROM);
assert.equal(new Set([...show.VAQUEROS, ...show.COSSACKS, ...show.CAVALRY].map(r => r.id)).size, 20);
assert.deepEqual(Array.from({ length: show.CAST }, (_, i) => show.carriedBy(i)?.carry ?? '').join(' ').trim().split(/\s+/),
  ['lance', 'lance', 'lance', 'lasso', 'lasso', 'lasso', 'lasso', 'flag'], 'three lances, four lassos, one flag');
const allAt = (t) => Array.from({ length: show.CAST }, (_, i) => show.rideAt(i, t));
assert.ok(allAt(16).every(p => p.speed > 5), 'the file rides in the Grand Review');
{
  const race = allAt(52);   // the file's last troopers are home by now

  assert.deepEqual(race.map((p, i) => p.speed > 10 ? i : -1).filter(i => i >= 0), [3, 4, 5, 6], 'the Indian riders race');
  assert.ok(race.every((p, i) => (i > 2 && i < 7) || i === show.CODY || p.speed === 0), 'the company is drawn up while they race');
  assert.ok(race[show.CODY].speed > 3 && allAt(60)[show.CODY].speed === 0, 'Cody rides out to the middle and waits for the herd');
  // The hunt: the six wait in their yard, come in as the race ends, and go back to it.
  assert.ok(hunt.HUNT_FROM > 40 && hunt.HUNT_FROM < hunt.RING_FROM && hunt.RING_UNTIL < hunt.HUNT_UNTIL && hunt.HUNT_UNTIL < show.PERIOD);
  for (const t of [0, 30, hunt.HUNT_UNTIL + 1, show.PERIOD - .5]) {
    for (const b of herdAt(t)) assert.ok(b.mps === 0 && b.x > hunt.YARD.x0 && b.x < hunt.YARD.x1 && b.z > hunt.YARD.z0 && b.z < hunt.YARD.z1, 'in the yard behind the scenery');
  }
  assert.deepEqual(show.HUNT_RIDERS.map(h => h.rider), [show.CODY, 3, 4, 5, 6], '“Buffalo Bill” and Indians (programme, item 17)');
  for (const t of [72, 76, 80]) {
    const riders = allAt(t), herd = herdAt(t);
    assert.ok(herd.every(b => b.mps > 9 && Math.hypot(b.x, b.z + 24) < 50), 'the herd runs round the arena');
    for (const h of show.HUNT_RIDERS) {
      const p = riders[h.rider];
      assert.ok(t > h.from && t < h.until && p.hunting === 1 && p.speed > 8, 'a hunter rides with it');
      assert.ok(Math.min(...herd.map(b => Math.hypot(p.x - b.x, p.z - b.z))) < (h.rider === show.CODY ? 6 : 18), 'beside the herd, Cody at its head');
    }
    assert.ok(riders.every((p, i) => show.HUNT_RIDERS.some(h => h.rider === i) || (p.speed === 0 && p.hunting === 0)), 'the rest stay drawn up');
  }
  const line = allAt(show.SALUTE + 3), cody = line.pop();
  assert.ok([...line, cody].every(p => p.salute === 1 && p.speed === 0 && Math.abs(p.yaw + Math.PI / 2) < 1e-9), 'the Salute');
  assert.ok(line.every(p => p.z === 36), 'in line');
  assert.deepEqual(line.map(p => p.x), [...line.map(p => p.x)].sort((a, b) => b - a), 'in the order of the file');
  assert.ok(cody.x === 0 && cody.z > 40 && line.every(p => Math.abs(p.x) > 4), 'Cody before the line, at its opening');
}
// T-4633: three bonnets carry lances, the four racers wear paint, each his own.
assert.deepEqual(show.LAKOTA_RIDERS.map((r, i) => r.lance ? i : -1).filter(i => i >= 0), [0, 1, 2]);
{
  const { FACE_PAINT } = await import('../renderers/web/js/human-skin.js');
  const worn = show.LAKOTA_RIDERS.filter(r => r.paint).map(r => r.paint);
  assert.equal(worn.length, 4);
  assert.equal(new Set(worn).size, 4, 'no two painted alike');
  assert.ok(worn.every(k => FACE_PAINT.kinds.includes(k) && /^red_/.test(k)));
}
// Each Lakota rider's dress is his own: no two regalia records or shirts alike.
assert.equal(new Set(show.LAKOTA_RIDERS.map(r => JSON.stringify(r.regalia))).size, 7);
assert.equal(new Set(show.LAKOTA_RIDERS.map(r => r.id)).size, 7);
assert.equal(show.LAKOTA_RIDERS.filter(r => r.regalia.bonnet).length, 3);
assert.ok(show.LAKOTA_RIDERS.every(r => r.regalia.breastplate && r.regalia.braids), 'the breastplate and braids of the 1893 photograph');
const { regaliaSpec } = await import('../renderers/web/js/human-regalia-1893.js');
for (const r of show.LAKOTA_RIDERS) assert.ok(regaliaSpec(r.regalia));
assert.equal(regaliaSpec({}), null);
assert.equal(regaliaSpec({ roach: {}, bonnet: {} }).roach, null, 'a bonnet is not worn over a roach');
// Exercise the same anonymous identities and variation records HumanActor uses.
// A geometric stand-in or eight copies of a single photograph cannot pass.
const { loadVariationKit, personVariation } = await import('../renderers/web/js/human-variation.js');
const kit = await loadVariationKit(new URL('../assets/humans/web/', import.meta.url),
  async url => new Response(await readFile(url)));
assert.ok(kit?.photoFaces);
let fullFaces;
for (const detail of ['full', 'light']) {
  const confidence = { hidden: {} }, errors = [], riders = [], moves = new Map(), faces = [], company = [];
  let disposed = 0, released = 0, left = 0;
  const firstSeated = Promise.withResolvers(), rest = Promise.withResolvers();
  const humans = {
    group: new THREE.Group(),
    createActor(instance, { variationRecord }) {
      const lakota = /^wild-west-lakota-/.test(instance.id), gent = /^wild-west-(vaquero-|cossack-|trooper-|cody-)/.test(instance.id);
      assert.equal(instance.scene, '1893');
      const { photoFace } = personVariation({ kit, key: instance.id, record: variationRecord,
        assetId: instance.appearance.asset_id, sceneYear: Number(instance.scene) });
      assert.ok(photoFace?.id);
      faces.push(photoFace.id);
      // T-4633: the camp's women and children, Annie Oakley and the man who throws for her stand
      // on their own feet (wild-west-company-1893.js).
      if (/^wild-west-(camp-|annie-oakley-|ball-thrower$)/.test(instance.id)) {
        assert.equal(instance.provenance.liberty, 'L-1893-wild-west-company-4633');
        assert.equal(instance.interaction.selectable, false);
        if (/camp/.test(instance.id)) assert.equal(variationRecord.photo_pool, 'native_metis');
        company.push(instance.id);
        return { instance, root: new THREE.Group(), life: null, setState() {}, place() {}, update() {}, setPosture() {},
          spotPoint(x, y, z, out) { return out.set(x, y, z); }, dispose() { left++; } };
      }
      assert.equal(instance.appearance.asset_id, lakota ? 'potawatomi_man_1812' : gent ? 'glessner_john_j_1904' : 'anonymous_working_driver_1904');
      if (gent) assert.equal(instance.provenance.liberty, /vaquero|trooper/.test(instance.id) ? 'L-1893-wild-west-hunt-4633' : 'L-1893-wild-west-company-4633');
      if (lakota) {
        assert.equal(variationRecord.photo_pool, 'native_metis');
        assert.equal(variationRecord.dress.regalia.key, instance.id);
        assert.equal(instance.provenance.liberty, 'L-1893-wild-west-lakota-4633');
        assert.equal(instance.interaction.selectable, false);
      } else assert.equal(variationRecord.dress.hat.kind, /vaquero/.test(instance.id) ? 'sombrero' : 'round');
      riders.push(instance.id);
      return { instance, dispose() { disposed++; } };
    },
  };
  const mount = async ({ sceneId }) => {
    assert.equal(sceneId, '1893');
    return {
      group: new THREE.Group(), dispose() { this.group.removeFromParent(); },
      async stageHorse({ id, tack, coat_row }) {
        // The Lakota riders (the first seven) sit a pad saddle, the cowboys the stock saddle.
        assert.equal(tack, Number(id.slice(10)) < 7 ? 'potawatomi' : null);
        // The Cossacks' ponies are named for their dun coats (data/transport/horse-coats.recipe.json).
        // and the troopers' for their greys (the 1895 poster).
        const n = Number(id.slice(10)), k = n - show.COSSACKS_FROM, c = n - show.CAVALRY_FROM;
        assert.equal(coat_row, n === show.CODY ? 'wild-west-cody' : c >= 0 ? 'wild-west-cavalry-' + c : k >= 0 ? 'wild-west-cossack-' + k : id);
        if (id === 'wild-west-1') { firstSeated.resolve(); await rest.promise; }
        return {
          async seat(actor, { lod, asset }) {
            assert.equal(this.visible, false, 'no empty saddle while the rider loads');
            assert.equal(asset, actor.instance.appearance.asset_id);
            assert.equal(lod, detail === 'light' ? 2 : 1);
            return true;
          },
          observe(eye) { assert.ok(eye.isVector3); },
          move(p) { moves.set(id, { e: p.e, n: p.n, bearing: p.bearing, salute: p.salute, speed: p.speed }); },
          dispose() { released++; },
        };
      },
    };
  };
  const act = show.wildWestShow({ detail, ground: () => 180, confidence, mount });
  act.attach({ humans, problems: errors });
  const eye = new THREE.Vector3(4055, 182, 11762);
  function step(dt, paused = false, time = '15:30') {
    act.update(dt, time, '1893-07-01', eye, paused);
    return [...moves.values()];
  }
  step(0, false, '12:00');
  assert.equal(act.ready, undefined);
  step(0);
  await Promise.race([firstSeated.promise, act.ready]);
  const waiting = step(3);
  assert.ok(act.riders.visible);
  assert.equal(waiting.length, 1);
  assert.deepEqual(step(1), waiting, 'wait at the start for the rest of the cast');
  rest.resolve();
  await act.ready;
  const opening = step(0);
  assert.deepEqual(errors, []);
  assert.ok(act.riders.visible);
  assert.equal(opening.length, 33);
  assert.deepEqual(opening[0], waiting[0]);
  assert.equal(new Set(riders).size, 33);
  // The women and children of the camp (eight) and the shooting act (two) are there too.
  assert.equal(new Set(company).size, 10);
  assert.equal(new Set(faces).size, 43, 'no two of the company share a face');
  assert.equal(act.company.herd.group.children.length, 2, 'the buffalo in their pen, and the six of the hunt');
  if (detail === 'full') fullFaces = [...faces].sort();
  else assert.deepEqual([...faces].sort(), fullFaces, 'the same faces at both detail levels');
  assert.deepEqual(step(10, true), opening);
  const moving = step(16);
  assert.notDeepEqual(moving, opening);
  assert.ok(moving.every((p) => p.speed > 5 && Object.values(p).every(Number.isFinite)));
  assert.deepEqual(step(0), moving);
  assert.ok(step(show.SALUTE + 3 - 16).every(p => p.salute === 1 && p.speed === 0));
  assert.deepEqual(step(show.PERIOD - show.SALUTE - 3), opening);
  // T-4633: a film or a picture opens the loop at a moment and may hold it there.
  act.seek(show.SALUTE + 3, { hold: true });
  const heldAt = step(0);
  assert.ok(heldAt.every(p => p.salute === 1));
  assert.deepEqual(step(5), heldAt, 'held');
  act.seek(0);
  assert.deepEqual(step(0), opening);
  confidence.hidden.reconstructed = true;
  step(0);
  assert.ok(!act.riders.visible);
  assert.equal(act.company.herd, null, 'the herd is a reconstruction too');
  assert.equal(left, 10);
  confidence.hidden.reconstructed = false;
  eye.x += 270;
  step(0);
  assert.ok(!act.riders.visible);
  assert.equal(disposed, 0, 'keep the same actors near the culling boundary');
  step(0, false, '17:30');
  assert.ok(!act.riders.visible);
  assert.equal(disposed, 33);
  assert.equal(released, 33);
  eye.x -= 270;
  step(0);
  const loading = act.ready;
  act.dispose();
  await loading;
  assert.equal(act.group.children.length, 0, 'no late attachment after disposal');
}
report.push('mounted review, race, Buffalo Hunt and salute');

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
