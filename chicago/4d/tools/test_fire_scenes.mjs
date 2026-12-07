// SPDX-License-Identifier: GPL-3.0-or-later
// T-3816, third part: the fire night's scenes about the visitor in free roam, on a loop
// (renderers/web/js/fire-scenes.js), played by a jaunt stage (jaunt-stage.js). Checks, on the
// real 1871 streets and fire map, at every Great Fire moment and either side of it:
//  - what the street is (ahead of the fire, fleeing it, watching it, none before the barn or in
//    the burnt district), and that the cast fits it;
//  - every group walks the walk on its right, away from the fire (the sightseers toward it),
//    past the visitor, shown and hidden well away from them;
//  - each loop ends before it begins again, the stage's own reading of the beats agreeing;
//  - the goods are the stage's, the dresses ones the Great Fire jaunt already wears, every
//    group from an account, a phone keeps the scene with fewer;
//  - a plan holds on the block, and is made again off it, as the loop runs out, or as the
//    fire comes;
//  - the last part, the street's traffic: town teams (express wagons, a dray, a load alight, an
//    empty wagon going back, the one runaway) and a rider, in the roadway's lane on their right,
//    on a loop, none running into the one ahead in its lane, the kinds by the street's minutes,
//    and a phone keeping fewer;
//  - the jaunt's own scene at each stop's place in its hour, the street's own giving way to it.
import assert from 'node:assert/strict';
import fs from 'node:fs';

const fsc = await import(new URL('../renderers/web/js/fire-scenes.js', import.meta.url).href);
const fc = await import(new URL('../renderers/web/js/fire-clock.js', import.meta.url).href);
const { castAt, castFor, teamsFor } = await import(new URL('../renderers/web/js/jaunt-stage.js', import.meta.url).href);
const { createFireMap, minutesOf } = await import(new URL('../renderers/web/js/fire-map.js', import.meta.url).href);
const { alongChain } = await import(new URL('../renderers/web/js/fire-crowd.js', import.meta.url).href);
const { toPath: toLine } = await import(new URL('../renderers/web/js/fire-crowd.js', import.meta.url).href);
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const read = (p) => JSON.parse(fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));

