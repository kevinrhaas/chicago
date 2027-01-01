// SPDX-License-Identifier: GPL-3.0-or-later
// T-4141 (the owner's walkthrough, 2026-12-11: 1871 downtown "nearly empty of people, horses and
// carriages on Sunday afternoon", and "the walker keeps walking in the track clearance and the moving
// car overlaps him"): the town's street crowd (renderers/web/js/town-crowd-1871.js), on the real 1871
// streets, the real townspeople and the real railways. Checks:
//  - the day's shape: a Sunday at four is out walking (more than the morning's church hours' lull),
//    a quieter night; a weekday busier at noon than a Sunday;
//  - downtown at four on the Sunday, every block face of State, Clark, Randolph, Lake and Dearborn
//    between the owner's cameras carries several people, on every detail (the lighter fewer, never
//    none), each on the walk on their right, never in the roadway;
//  - nobody pops: every walker is on a one-way stretch (crowd.js `path`) whose ends lie inside the
//    building line (`ends_m`), read at a stable quarter hour (`minute`), so they come out of a door
//    and go in at one;
//  - no stretch lies in a railway's clearance (within RAIL_CLEAR_M of a running track's centre line);
//  - deterministic, and read within its budget.
import assert from 'node:assert/strict';
import fs from 'node:fs';

const tc = await import(new URL('../renderers/web/js/town-crowd-1871.js', import.meta.url).href);
const { createTownCrowd, densityAt, isSunday, districtShare, TIER_SHARE } = tc;
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

// ── the day's shape ─────────────────────────────────────────────────────────────────────────
ok(isSunday('1871-10-08') && !isSunday('1871-10-09'), 'the 8th of October 1871 was a Sunday');
ok(densityAt(16, true) > densityAt(10.9, true), 'the Sunday afternoon is out more than the hour of church');
ok(densityAt(16, true) > 3 * densityAt(2, true), 'the night is quiet');
ok(densityAt(12.5, false) > densityAt(12.5, true), 'a weekday noon is busier than a Sunday\'s');
ok(districtShare(835, -440) === 1 && districtShare(-2000, -3000) < 0.5, 'downtown the crowd is thickest');
ok(TIER_SHARE.light > 0 && TIER_SHARE.light < TIER_SHARE.full, 'the lighter details fewer, never none');

