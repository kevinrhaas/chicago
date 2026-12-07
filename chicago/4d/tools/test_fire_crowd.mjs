// SPDX-License-Identifier: GPL-3.0-or-later
// T-3816: the fire night's crowd in the streets (renderers/web/js/fire-crowd.js), for the crowd
// layer (crowd.js). Checks, on the real module, the real 1871 streets and the real fire map:
//  - the bands: nobody in the burnt district behind the front, nobody where the fire never comes,
//    the thickest crowd in the hour before it; Weidmann's pace falls to nothing at 5.4 people/m²;
//  - a street's rows join into one chain, and a stretch of it is moved to the walker's right;
//  - on a made street with the fire coming from the west: those fleeing go east (the way it comes
//    later), sightseers west and stop short of the heat, each on the walk on their right (lanes in
//    counterflow), runners and trunks on the roadway's edge, the roadway's middle left to the
//    teams; children never run and never carry; the lighter details fewer, never none;
//    deterministic;
//  - at every Great Fire stop, at its hour, the streets in reach carry the night's crowd (or, at
//    the stops behind the fire, none in its burnt district), every fleeing walk goes the way the
//    fire reaches later, and nobody walks in the roadway's middle (where the stop's teams run).
import assert from 'node:assert/strict';
import fs from 'node:fs';

const fc = await import(new URL('../renderers/web/js/fire-crowd.js', import.meta.url).href);
const { createFireMap, minutesOf } = await import(new URL('../renderers/web/js/fire-map.js', import.meta.url).href);
const { BANDS, bandAt, paceShare, streetChains, stretch, createFireCrowd, TIER_SHARE, PACES, SIGHT_STOP_MIN } = fc;
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

// ── bands and pace ─────────────────────────────────────────────────────────────────────────
ok(bandAt(null) === null, 'where the fire never comes: nobody');
ok(bandAt(-30) === null && bandAt(-200) === null, 'the burnt district behind the front: nobody');
ok(bandAt(-10) === BANDS[0] && bandAt(10) === BANDS[1] && bandAt(60) === BANDS[2] && bandAt(900) === BANDS.at(-1), 'each minute its band');
ok(Math.max(...BANDS.map((b) => b.density)) === BANDS[1].density, 'the thickest crowd is in the half hour before the fire');
ok(BANDS.every((b, i) => i === 0 || b.to > BANDS[i - 1].to), 'bands in order');
ok(paceShare(0.05) > 0.99 && paceShare(5.4) === 0 && paceShare(2) < paceShare(1), 'pace falls with density to a standstill at 5.4/m² (Weidmann)');

// ── chains and stretches ───────────────────────────────────────────────────────────────────
const rows = [
  { street_id: 'x', name: 'X Street', a: [0, 0], b: [100, 0], width_m: 13, walk_m: 3.5 },
  { street_id: 'x', name: 'X Street', a: [100, 0], b: [400, 0], width_m: 13, walk_m: 3.5 },
  { street_id: 'y', name: 'Y Street', a: [200, -200], b: [200, 200], width_m: 13, walk_m: 3.5 },
];
const chains = streetChains(rows);
ok(chains.length === 2 && chains[0].pts.length === 3 && Math.abs(chains[0].len - 400) < 1e-6, 'a street\'s rows join into one chain');
const east = stretch(chains[0], 50, 250, 8), west = stretch(chains[0], 250, 50, 8);
ok(east[0][1] < 0 && east.every((p) => Math.abs(p[1] + 8) < 1e-9), 'walking east, the right hand is south');
ok(west.every((p) => Math.abs(p[1] - 8) < 1e-9) && west[0][0] > west.at(-1)[0], 'walking west, the right hand is north');