const jaunt = read('data/jaunts/the-great-fire.json'), scene = read('data/scenes/1871.json'), fire = read('data/fire/1871.json'), ctx = read('data/context/1871.json');
const map = createFireMap(fire), catchAt = (e, n) => map.catchAt(e, n);
const rows = ctx.streets.filter((r) => !Array.isArray(r) && Array.isArray(r.a) && Array.isArray(r.b) && r.width_m > 0);
const finder = fsc.createStreetFinder(rows);
const anchors = new Map(scene.anchors.map((a) => [a.id, a]));
const loops = read('data/transport/driven/loops.json');
const teamRows = new Map(loops.rows.filter((r) => String(r.scene) === '1871').map((r) => [r.id, r]));
const saddle = read('data/transport/riding/saddle_horses.json');
const worn = new Set(jaunt.stops.flatMap((s) => (s.stage?.cast ?? []).map((c) => c.dress)).filter(Boolean));
const goodsSrc = fs.readFileSync(new URL('../renderers/web/js/stage-props.js', import.meta.url), 'utf8');
const goodsBlock = goodsSrc.slice(goodsSrc.indexOf('export const GOODS'), goodsSrc.indexOf('});', goodsSrc.indexOf('export const GOODS')));
const goodsKinds = new Set([...goodsBlock.matchAll(/^\s{2}([a-z_]+): \{ mode:/gm)].map((m) => m[1]));
const stillBlock = goodsSrc.slice(goodsSrc.indexOf('const STILL'), goodsSrc.indexOf('export const STILL_GOODS'));
const stillKinds = new Set([...stillBlock.matchAll(/^\s{2}([a-z_]+): \(g\)/gm)].map((m) => m[1]));
ok(goodsKinds.has('trunk') && goodsKinds.has('featherbed') && stillKinds.has('trunk'), 'the stage\'s goods are read');

// ── the groups, from the accounts ─────────────────────────────────────────────────────────────
for (const [id, g] of Object.entries(fsc.GROUPS)) {
  ok(typeof g.after === 'string' && /p\. \d/.test(g.after), `${id}: from an account (${g.after})`);
  ok(g.members.length >= 2 && g.pace > 0.8 && g.pace < 4, `${id}: a group, at a walk or a run`);
  for (const m of g.members) if (m.carry) ok(goodsKinds.has(m.carry), `${id}: carries the stage's ${m.carry}`);
}
for (const list of Object.values(fsc.WALKING)) for (const g of list) ok(fsc.GROUPS[g], `walking group ${g} exists`);

// ── what each street is ──────────────────────────────────────────────────────────────────────
const barn = anchors.get('fire_oleary_barn');
ok(fsc.planScenes({ visitor: { e: barn.local_e, n: barn.local_n }, minute: minutesOf('1871-10-08T20:57'), catchAt, finder }).kind === 'none', 'before the barn catches: nobody staged');
ok(fsc.streetKind(200, minutesOf('1871-10-09T01:00')) === 'watching' && fsc.streetKind(null, minutesOf('1871-10-09T01:00')) === 'watching', 'hours ahead, or never: watching');
ok(fsc.streetKind(40, minutesOf('1871-10-09T01:00')) === 'ahead' && fsc.streetKind(-10, minutesOf('1871-10-09T01:00')) === 'fleeing', 'ahead of it, and running from it');
ok(fsc.streetKind(-200, minutesOf('1871-10-09T01:00')) === 'none', 'the burnt district: nobody');

const kinds = new Set(), movers = new Set();
let plans = 0;
// ── the street's traffic ─────────────────────────────────────────────────────────────────────
ok(Object.values(fsc.MOVERS).every((m) => /p\. \d/.test(m.after) && m.pace > 1 && (m.rider || teamRows.has(m.team))), 'every mover from an account, each team a 1871 row');
ok(new Set(Object.values(fsc.MOVERS).filter((m) => m.team).map((m) => m.team)).size === Object.values(fsc.MOVERS).filter((m) => m.team).length, 'each mover its own team');
ok(Object.values(fsc.MOVERS).every((m) => !m.load || stillKinds.has(m.load)), 'the loads are the stage\'s');
ok(saddle.stage_scenes.includes('1871') && saddle.tack['1871'] && saddle.rider.also['1871'].includes(fsc.RIDER_DRESS), 'the rider: an 1871 saddle, on a figure the riding gate seats');
const moving = (x) => x.beats.filter((b) => b.show && Array.isArray(b.walk));
// ── T-3830: the fire companies ───────────────────────────────────────────────────────────────
const CREW = /^fire_roam_(engine|hose|draft)_/;
const SEATS = new Set(Object.values(fsc.MOVERS).flatMap((m) => (m.crew ?? []).filter((c) => c.seat).map((c) => c.seat.join(','))));
let engineStreets = 0;
function firemen(p, tag, c, crew) {
  const teams = new Map((p.stage.teams ?? []).map((t) => [t.team, t]));
  for (const t of teams.values()) if (t.body) ok(fsc.MOVERS[t.mover]?.body === t.body || t.mover === 'draft', `${tag}: ${t.team} dressed as its mover's ${t.body}`);
  if ([...teams.values()].some((t) => t.mover === 'engine')) engineStreets++;
  for (const x of crew) {
    ok(x.wear === fsc.FIREMAN_WEAR && x.dress === fsc.FIREMAN_DRESS && /fireman|pipeman|engineer/i.test(x.name), `${tag}: ${x.extra} in a fireman's dress`);
    if (x.ride) {
      const t = teams.get(x.ride.team);
      ok(t && SEATS.has(x.ride.seat.join(',')) || x.extra.startsWith('fire_roam_draft_'), `${tag}: ${x.extra} rides its own ${x.ride.team} at a seat on it`);
      // Shown and hidden with its team: at every second of the loop, both or neither.
      if (t) for (let s = 0; s <= fsc.LOOP_S; s += 1) ok(castAt(x, s).hidden === castAt(t, s).hidden, `${tag}: ${x.extra} with its team at ${s} s`);
    } else if (x.beats.some((b) => Array.isArray(b.walk))) {
      // The runner beside the hose carriage: on the roadway, level with it, never inside its ground.
      const t = teams.get(fsc.MOVERS.hose.team);
      ok(!!t, `${tag}: ${x.extra} runs beside the hose carriage`);
      for (let s = 0; s <= fsc.LOOP_S; s += 0.5) {
        const a = castAt(x, s), b = castAt(t, s);
        if (a.hidden || b.hidden) { ok(a.hidden === b.hidden, `${tag}: ${x.extra} shown with the carriage at ${s} s`); continue; }
        const d = Math.hypot(a.e - b.e, a.n - b.n);
        ok(d >= 1.5 && d <= 4.0, `${tag}: ${x.extra} beside it at ${s} s (${d.toFixed(1)} m)`);
        ok(toLine(c.pts, a.e, a.n) <= c.width / 2 - 0.2, `${tag}: ${x.extra} in the roadway at ${s} s`);
      }
    }
  }
}
function traffic(p, tag, c, v, minute) {
  const teams = (p.stage.teams ?? []).filter((x) => x.mover !== 'draft'), riders = p.stage.cast.filter((x) => x.mount);
  const all = [...teams.map((x) => ({ x, k: x.mover })), ...riders.map((x) => ({ x, k: x.extra.replace('fire_roam_', '') }))];
  for (const { k } of all) movers.add(k);
  const near = finder.nearest(v.e, v.n);
  const [se, sn] = alongChain(near.c, near.s), here = catchAt(se, sn), dm = here === null ? null : here - minute;
  if (!all.length) { ok(near.c.len < 2 * fsc.TEAM_END_CLEAR_M + 10 || Math.min(near.s, near.c.len - near.s) < fsc.TEAM_END_CLEAR_M + 2, `${tag}: traffic, but for a short street`); return; }
  const want = p.kind === 'ahead' && dm !== null && dm <= fsc.HURRY_MIN ? fsc.TRAFFIC.hurry : fsc.TRAFFIC[p.kind];
  ok(all.every(({ k }) => want.includes(k)), `${tag}: the traffic fits the street (${all.map((a) => a.k)})`);
  ok(new Set(teams.map((x) => x.team)).size === teams.length, `${tag}: each team once`);
  ok(!all.some(({ k }) => k === 'runaway') || p.kind === 'fleeing', `${tag}: the runaway only where the fire has come`);
  ok(!all.some(({ k }) => k === 'burning') || p.kind === 'fleeing' || dm <= fsc.HURRY_MIN, `${tag}: a load alight only by the fire`);
  for (const { x, k } of all) {
    const passes = moving(x), hides = x.beats.filter((b) => b.hide && b.t > 0);
    ok(passes.length >= 1 && hides.length === passes.length && x.beats.at(-1).t <= fsc.LOOP_S, `${tag}: ${k} on a loop (${passes.length} passes)`);
    ok(k !== 'runaway' || (passes.length === 1 && x.loose === passes[0].t), `${tag}: the runaway once, loose from its start`);
    const path = [x.at, ...passes[0].walk];
    const offs = path.map(([e, n]) => toLine(c.pts, e, n));
    ok(offs.every((d) => d >= 1.0 && d + 1.0 <= Math.max(c.width / 2, 2.3) + 0.05), `${tag}: ${k} in the roadway's lane (${offs.map((d) => d.toFixed(1)).slice(0, 3)} of ${c.width})`);
    const ds = path.map(([e, n]) => Math.hypot(e - v.e, n - v.n));
    ok(Math.min(ds[0], ds.at(-1)) >= fsc.TEAM_END_CLEAR_M - 4, `${tag}: ${k} shown and hidden well away (${Math.round(ds[0])}, ${Math.round(ds.at(-1))} m)`);
    const cAt = (pt) => { const m = catchAt(pt[0], pt[1]); return m === null ? Infinity : m; };
    const c0 = cAt(path[0]), c1 = cAt(path.at(-1)), toward = !!fsc.MOVERS[k].toward;
    if (c0 !== c1) ok(toward ? c1 <= c0 + 3 : c1 >= c0 - 3, `${tag}: ${k} goes ${toward ? 'toward' : 'away from'} the fire`);
    let len = 0;
    for (let i = 1; i < path.length; i++) len += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
    for (let i = 0; i < passes.length; i++) ok(hides[i].t > passes[i].t + len / passes[i].pace && (i + 1 >= passes.length || passes[i + 1].t > hides[i].t), `${tag}: ${k} pass ${i + 1} driven before hidden`);
  }
  // Nobody runs into the one ahead: in each lane, every two shown a team's length and more apart.
  let closest = Infinity, across = Infinity;
  for (let t = 0; t <= fsc.LOOP_S; t += 0.5) {
    const at = all.map(({ x, k }) => ({ k, toward: !!fsc.MOVERS[k].toward, s: castAt(x, t) })).filter((a) => !a.s.hidden);
    for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) {
      const d = Math.hypot(at[i].s.e - at[j].s.e, at[i].s.n - at[j].s.n);
      if (at[i].toward === at[j].toward) closest = Math.min(closest, d); else across = Math.min(across, d);
    }
  }
  ok(closest >= fsc.TEAM_GAP_M - 1.5, `${tag}: none runs into the one ahead in its lane (closest ${closest.toFixed(1)} m)`);
  ok(across >= 2.4, `${tag}: the lanes apart (${across.toFixed(1)} m)`);
  // People keep to the walks, the traffic to the roadway.
  const lt = teamsFor({ stage: p.stage }, 'light').length + castFor({ stage: { cast: riders } }, 'light').length;
  ok(lt >= 1 && lt <= 4 && lt <= all.length, `${tag}: a phone keeps traffic, fewer (${lt} of ${all.length})`);
}
for (const mo of fc.MOMENTS) {
  const a = anchors.get(mo.anchor);
  for (const dmin of [-25, -5, 15]) {
    const minute = minutesOf(mo.at) + dmin, v = { e: a.local_e, n: a.local_n };
    const p = fsc.planScenes({ visitor: v, minute, catchAt, finder, seq: 1 });
    if (!p.stage) continue;
    plans++; kinds.add(p.kind);
    const tag = `${mo.id} ${dmin >= 0 ? '+' : ''}${dmin}: ${p.kind} on ${p.street}`;
    ok(p.id && p.stage.liberty === 'L-1871-fire-night-3814', `${tag}: reconstructed, under its liberty`);
    const near = finder.nearest(v.e, v.n), c = near.c;
    // T-3830: the fire companies' men ride and run with their engines (checked with the traffic).
    const crew = p.stage.cast.filter((x) => CREW.test(x.extra));
    const walkers = p.stage.cast.filter((x) => !x.mount && !CREW.test(x.extra) && x.beats.some((b) => Array.isArray(b.walk)));
    ok(walkers.length >= 4, `${tag}: people pass (${walkers.length} walking)`);
    for (const x of p.stage.cast) {
      ok(worn.has(x.dress), `${tag}: ${x.extra} wears a dress the jaunt wears (${x.dress})`);
      ok(/\(unnamed\)$/.test(x.name) && /^A /.test(x.name), `${tag}: ${x.extra} is unnamed`);
      ok(typeof x.after === 'string', `${tag}: ${x.extra} from an account`);
    }
    // The groups that walk: on the walk, away from the fire (sightseers toward), past the visitor.
    const groups = new Map();
    for (const x of walkers) { const g = x.extra.replace(/_\d+$/, ''); groups.set(g, [...(groups.get(g) ?? []), x]); }
    for (const [g, xs] of groups) {
      const first = xs[0], walk = first.beats.find((b) => Array.isArray(b.walk));
      const path = [first.at, ...walk.walk];
      const offs = path.map(([e, n]) => toLine(c.pts, e, n));
      const line = offs.slice(2, -2), ends = [offs[0], offs.at(-1)];
      ok(line.every((d) => d >= c.width / 2 - 0.2 && d <= c.width / 2 + Math.max(2.4, c.walk) + 1.2), `${tag}: ${g} keeps to the walk (${line.map((d) => d.toFixed(1)).slice(0, 3)})`);
      // T-3553: shown and hidden inside the building line, out of a front and in at another.
      ok(ends.every((d) => d >= c.width / 2 + Math.max(0.5, c.walk || 2.4) + fsc.INSIDE_M - 0.3), `${tag}: ${g} comes out of and goes in at a front (${ends.map((d) => d.toFixed(1))})`);
      const cAt = (pt) => { const m = catchAt(pt[0], pt[1]); return m === null ? Infinity : m; };
      const toward = !!fsc.GROUPS[g.replace('fire_roam_', '')]?.toward;
      const c0 = cAt(path[0]), c1 = cAt(path.at(-1));
      // (A street the fire crosses at the visitor is near level either way: within a few minutes.)
      if (c0 !== c1) ok(toward ? c1 <= c0 + 3 : c1 >= c0 - 3, `${tag}: ${g} goes ${toward ? 'toward' : 'away from'} the fire (${c0.toFixed(0)} to ${c1.toFixed(0)})`);
      const ds = path.map(([e, n]) => Math.hypot(e - v.e, n - v.n));
      ok(Math.min(ds[0], ds.at(-1)) >= 24, `${tag}: ${g} shown and hidden well away (${Math.round(ds[0])}, ${Math.round(ds.at(-1))} m)`);
      // Their way passes the visitor.
      let closest = Infinity;
      for (let i = 1; i < path.length; i++) {
        const [ax, ay] = path[i - 1], [bx, by] = path[i], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((v.e - ax) * dx + (v.n - ay) * dy) / L));
        closest = Math.min(closest, Math.hypot(ax + t * dx - v.e, ay + t * dy - v.n));
      }
      ok(closest <= c.width / 2 + c.walk + fsc.STREET_NEAR_M, `${tag}: ${g} passes the visitor (${closest.toFixed(1)} m)`);
    }
    // The loops: shown, walked, hidden, and again, inside the loop; the stage reads them so.
    for (const x of walkers) {
      const shows = x.beats.filter((b) => b.show), hides = x.beats.filter((b) => b.hide && b.t > 0);
      ok(shows.length >= 2 && hides.length === shows.length, `${tag}: ${x.extra} loops (${shows.length} times)`);
      ok(x.beats.every((b, i) => i === 0 || b.t >= x.beats[i - 1].t), `${tag}: ${x.extra}'s beats in order`);
      ok(x.beats.at(-1).t <= fsc.LOOP_S, `${tag}: ${x.extra} inside the loop`);
      for (let i = 0; i < shows.length; i++) {
        const walk = shows[i].walk, pace = shows[i].pace;
        let len = 0, prev = x.at;
        for (const q of walk) { len += Math.hypot(q[0] - prev[0], q[1] - prev[1]); prev = q; }
        ok(hides[i].t > shows[i].t + len / pace && (i + 1 >= shows.length || shows[i + 1].t > hides[i].t), `${tag}: ${x.extra} round ${i + 1} walked before hidden, hidden before shown`);
      }
      const mid = shows[1].t + 1, s = castAt(x, mid);
      ok(!s.hidden && Math.hypot(s.e - x.at[0], s.n - x.at[1]) < shows[1].pace + 1.5, `${tag}: ${x.extra} begins again at the head (${s.e.toFixed(1)}, ${s.n.toFixed(1)})`);
      ok(castAt(x, hides[0].t + 0.5).hidden, `${tag}: ${x.extra} out of sight between rounds`);
    }
    const people = { stage: { cast: p.stage.cast.filter((x) => !CREW.test(x.extra)) } };
    const full = castFor(people, 'full').length, light = castFor(people, 'light').length;
    ok(light >= 5 && light < full && full <= 17, `${tag}: a phone keeps the scene with fewer (${light} of ${full})`);
    ok(castFor({ stage: { cast: crew } }, 'full').length <= 7 && castFor({ stage: { cast: crew } }, 'light').length <= 2, `${tag}: the fire companies' men, fewer on a phone (${crew.length})`);
    firemen(p, tag, c, crew);
    traffic(p, tag, c, v, minute);
    for (const pr of p.stage.props) ok(stillKinds.has(pr.kind), `${tag}: the ${pr.kind} set down is the stage's`);
  }
}
ok(plans >= 18, `scenes at most moments (${plans})`);
ok(Object.keys(fsc.MOVERS).every((k) => movers.has(k)) && movers.size >= 5, `at least five kinds of mover in the streets (${[...movers]})`);
ok(kinds.has('ahead') && kinds.has('fleeing'), `ahead of it and running from it (${[...kinds]})`);
{
  // Far off at two in the morning (a street the fire never reaches, nearest the Court House).
  const a = anchors.get('fire_court_house'), minute = minutesOf('1871-10-09T02:00');
  let p = null, best = Infinity;
  for (const c of finder.chains) {
    const [e, n] = alongChain(c, c.len / 2), d = Math.hypot(e - a.local_e, n - a.local_n);
    if (d >= best || catchAt(e, n) !== null) continue;
    const q = fsc.planScenes({ visitor: { e, n }, minute, catchAt, finder });
    if (q.kind === 'watching') { p = q; best = d; }
  }
  ok(p && p.stage.cast.some((x) => /watching/.test(x.name)), `far off at two in the morning: people watching it (${p?.street})`);
  const w = p.stage.cast.find((x) => /watching/.test(x.name)), look = fsc.towardFire(w.at[0], w.at[1], minute, catchAt);
  ok(look === null || Math.abs(((w.heading - look + 540) % 360) - 180) <= 20, 'looking toward the fire');
}
{
  const a = anchors.get('fire_field_leiter');
  const p = fsc.planScenes({ visitor: { e: a.local_e, n: a.local_n }, minute: minutesOf('1871-10-09T12:00'), catchAt, finder });
  ok(p.kind === 'none', 'the burnt district at noon: nobody staged');
}
{
  // The mattress: the sick woman borne by the two men of her group.
  const a = anchors.get('fire_court_house');
  const p = fsc.planScenes({ visitor: { e: a.local_e, n: a.local_n }, minute: minutesOf('1871-10-09T01:00'), catchAt, finder });
  const sick = p.stage.cast.find((x) => x.bier === 'mattress');
  ok(sick && sick.beats[0].borne?.length === 2 && sick.beats[0].borne.every((id) => p.stage.cast.some((x) => x.extra === id)), 'a sick woman borne in her mattress by two men');
  ok(sick.tier === 'desktop', 'the mattress is the desktop\'s');
}

