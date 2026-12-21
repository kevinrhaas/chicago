#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * MOTION IS PROTECTED UNDER CHANGING GPU LOAD, WITHOUT SEE-SAWING QUALITY (T-4327, People H42).
 *
 * The frame governor (frame-governor.js) and the crowd's headroom (crowd.js `crowdHeadroom`) both
 * trade optional detail for frame time, on the same frames. This drives the REAL modules together
 * on a synthetic device — a frame's cost from the scale it is drawn at, the crowd's extra step and
 * the load of the moment — through dense entry, a fast turn and idle, at Fixed and Adaptive, and
 * on a machine that sits on its boundary. Deterministic: no browser, no GPU, no wall clock.
 *
 * What it holds (with the detail stager, detail-stager.js):
 *   - shedding is never held: dense entry is answered within a second and a half;
 *   - no rapid oscillation: on the boundary, after a minute to settle, at most a handful of
 *     adaptive changes a minute, where the same machine without the stager changes every few
 *     seconds (measured here, and asserted worse, so the check can see the defect it guards);
 *   - staging: no controller raises within the cooldown of another's adaptive change;
 *   - idle and Fixed: neutral, with no adaptive transitions;
 *   - population: the crowd's step never goes under its tier's own (level 0) and the tier caps are
 *     untouched; the governor has no handle on population at all;
 *   - the speaker: anyone near enough to talk to (interact.js reach, 5 m) is posed every frame on
 *     every tier and at every scale the governor draws at, and the motion report's pose rule
 *     (`poseEveryAt`) is humans.js `animateEvery` exactly.
 *
 * What it cannot hold: real GPU frame times, vsync and the display target. Those need hardware
 * traces (T-4287 H01); this is the deterministic half of H42.
 */
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const threeURL = process.env.C4D_THREE_MODULE
  ? pathToFileURL(process.env.C4D_THREE_MODULE).href
  : new URL('../renderers/web/vendor/three-0.185.1/three.module.js', import.meta.url).href;
const { register } = await import('node:module');
register('data:text/javascript,' + encodeURIComponent(`
  import { readFile } from 'node:fs/promises';
  export async function resolve(s,c,n) {
    if(s==='three') return {url:${JSON.stringify(threeURL)},shortCircuit:true};
    if(s.startsWith('three/addons/')) return {url:${JSON.stringify(new URL('./addons/', threeURL).href)}+s.slice(13),shortCircuit:true};
    return n(s,c);
  }
  export async function load(u,c,n) {
    if(u.startsWith('file:')&&u.endsWith('.js'))
      return {format:'module',source:await readFile(new URL(u),'utf8'),shortCircuit:true};
    return n(u,c);
  }
`), import.meta.url);

const js = (f) => new URL(`../renderers/web/js/${f}`, import.meta.url).href;
const { createFrameGovernor, GOVERNOR } = await import(js('frame-governor.js'));
const { createDetailStager, STAGER, poseEveryAt } = await import(js('detail-stager.js'));
const { crowdHeadroom, CAPS } = await import(js('crowd.js'));
const humans = await import(js('humans.js'));

let passed = 0;
const ok = (name, fn) => { fn(); passed += 1; console.log(`  ok  ${name}`); };
const CAPS_BEFORE = JSON.stringify(CAPS);

/**
 * One page: governor + crowd headroom (+ stager when `staged`), on a 60 Hz display.
 * `cost(scale, level, t)` is a drawn frame's cost in ms; `moving(t)` whether the camera moves.
 * The crowd is observed as main.js does: every drawn Full frame, `native` only while the
 * governor draws at full scale and pace, with triangles and draw calls that grow with its step.
 */
function run({ seconds, cost, moving = () => true, staged = true, enabled = true, ultra = false, vsync = 1000 / 60 }) {
  let t = 0;
  const stager = staged ? createDetailStager({ now: () => t }) : null;
  const gov = createFrameGovernor({ enabled, stager });
  const crowd = crowdHeadroom(stager);
  const budget = { triangles: 5615000, drawCalls: 7800 };
  const frames = [];
  let busyUntil = 0, lastDraw = null;
  const changes = [];   // every adaptive change, with or without a stager: [t, what, from, to]
  let was = { scale: 1, pace: 1, level: 0 };
  while (t < seconds * 1000) {
    t += vsync;
    if (t < busyUntil || !gov.shouldDraw(t)) continue;
    const c = cost(gov.scale, crowd.level, t);
    busyUntil = t + Math.max(vsync, Math.ceil(c / vsync) * vsync) - 0.01;
    const m = moving(t);
    frames.push({ t, scale: gov.scale, pace: gov.pace, level: crowd.level, moving: m });
    if (lastDraw !== null) {
      const native = gov.scale === 1 && gov.pace === 1;
      crowd.observe((t - lastDraw) / 1000, 3600000 + 250000 * crowd.level, 2600 + 60 * crowd.level, budget, native, ultra);
    }
    lastDraw = t;
    gov.frameDrawn(t, m);
    const now = { scale: gov.scale, pace: gov.pace, level: crowd.level };
    if (m) for (const k of ['scale', 'pace', 'level']) if (now[k] !== was[k]) changes.push([t, k, was[k], now[k]]);
    was = now;
  }
  return { frames, gov, crowd, stager, changes };
}
const inWindow = (changes, from, to) => changes.filter(([t]) => t >= from * 1000 && t < to * 1000).length;

