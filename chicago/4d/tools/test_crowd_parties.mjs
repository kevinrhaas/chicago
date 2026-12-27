// SPDX-License-Identifier: GPL-3.0-or-later
// T-4322 (People H37, "make groups respond to one another"), the item left open after #3171: "the
// 1871 crowd parties walking together (only outings of two keep a shared pace)". Everyone in the
// 1871 street crowd (renderers/web/js/town-crowd-1871.js) walked alone. Now some go out as a party
// of two to four, laid on the walk by group-pace.js `partyFormation`, and crowd.js keeps each party
// at one pace (group-pace.js `partySpeeds`, crowd.js `paceParties`). Deterministic, Node only:
//
//   A. group-pace.js: how many abreast for the room a walk has, ranks as even as can be, single
//      file through the doors and abreast between (`formationWeight`, `partyGap`), and a party
//      held to its slowest member's pace with a gap made good from both sides (`partySpeeds`).
//   B. the source on the real 1871 streets and doors, Sunday 8 October at four, downtown: before
//      (`parties: false`, everyone alone) and after, how many walk in company, by size; as many
//      people out as before; every party out of one door and in at one, at one pace, each member
//      on the walk (never the roadway) and the members' lanes apart across it.
//   C. a modelled walk: the visitor stands on State Street while the source's people walk by, 137
//      s at 30 frames a second, with the real crowd layer (crowd.js), its whole-figure walkers
//      (crowd-walkers.js, stand-in figures that walk their path at its speed and spacing's
//      slowing) and the real human-spacing.js. Before: the same parties with crowd.js not keeping
//      them (each member on their own, as every walker was); after: kept. Per party in sight, the
//      seconds a member is more than 1 m out of their place, the spread along the way, the mismatch
//      in pace between members, and two members ever nearer than 0.55 m (one inside another).
//
// What it cannot show: how it looks. The acceptance's 60-second visual review stays open.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { registerHooks } from 'node:module';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const web = path.join(root, 'renderers/web');
const threeDir = pathToFileURL(path.join(web, 'vendor/three-0.185.1') + '/');
const hooks = registerHooks({
  resolve(spec, ctx, next) {
    if (spec === 'three') return { url: new URL('three.module.js', threeDir).href, shortCircuit: true };
    if (spec.startsWith('three/addons/')) return { url: new URL(spec.slice(6), threeDir).href, shortCircuit: true };
    return next(spec, ctx);
  },
});
const imp = (rel) => import(pathToFileURL(path.join(web, rel)).href);
const THREE = await import(new URL('three.module.js', threeDir).href);
const gp = await imp('js/group-pace.js');
const tc = await imp('js/town-crowd-1871.js');
const crowdMod = await imp('js/crowd.js');
const { createHumanSpacing } = await imp('js/human-spacing.js');
const { createStreetDoors } = await imp('js/street-doors-1871.js');
const { routeProgress } = await imp('js/crowd-walkers.js');
const { CityPlacement } = await imp('js/city-footprints-1871.js');
const fc = await imp('js/fire-crowd.js');
hooks.deregister();
const { partyFormation, formationWeight, partyGap, partySpeeds, PARTY, GROUP_PACE: GP } = gp;
let checks = 0;
const ok = (cond, msg) => { checks++; assert(cond, msg); };
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;
const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
const t0 = Date.now();