// ── the real streets, people and railways ──────────────────────────────────────────────────
const ctx = JSON.parse(fs.readFileSync(new URL('../data/context/1871.json', import.meta.url), 'utf8'));
const inside = JSON.parse(fs.readFileSync(new URL('../data/humans/inside_1871.json', import.meta.url), 'utf8'));
const trains = JSON.parse(fs.readFileSync(new URL('../data/transport/trains_1871.json', import.meta.url), 'utf8'));
const streets = ctx.streets.filter((r) => !Array.isArray(r) && r.width_m > 0);
// the running tracks (trains-1871.js trackNear: every route's way and the locals), and its distance
const lines = [];
for (const r of Object.values(trains.routes)) for (const d of ['out', 'in']) {
  const pts = r[d]?.pts ?? trains.ways?.[r[d]?.way]?.pts;
  if (pts?.length > 1) lines.push(pts);
}
for (const l of trains.locals ?? []) lines.push(l.pts);
const segs = lines.flatMap((pts) => pts.slice(1).map((b, i) => [pts[i], b]));
// by 16 m cell, as trackNear keeps them
const CELL = 16, cells = new Map();
for (const sg of segs) {
  const [a, b] = sg;
  for (let i = Math.floor(Math.min(a[0], b[0]) / CELL); i <= Math.floor(Math.max(a[0], b[0]) / CELL); i++)
    for (let j = Math.floor(Math.min(a[1], b[1]) / CELL); j <= Math.floor(Math.max(a[1], b[1]) / CELL); j++) {
      const k = `${i},${j}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(sg);
    }
}
/** How far (e, n) is from a running track's centre line, out to 16 m (Infinity past it). */
const toTrack = (e, n) => {
  let best = Infinity;
  for (let i = Math.floor(e / CELL) - 1; i <= Math.floor(e / CELL) + 1; i++) for (let j = Math.floor(n / CELL) - 1; j <= Math.floor(n / CELL) + 1; j++) {
    for (const [a, b] of cells.get(`${i},${j}`) ?? []) {
      const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
      const t = L2 ? Math.max(0, Math.min(1, ((e - a[0]) * dx + (n - a[1]) * dy) / L2)) : 0;
      best = Math.min(best, Math.hypot(e - a[0] - t * dx, n - a[1] - t * dy));
    }
  }
  return best;
};
const RAIL_CLEAR_M = 2.6;   // main.js: no day's place or walk within this of a running track
ok(segs.length > 100, `the railways' tracks (${segs.length} pieces)`);
let hour = 16, date = '1871-10-08';
const made = (tier) => createTownCrowd({ streets, hour: () => hour, date: () => date, people: inside.people, tier: () => tier,
  rail: (e, n, pad = 0) => toTrack(e, n) < RAIL_CLEAR_M + pad });

// the owner's cameras downtown, and the block faces each looks along
const CAMERAS = [
  { id: 'state', e: 835, n: -440, along: 'n', street: 'State Street' },
  { id: 'dearborn', e: 700, n: -560, along: 'n', street: 'Dearborn Street' },
  { id: 'randolph', e: 700, n: -255, along: 'e', street: 'Randolph Street' },
  { id: 'clark', e: 590, n: -470, along: 'n', street: 'Clark Street' },
  { id: 'lake', e: 760, n: -118, along: 'e', street: 'Lake Street' },
];
const report = [];
for (const tier of ['full', 'balanced', 'light']) {
  const crowd = made(tier);
  for (const cam of CAMERAS) {
    const t0 = performance.now();
    const out = crowd.outdoors({ e: cam.e, n: cam.n }, 600, 1560);
    const ms = performance.now() - t0;
    // on this street, within a block (60 m) of the camera, either walk
    const here = out.filter((o) => o.lane.some(([e, n]) => Math.hypot(e - cam.e, n - cam.n) < 60
      && (cam.along === 'n' ? Math.abs(e - cam.e) < 20 : Math.abs(n - cam.n) < 20)));
    const sides = [0, 0];
    for (const o of here) {
      const [e, n] = o.lane[0];
      const across = cam.along === 'n' ? e - cam.e : n - cam.n;
      sides[across < 0 ? 0 : 1]++;
    }
    report.push(`${tier} ${cam.id}: ${out.length} out within 600 m, ${here.length} on its block (${sides.join(' / ')}), ${ms.toFixed(1)} ms`);
    const least = tier === 'light' ? 3 : 4;
    ok(sides[0] >= least && sides[1] >= least, `${tier} ${cam.id}: several people on each block face (${sides.join(' / ')})`);
    ok(ms < 400, `${tier} ${cam.id}: read in ${ms.toFixed(0)} ms`);
  }
}

// ── each walker: one way, on a walk, in and out at the building line, never on a railway ──────
{
  const crowd = made('full');
  const out = crowd.outdoors({ e: 835, n: -440 }, 600, 1560);
  ok(out.length > 600, `downtown at four on the Sunday, ${out.length} people out`);
  ok(out.every((o) => o.far === true && Number.isFinite(o.minute) && o.minute % 15 === 0), 'read at a stable quarter hour, so they are not cut');
  ok(out.every((o) => o.ends_m > 0 && o.path.length >= o.lane.length && o.path.length >= 2), 'each stretch goes in at the building line at both ends');
  ok(out.every((o) => o.pace > 0.5 && o.pace < 1.7), 'at a walk');
  ok(new Set(out.map((o) => o.person)).size === out.length, 'nobody twice');
  // never in the roadway: each walks its own street's walk, out past its carriageway's half width
  const byId = new Map(crowd.chains.map((c) => [String(c.id), c]));
  const offStreet = (c, e, n) => {
    let best = Infinity;
    for (let i = 1; i < c.pts.length; i++) {
      const [ae, an] = c.pts[i - 1], [be, bn] = c.pts[i], dx = be - ae, dy = bn - an, L2 = dx * dx + dy * dy;
      const t = L2 ? Math.max(0, Math.min(1, ((e - ae) * dx + (n - an) * dy) / L2)) : 0;
      best = Math.min(best, Math.hypot(e - ae - t * dx, n - an - t * dy));
    }
    return best;
  };
  const roadway = out.filter((o) => {
    const c = byId.get(o.person.split(':')[1]);
    return !c || o.lane.some(([e, n]) => offStreet(c, e, n) < c.width / 2 + 0.25);
  });
  ok(roadway.length === 0, `everyone on a walk, nobody in the roadway (${roadway.length} of ${out.length})`);
  const again = made('full').outdoors({ e: 835, n: -440 }, 600, 1560);
  ok(again.length === out.length && again.every((o, i) => o.person === out[i].person && o.lane.length === out[i].lane.length), 'deterministic');
}
{
  // the railway lands: the Fort Wayne freight house on Canal Street (the owner's walker), the
  // depots and the river yards, wherever a street meets a running track
  let near = 0, total = 0;
  for (const v of [{ e: -79, n: -788 }, { e: -110, n: -700 }, { e: 470, n: -1060 }, { e: 1270, n: -100 }, { e: -400, n: 240 }, { e: 560, n: -2900 }]) {
    const out = made('full').outdoors(v, 600, 1560);
    total += out.length;
    for (const o of out) {
      const bad = o.lane.find(([e, n]) => toTrack(e, n) < RAIL_CLEAR_M);
      if (bad) near++;
    }
  }
  ok(total > 200 && near === 0, `no walker's stretch lies in a railway's clearance (${near} of ${total})`);
  // without the railway read, some would (the check bites)
  const blind = createTownCrowd({ streets, hour: () => hour, date: () => date, people: inside.people, tier: () => 'full' })
    .outdoors({ e: -110, n: -700 }, 600, 1560).filter((o) => o.lane.some(([e, n]) => toTrack(e, n) < RAIL_CLEAR_M)).length;
  report.push(`railway lands: ${total} people, ${near} in clearance (${blind} would be without the railway read)`);
}
{
  hour = 2;
  const out = made('full').outdoors({ e: 835, n: -440 }, 600, 1560);
  hour = 16;
  const four = made('full').outdoors({ e: 835, n: -440 }, 600, 1560);
  ok(out.length < four.length / 3, `the night is quiet (${out.length} at two, ${four.length} at four)`);
  const after = createTownCrowd({ streets, hour: () => 16, date: () => date, people: inside.people, off: () => true }).outdoors({ e: 835, n: -440 }, 600, 1560);
  ok(after.length === 0, 'none while the street is another layer\'s (the fire, the days after it)');
}

// ── a walker never walks into a train going by: about to, he waits for it (humans.js keepOff) ───
{
  const { register } = await import('node:module');
  const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
  register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
    if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
    if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
    return next(s, c);
  }`)}`, import.meta.url);
  const { HumanActor, setHumanKeepOff, KEEP_OFF_AHEAD_M } = await import('../renderers/web/js/humans.js');
  const instance = { id: 'hi_test', person_id: 'test', appearance: { asset_id: 'none' },
    placement: { local_e: 0, local_n: 0, heading_deg: 90 }, behaviour: { state: 'standing' }, animation: { clip: 'idle' } };
  const actor = new HumanActor({ instance, assets: {}, heightAt: () => 0 });
  actor.walkSpeed = 1.3;
  // a car 3 m wide going by across his way at e = 10, from t = 3 s to t = 9 s
  let t = 0;
  const car = (e, n) => t >= 3 && t < 9 && Math.abs(e - 10) < 1.45 + 0.6;
  setHumanKeepOff(car);
  ok(actor.walkPath([{ e: 0, n: 0 }, { e: 20, n: 0 }]), 'he sets off across the line');
  let inside = 0, waited = 0, maxE = 0, stood = null;
  for (let i = 0; i < 60 * 25 && actor.path; i++) {
    const was = actor.e;
    actor.walk(1 / 60); t += 1 / 60;
    if (car(actor.e, actor.n)) inside++;
    if (t > 3 && t < 9 && Math.abs(actor.e - was) < 1e-9) { waited++; stood ??= t; }
    maxE = Math.max(maxE, actor.e);
  }
  ok(inside === 0, `never inside the car going by (${inside} frames)`);
  // T-4314: he sets off from a stand (humans.js WALK_ACCEL_M_S2), so he reaches the line a little
  // later than at a dead start; what is checked is that he gets there while it goes by and then
  // waits there, without a step, until it has gone.
  ok(stood !== null && stood < 7 && waited >= (9 - stood) * 60 - 2,
    `he waits for it (${(waited / 60).toFixed(1)} s, from ${stood?.toFixed(1)} s until it has gone at 9 s)`);
  ok(!actor.path && Math.abs(actor.e - 20) < 0.05, 'and walks on over once it has gone by');
  ok(KEEP_OFF_AHEAD_M > 0 && KEEP_OFF_AHEAD_M < 1.5, 'he looks a step ahead');
  // one already in its way walks on out of it, never held there
  t = 0; setHumanKeepOff((e) => Math.abs(e - 10) < 2);
  const b = new HumanActor({ instance: { ...instance, id: 'hi_test2', placement: { local_e: 9, local_n: 0, heading_deg: 90 } }, assets: {}, heightAt: () => 0 });
  b.walkSpeed = 1.3;
  b.walkPath([{ e: 9, n: 0 }, { e: 20, n: 0 }]);
  for (let i = 0; i < 60 * 3; i++) b.walk(1 / 60);
  ok(b.e > 12, `one caught in its way walks on out of it (${b.e.toFixed(1)})`);
  setHumanKeepOff(null);
}