// A machine on its boundary: holds 60 with no extra crowd at full scale (14 ms), not with a
// step of extra crowd (21 ms); fewer pixels pay for part of the frame (60 % fill-bound).
const boundary = (s, level) => (14 + 7 * level) * (0.4 + 0.6 * s * s);

ok('the detail stager: a raise waits on another controller\'s change and backs off after failing; shedding is never held', () => {
  let t = 0;
  const st = createDetailStager({ now: () => t });
  assert.equal(st.mayRaise('crowd'), true);
  st.changed('scale', 1, 0.9, 'adaptive');
  assert.equal(st.mayRaise('crowd'), false, 'another controller changed just now');
  assert.equal(st.mayRaise('scale'), false, 'its own wait after a lower');
  t = STAGER.cooldownMs;
  assert.equal(st.mayRaise('crowd'), true, 'the cooldown ran out');
  st.changed('crowd', 0, 1, 'adaptive');
  t += 1500;
  st.changed('crowd', 1, 0, 'adaptive');   // failed within reversalMs
  assert.equal(st.waitOf('crowd'), STAGER.cooldownMs * 2);
  for (let i = 0; i < 10; i++) { t += 100000; st.changed('crowd', 0, 1, 'adaptive'); t += 10; st.changed('crowd', 1, 0, 'adaptive'); }
  assert.ok(st.waitOf('crowd') <= STAGER.maxWaitMs, 'capped');
  const wait = st.waitOf('crowd');
  t += STAGER.calmMs * 2;
  assert.equal(st.waitOf('crowd'), Math.max(STAGER.cooldownMs, wait / 4), 'two calm stretches halve it twice');
  const before = st.report().things.crowd.fails;
  st.changed('crowd', 0, 1, 'rest'); st.changed('crowd', 1, 0, 'reset');
  assert.equal(st.report().things.crowd.fails, before, 'a return to neutral is never a failure');
  assert.equal(st.report().log.at(-1).why, 'reset', 'but it is in the log');
});

let before, after;
ok('on its boundary, without the stager the same machine see-saws (the defect this guards against)', () => {
  before = run({ seconds: 180, cost: boundary, staged: false });
  const late = inWindow(before.changes, 60, 180) / 2;
  console.log(`       without stager: ${late.toFixed(1)} adaptive changes a minute after the first`);
  assert.ok(late >= 20, `expected the unstaged pair to oscillate, got ${late}/min`);
});

ok('on its boundary, with the stager it settles: at most 6 adaptive changes a minute after the first', () => {
  after = run({ seconds: 180, cost: boundary });
  const late = inWindow(after.changes, 60, 180) / 2;
  console.log(`       with stager:    ${late.toFixed(1)} adaptive changes a minute after the first`);
  assert.ok(late <= 6, `${late}/min`);
  assert.ok(late * 4 <= inWindow(before.changes, 60, 180) / 2, 'at least four times calmer than without');
  const rep = after.stager.report(180000);
  assert.ok(rep.things.crowd.fails >= 1 && rep.things.crowd.wait > STAGER.cooldownMs, 'the crowd backed off its failing step');
});

ok('staging: no controller raises within the cooldown of another\'s adaptive change', () => {
  const log = after.stager.report(180000).log.filter((x) => x.why === 'adaptive');
  // The log keeps the last 64; check those, and the whole run's changes too.
  const all = after.changes.map(([t, k, from, to]) => ({ t, what: k === 'level' ? 'crowd' : k, up: k === 'pace' ? to < from : to > from }));
  for (const seq of [log.map((x) => ({ t: x.t, what: x.what, up: x.to > x.from })), all]) {
    for (let i = 1; i < seq.length; i++) {
      if (!seq[i].up) continue;
      for (let j = i - 1; j >= 0 && seq[i].t - seq[j].t < STAGER.cooldownMs; j--) {
        if (seq[j].what !== seq[i].what && seq[j].what !== 'pace' && seq[i].what !== 'pace') {
          assert.fail(`${seq[i].what} raised ${(seq[i].t - seq[j].t).toFixed(0)} ms after ${seq[j].what} changed`);
        }
      }
    }
  }
});

ok('a crowd step alone on its boundary (Ultra) backs off instead of changing every three seconds', () => {
  // Ultra: up under 30 ms, down over 40. The third step of extra crowd costs 20 ms more here.
  const windowOf = (h, ms) => { for (let i = 0; i < 1000 / ms; i++) h.observe(ms / 1000, 3600000, 2600, { triangles: 5615000, drawCalls: 7800 }, true, true); };
  const count = (staged) => {
    let t = 0, n = 0;
    const st = staged ? createDetailStager({ now: () => t }) : null;
    const h = crowdHeadroom(st);
    for (let s = 0; s < 180; s++) {
      const was = h.level;
      windowOf(h, h.level >= 3 ? 42 : 22);
      t += 1000;
      if (h.level !== was && s >= 60) n += 1;
    }
    return n / 2;
  };
  const un = count(false), st = count(true);
  console.log(`       crowd alone: ${un}/min without, ${st}/min with`);
  assert.ok(un >= 15 && st <= 3, `${un} → ${st}`);
});

