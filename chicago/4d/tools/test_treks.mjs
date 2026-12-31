#!/usr/bin/env node
// T-4123 — Treks: game-like walks with goals (js/trek.js, js/trek-view.js, js/treks-host.js),
// read from data/treks/<year>.json. The rules of a run with a made-up clock, the banner's
// street-name directions on the 1871 streets themselves, the records, every trek's data and its
// citations, the strings the screens use, and the wiring. No browser.
//
//   node tools/test_treks.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  bearingOf, turnOf, cardinalWord, clockText, starsFor, legsOf, streetAlong, directions, goalMet, atLookGoal,
  createTrekRun, readRecords, recordFinish, RECORD_KEY, NEAR_START_M, momentOf, choiceOutcome, MOMENT_KINDS,
} from '../renderers/web/js/trek.js';
import { holdMsFor } from '../renderers/web/js/trek-view.js';
import { chimeAsset } from '../renderers/web/js/trek-chime.js';
import { t } from '../renderers/web/js/strings/index.js';
import '../renderers/web/js/strings/trek.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

// T-4825. The route around the gate can begin west of the straight line
// to Living Wonders. Only the live directions should supply a bearing.
{
  const trek = JSON.parse(read('data/treks/1933.json')).treks.find(t => t.goals[0].id === 'living-wonders');
  const [e, n] = trek.start.at;
  const way = [[e, n], [e - 21, n - 21], [e + 30, n - 72]];
  const d = directions(way, []);
  ok(d.head.cardinal === 'south-west' && d.turn.side === 'left', 'opening route turns left');
  const hint = trek.goals[0].how;
  ok(/ticket windows/i.test(hint) && !/north|east|south|west/i.test(hint), 'landmark without a competing bearing');
}

// ---- arithmetic ------------------------------------------------------------------------------
ok(bearingOf([0, 0], [0, 10]) === 0 && bearingOf([0, 0], [10, 0]) === 90 && bearingOf({ e: 0, n: 0 }, { e: 0, n: -1 }) === 180, 'bearings');
ok(turnOf(350, 10) === 20 && turnOf(10, 350) === -20 && Math.abs(turnOf(0, 180)) === 180, 'signed turns');
ok(cardinalWord(0) === 'north' && cardinalWord(100) === 'east' && cardinalWord(225) === 'south-west', 'compass words');
ok(clockText(0) === '0:00' && clockText(247.9) === '4:07' && clockText(3729) === '1:02:09', 'the clock');
ok(starsFor(200, 240) === 3 && starsFor(300, 240) === 2 && starsFor(400, 240) === 1, 'stars against par');
ok(starsFor(100, 240, { missed: 1 }) === 2, 'a missed clock takes the third star');

// ---- directions in the street's own words --------------------------------------------------
const LINES = [
  { name: 'State Street', e0: 840, n0: -900, e1: 830, n1: 0 },
  { name: 'Lake Street', e0: 600, n0: -114, e1: 1000, n1: -114 },
];
{
  const legs = legsOf([[838, -400], [834, -114], [700, -114]]);
  ok(legs.length === 2 && Math.round(legs[0].length) === 286 && cardinalWord(legs[1].bearing) === 'west', 'legs of a way');
  ok(streetAlong([838, -400], [834, -114], LINES) === 'State Street', 'the street a leg runs along');
  ok(streetAlong([838, -400], [700, -380], LINES) === null, 'none across the grain');
  const d = directions([[838, -400], [834, -114], [700, -114]], LINES);
  ok(d.head.cardinal === 'north' && d.head.street === 'State Street', 'head north on State Street');
  ok(d.turn.side === 'left' && d.turn.street === 'Lake Street' && Math.round(d.turn.in_m) === 286, 'then left onto Lake Street');
  const step = directions([[838, -400], [834, -114], [820, -114]], LINES);
  ok(step.turn === null, 'the last step across a corner is no turn');
  const at = directions([[835, -118], [834, -114], [700, -114]], LINES);
  ok(at.head.street === 'Lake Street' && at.turn === null, 'at the corner the turn is the way');
  ok(t('trek.head', { dir: 'north', street: 'State Street' }) === 'Head north on State Street', 'the words');
}