// ── the jaunt's own scenes, at their stops in their hours (the owner, 2026-11-29) ───────────────
{
  const doc = read('data/sidecars/1871/jaunts/the-great-fire.json');
  const stops = fsc.stopScenes(doc, (id) => anchors.get(id) ?? null);
  ok(stops.length === doc.stops.filter((s) => s.stage?.cast?.length).length && stops.length >= 10, `every staged stop of the student telling (${stops.length})`);
  ok(doc.id === 'the-great-fire' && !/adult/.test(doc.id), 'the student telling, never the 18+ one');
  for (const st of stops) {
    const v = { ...st.anchor };
    ok(fsc.stopAt(stops, { visitor: v, minute: st.m })?.id === st.id, `${st.id}: its scene plays at its stand at its hour`);
    ok(fsc.stopAt(stops, { visitor: v, minute: st.m - fsc.STOP_BEFORE_MIN - 1 })?.id !== st.id, `${st.id}: not before its hour`);
    ok(fsc.stopAt(stops, { visitor: v, minute: st.m + fsc.STOP_AFTER_MIN + 1 })?.id !== st.id, `${st.id}: not long after it`);
    const off = { e: v.e + fsc.STOP_NEAR_M + 10, n: v.n };
    ok(fsc.stopAt(stops, { visitor: off, minute: st.m })?.id !== st.id, `${st.id}: not from far off`);
    ok(fsc.stopAt(stops, { visitor: off, minute: st.m, current: st.id })?.id === st.id, `${st.id}: held while the visitor steps off a little`);
    // The street beside it: traffic only, or none where the stop has its own teams.
    const only = st.teams ? 'none' : 'traffic';
    const p = fsc.planScenes({ visitor: v, minute: st.m, catchAt, finder, seq: 1, only });
    if (st.teams) ok(!p.stage, `${st.id}: the stop's own teams are the street's traffic (${p.why})`);
    else if (p.stage) ok(p.stage.cast.every((x) => x.mount || CREW.test(x.extra)) && !p.stage.props.length, `${st.id}: beside the scene, only the street's traffic (${p.stage.cast.length} riders, ${p.stage.teams.length} teams)`);
    // No team taken twice: the stop's and the traffic's.
    const ids = [...(st.stage.teams ?? []).map((t) => t.team), ...(p.stage?.teams ?? []).map((t) => t.team)];
    ok(new Set(ids).size === ids.length, `${st.id}: no team taken twice`);
  }
  // T-3830: free roam's own scenes (data/fire/1871_scenes.json): No. 5 at Forquer and Jefferson at 9:35.
  const roam = fsc.roamScenes(read('data/fire/1871_scenes.json'));
  const no5 = roam.find((s) => s.id === 'roam:chicago-no5');
  ok(no5 && no5.m === minutesOf('1871-10-08T21:35') && no5.teams, 'No. 5\'s scene at 9:35, with its own teams');
  const all = [...stops, ...roam];
  ok(fsc.stopAt(all, { visitor: no5.anchor, minute: no5.m })?.id === no5.id, 'No. 5 plays at Taylor and Jefferson at 9:35');
  ok(fsc.stopAt(all, { visitor: no5.anchor, minute: no5.m, current: 'oleary-barn' })?.id === no5.id, 'and not the barn\'s, which is nearer its own stand');
  ok(fsc.stopAt(all, { visitor: stops.find((s) => s.id === 'oleary-barn').anchor, minute: minutesOf('1871-10-08T21:00') })?.id === 'oleary-barn', 'the barn still plays at the barn at nine');
  ok(!fsc.stopAt(all, { visitor: no5.anchor, minute: minutesOf('1871-10-08T21:10') }) || fsc.stopAt(all, { visitor: no5.anchor, minute: minutesOf('1871-10-08T21:10') }).id !== no5.id, 'No. 5 is not there before it came');
  const barnStop = stops.find((s) => s.id === 'oleary-barn');
  ok(!fsc.stopAt(stops, { visitor: barnStop.anchor, minute: minutesOf('1871-10-08T20:57') }) && fsc.stopAt(stops, { visitor: barnStop.anchor, minute: minutesOf('1871-10-08T21:00') })?.id === 'oleary-barn',
    'the barn\'s neighbours come out once it has caught, not as free roam opens three minutes before');
  ok(fsc.planScenes({ visitor: { e: barn.local_e, n: barn.local_n }, minute: minutesOf('1871-10-09T01:00'), catchAt, finder, only: 'none' }).kind === 'none', 'only none: nothing of the street\'s');
  {
    const at = { visitor: { e: barn.local_e, n: barn.local_n }, minute: minutesOf('1871-10-09T01:00'), catchAt, finder };
    const p = fsc.planScenes({ ...at, only: 'none' });
    ok(p.only === 'none' && fsc.planHolds(p, at), 'a jaunt scene\'s street plan is held while the visitor stays, not planned again each frame');
  }
}

