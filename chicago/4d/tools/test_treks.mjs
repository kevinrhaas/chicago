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
  createTrekRun, readRecords, recordFinish, RECORD_KEY, NEAR_START_M,
} from '../renderers/web/js/trek.js';
import { t } from '../renderers/web/js/strings/index.js';
import '../renderers/web/js/strings/trek.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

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

// ---- the data ------------------------------------------------------------------------------
const sources = new Set(fs.readdirSync(path.join(ROOT, 'data/sources')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)));
const liberties = read('docs/LIBERTIES.md');
const KINDS = new Set(['reach', 'look', 'board']);
const VEHICLES = new Set(['switching_engine']);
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
    let prev = k.start.at, walk = 0;
    for (const g of k.goals) {
      ok(KINDS.has(g.kind) && g.id && g.label && g.text, `${at} ${g.id}: kind, label, text`);
      ok(finite2(g.at) && g.r > 0, `${at} ${g.id}: where`);
      if (g.kind === 'look') ok(finite2(g.look_at) && g.within_deg > 0, `${at} ${g.id}: what to look at`);
      if (g.kind === 'board') ok(VEHICLES.has(g.vehicle), `${at} ${g.id}: a vehicle main.js reads`);
      if (g.below_y !== undefined) ok(Number.isFinite(g.below_y), `${at} ${g.id}: below_y a height`);
      if (g.way) ok(g.way.length >= 2 && g.way.every(finite2), `${at} ${g.id}: its way`);
      for (const id of g.evidence ?? []) ok(ev.has(id), `${at} ${g.id}: evidence ${id} in the trek`);
      walk += Math.hypot(g.at[0] - prev[0], g.at[1] - prev[1]);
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
  ok(/TREK_YEARS = new Set\(\['1871'\]\)/.test(main) && main.includes("import('./treks-host.js')"), 'main.js loads treks in 1871');
  ok(main.includes('api.treks?.update(frameDt'), 'the frame loop feeds the trek');
  ok(/function roamsYieldToJaunt\(\) \{\n\s+void api\.treks\?\.end\(\{ quiet: true \}\)/.test(main), 'a jaunt starting ends a trek');
  ok(read('renderers/web/js/apps/jaunts-view.js').includes('treks.mountList(trekHost)'), 'the Navigator lists the treks');
  ok(read('tools/publish.sh').includes('cp -a data/treks "$SITE/data/treks"'), 'published');
  const view = read('renderers/web/js/trek-view.js');
  ok(view.includes("{ capture: true }") && view.includes('exitPointerLock'), 'screens take their keys first and give the pointer back');
}

console.log(`test_treks: ${checks} checks passed`);