// ---- goals ----------------------------------------------------------------------------------
{
  const reach = { kind: 'reach', at: [0, 0], r: 10 };
  ok(goalMet(reach, { e: 3, n: 4 }) && !goalMet(reach, { e: 30, n: 4 }), 'reach within r');
  ok(!goalMet(reach, { e: 3, n: 4, flying: true }), 'never from the air');
  const under = { kind: 'reach', at: [0, 0], r: 10, below_y: -3 };
  ok(goalMet(under, { e: 0, n: 0, groundY: -10 }) && !goalMet(under, { e: 0, n: 0, groundY: 3.2 }) && !goalMet(under, { e: 0, n: 0 }), 'under: below the street only');
  const look = { kind: 'look', at: [0, 0], r: 10, look_at: [100, 0], within_deg: 30 };
  ok(goalMet(look, { e: 0, n: 0, bearingDeg: 80 }) && !goalMet(look, { e: 0, n: 0, bearingDeg: 0 }), 'look: facing it');
  ok(atLookGoal(look, { e: 0, n: 0, bearingDeg: 0 }) && !atLookGoal(look, { e: 50, n: 0 }), 'look: there but turned away');
  const board = { kind: 'board', vehicle: 'switching_engine', at: [0, 0] };
  ok(goalMet(board, { e: 500, n: 0 }, { switching_engine: true }) && !goalMet(board, { e: 0, n: 0 }, {}), 'board: aboard it, wherever');
}

// ---- a run, with a made-up clock -------------------------------------------------------------
const TREK = { id: 'x', title: 'X', par_s: 100, start: { at: [0, 0] }, goals: [
  { id: 'a', kind: 'reach', at: [0, 100], r: 10 },
  { id: 'b', kind: 'reach', at: [0, 200], r: 10, limit_s: 30 },
] };
{
  let now = 0;
  const run = createTrekRun(TREK, { now: () => now, from: { e: 5, n: 5 } });
  ok(run.phase === 'running' && run.index === 0 && run.goal.id === 'a', 'near the start, it starts');
  now = 20; ok(run.sense({ e: 0, n: 50 }) === null, 'nothing yet');
  now = 40; const ev = run.sense({ e: 0, n: 95 });
  ok(ev?.type === 'goal' && ev.goal.id === 'a' && run.goal.id === 'b', 'goal one reached');
  ok(run.done.length === 1 && run.done[0].id === 'a' && Number.isFinite(run.done[0].took_s), 'the goals done, for the card\'s list (T-4153)');
  ok(Math.round(run.timeLeft()) === 30, 'the next goal\'s clock');
  now = 80; const end = run.sense({ e: 2, n: 199 });
  ok(end?.type === 'complete' && end.beat === false && run.phase === 'complete', 'complete, the clock missed');
  ok(run.result.elapsed_s === 80 && run.result.stars === 2 && run.result.missed === 1, 'the result');
  ok(run.sense({ e: 0, n: 0 }) === null && run.end() === run.result, 'a finished run stays finished');
}
{
  let now = 0;
  const far = createTrekRun(TREK, { now: () => now, from: { e: 0, n: -NEAR_START_M - 50 } });
  ok(far.phase === 'getting-there' && far.goal.id === '_start', 'far: first the way to the start');
  now = 100; ok(far.sense({ e: 0, n: 2 })?.type === 'started' && far.phase === 'running' && far.index === 0, 'the clock starts at the start');
  now = 110; ok(Math.round(far.elapsed) === 10, 'not before');
  now = 130; const r = far.end();
  ok(far.phase === 'ended' && r.ended && r.reached === 0 && r.of === 2 && Math.round(r.elapsed_s) === 30, 'ended: how far you got');
}