// ── the plan holds, and is made again ────────────────────────────────────────────────────────
{
  const a = anchors.get('fire_court_house'), minute = minutesOf('1871-10-09T01:00'), v = { e: a.local_e, n: a.local_n };
  const p = fsc.planScenes({ visitor: v, minute, catchAt, finder });
  const at = { minute, catchAt, finder };
  ok(fsc.planHolds(p, { ...at, visitor: v, clock: 10 }), 'standing still, it holds');
  ok(fsc.planHolds(p, { ...at, visitor: { e: v.e + 30, n: v.n }, clock: 10 }), 'about the block, it holds');
  ok(!fsc.planHolds(p, { ...at, visitor: { e: v.e + fsc.REPLAN_M + 5, n: v.n }, clock: 10 }), 'off the block, made again');
  ok(!fsc.planHolds(p, { ...at, visitor: v, clock: fsc.LOOP_S }), 'the loop run out, made again');
  ok(!fsc.planHolds(p, { ...at, minute: minute + 60, visitor: v, clock: 10 }), 'the fire come, made again');
  ok(!fsc.planHolds(null, { ...at, visitor: v }), 'no plan: made');
  const near = finder.nearest(v.e, v.n), [se, sn] = alongChain(near.c, near.s), due = catchAt(se, sn);
  ok(!fsc.planHolds(p, { ...at, minute: due - fsc.HURRY_MIN + 1, visitor: v, clock: 10 }), 'in the last quarter hour, made again to hurry');
  const q = fsc.planScenes({ visitor: v, minute: due - 5, catchAt, finder });
  ok(q.stage.cast.filter((x) => x.beats.some((b) => b.walk)).every((x) => x.beats.find((b) => b.walk).pace >= 1.5), 'within a quarter hour, they hurry');
}

