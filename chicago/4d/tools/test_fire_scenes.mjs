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
//    fire comes.
import assert from 'node:assert/strict';
import fs from 'node:fs';

const fsc = await import(new URL('../renderers/web/js/fire-scenes.js', import.meta.url).href);
const fc = await import(new URL('../renderers/web/js/fire-clock.js', import.meta.url).href);
const { castAt, castFor } = await import(new URL('../renderers/web/js/jaunt-stage.js', import.meta.url).href);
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

const kinds = new Set();
let plans = 0;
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
    const walkers = p.stage.cast.filter((x) => x.beats.some((b) => Array.isArray(b.walk)));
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
      ok(offs.every((d) => d >= c.width / 2 - 0.2 && d <= c.width / 2 + Math.max(2.4, c.walk) + 1.2), `${tag}: ${g} keeps to the walk (${offs.map((d) => d.toFixed(1)).slice(0, 3)})`);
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
    const full = castFor({ stage: p.stage }, 'full').length, light = castFor({ stage: p.stage }, 'light').length;
    ok(light >= 5 && light < full && full <= 16, `${tag}: a phone keeps the scene with fewer (${light} of ${full})`);
    for (const pr of p.stage.props) ok(stillKinds.has(pr.kind), `${tag}: the ${pr.kind} set down is the stage's`);
  }
}
ok(plans >= 18, `scenes at most moments (${plans})`);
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
console.log(`fire scenes: ${checks} checks pass`);