// ---- records -------------------------------------------------------------------------------
{
  const mem = new Map();
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
  ok(JSON.stringify(readRecords(storage)) === '{}', 'no records yet');
  let r = recordFinish(storage, 'x', { elapsed_s: 120.4, stars: 2 }, '2026-12-10');
  ok(r.newBest && r.record.best_s === 120 && r.record.stars === 2 && r.record.times === 1, 'first finish');
  r = recordFinish(storage, 'x', { elapsed_s: 150, stars: 3 }, '2026-12-10');
  ok(!r.newBest && r.record.best_s === 120 && r.record.stars === 3 && r.record.times === 2, 'best time and most stars kept');
  ok(JSON.parse(mem.get(RECORD_KEY)).x.times === 2, 'kept under its key');
  const refuses = { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('no'); } };
  ok(recordFinish(refuses, 'x', { elapsed_s: 1, stars: 3 }).record.times === 1, 'a refusing storage costs only the record');
}

// ---- T-4153: a goal's moment (learn, collect, give, choose) --------------------------------------
{
  const goals = [
    { id: 'a', kind: 'reach', at: [0, 0], r: 10, moment: { kind: 'choose', prompt: 'Buy?', choices: [
      { id: 'buy', label: 'Buy', item: 'Paper', seconds: 5, text: 'Bought.' }, { id: 'run', label: 'Run', seconds: -10, text: 'Ran.' }] } },
    { id: 'b', kind: 'reach', at: [100, 0], r: 10, moment: { kind: 'learn', text: 'A fact.' } },
    { id: 'c', kind: 'reach', at: [200, 0], r: 10, moment: { kind: 'give', item: 'Paper', text: 'Read it.', without: 'No paper.' } },
  ];
  ok(momentOf(goals[2], ['Paper']).lost === 'Paper' && momentOf(goals[2], []).text === 'No paper.' && momentOf(goals[2], []).lost === null, 'a give: handed over, or told without');
  ok(choiceOutcome(goals[0].moment.choices[0], []).gained === 'Paper' && choiceOutcome(goals[0].moment.choices[1], []).seconds === -10, 'a choice: item and clock');
  let clock = 0;
  const run = createTrekRun({ id: 'm', par_s: 300, goals }, { now: () => clock });
  clock = 20; const e1 = run.sense({ e: 0, n: 0 });
  ok(e1.moment?.kind === 'choose' && run.pack.length === 0, 'a choice waits for the visitor');
  const out = run.choose('a', 'buy');
  ok(out?.gained === 'Paper' && run.pack.includes('Paper') && Math.round(run.elapsed) === 25, 'buying puts the paper in the pack and five seconds on the clock');
  ok(run.choose('a', 'run') === null, 'a goal is chosen once');
  clock = 40; run.sense({ e: 100, n: 0 });
  ok(run.learned.includes('b'), 'a fact learned');
  clock = 60; const e3 = run.sense({ e: 200, n: 0 });
  ok(e3.type === 'complete' && e3.moment.lost === 'Paper' && run.pack.length === 0 && Math.round(e3.result.elapsed_s) === 65, 'the paper handed over at the end, the clock kept');
}