// ── A. group-pace.js: formation and one pace ───────────────────────────────────────────
{
  const f = (n, room) => partyFormation(n, room);
  ok(f(1, 3).slots.length === 1 && f(1, 3).abreast === 1, 'one alone: one place');
  ok(f(2, 0.3).abreast === 1 && f(2, 0.3).slots[1].behind === PARTY.rank_m, 'two on a walk with no room abreast: one behind the other');
  ok(f(2, 1.4).abreast === 2 && near(f(2, 1.4).slots[1].across - f(2, 1.4).slots[0].across, PARTY.across_m), 'two abreast where the walk has room, across_m apart');
  ok(f(3, 1.4).abreast === 2 && f(3, 1.4).ranks === 2 && f(3, 1.4).slots[2].across === 0, 'three on a 2 m walk: two abreast and one behind, between them');
  ok(f(3, 1.7).abreast === 3 && f(3, 1.7).ranks === 1, 'three on a wider walk: three abreast');
  ok(f(4, 2.9).abreast === 2 && f(4, 2.9).ranks === 2, 'four: two and two, not three and one');
  ok([1, 2, 3, 4].every((n) => [0, 0.9, 1.4, 1.7, 2.9].every((r) => { const x = f(n, r); return x.width <= Math.max(0, r) + 1e-9 && x.slots.length === n; })),
    'every formation fits the room it was given');
  ok([2, 3, 4].every((n) => [0.3, 1.4, 2.9].every((r) => { const s = f(n, r).slots; return s.every((a, i) => s.every((b, j) => i === j || Math.hypot(a.across - b.across, a.behind - b.behind) >= PARTY.across_m - 1e-9)); })),
    `nobody's place within ${PARTY.across_m} m of another's`);
  ok(formationWeight(-1, 50) === 0 && formationWeight(50, 50) === 1 && formationWeight(3, 50) > 0 && formationWeight(3, 50) < 1 && formationWeight(50, 0.5) < 0.05,
    'single file at the doors, abreast on the walk between, eased');
  const slot = { file: 1.7, behind: 1.15 };
  ok(near(partyGap(slot, 0), 1.7) && near(partyGap(slot, 1), 1.15) && near(partyGap(slot, 0.5), (1.7 + 1.15) / 2), 'partyGap: file to formation');
  const level = partySpeeds([{ along: 10, gap: 0, k: 1 }, { along: 8.85, gap: 1.15, k: 1 }], 1.2);
  ok(level.every((v) => near(v, 1.2)), `in place: both at the party's pace (${level})`);
  const held = partySpeeds([{ along: 10, gap: 0, k: 1 }, { along: 10, gap: 0, k: 0.4 }, { along: 10, gap: 0, k: 1 }], 1.2);
  ok(held.every((v) => near(v, 1.2 * 0.4)), `one of three held up: all three slow with them (${held})`);
  const gap = partySpeeds([{ along: 12, gap: 0, k: 1 }, { along: 10, gap: 0, k: 1 }], 1.2);
  ok(gap[1] > 1.2 && gap[0] < 1.2 && gap[0] >= 1.2 * GP.ease_k - 1e-12 && gap[1] <= 1.2 * GP.catch_k + 1e-12, `one 2 m behind catches up, the one ahead eases off (${gap.map((v) => v.toFixed(2))})`);
  ok(partySpeeds([], 1).length === 0, 'no party: nothing');
  console.log(`A. formation: two abreast from ${(PARTY.across_m).toFixed(2)} m of room, three from ${(2 * PARTY.across_m).toFixed(2)}; ranks ${PARTY.rank_m} m; file ${PARTY.file_m} m within ${PARTY.ease_m} m of the doors`);
}

// ── the real 1871 streets, people and doors ──────────────────────────────────────────────
const ctx = readJson('data/context/1871.json');
const inside = readJson('data/humans/inside_1871.json');
const streets = ctx.streets.filter((r) => !Array.isArray(r) && r.width_m > 0);
const kit = new Map(readJson('data/context/1871/kit.json').templates.map((t) => [t.id, t]));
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
for (const l of readJson('data/landmarks/1871.json').landmarks) {
  const es = l.pts.map((p) => p[0]), ns = l.pts.map((p) => p[1]);
  const e = (Math.min(...es) + Math.max(...es)) / 2, n = (Math.min(...ns) + Math.max(...ns)) / 2;
  put({ id: `landmark:${l.id}`, pts: l.pts, landmark: true }, e, n, Math.max(Math.max(...es) - e, Math.max(...ns) - n));
}
const doors = createStreetDoors({ near: (e, n) => cells.get(`${Math.floor(e / CELL)},${Math.floor(n / CELL)}`) ?? [], along: fc.alongChain });
const HOUR = 16, DATE = '1871-10-08';
const town = (parties, hour = HOUR) => tc.createTownCrowd({ streets, hour: () => hour, date: () => DATE, people: inside.people, tier: () => 'full', doors, parties });
const chains = fc.streetChains(streets);
const STATE = { e: 835, n: -440 };
const partyOf = (key) => String(key).replace(/~\d+$/, '');