// ── T-4157: the passengers on the depots' platforms (depot-crowd-1871.js) ──────────────────
{
  const dc = await import(new URL('../renderers/web/js/depot-crowd-1871.js', import.meta.url).href);
  const { createDepotCrowd, wayIn, IN_CAR_M, LAST_CALL_S, ENDS_M } = dc;
  const stations = Array.isArray(trains.stations) ? trains.stations : Object.values(trains.stations);
  const toWay = (w, e, n) => {
    const pts = trains.ways[w].pts;
    let best = Infinity;
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i], dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1;
      const u = Math.max(0, Math.min(1, ((e - ax) * dx + (n - ay) * dy) / L2));
      best = Math.min(best, Math.hypot(e - ax - u * dx, n - ay - u * dy));
    }
    return best;
  };
  // a building past every platform's door (the depot's head), to see the way in is found and used
  const heads = [];
  for (const st of stations) for (const pf of st.platforms ?? []) {
    const [a, b] = [pf.pts[0], pf.pts[1]], L = Math.hypot(a[0] - b[0], a[1] - b[1]);
    heads.push({ door: pf.door, ue: (a[0] - b[0]) / L, un: (a[1] - b[1]) / L });
  }
  const inHead = (e, n) => heads.some((h) => { const de = e - h.door[0], dn = n - h.door[1], along = de * h.ue + dn * h.un;
    return along > 6 && along < 30 && Math.abs(de * h.un - dn * h.ue) < 4; });
  let platforms = 0;
  for (const st of stations) for (const pf of st.platforms ?? []) {
    platforms++;
    const w = wayIn(pf, inHead);
    ok(w.housed && inHead(...w.at), `${st.id} ${pf.way}: the way in ends inside the depot's building`);
    ok(pf.pts.length > 1 && Math.hypot(pf.pts[0][0] - pf.pts.at(-1)[0], pf.pts[0][1] - pf.pts.at(-1)[1]) >= 40, `${st.id} ${pf.way}: a platform 40 m or more long`);
  }
  ok(platforms >= 9, `every depot has its platforms (${platforms})`);
  {
    // a shed's thin end wall (a band 0.6 m deep past the door): go in at the wall itself
    const pf = stations.flatMap((st) => st.platforms ?? [])[0];
    const [a, b] = [pf.pts[0], pf.pts[1]], L = Math.hypot(a[0] - b[0], a[1] - b[1]);
    const ue = (a[0] - b[0]) / L, un = (a[1] - b[1]) / L;
    const thin = (e, n) => { const along = (e - pf.door[0]) * ue + (n - pf.door[1]) * un; return along > 7 && along < 7.6; };
    const w = wayIn(pf, thin);
    ok(w.housed && thin(...w.at), 'a thin end wall: the way in ends in the wall');
    ok(wayIn(pf, () => null) === null, 'the plan not read yet: no way in, asked again later');
  }
  // a train made up at each platform, its coaches' steps every 9 m down it
  const standing = (dir, secs) => stations.flatMap((st) => (st.platforms ?? []).map((pf) => ({ id: `${st.id}-${pf.way}-${dir}`, road: 'ic', dir, kind: 'express',
    station: st.id, secs, platform: pf, steps: pf.pts.slice(2, -1).filter((_, i) => i % 2 === 0) })));
  let list = [];
  const fake = { atPlatforms: () => list };
  const crowd = (o = {}) => createDepotCrowd({ trains: () => fake, people: inside.people, hour: () => 16, inside: inHead, ...o });
  list = standing('out', 900);
  const gc = stations.find((s) => s.id === 'great_central').platforms[0].door;
  const v = { e: gc[0], n: gc[1] };
  const out = crowd().outdoors(v, 600, 400);
  ok(out.length >= 20, `passengers going aboard at the Great Central (${out.length})`);
  // T-4925: same spot, time and trains as the routing plan and depot walls come in.
  {
    let plan = () => null;
    const loading = crowd({ inside: (e, n) => plan(e, n) });
    ok(loading.outdoors(v).length === 0, 'no passengers while the plan is unavailable');
    plan = () => false;
    const provisional = loading.outdoors(v);
    ok(provisional.length === out.length, 'a stationary visitor sees passengers once the plan loads');
    plan = inHead;
    const ready = loading.outdoors(v);
    ok(JSON.stringify(ready) === JSON.stringify(out), 'temporary walks give way to the actual depot entrances');
    ok(loading.outdoors(v) === ready && loading.stats.reads === 3, 'once loaded the same walks are reused');

    const open = crowd({ inside: () => false });
    for (let i = 0; i < 10; i++) open.outdoors(v);
    ok(open.stats.reads === 6 && open.stats.open.length > 0, 'a genuinely open end stops retrying and is reported');
  }
  let bad = 0, onTrack = 0;
  for (const o of out) {
    if (o.kind === 'stroll') { ok(inHead(...o.path[0]) && inHead(...o.path.at(-1)), 'a stroller comes out of the depot and goes back in'); continue; }
    const way = o.path.length && stations.flatMap((s) => s.platforms).find((pf) => `${o.person}`.includes(pf.way)).way;
    if (!inHead(...o.path[0])) bad++;
    if (Math.abs(toWay(way, ...o.path.at(-1)) - IN_CAR_M) > 0.3) bad++;
    for (const p of o.path.slice(1, -1)) if (toWay(way, ...p) < 2.4) onTrack++;
    if (!(o.ends_m === ENDS_M && o.minute === 960 && o.far === true)) bad++;
  }
  ok(bad === 0, `each boarder comes out of the depot and is gone up into a coach, on the quarter hour (${bad} not)`);
  ok(onTrack === 0, `nobody walks the track to the car (${onTrack} points)`);
  list = standing('in', null);
  const off = crowd().outdoors(v, 600, 400);
  ok(off.length >= 20 && off.every((o) => inHead(...o.path.at(-1)) && Math.abs(toWay(stations.flatMap((s) => s.platforms).find((pf) => o.person.includes(pf.way)).way, ...o.path[0]) - IN_CAR_M) < 0.3),
    `passengers off a train come down from a coach and go into the depot (${off.length})`);
  const light = crowd({ tier: () => 'light' }).outdoors(v, 600, 400);
  ok(light.length > 0 && light.length < off.length, `fewer at the lighter detail, never none (${light.length} of ${off.length})`);
  list = standing('out', LAST_CALL_S - 1);
  ok(crowd().outdoors(v, 600, 400).length === 0, 'nobody sets out to board a train about to leave');
  list = standing('out', 900);
  ok(crowd({ off: () => true }).outdoors(v, 600, 400).length === 0, 'none while the street is another layer\'s (the fire, the days after it)');
  ok(JSON.stringify(crowd().outdoors(v, 600, 400)) === JSON.stringify(out), 'the same people at the same train');
  report.push(`depots: ${platforms} platforms, ${out.length} boarding at the Great Central, ${off.length} off, ${light.length} at light`);
}