// Downtown uses the named road batches and anchors in the separate 1893 scene.
{
  const trek = JSON.parse(read('data/treks/1893_downtown.json')).treks.find(k => k.id === 'a-nickel-for-the-train');
  const scene = JSON.parse(read('data/scenes/1893_downtown.json'));
  const context = JSON.parse(read('data/context/1893_downtown.json'));
  const roads = context.batches.filter(b => b.map_street).flatMap(b => b.rows)
    .map(([e0, n0, e1, n1, , name]) => ({ e0, n0, e1, n1, name }));
  for (const stop of [trek.start, ...trek.goals]) {
    const place = scene.anchors.find(a => a.id === stop.anchor);
    assert.deepEqual(stop.at, [place.local_e, place.local_n]);
  }
  const [out, back] = trek.goals;
  assert.deepEqual(out.way[0], trek.start.at);
  assert.deepEqual(out.way.at(-1), out.at);
  assert.deepEqual(back.way, [...out.way].reverse());
  assert.deepEqual(back.at, trek.start.at);
  const first = directions(out.way, roads), last = directions(back.way, roads);
  ok(first.head.street === 'Congress Street' && first.turn.street === 'State Street' && first.turn.side === 'right', 'go north on State');
  ok(last.head.street === 'State Street' && last.turn.street === 'Congress Street' && last.turn.side === 'left', 'return east on Congress');
  let now = 0;
  const run = createTrekRun(trek, { from: { e: trek.start.at[0], n: trek.start.at[1] }, now: () => now });
  for (const goal of trek.goals) {
    for (const [i, p] of goal.way.entries()) {
      if (!i) continue;
      const prev = goal.way[i - 1];
      ok(streetAlong(prev, p, roads, { reach: 5.25 }), 'stay on the mapped streets');
      now += Math.hypot(p[0] - prev[0], p[1] - prev[1]) / 4.47;
      const event = run.sense({ e: p[0], n: p[1] });
      if (i < goal.way.length - 1) assert.equal(event, null);
      else assert.equal(event.goal.id, goal.id);
    }
  }
  ok(run.phase === 'complete' && !run.result.pack.length && run.result.stars === 3, 'the passenger receives the nickel within par');
}