// ── B. the source: who walks in company ─────────────────────────────────────────────────
{
  const was = town(false).outdoors(STATE, 600, Infinity), now = town(true).outdoors(STATE, 600, Infinity);
  const sizes = (rows) => { const m = new Map(); for (const o of rows) m.set(partyOf(o.person), (m.get(partyOf(o.person)) ?? 0) + 1); const h = {}; for (const n of m.values()) h[n] = (h[n] ?? 0) + n; return h; };
  const hw = sizes(was), hn = sizes(now);
  const company = (h) => Object.entries(h).reduce((s, [n, c]) => s + (+n > 1 ? c : 0), 0);
  ok(company(hw) === 0 && was.every((o) => !o.party), `before: all ${was.length} walk alone`);
  ok(company(hn) > now.length * 0.4, `after: most of a Sunday's people walk in company (${company(hn)} of ${now.length})`);
  ok((hn[3] ?? 0) + (hn[4] ?? 0) > now.length * 0.12, `parties of three and four (${(hn[3] ?? 0) + (hn[4] ?? 0)} people)`);
  ok(Math.abs(now.length - was.length) < was.length * 0.08, `about as many people out (${now.length}, was ${was.length})`);
  // Every party: one pace, one door out and one in, all on the walk, apart across it.
  const byParty = new Map();
  for (const o of now) if (o.party) (byParty.get(o.party.id) ?? byParty.set(o.party.id, []).get(o.party.id)).push(o);
  let parties = 0, badPace = 0, badDoors = 0, tooNear = 0, kinds = 0;
  // On the walk: a lane point between the kerb and the building line of its street (as the lanes of
  // those walking alone are: the few of theirs that read off it, where a street's pieces differ in
  // width, are the measure for the parties').
  const pieces = new Map();
  for (const c of chains) (pieces.get(c.id) ?? pieces.set(c.id, []).get(c.id)).push(c);
  const offWalk = (rows) => {
    let off = 0, all = 0;
    for (const o of rows) {
      const cs = pieces.get(String(o.person).split(':')[1]) ?? [], c = cs[0];
      if (!c) continue;
      for (const [e, n] of o.lane) {
        let best = Infinity;
        for (const c2 of cs) for (let i = 1; i < c2.pts.length; i++) {
          const [ae, an] = c2.pts[i - 1], [be, bn] = c2.pts[i], dx = be - ae, dy = bn - an, L2 = dx * dx + dy * dy;
          const t = L2 ? Math.max(0, Math.min(1, ((e - ae) * dx + (n - an) * dy) / L2)) : 0;
          best = Math.min(best, Math.hypot(e - ae - t * dx, n - an - t * dy));
        }
        all++;
        if (best < c.width / 2 + 0.15 || best > c.width / 2 + Math.max(0.6, c.walk) - 0.15) off++;
      }
    }
    return off / Math.max(1, all);
  };
  const offWas = offWalk(was), offNow = offWalk(now);
  for (const [id, ms] of byParty) {
    if (ms.length !== ms[0].party.n) continue;          // (a party cut at the read's limit)
    parties++;
    if (new Set(ms.map((o) => o.pace)).size !== 1) badPace++;
    if (new Set(ms.map((o) => o.kind)).size !== 1) kinds++;
    const ends = (o) => JSON.stringify([o.path[0], o.path[1], o.path.at(-2), o.path.at(-1)]);
    if (new Set(ms.map(ends)).size !== 1) badDoors++;
    // The members' lanes apart across the walk at their middle points (same rank).
    for (let i = 0; i < ms.length; i++) for (let j = i + 1; j < ms.length; j++) {
      if (ms[i].party.behind !== ms[j].party.behind) continue;
      const a = ms[i].lane[ms[i].lane.length >> 1], db = Math.min(...ms[j].lane.map(([e, n]) => Math.hypot(e - a[0], n - a[1])));
      if (db < PARTY.across_m - 0.25) tooNear++;
    }
  }
  ok(parties > 100, `whole parties read downtown (${parties})`);
  ok(badPace === 0 && kinds === 0, `every party at one pace, out for one purpose (${badPace}, ${kinds})`);
  ok(badDoors === 0, `every party out of one door and in at one (${badDoors} not)`);
  ok(offNow <= offWas + 0.005, `every member on the walk, never the roadway, as those alone are (${(100 * offNow).toFixed(2)}% of lane points off it, was ${(100 * offWas).toFixed(2)}%)`);
  ok(tooNear === 0, `members abreast on lanes apart across the walk (${tooNear} pairs too near)`);
  const again = town(true).outdoors(STATE, 600, Infinity);
  ok(JSON.stringify(again.map((o) => [o.person, o.party?.order ?? -1, o.phase ?? -1])) === JSON.stringify(now.map((o) => [o.person, o.party?.order ?? -1, o.phase ?? -1])), 'the same parties every read');
  const share = (h) => Object.entries(h).map(([n, c]) => `${c} in ${n === '1' ? 'ones' : `${n}s`}`).join(', ');
  console.log(`B. Sunday 8 Oct 16:00, within 600 m of State Street: before ${was.length} out, ${share(hw)}; after ${now.length} out, ${share(hn)}; ${parties} whole parties, each one pace and one pair of doors`);
}