// ── what stands on the walks (Kevin, 2026-12-14: the trailer's man walked through McVicker's colonnade) ──
{
  const { porchPosts, furniturePosts } = tc;
  const sidecars = fs.readdirSync(new URL('../data/sidecars/1871/', import.meta.url)).filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(fs.readFileSync(new URL(`../data/sidecars/1871/${f}`, import.meta.url), 'utf8')))
    .filter((sc) => sc.archetype === 'landmark_1871');
  const porch = porchPosts(sidecars);
  const mcv = porch.filter((p) => p.e > 750 && p.e < 778 && p.n > -540 && p.n < -538);
  // T-4473. The Madison Street elevation in Andreas, vol. 2, p. 598
  // has eight shafts. Check the whole row, including the plinths a walker
  // can strike, against the revised frontage.
  const theatre = sidecars.find((sc) => sc.id === 'mcvickers_theatre_1871');
  const colonnade = theatre.attributes.composition.value.porches.find((p) => p.face === 'N');
  ok(colonnade.columns === 8 && colonnade.capitals && colonnade.column_r === 0.19,
    "McVicker's Theatre has eight iron columns on square plinths");
  ok(mcv.length === colonnade.columns, `all McVicker's columns on Madison Street's walk (${mcv.length})`);
  // Model endpoints in local E/N. The 22.82 m run spans seven equal gaps.
  mcv.sort((a, b) => a.e - b.e);
  for (const [i, post] of mcv.entries()) {
    const e = 752.494 + 22.819 * i / 7;
    const n = -539.037 + 0.239 * i / 7;
    ok(Math.hypot(post.e - e, post.n - n) < 0.01 && Math.abs(post.r - 1.3 * colonnade.column_r) < 1e-6,
      `Madison Street column ${i + 1} has its plinth at the theatre frontage`);
  }
  const doc = JSON.parse(fs.readFileSync(new URL('../data/street_furniture/1871.json', import.meta.url), 'utf8'));
  const furniture = doc.items.map((it) => ({ ...doc.item_defaults, ...doc.kind_defaults[it.kind], ...it }));
  const posts = [...porch, ...furniturePosts(furniture)];
  ok(posts.length > 5000, `the posts the lanes step round (${posts.length})`);
  // Lake Street at 9:15. Include both turns across the walk, where a clear
  // lane could still send a passer-by straight through a storefront display.
  const { toPath } = await import('../renderers/web/js/fire-crowd.js');
  const goods = furniturePosts(furniture.filter((f) => f.group != null));
  const lake = createTownCrowd({ streets, hour: () => 9.25, date: () => '1871-07-15', people: inside.people, posts })
    .outdoors({ e: 361, n: -123 }, 200, 2000);
  ok(lake.length > 1000 && goods.length > 100, 'busy Lake Street and stocked storefronts');
  const hits = lake.filter((o) => goods.some((p) => toPath(o.path, p.e, p.n) < p.r + 0.30));
  ok(!hits.length, `routes crossing goods including their ends: ${hits.length} of ${lake.length}`);
  hour = 20; date = '1871-10-08';
  const near = (list, lanes, pad) => {
    let n = 0;
    for (const o of lanes) for (let i = 1; i < o.lane.length; i++) {
      const [ae, an] = o.lane[i - 1], [be, bn] = o.lane[i], dx = be - ae, dy = bn - an, L2 = dx * dx + dy * dy;
      for (const p of list) {
        if (Math.abs(p.e - ae) > 40 || Math.abs(p.n - an) > 40) continue;
        const t = L2 ? Math.max(0, Math.min(1, ((p.e - ae) * dx + (p.n - an) * dy) / L2)) : 0;
        if (Math.hypot(p.e - ae - t * dx, p.n - an - t * dy) < p.r + pad) { n++; break; }
      }
    }
    return n;
  };
  const v = { e: 764, n: -540 };
  const plain = made('full').outdoors(v, 120, 1560);
  const stepped = createTownCrowd({ streets, hour: () => hour, date: () => date, people: inside.people, tier: () => 'full',
    rail: (e, n, pad = 0) => toTrack(e, n) < RAIL_CLEAR_M + pad, posts }).outdoors(v, 120, 1560);
  const before = near(mcv, plain, 0.2), after = near(posts, stepped, 0.2);
  ok(before > 0, `without them a lane runs through the colonnade (${before})`);
  ok(stepped.length > 20 && after === 0, `with them no lane passes within a body's half-width (0.2 m) of a column or post (${after} of ${stepped.length})`);
  report.push(`walk posts: ${posts.length} (${porch.length} porch columns), ${before} lanes through McVicker's columns before, ${after} after`);

  // T-4360: the nearer search must give exactly the same walkers, paths
  // and tie order as listing the whole horizon and then taking the limit.
  let probes = 0;
  const street = () => createTownCrowd({ streets, hour: () => 9.25, date: () => '1871-07-15', people: inside.people, posts,
    rail: (e, n, pad = 0) => { probes++; return toTrack(e, n) < RAIL_CLEAR_M + pad; } });
  const limited = street(), whole = street();
  const eye = { e: 377.9, n: -122.6 };
  const first = limited.outdoors(eye, 600, 1560);
  const nearProbes = probes;
  probes = 0;
  const all = whole.outdoors(eye, 600, Infinity);
  ok(first.length === 1560 && all.length > first.length && nearProbes > 0 && nearProbes < probes,
    `a full Lake Street with fewer railway queries (${nearProbes} of ${probes})`);
  assert.deepEqual(first, all.slice(0, first.length));
  for (const p of [v, { e: -192, n: -1023 }, eye]) {
    assert.deepEqual(limited.outdoors(p, 600, 1560), whole.outdoors(p, 600, Infinity).slice(0, 1560));
  }
  ok(limited.outdoors(eye, 600, 1560).every((o, i) => o.path === first[i].path),
    'returning to the same block keeps the exact paths');
}