// Dense entry also covers the governor's probe backoff (frame-governor.js probeMaxMs): on dev a
// device paced to 30 on a dense street was switched 30 -> 60 -> 30 every eight seconds (15 changes
// a minute measured on this cost); the last 30 s here allow at most four.
ok('dense entry: the load is shed within 1.5 s and motion is held, at Adaptive', () => {
  // A cheap street, then a dense one at 20 s that costs three times as much.
  const r = run({ seconds: 60, cost: (s, level, t) => (t < 20000 ? 8 : 26) * (0.3 + 0.7 * s * s) + 2 * level });
  const firstShed = r.changes.find(([t, k, from, to]) => t >= 20000 && (k === 'level' || k === 'pace' ? to !== from : to < from));
  assert.ok(firstShed && firstShed[0] - 20000 <= 1500, `first shed at ${firstShed?.[0]}`);
  const late = r.frames.filter((f) => f.t > 30000);
  const gaps = late.slice(1).map((f, i) => f.t - late[i].t);
  assert.ok(Math.max(...gaps) <= 1000 / 30 + 0.5, `a held frame rate after entry: worst gap ${Math.max(...gaps).toFixed(1)} ms`);
  assert.ok(inWindow(r.changes, 30, 60) <= 4, `settled: ${inWindow(r.changes, 30, 60)} changes in the last 30 s`);
});

ok('a fast turn: a 1.5 s spike is shed and fully recovered within 8 s, in at most 10 changes', () => {
  const r = run({ seconds: 40, cost: (s, level, t) => ((t > 10000 && t < 11500) ? 40 : 9) * (0.3 + 0.7 * s * s) + level });
  const end = r.frames.at(-1);
  assert.equal(end.scale, 1); assert.equal(end.pace, 1);
  const back = r.frames.find((f) => f.t > 11500 && f.scale === 1 && f.pace === 1);
  assert.ok(back && back.t - 11500 <= 8000, `recovered at ${back?.t}`);
  assert.ok(inWindow(r.changes, 10, 40) <= 10, `${inWindow(r.changes, 10, 40)} changes`);
});

ok('idle: a still camera is neutral at once and makes no adaptive transition, on a slow machine too', () => {
  const r = run({ seconds: 60, cost: (s) => 30 * s * s, moving: (t) => t < 15000 });
  const idle = r.frames.filter((f) => f.t > 15200);
  assert.ok(idle.every((f) => f.scale === 1 && f.pace === 1), 'neutral at rest');
  const log = r.stager.report(60000).log.filter((x) => x.t > 15200 && x.why === 'adaptive' && x.what !== 'crowd');
  assert.equal(log.length, 0, 'no governor change while idle');
  assert.ok(r.stager.report(60000).log.some((x) => x.why === 'rest'), 'the return to neutral is logged as a rest');
});

ok('Fixed: the governor never changes scale or pace; the crowd still settles on the boundary', () => {
  const r = run({ seconds: 180, cost: (s, level) => 20 + 12 * level, enabled: false, ultra: true });
  assert.ok(r.frames.every((f) => f.scale === 1 && f.pace === 1));
  assert.ok(inWindow(r.changes, 60, 180) / 2 <= 3, `${inWindow(r.changes, 60, 180) / 2}/min`);
});

ok('population: the crowd\'s step never goes under its tier\'s own, and the tier caps are untouched', () => {
  for (const r of [before, after]) assert.ok(r.frames.every((f) => f.level >= 0));
  assert.equal(JSON.stringify(CAPS), CAPS_BEFORE);
  const h = crowdHeadroom(createDetailStager({ now: () => 0 }));
  for (let i = 0; i < 20; i++) h.observe(0.1, 9e6, 9e3, { triangles: 5615000, drawCalls: 7800 }, false, false);
  assert.equal(h.level, 0, 'a starved machine stops at the tier itself');
});

ok('the speaker is posed every frame within talking reach on every tier and scale, and poseEveryAt is humans.js animateEvery', () => {
  for (const scale of [1, GOVERNOR.weakStillScale, GOVERNOR.weakScale]) {
    humans.setHumanPixelScale(scale);
    for (const tier of ['full', 'balanced', 'light']) {
      const budget = humans.humanPeopleBudget(tier);
      for (let d = 0; d < budget.animateM; d += 0.25) {
        assert.equal(poseEveryAt(d, budget), humans.animateEvery(d, tier), `${tier} ${scale} ${d} m`);
      }
      for (let d = 0; d <= 5; d += 0.25) assert.equal(poseEveryAt(d, budget), 1, `speaker at ${d} m, ${tier}, scale ${scale}`);
      assert.equal(poseEveryAt(budget.animateM + 1, budget), 0, 'past the posing range: not posed');
    }
  }
  humans.setHumanPixelScale(1);
});

console.log(`PASS — ${passed} detail-stager checks`);