// ── C. a modelled walk past the visitor, before and after ───────────────────────────────
// (Half past two on the Sunday, the afternoon's walk out begun: a busy street, at half the cost of
// four o'clock's to space, which is most of this run.)
const WALK_H = 14.5;
/** Further apart than this (m) a party is split: four in file are 2.55 m from first to last. */
const SPLIT_M = 3;
function walk(keep) {
  const source = town(true, WALK_H);
  // Before: the same people, crowd.js not keeping parties (every walker on their own, as before).
  const strip = (rows) => keep ? rows : rows.map(({ party, ...o }) => o);
  const made = [];
  const createActor = (instance) => {
    const a = { id: instance.id, instance, e: instance.placement.local_e, n: instance.placement.local_n, heading: instance.placement.heading_deg,
      body: null, frames: 0, disposed: false, root: new THREE.Object3D(), path: null, state: 'walking', yields: true, paceK: 1, strideK: 1, steer: 0, inRange: true,
      place() {}, setState(s) { this.state = s; },
      walkPath(pts, { speed }) { this.path = { pts, speed, leg: 0, arrived: false }; this.e = pts[0].e; this.n = pts[0].n; return true; },
      update(dt) {
        if (++this.frames >= 3) this.body = {};
        const p = this.path;
        if (!p || p.arrived) return;
        // As humans.js: the path's pace times spacing's slowing.
        let left = p.speed * (this.paceK ?? 1) * dt;
        while (left > 0 && p.leg < p.pts.length - 1) {
          const b = p.pts[p.leg + 1], d = Math.hypot(b.e - this.e, b.n - this.n);
          if (d > 1e-6) this.heading = (Math.atan2(b.e - this.e, b.n - this.n) * 180) / Math.PI;
          if (d <= left) { this.e = b.e; this.n = b.n; left -= d; p.leg++; } else { this.e += (b.e - this.e) * left / d; this.n += (b.n - this.n) * left / d; left = 0; }
        }
        if (p.leg >= p.pts.length - 1) { p.arrived = true; this.state = 'standing'; }
      },
      dispose() { this.disposed = true; this.root.removeFromParent(); } };
    made.push(a);
    return a;
  };
  const humans = { actors: [], shown: true, assets: { acquire() { return new Promise(() => {}); }, release() {} }, createActor };
  const days = { outdoors: () => [], get when() { return { date: DATE, hour: WALK_H }; }, get handedBack() { return 0; } };
  const layer = crowdMod.createCrowd({ humans, days, tier: 'full', scene: '1871', heightAt: () => 0 });
  layer.addSource({ outdoors: (v, within, limit) => strip(source.outdoors(v, Math.min(within, 70), limit)) });
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 2000);
  camera.position.set(STATE.e, 1.6, -STATE.n);
  camera.lookAt(STATE.e, 1.6, -STATE.n + 30);
  camera.updateMatrixWorld();
  const visitor = { e: STATE.e, n: STATE.n };
  const spacing = createHumanSpacing({ humans, visitor: () => visitor, crowd: () => layer.spacingActors() });
  // Each member's way, as the source lays it (their path, the ground to each point, the walk's ends).
  const rowOf = new Map();
  for (const o of source.outdoors(STATE, 90, Infinity)) if (o.party) {
    const cum = [0];
    for (let i = 1; i < o.path.length; i++) cum.push(cum[i - 1] + Math.hypot(o.path[i][0] - o.path[i - 1][0], o.path[i][1] - o.path[i - 1][1]));
    rowOf.set(o.person, { party: o.party, path: o.path, cum, len: cum.at(-1), from: cum[2], to: cum[cum.length - 3] });
  }
  const FPS = 20, dt = 1 / FPS, T = 137, EVERY = 2;
  const track = new Map();     // key -> { s, laps, share, hist, v }
  let outS = 0, seenS = 0, overlap = 0, mismatch = 0, mismatchN = 0, groupS = 0, splitS = 0;
  const spreads = [];
  for (let f = 0; f < T * FPS; f++) {
    layer.update(dt, camera, visitor);
    spacing.update(dt);
    if (f % EVERY || f < FPS * 5) continue;              // (the first read and fades)
    const step = dt * EVERY;
    const groups = new Map();
    // Those the crowd draws, where it draws them, and every whole figure where the figure stands
    // (the layer lists one only until its next look round, after which nothing here measured it).
    const people = layer.sample(100000).filter((p) => p.walker !== 'shown');
    for (const a of made) if (!a.disposed && a.body) {
      const e = a.e + (a.spaceE ?? 0), n = a.n + (a.spaceN ?? 0);
      people.push({ key: a.id.replace(/^walker:/, ''), e, n, d: Math.hypot(e - visitor.e, n - visitor.n), walker: 'shown' });
    }
    for (const p of people) {
      const r = rowOf.get(p.key);
      if (!r || p.gone || p.d > 40) continue;
      const drawn = p.walker === 'shown' || (p.wm + p.wf > 0.99 && (p.fade ?? 0) >= 1);
      if (!drawn) { track.delete(p.key); continue; }
      // How far along their own way they are (laps counted), and their pace along it.
      const was = track.get(p.key);
      const s = routeProgress(r.path, r.cum, p.e, p.n, was ? was.s : null);
      const laps = (was?.laps ?? 0) + (was && s < was.s - r.len / 2 ? 1 : 0);
      const share = laps + s / r.len;
      // (Their pace over the last second: the positions are read to 0.1 m.)
      const hist = [...(was?.hist ?? []), share].slice(-Math.round(1 / step) - 1);
      const v = hist.length > Math.round(1 / step) ? ((share - hist[0]) * r.len) / (step * (hist.length - 1)) : null;
      const t = { s, laps, share, hist, v };
      track.set(p.key, t);
      (groups.get(r.party.id) ?? groups.set(r.party.id, []).get(r.party.id)).push({ p, r, t });
    }
    for (const ms of groups.values()) {
      if (ms.length < 2) continue;
      groupS += step;
      // The party's formation now, as crowd.js keeps it: single file near the doors, ranks between.
      const ref = ms.reduce((x, m) => x + m.r.len, 0) / ms.length;
      const w = Math.min(...ms.map((m) => formationWeight(m.t.s - m.r.from, m.r.to - m.t.s)));
      const at = ms.map((m) => m.t.share * ref + partyGap(m.r.party, w));
      const sorted = [...at].sort((x, y) => x - y), mid = sorted[sorted.length >> 1];
      spreads.push(sorted.at(-1) - sorted[0]);
      for (const a of at) { seenS += step; if (Math.abs(a - mid) > 0.5) outS += step; }
      // Split: two of them further apart than any formation or file of four puts them (SPLIT_M).
      let wide = 0;
      for (let i = 0; i < ms.length; i++) for (let j = i + 1; j < ms.length; j++) {
        const d = Math.hypot(ms[i].p.e - ms[j].p.e, ms[i].p.n - ms[j].p.n);
        if (d < 0.55 - 0.1) overlap += step;   // (sample rounds to 0.1 m)
        wide = Math.max(wide, d);
        if (ms[i].t.v != null && ms[j].t.v != null) { mismatch += Math.abs(ms[i].t.v - ms[j].t.v); mismatchN++; }
      }
      if (wide > SPLIT_M) splitS += step;
    }
  }
  layer.dispose();
  spreads.sort((a, b) => a - b);
  const q = (x) => spreads.length ? spreads[Math.min(spreads.length - 1, Math.floor(spreads.length * x))] : 0;
  return { groupS, split: groupS ? splitS / groupS : 0, outShare: seenS ? outS / seenS : 0, outS, seenS, overlap, mismatch: mismatchN ? mismatch / mismatchN : 0, med: q(0.5), p95: q(0.95), figures: made.length };
}
{
  const was = walk(false), now = walk(true);
  const f = (r) => `${r.groupS.toFixed(0)} party-seconds in sight, split (two more than ${SPLIT_M} m apart) ${(100 * r.split).toFixed(1)}% of them, more than 0.5 m out of place ${(100 * r.outShare).toFixed(1)}% of member-seconds, spread along the way median ${r.med.toFixed(2)} m / 95th ${r.p95.toFixed(2)} m, pace mismatch ${r.mismatch.toFixed(3)} m/s, ${r.overlap.toFixed(1)} s one inside another (${r.figures} whole figures made)`;
  console.log(`C. Sunday 14:30, 137 s on State Street at 20 frames a second. Before: ${f(was)}`);
  console.log(`   After: ${f(now)}`);
  ok(now.groupS > 100 && was.groupS > 100, 'parties pass in sight in both');
  ok(now.outShare < was.outShare / 2, `after: members keep their places (${(100 * now.outShare).toFixed(1)}% out, was ${(100 * was.outShare).toFixed(1)}%)`);
  ok(now.p95 < was.p95, `after: the party's spread along the way tighter (95th ${now.p95.toFixed(2)} m, was ${was.p95.toFixed(2)} m)`);
  ok(now.split <= was.split && now.split < 0.01, `after: no party split up (${(100 * now.split).toFixed(1)}% of party-seconds, was ${(100 * was.split).toFixed(1)}%)`);
  // (Paces are read from positions to 0.1 m over a second: a few hundredths of noise.)
  ok(now.mismatch <= was.mismatch + 0.02 && now.mismatch < 0.25, `after: one pace (mismatch ${now.mismatch.toFixed(3)} m/s, was ${was.mismatch.toFixed(3)})`);
  ok(now.overlap === 0, `after: never one inside another (${now.overlap.toFixed(1)} s)`);
}

console.log(`test_crowd_parties: ${checks} checks passed (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