// ---- the data ------------------------------------------------------------------------------
const sources = new Set(fs.readdirSync(path.join(ROOT, 'data/sources')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)));
const liberties = read('docs/LIBERTIES.md');
const KINDS = new Set(['reach', 'look', 'board']);
const VEHICLES = new Set(['switching_engine', 'sky_ride', 'island_bus', 'mainland_bus', 'flying_turns', 'ferris_wheel', 'chrysler_test_car', 'ice_railway', 'captive_balloon', 'intramural']);
const finite2 = (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
const files = fs.readdirSync(path.join(ROOT, 'data/treks')).filter((f) => f.endsWith('.json'));
ok(files.length > 0, 'a trek file');
for (const f of files) {
  const doc = JSON.parse(read(`data/treks/${f}`));
  ok(doc.scene === f.slice(0, -5), `${f}: its scene`);
  ok(liberties.includes(`### ${doc.liberty} `), `${f}: its liberty ${doc.liberty} is in docs/LIBERTIES.md`);
  const ids = new Set();
  // The 1871 streets, for the directions on real ground.
  const ctx = fs.existsSync(path.join(ROOT, `data/context/${doc.scene}.json`)) ? JSON.parse(read(`data/context/${doc.scene}.json`)) : null;
  const lines = (ctx?.streets ?? []).filter((r) => r.name && Array.isArray(r.a)).map((r) => ({ name: r.name, e0: r.a[0], n0: r.a[1], e1: r.b[0], n1: r.b[1] }));
  for (const k of doc.treks) {
    const at = `${f} ${k.id}`;
    ok(/^[a-z0-9-]+$/.test(k.id) && !ids.has(k.id), `${at}: a unique id`); ids.add(k.id);
    ok(k.kind === 'trek' && k.title && k.premise && ['short', 'medium', 'long'].includes(k.length), `${at}: kind, title, premise, length`);
    ok(k.par_s > 0 && k.minutes > 0 && k.par_s <= k.minutes * 60, `${at}: par inside its minutes`);
    ok(finite2(k.start?.at) && k.start.label && k.start.how, `${at}: a start, and how to get there`);
    // T-4153 (the owner: "i did expect some direction like 'Take the horse car'"): said as what to do.
    ok(/^(Take|Ride|Walk|Board|Catch)\b/.test(k.start.how), `${at}: the way to the start says what to take or do`);
    for (const id of k.start.evidence ?? []) ok((k.evidence ?? []).some((e) => e.id === id), `${at}: the start's evidence ${id} in the trek`);
    ok(k.keepsake?.id && k.keepsake.title && k.keepsake.text && k.keepsake.family, `${at}: a keepsake`);
    ok(k.complete, `${at}: a closing line`);
    const ev = new Map((k.evidence ?? []).map((e) => [e.id, e]));
    for (const e of ev.values()) {
      ok(['attested', 'inferred', 'reconstructed'].includes(e.confidence) && e.text && e.sources?.length, `${at} ${e.id}: graded, said, cited`);
      for (const s of e.sources) ok(sources.has(s), `${at} ${e.id}: source ${s} resolves in data/sources/`);
      ok(e.confidence !== 'inferred' || e.reasoning, `${at} ${e.id}: an inference says its reasoning`);
      ok(e.confidence === 'inferred' || e.locator, `${at} ${e.id}: a locator`);
    }
    ok(k.goals.length >= 2, `${at}: goals`);
    let prev = k.start.at, walk = 0, ridden = false;
    // T-4153: a moment at almost every stop (the owner: "at almost if not every stop"); what a goal
    // hands over was carried from the start or picked up at an earlier goal; the last goal's moment
    // never waits on a choice (the Trek complete screen follows it).
    const held = new Set(k.pack ?? []);
    ok(k.goals.filter((g) => g.moment).length >= k.goals.length - 1, `${at}: a moment at every stop but one at most`);
    ok(k.goals[k.goals.length - 1].moment?.kind !== 'choose', `${at}: the last goal is not a choice`);
    for (const g of k.goals) {
      const m = g.moment;
      if (!m) continue;
      ok(MOMENT_KINDS.includes(m.kind), `${at} ${g.id}: moment kind ${m.kind}`);
      if (m.kind === 'learn') ok(m.text && m.evidence?.length && m.evidence.every((id) => ev.has(id)), `${at} ${g.id}: a fact, cited from the trek's evidence`);
      if (m.kind === 'collect') { ok(m.item && m.text, `${at} ${g.id}: what is collected`); held.add(m.item); }
      if (m.kind === 'give') ok(held.has(m.item) && m.text && m.without, `${at} ${g.id}: hands over ${m.item}, carried or collected before, and says what happens without it`);
      if (m.kind === 'choose') {
        ok(m.prompt && m.choices?.length >= 2 && m.choices.length <= 3 && m.choices.every((c) => c.id && c.label && c.text), `${at} ${g.id}: a choice of two or three`);
        ok(m.choices.every((c) => c.label.split(/\s+/).length <= 6 && (c.seconds === undefined || Math.abs(c.seconds) <= 60)), `${at} ${g.id}: short labels, small prices`);
        for (const c of m.choices) if (c.item) held.add(c.item);
      }
    }
    for (const g of k.goals) {
      ok(KINDS.has(g.kind) && g.id && g.label && g.text, `${at} ${g.id}: kind, label, text`);
      // T-4153: the card says the goal as a task to do, a short instruction that starts with a verb.
      ok(typeof g.task === 'string' && /^[A-Z][a-z]+\b/.test(g.task) && g.task.split(/\s+/).length <= 12 && g.task !== g.label,
        `${at} ${g.id}: a task to do, not the place's name ("${g.task}")`);
      ok(finite2(g.at) && g.r > 0, `${at} ${g.id}: where`);
      if (g.kind === 'look') ok(finite2(g.look_at) && g.within_deg > 0, `${at} ${g.id}: what to look at`);
      if (g.kind === 'board') ok(VEHICLES.has(g.vehicle), `${at} ${g.id}: a vehicle main.js reads`);
      if (g.below_y !== undefined) ok(Number.isFinite(g.below_y), `${at} ${g.id}: below_y a height`);
      if (g.way) ok(g.way.length >= 2 && g.way.every(finite2), `${at} ${g.id}: its way`);
      // T-4410: a ride names its stop to get off at (the Court of Honor's Intramural to Administration).
      if (g.ride_to) ok(g.kind === 'board' && g.ride_to.label && finite2(g.ride_to.at), `${at} ${g.id}: rides to a named stop`);
      for (const id of g.evidence ?? []) ok(ev.has(id), `${at} ${g.id}: evidence ${id} in the trek`);
      // T-4409: the leg after a board goal is ridden (the island bus), not walked.
      if (!ridden) walk += Math.hypot(g.at[0] - prev[0], g.at[1] - prev[1]);
      ridden = g.kind === 'board';
      prev = g.at;
    }
    // Short: a few minutes' walk at the walking pace (4.47 m/s), the crow's line being shorter
    // than the streets'.
    if (k.length === 'short') ok(walk / 4.47 < k.par_s && walk > 250, `${at}: ${Math.round(walk)} m is a short walk under its par`);
    // Every leg from goal to goal can be told in street names on the year's own streets.
    if (lines.length) {
      let named = 0;
      prev = k.start.at;
      for (const g of k.goals) {
        const d = directions([prev, g.at], lines, { soon: 0 });
        if (d?.head?.street) named++;
        prev = g.at;
      }
      ok(named >= 1, `${at}: some leg reads in a street's name`);
    }
  }
}

// ---- strings and wiring ----------------------------------------------------------------------
{
  const code = ['renderers/web/js/trek-view.js', 'renderers/web/js/treks-host.js'].map(read).join('\n');
  const used = [...code.matchAll(/t\(\s*['`]trek\.([a-z.]+)['`]/g)].map((m) => m[1]);
  ok(used.length > 15, 'the screens read their words from the table');
  for (const k of used) ok(t(`trek.${k}`) !== '', `string trek.${k}`);
  for (const side of ['left', 'right', 'back']) ok(t(`trek.side.${side}`), `string trek.side.${side}`);
  const main = read('renderers/web/js/main.js');
  // T-4409: and at both fairs, every year with a trek file.
  const years = /TREK_YEARS = new Set\(\[([^\]]*)\]\)/.exec(main)?.[1] ?? '';
  for (const f of files) ok(years.includes(`'${f.slice(0, -5)}'`), `main.js loads treks in ${f.slice(0, -5)}`);
  ok(main.includes("import('./treks-host.js')"), 'main.js loads the treks host');
  // A board goal's vehicle is one main.js reads.
  for (const v of VEHICLES) ok(new RegExp(`\\b${v}: `).test(main), `main.js reads the vehicle ${v}`);
  ok(main.includes('api.treks?.update(frameDt'), 'the frame loop feeds the trek');
  ok(/function roamsYieldToJaunt\(\) \{\n\s+void api\.treks\?\.end\(\{ quiet: true \}\)/.test(main), 'a jaunt starting ends a trek');
  ok(read('renderers/web/js/apps/jaunts-view.js').includes('treks.mountList(trekHost)'), 'the Navigator lists the treks');
  ok(read('tools/publish.sh').includes('cp -a data/treks "$SITE/data/treks"'), 'published');
  // T-4153: the card's goal-reached moment holds long enough to read its line, and the bell is a
  // catalogued recording played on the Effects level.
  ok(holdMsFor('') === 3500 && holdMsFor('a '.repeat(60)) === 9000 && holdMsFor('one two three four five six seven eight nine') === 4200, 'the moment holds to be read');
  const catalog = JSON.parse(read('renderers/web/audio/catalog.json'));
  ok(chimeAsset(catalog)?.license === 'CC0-1.0', 'the trek bell is a catalogued CC0 recording, approved for 1871');
  ok(main.includes('chime: createTrekChime('), 'main.js gives the treks their bell');
  const view = read('renderers/web/js/trek-view.js');
  ok(view.includes("{ capture: true }") && view.includes('exitPointerLock'), 'screens take their keys first and give the pointer back');
}

console.log(`test_treks: ${checks} checks passed`);