// ── a made street, the fire coming from the west at 1 m a minute ───────────────────────────
const people = [
  ...Array.from({ length: 40 }, (_, i) => ({ person: `a${i}`, asset_id: i % 2 ? 'glessner_john_j_1904' : 'reynolds_mary_1904_maid' })),
  ...Array.from({ length: 10 }, (_, i) => ({ person: `c${i}`, asset_id: 'child_boy_1904' })),
];
let now = 0;
const made = (tier) => createFireCrowd({ streets: rows.slice(0, 2), catchAt: (e) => e, minute: () => now, people, tier: () => tier });
now = 100;     // the front at e = 100
const full = made('full').outdoors({ e: 200, n: 0 }, 600, 5000);
ok(full.length > 50, `the street has its crowd (${full.length})`);
ok(full.every((o) => o.lane.every(([e]) => e >= 100 - 20 - 1e-6 || o.kind === 'run')), 'nobody walks in the burnt district');
const along = (o) => o.lane.at(-1)[0] - o.lane[0][0];
const fleeing = full.filter((o) => o.kind !== 'sightseer'), seeing = full.filter((o) => o.kind === 'sightseer');
ok(fleeing.length > seeing.length && seeing.length > 0, `more flee than come to look (${fleeing.length} / ${seeing.length})`);
ok(fleeing.every((o) => along(o) > 0), 'everyone fleeing goes east, the way the fire comes later');
ok(seeing.every((o) => along(o) < 0), 'sightseers go west, toward it');
ok(seeing.every((o) => o.lane.at(-1)[0] - now >= SIGHT_STOP_MIN - 12.5), 'sightseers stop short of the heat');
ok(fleeing.every((o) => o.lane[0][1] < 0) && seeing.every((o) => o.lane[0][1] > 0), 'lanes in counterflow: each stream on the walk on its right');
const half = 13 / 2;
ok(full.every((o) => Math.abs(o.lane[0][1]) >= half - 1.6 - 1e-9 && Math.abs(o.lane[0][1]) <= half + 3.5), 'everyone on a walk or the roadway\'s edge, inside the street');
ok(full.filter((o) => Math.abs(o.lane[0][1]) < half).every((o) => o.kind === 'run' || o.load === 'trunk'), 'only runners and trunks take the roadway\'s edge');
ok(full.every((o) => o.far === true && o.lane.length >= 2 && o.pace > 0), 'all drawn far only, each with a path and a pace');
// T-3553: each stretch begins and ends in the building line, ENDS_M inside it, out to its face and
// across to the lane (and back in at its end); the crowd layer dissolves them only over those ends.
const face = half + 3.5;
ok(full.every((o) => o.path.length === o.lane.length + 4 && o.ends_m === fc.ENDS_M && o.minute === now
  && Math.abs(Math.abs(o.path[0][1]) - (face + fc.ENDS_M)) < 1e-6 && Math.abs(Math.abs(o.path[1][1]) - face) < 1e-6
  && Math.abs(Math.abs(o.path.at(-1)[1]) - (face + fc.ENDS_M)) < 1e-6 && Math.abs(Math.abs(o.path.at(-2)[1]) - face) < 1e-6
  && Math.sign(o.path[0][1]) === Math.sign(o.lane[0][1] || o.path[0][1])), 'everyone comes out of the building line on their right and goes in at it');
const kids = full.filter((o) => /^child_/.test(o.asset_id));
ok(kids.length > 0 && kids.every((o) => o.kind !== 'run' && !o.load && o.pace <= 1.4), 'children never run and never carry');
const runs = full.filter((o) => o.kind === 'run');
ok(runs.length > 0 && runs.every((o) => o.pace >= PACES.run[0] * 0.9), `runners near the front run (${runs.length})`);
ok(runs.every((o) => o.lane[0][0] < 100 + 360), 'nobody runs six hours ahead of the fire');
const share = (lo, hi) => { const f = fleeing.filter((o) => o.lane[0][0] >= lo && o.lane[0][0] < hi); return f.filter((o) => o.kind === 'run').length / Math.max(1, f.length); };
ok(share(100, 130) > share(130, 220), `more run the nearer the fire (${share(100, 130).toFixed(2)} by it, ${share(130, 220).toFixed(2)} further)`);
ok(['bundle', 'bed', 'trunk'].every((k) => full.some((o) => o.load === k)), 'bundles, feather beds and trunks are carried');
const light = made('light').outdoors({ e: 200, n: 0 }, 600, 5000);
ok(light.length > 0 && light.length < full.length, `the light detail draws fewer, never none (${light.length} of ${full.length})`);
ok(light.every((o) => full.some((f) => f.person === o.person)), 'the light detail\'s people are some of the full detail\'s');
ok(JSON.stringify(made('full').outdoors({ e: 200, n: 0 }, 600, 5000)) === JSON.stringify(full), 'the same people on every load');
ok(made('full').outdoors({ e: 200, n: 0 }, 600, 30).length === 30, 'the nearest `limit` only');
now = null;
ok(made('full').outdoors({ e: 200, n: 0 }).length === 0, 'the city before the fire: nobody');
void TIER_SHARE;