// ── T-3553 (Kevin, 2026-12-25, South Water Street by LaSalle: "people in my view generate spawn in
// front of my eyes like fade in from nowehere"): with the city's doors, on the real streets, every
// walk begins and ends inside a building, or goes round with no end at all, and as many are out.
{
  const { createStreetDoors, within } = await import(new URL('../renderers/web/js/street-doors-1871.js', import.meta.url).href);
  const { CityPlacement } = await import(new URL('../renderers/web/js/city-footprints-1871.js', import.meta.url).href);
  const fc = await import(new URL('../renderers/web/js/fire-crowd.js', import.meta.url).href);
  const { createFireMap, minutesOf } = await import(new URL('../renderers/web/js/fire-map.js', import.meta.url).href);
  const af = await import(new URL('../renderers/web/js/after-fire.js', import.meta.url).href);
  const read = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url), 'utf8'));
  const kit = new Map(read('../data/context/1871/kit.json').templates.map((t) => [t.id, t]));
  const CELL = 64, cells = new Map();
  const put = (r, e, n, rad) => {
    for (let i = Math.floor((e - rad) / CELL); i <= Math.floor((e + rad) / CELL); i++) for (let k = Math.floor((n - rad) / CELL); k <= Math.floor((n + rad) / CELL); k++) {
      const q = `${i},${k}`;
      if (!cells.has(q)) cells.set(q, []);
      cells.get(q).push(r);
    }
  };
  for (const b of ctx.buildings) {
    const r = new CityPlacement(b, kit.get(b.kit), b.e, b.n, b.width_m, b.depth_m, b.eave_m, b.base_m, b.bearing_deg ?? 0, b.id, b.district);
    put(r, r.e, r.n, r.radius);
  }
  for (const l of read('../data/landmarks/1871.json').landmarks) {
    const es = l.pts.map((p) => p[0]), ns = l.pts.map((p) => p[1]);
    const e = (Math.min(...es) + Math.max(...es)) / 2, n = (Math.min(...ns) + Math.max(...ns)) / 2;
    put({ id: `landmark:${l.id}`, pts: l.pts, landmark: true }, e, n, Math.max(Math.max(...es) - e, Math.max(...ns) - n));
  }
  const near = (e, n) => cells.get(`${Math.floor(e / CELL)},${Math.floor(n / CELL)}`) ?? [];
  const doors = createStreetDoors({ near, along: fc.alongChain });
  const indoors = ([e, n]) => near(e, n).some((r) => within(r, e, n));
  const places = { 'South Water and LaSalle': { e: 470, n: 8 }, 'Franklin at South Water': { e: 203, n: 4 }, 'the Court House': { e: 580, n: -408 }, 'the West Side': { e: -800, n: -500 }, 'the North Side': { e: 700, n: 900 } };
  const townWith = (d) => createTownCrowd({ streets, hour: () => 14.5, date: () => '1871-07-15', people: inside.people, tier: () => 'full', doors: d });
  const plain = townWith(null), housed = townWith(doors);
  for (const [name, at] of Object.entries(places)) {
    const was = plain.outdoors(at, 600, 1560), now = housed.outdoors(at, 600, 1560);
    const out = (rows) => rows.reduce((k, o) => k + (o.circuit ? 0 : !indoors(o.path[0]) + !indoors(o.path.at(-1))), 0);
    ok(out(now) === 0, `${name}: every way with an end has it inside a building (${out(now)} in the open; ${out(was)} before)`);
    ok(now.length >= was.length * 0.98, `${name}: as many people are out (${now.length} of ${was.length})`);
    ok(now.every((o) => o.circuit ? o.returnPath === o.path && Math.hypot(o.path[0][0] - o.path.at(-1)[0], o.path[0][1] - o.path.at(-1)[1]) < 1e-6 : o.housed), `${name}: one with no door walks a closed way`);
  }
  const all = townWith(doors).outdoors(places['South Water and LaSalle'], 600, Infinity);
  assert.deepEqual(housed.outdoors(places['South Water and LaSalle'], 600, 1560), all.slice(0, 1560));
  checks++;

  // Kevin again, 2026-12-25, White Street by the lake ("again people disappearing at the end of walks"):
  // at both ends of every street in the city, not only where he stood.
  {
    const city = townWith(doors), seen = new Map();
    let ends = 0;
    for (const c of fc.streetChains(streets)) for (const p of [c.pts[0], c.pts.at(-1)]) {
      ends++;
      for (const o of city.outdoors({ e: p[0], n: p[1] }, 90, Infinity)) seen.set(o.person, o);
    }
    const loose = [...seen.values()].filter((o) => !o.circuit && !(indoors(o.path[0]) && indoors(o.path.at(-1))));
    ok(ends > 2000 && seen.size > 50000 && loose.length === 0, `nobody's walk ends in the open at any of the city's ${ends} street ends (${loose.length} of ${seen.size})`);
    report.push(`street ends: ${ends}, ${seen.size} people, ${loose.length} whose walk ends in the open, ${[...seen.values()].filter((o) => o.circuit).length} who walk round`);
  }

  // The fire night and the days after: out of houses that stand, or an end the crowd layer keeps out of sight (`open`).
  const fire = createFireMap(read('../data/fire/1871.json')), clock = af.afterClock();
  const catchAt = (e, n) => fire.catchAt(e, n), burnt = ([e, n], m) => { const t = catchAt(e, n); return t !== null && Number.isFinite(t) && t <= m; };
  const after = { density: (b, m) => af.afterDensity(b, m, clock), kinds: af.AFTER_CROWD.kinds };
  for (const [name, at, iso, days] of [['the night at the Court House', places['the Court House'], '1871-10-09T01:30', null],
    ['the burnt streets after', places['the Court House'], '1871-10-11T10:00', after], ['the West Side after', places['the West Side'], '1871-10-11T10:00', after]]) {
    const m = minutesOf(iso), make = (d) => fc.createFireCrowd({ streets, catchAt, minute: () => m, people: inside.people, after: () => days, doors: d }).outdoors(at, 600, 1560);
    const was = make(null), now = make(doors);
    let loose = 0, ruined = 0, open = 0;
    for (const o of now) if (!o.circuit) [o.path[0], o.path.at(-1)].forEach((p, i) => {
      if (o.open?.[i]) open++;
      else if (!indoors(p)) loose++;
      else if (burnt(p, i ? m : m - fc.LAST_OUT_MIN)) ruined++;
    });
    ok(loose === 0 && ruined === 0, `${name}: out of houses standing and in at them (${loose} loose, ${ruined} burnt, ${open} ends kept out of sight)`);
    ok(now.length >= was.length * 0.98, `${name}: as many people (${now.length} of ${was.length})`);
  }
}

for (const line of report) console.log(`  ${line}`);
console.log(`test_town_crowd_1871: ${checks} checks ok`);