// ── T-3830: the fire companies ────────────────────────────────────────────────────────────────
{
  ok(engineStreets >= 3, `engines pass on the streets ahead of the fire (${engineStreets} plans)`);
  ok(fsc.MOVERS.engine.engine && fsc.MOVERS.hose.engine && fsc.MOVERS.engine.toward && fsc.MOVERS.hose.tier === 'desktop', 'engine and hose carriage go toward the fire; the hose carriage is the desktop\'s');
  for (const k of ['engine', 'hose']) ok(fsc.TRAFFIC.ahead.includes(k) && fsc.TRAFFIC.hurry.includes(k) && !fsc.TRAFFIC.fleeing.includes(k), `${k}: ahead of the fire, never among those running from it`);
  // The river: the street bridges' ends, the water found from the deck (a stub for the terrain's
  // isWater: the swing span's half-length round the deck's middle).
  const rows = new Map(ctx.bridges.map((b) => [b.id, b]));
  const decks = ctx.walk_decks.filter((d) => d.kind === 'bridge' && d.axis_endpoints?.length === 2 && rows.get(d.id)?.use !== 'rail')
    .map((d) => ({ id: d.id, ends: d.axis_endpoints, y: d.y, width_m: rows.get(d.id)?.width_m ?? 12, roadway_m: rows.get(d.id)?.roadway_m ?? 9 }));
  // (The river's breadth across the deck: half the swing span each side of the middle, 40 m to either side of it.)
  const mids = decks.map((d) => { const [a, b] = d.ends, L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return { m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], u: [(b[0] - a[0]) / L, (b[1] - a[1]) / L], r: (rows.get(d.id)?.swing_span_m ?? 40) / 2 + 4 }; });
  const isWater = (e, n) => mids.some(({ m, u, r }) => { const x = e - m[0], y = n - m[1], al = x * u[0] + y * u[1], ac = -x * u[1] + y * u[0]; return Math.abs(al) <= r && Math.abs(ac) <= 40; });
  // (The buildings: the context city's footprints, as city-context.js containsBuilding reads them.)
  const cells = new Map(), CELL = 40;
  for (const b of ctx.buildings) {
    const r = { e: b.e, n: b.n, w: b.width_m, d: b.depth_m, cos: Math.cos(-b.bearing_deg * Math.PI / 180), sin: Math.sin(-b.bearing_deg * Math.PI / 180) };
    const R = Math.hypot(r.w, r.d) / 2;
    for (let i = Math.floor((b.e - R) / CELL); i <= Math.floor((b.e + R) / CELL); i++) for (let j = Math.floor((b.n - R) / CELL); j <= Math.floor((b.n + R) / CELL); j++) {
      const k = `${i},${j}`; cells.set(k, [...(cells.get(k) ?? []), r]);
    }
  }
  const inside = (e, n, pad = 0.6) => (cells.get(`${Math.floor(e / CELL)},${Math.floor(n / CELL)}`) ?? []).some((r) => {
    const dx = e - r.e, dz = -(n - r.n), x = r.cos * dx - r.sin * dz, z = r.sin * dx + r.cos * dz;
    return Math.abs(x) < r.w / 2 + pad && Math.abs(z) < r.d / 2 + pad;
  });
  const all = fsc.riverBanks(decks, isWater), banks = fsc.riverBanks(decks, isWater, (e, n) => !inside(e, n));
  ok(decks.length >= 10 && all.length >= 2 * decks.length - 2, `both ends of the street bridges (${all.length} of ${decks.length} decks)`);
  ok(banks.length >= 8 && banks.length <= all.length, `room on the quay for an engine at ${banks.length} of them`);
  for (const b of banks) {
    const d = fsc.draftingEngine(b), [P] = [d.team.at];
    ok(!inside(P[0], P[1]) && d.hoses[0].path.every(([e, n]) => !inside(e, n) && !isWater(e, n)), `${b.id}: the engine and its line on open ground`);
    const off = Math.abs((P[0] - b.end[0]) * -b.ax[1] + (P[1] - b.end[1]) * b.ax[0]);
    ok(off >= b.width / 2 + 2, `${b.id}: beside the deck, on the quay (${off.toFixed(1)} m off its line)`);
    const ahead = (q) => (q[0] - b.end[0]) * b.ax[0] + (q[1] - b.end[1]) * b.ax[1];
    ok(!isWater(P[0], P[1]) && ahead(P) <= b.water - 3, `${b.id}: the engine stands on the bank (${ahead(P).toFixed(1)} of ${b.water} m)`);
    const to = d.suction[0].to;
    ok(isWater(to.e, to.n) && to.y < 0.5, `${b.id}: its suction drawn from the river`);
    ok(Math.hypot(to.e - P[0], to.n - P[1]) <= 10, `${b.id}: within a suction's reach (${Math.hypot(to.e - P[0], to.n - P[1]).toFixed(1)} m)`);
    const facing = [Math.sin(d.team.heading * Math.PI / 180), Math.cos(d.team.heading * Math.PI / 180)];
    ok(facing[0] * b.ax[0] + facing[1] * b.ax[1] < -0.9, `${b.id}: facing back from the water`);
    const pipe = d.cast.find((x) => x.hands === 'pipe'), h = d.hoses[0];
    ok(pipe && h.pipe === pipe.extra && h.path.at(-1).join() === pipe.at.join() && h.laid === 'all' && h.aim.y > 2, `${b.id}: a line laid to its pipeman, his stream on the fronts`);
    ok(d.cast.every((x) => x.dress === fsc.FIREMAN_DRESS && x.wear === fsc.FIREMAN_WEAR && /^A .*\(unnamed\)$/.test(x.name)), `${b.id}: its men, firemen, unnamed`);
    ok(castFor({ stage: { cast: d.cast } }, 'light').length === 2, `${b.id}: a phone keeps the engineer and the pipeman`);
  }
  // Before the Water Works falls, at a bridge's end: nothing drafts. After: an engine works there.
  // After the rain: none.
  const b0 = banks.find((b) => b.id === 'clark_street_bridge') ?? banks[0];
  const stand = { e: b0.end[0] - b0.ax[0] * 25, n: b0.end[1] - b0.ax[1] * 25 };
  const at = (m) => fsc.planScenes({ visitor: stand, minute: m, catchAt, finder, seq: 1, banks });
  const early = at(fsc.WATER_WORKS_MIN - 40), late = at(fsc.WATER_WORKS_MIN + 40), rain = at(fsc.RAIN_MIN + 20);
  ok(!early.draft && early.ww === false, `${b0.id} at 2:40: no engine drafting yet (${early.kind})`);
  ok(late.draft === b0.id && late.ww && late.stage.suction?.length === 1 && late.stage.hoses?.length === 1, `${b0.id} at 4:00: an engine drafting from the river (${late.kind})`);
  ok(late.stage.teams.filter((t) => t.team === fsc.MOVERS.engine.team).length === 1, `${b0.id}: the drafting engine does not pass as well`);
  ok(!rain.draft && !(rain.stage?.teams ?? []).some((t) => fsc.MOVERS[t.mover]?.engine), `${b0.id} after the rain: no engines`);
  ok(!fsc.planHolds(early, { visitor: stand, minute: fsc.WATER_WORKS_MIN + 1, clock: 10, catchAt, finder }), 'the Water Works falls: planned again');
  ok(!fsc.planHolds(late, { visitor: stand, minute: fsc.RAIN_MIN + 1, clock: 10, catchAt, finder }), 'the rain: planned again');
  // Engines on a street near the river after 3:20 head for the river; far from it, none pass.
  let toRiver = 0, farNone = 0;
  const near = (q) => Math.min(...banks.map((b) => Math.hypot(b.end[0] - q[0], b.end[1] - q[1])));
  for (const c of finder.chains) {
    if (c.len < 200) continue;
    const [e, n] = alongChain(c, c.len / 2), m = fsc.WATER_WORKS_MIN + 30, dB = near([e, n]);
    if (dB <= fsc.DRAFT_NEAR_M + 5) continue;
    const p = fsc.planScenes({ visitor: { e, n }, minute: m, catchAt, finder, seq: 2, banks });
    const eng = (p.stage?.teams ?? []).filter((t) => fsc.MOVERS[t.mover]?.engine);
    if (dB > fsc.RIVER_NEAR_M + 60) { if (p.stage) { ok(!eng.length, `${p.street} far from the river after 3:20: no engines`); farNone++; } continue; }
    for (const t of eng) {
      const w = moving(t)[0].walk;
      ok(near(w.at(-1)) < near(t.at), `${p.street} after 3:20: the ${t.mover} heads for the river (${near(t.at).toFixed(0)} to ${near(w.at(-1)).toFixed(0)} m)`);
      toRiver++;
    }
    if (toRiver >= 6 && farNone >= 6) break;
  }
  ok(toRiver >= 2 && farNone >= 2, `after 3:20, engines to the river (${toRiver}), none far off (${farNone})`);
}
console.log(`fire scenes: ${checks} checks pass`);