// ── the Great Fire's own stops, on the real streets and the real fire map ──────────────────
const ctx = JSON.parse(fs.readFileSync(new URL('../data/context/1871.json', import.meta.url), 'utf8'));
const fire = createFireMap(JSON.parse(fs.readFileSync(new URL('../data/fire/1871.json', import.meta.url), 'utf8')));
const inside = JSON.parse(fs.readFileSync(new URL('../data/humans/inside_1871.json', import.meta.url), 'utf8'));
const scene = JSON.parse(fs.readFileSync(new URL('../data/scenes/1871.json', import.meta.url), 'utf8'));
const jaunt = JSON.parse(fs.readFileSync(new URL('../data/jaunts/the-great-fire.json', import.meta.url), 'utf8'));
const anchors = new Map(scene.anchors.map((a) => [a.id, a]));
const streets = ctx.streets.filter((r) => !Array.isArray(r) && r.width_m > 0);
let minute = null;
const crowd = createFireCrowd({ streets, catchAt: (e, n) => fire.catchAt(e, n), minute: () => minute, people: inside.people });
const report = [];
const about = ([e, n]) => {
  const ms = [];
  // Saturday's burnt ground (its hours before the night's) is as safe as where it never comes.
  for (const [de, dn] of [[0, 0], [15, 0], [-15, 0], [0, 15], [0, -15]]) { const m = fire.catchAt(e + de, n + dn); if (m !== null && m >= 0) ms.push(m); }
  return ms.length ? ms.reduce((x, y) => x + y, 0) / ms.length : Infinity;
};
for (const stop of jaunt.stops) {
  const a = anchors.get(stop.destination?.id);
  if (!a || !stop.hour || !stop.date) continue;
  minute = minutesOf(`${stop.date}T${stop.hour}`);
  const v = { e: a.local_e, n: a.local_n };
  const t0 = performance.now();
  const out = crowd.outdoors(v, 600, 1560);
  const ms = performance.now() - t0;
  const here = fire.catchAt(v.e, v.n);
  report.push(`${stop.id} ${stop.hour}: ${out.length} people (${out.filter((o) => o.kind === 'run').length} running, ${out.filter((o) => o.load).length} laden, ${out.filter((o) => o.kind === 'sightseer').length} sightseers), ${ms.toFixed(1)} ms`);
  // The night's crowd at every stop the fire has not yet passed by hours.
  // T-3917: Harrison Street is where the fire was stopped: south of it the fire never came, so those streets are
  // not fled (BANDS: none where it never burns), and the crowd is the north side's, thinner, beside the stop's own.
  const LAST_LINE = new Set(['harrison-street']);
  if (here !== null && here - minute > -60) ok(out.length > (LAST_LINE.has(stop.id) ? 15 : 100), `${stop.id}: the streets in view carry the night's crowd (${out.length})`);
  // The fire map's hours are read about a place as the crowd reads them (15 m each way) (its cells step by tens of minutes between
  // neighbours); a share of a few in a hundred may cross such a step the wrong way.
  // (The map steps by up to two hours across a river bank within a street's width, so these
  // are shares, read off the street as the crowd reads it, not a rule for every last walker.)
  let wrong = 0, fled = 0, burntStart = 0;
  for (const o of out) {
    const m0 = fire.catchAt(o.lane[0][0], o.lane[0][1]);
    const a0 = about(o.lane[0]);
    if (!(a0 >= 0 && a0 - minute >= BANDS[0].to - 8)) burntStart++;
    if (o.kind !== 'sightseer') {
      const s0 = about(o.lane[0]), s1 = about(o.lane.at(-1));
      if (Number.isFinite(s0)) { fled++; if (s1 < s0 - 15) wrong++; }
    }
  }
  ok(burntStart <= Math.max(2, out.length * 0.03), `${stop.id}: nobody starts in the burnt district (${burntStart} of ${out.length} by a bank's step)`);
  ok(wrong <= Math.max(2, fled * 0.05), `${stop.id}: those fleeing go the way the fire comes later (${fled - wrong} of ${fled})`);
}
// Nobody in the roadway's middle of Washington Street, where the Court House stop's teams run.
minute = minutesOf('1871-10-09T01:30');
const ch = crowd.outdoors({ e: 580, n: -408 }, 600, 1560);
const washRows = streets.filter((r) => r.street_id === 'washington_street_0210');
const washLine = streetChains(washRows)[0].pts;
const offWash = ([e, n]) => fc.toPath(washLine, e, n);
const wash = ch.filter((o) => o.lane.every(([e, n]) => e > 340 && e < 700 && offWash([e, n]) < 12));
ok(wash.length > 0 && wash.every((o) => o.lane.every((p) => offWash(p) >= 4.85)), `Washington Street's middle is left to the teams (${wash.length} on its walks and edges)`);
console.log(report.join('\n'));
console.log(`fire crowd: ${checks} checks pass`);
