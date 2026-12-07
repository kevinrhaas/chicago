#!/usr/bin/env node
// T-4031 — Guide me: walking directions the visitor follows on foot (js/guide-me.js), handed the
// place by Go to and the Map through travel.js's 'guide' choice, drawn on the round map
// (navigation.js) and the Navigator's Map (apps/map-view.js), offered at a Jaunt stop
// (jaunt-panel.js), with its strings in English and Spanish. No browser.
//
//   node tools/test_guide_me.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  GUIDE, project, pointAlong, routeAhead, reading, bearingTo, cardinalOf, createGuide,
} from '../renderers/web/js/guide-me.js';
import { createTravel } from '../renderers/web/js/travel.js';
import { t } from '../renderers/web/js/strings/index.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

// ---- the polyline arithmetic ---------------------------------------------------------------
const L = [[0, 0], [0, 100], [80, 100]]; // north 100 m, then east 80 m
{
  const p = project(L, { e: 3, n: 40 });
  assert.equal(p.seg, 0); assert.ok(near(p.off, 3)); assert.ok(near(p.along, 40)); assert.ok(near(p.total, 180));
  const q = project(L, { e: 50, n: 96 });
  assert.equal(q.seg, 1, 'nearest the second leg'); assert.ok(near(q.along, 150)); assert.ok(near(q.off, 4));
  assert.deepEqual(pointAlong(L, 130), [30, 100]);
  assert.deepEqual(pointAlong(L, 999), [80, 100], 'clamped to the end');
  assert.deepEqual(pointAlong(L, -5), [0, 0], 'and to the start');
  assert.deepEqual(routeAhead(L, { e: 0, n: 40 }), [[0, 40], [0, 100], [80, 100]], 'on the line: from you, then on');
  assert.deepEqual(routeAhead(L, { e: 10, n: 40 }), [[10, 40], [0, 40], [0, 100], [80, 100]], 'off it: back to it first');
  assert.equal(bearingTo({ e: 0, n: 0 }, { e: 10, n: 0 }), 90);
  assert.equal(bearingTo([0, 0], [0, -1]), 180);
  assert.equal(cardinalOf(45, 'en'), 'NE');
  assert.equal(cardinalOf(292.5, 'en'), 'WNW');
  assert.equal(cardinalOf(292.5, 'es'), 'ONO', 'Spanish west is O');
}
// The chip's reading: along the line a little ahead, the turn relative to the way you face.
{
  const r = reading(L, { e: 0, n: 90, bearingDeg: 0 }, { e: 80, n: 100 });
  // 14 m ahead of n=90 on the line is the corner then 4 m east: up and a little right.
  assert.ok(r.bearing > 0 && r.bearing < 45, `ahead and a little right (${r.bearing})`);
  assert.ok(near(r.left_m, 90), 'what is left is measured along the way');
  const facingEast = reading(L, { e: 0, n: 90, bearingDeg: 90 }, { e: 80, n: 100 });
  assert.ok(facingEast.turn > 270, 'facing east, the arrow turns left of ahead');
  const lost = reading(L, { e: 40, n: 40, bearingDeg: 0 }, { e: 80, n: 100 });
  assert.ok(lost.proj.off > GUIDE.aheadM && near(lost.bearing, 270), 'well off the line, the arrow points back to it');
}

// ---- the controller --------------------------------------------------------------------------
function rig({ plan = (from, to) => ({ points: [[from.e, from.n], [from.e, to.n], [to.e, to.n]] }) } = {}) {
  const me = { e: 0, n: 0, bearingDeg: 0 };
  const said = [], changes = [], plans = [];
  const guide = createGuide({
    plan: (a, b) => { plans.push([a, b]); return plan(a, b); },
    where: () => ({ ...me }), say: (s) => said.push(s), onChange: (v) => changes.push(v), units: () => 'metric',
  });
  const step = (e, n, seconds = GUIDE.tickS) => { me.e = e; me.n = n; guide.update(seconds); };
  return { me, said, changes, plans, guide, step };
}
{
  const { guide, said, changes, plans, step } = rig();
  const callbacks = { token: { k: 1 }, arrived: 0, stopped: null, onArrive() { this.arrived++; }, onStop(r) { this.stopped = r; } };
  assert.equal(guide.active, false);
  assert.equal(guide.start({ e: 80, n: 100, label: 'Sauganash Hotel' }, callbacks), true);
  assert.equal(guide.active, true);
  assert.equal(plans.length, 1, 'planned once, by the planner a ride uses');
  assert.match(said.at(-1), /Guiding you to Sauganash Hotel/);
  assert.equal(changes.at(-1).label, 'Sauganash Hotel');
  assert.equal(changes.at(-1).distance, '180 m', 'the distance by the way, in the visitor\'s units');
  assert.equal(changes.at(-1).cardinal, 'N');
  assert.deepEqual(guide.routeAhead().at(-1), [80, 100], 'the maps get the way to its end');
  // Standing still, nothing is repainted: the maps and the chip already say it.
  const painted = changes.length;
  guide.update(GUIDE.tickS); guide.update(GUIDE.tickS);
  assert.equal(changes.length, painted, 'no repaint while the visitor stands still');
  // Walking the line: the reading follows, nothing is planned again.
  step(0, 50);
  assert.equal(changes.at(-1).distance, '130 m');
  assert.equal(plans.length, 1);
  // A step off the line round a post is not straying.
  step(9, 60); step(9, 62);
  assert.equal(plans.length, 1, 'within the stray distance');
  // Well off it, for a moment: planned again from here, and said once.
  step(40, 60); step(40, 60, 0.5); step(40, 60, 0.5); step(40, 60, 0.5); step(40, 60, 2);
  assert.equal(plans.length, 2, 'strayed: planned again');
  assert.deepEqual(plans[1][0], { e: 40, n: 60 }, 'from where the visitor stands');
  assert.equal(said.filter((s) => /New route/.test(s)).length, 1);
  assert.equal(changes.at(-1).replans, 1);
  // Arriving: cleared, the notice, the asker told.
  step(78, 99);
  assert.equal(guide.active, false);
  assert.equal(changes.at(-1), null, 'the chip and the maps are cleared');
  assert.equal(said.at(-1), 'Arrived · Sauganash Hotel');
  assert.equal(callbacks.arrived, 1);
  assert.equal(callbacks.stopped, null, 'arriving is not stopping');
  assert.deepEqual(guide.routeAhead(), []);
}
{
  // Cancelled by its key or Esc: cleared, said, and the asker told why.
  const { guide, said, changes } = rig();
  let why = null;
  guide.start({ e: 0, n: 300, label: 'Fort' }, { token: {}, onStop: (r) => { why = r.reason; } });
  assert.equal(guide.cancel('escape'), true);
  assert.equal(guide.active, false); assert.equal(changes.at(-1), null);
  assert.equal(said.at(-1), 'Guide me stopped'); assert.equal(why, 'escape');
  assert.equal(guide.cancel('escape'), false, 'nothing to cancel');
  // A new place replaces the old without a word of stopping.
  guide.start({ e: 0, n: 300, label: 'A' });
  guide.start({ e: 0, n: 400, label: 'B' });
  assert.equal(guide.target.label, 'B');
  assert.ok(!said.slice(-2).some((s) => /stopped/.test(s)));
}
{
  // Every year: no walking way (1812's river, a world past the planner's window) is the straight line.
  const { guide, said, changes } = rig({ plan: () => null });
  guide.start({ e: 0, n: 500, label: 'Kinzie house' });
  assert.match(said.at(-1), /No street way to Kinzie house/);
  assert.equal(changes.at(-1).straight, true);
  assert.deepEqual(guide.points, [[0, 0], [0, 500]]);
  // Already there: said, and nothing is drawn.
  const here = rig();
  let arrived = false;
  here.guide.start({ e: 2, n: 2, label: 'Here' }, { onArrive: () => { arrived = true; } });
  assert.equal(here.guide.active, false); assert.ok(arrived); assert.match(here.said.at(-1), /You are at Here/);
}
{
  // A throwing planner never takes the page down: it guides by the straight line.
  const { guide } = rig({ plan: () => { throw new Error('grid'); } });
  assert.equal(guide.start({ e: 0, n: 50, label: 'X' }), true);
  assert.equal(guide.view.straight, true);
}

// ---- travel.js: the 'guide' choice moves nothing and hands over the walking stand ------------
{
  const walker = { state: { e: 0, n: 0, flying: false }, resettle() {} };
  const handed = [];
  const standModes = [];
  const travel = createTravel({ walker, intent: {}, settings: {}, structurePosition: () => ({ e: 100, n: 0 }),
    standFor: (id, o) => { standModes.push(o.mode); return { e: 90, n: 5 }; },
    teleport: () => { throw new Error('Guide me never teleports'); }, frame: () => { throw new Error('nor frames'); }, setFly() {},
    guideTo: (target, to, callbacks) => { handed.push({ target, to, callbacks }); return true; } });
  assert.equal(travel.setMode('guide'), 'guide', 'a mode the controller keeps');
  assert.equal(travel.go({ kind: 'structure', id: 'sauganash_hotel', label: 'Sauganash Hotel' }), true);
  assert.equal(handed.length, 1);
  assert.deepEqual(handed[0].to, { e: 90, n: 5 }, 'the stand a walk would end at');
  assert.deepEqual(standModes, ['walk'], 'asked for on foot');
  assert.equal(travel.state.phase, 'idle', 'nothing rides');
  assert.deepEqual(walker.state, { e: 0, n: 0, flying: false }, 'and nothing moves');
  // A point (a junction, a photo's spot) is handed as itself.
  travel.go({ kind: 'intersection', local_e: 12, local_n: -4, label: 'Lake and Clark' });
  assert.deepEqual(handed[1].to, { e: 12, n: -4 });
  // Without a guide to hand to, the choice falls back to Teleport rather than doing nothing.
  let teleported = false;
  const bare = createTravel({ walker, intent: {}, settings: {}, teleport: () => { teleported = true; }, setFly() {} });
  bare.setMode('guide');
  assert.equal(bare.go({ kind: 'intersection', local_e: 3, local_n: 3 }), true);
  assert.ok(teleported);
}

// ---- strings: English, and every key in Spanish --------------------------------------------
{
  assert.equal(t('guideme.arrived', { place: 'Fort' }), 'Arrived · Fort');
  const en = (await import('../renderers/web/js/strings/guide-me.js')).default;
  const es = (await import('../renderers/web/js/strings/es/sections.js')).default.guideme;
  assert.deepEqual(Object.keys(es).sort(), Object.keys(en).sort(), 'every Guide me string is in Spanish');
  for (const [k, v] of Object.entries(en)) {
    const holes = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
    assert.equal(holes(es[k]), holes(v), `${k}: the same placeholders`);
  }
  const text = (await import('../renderers/web/js/strings/es/text.js')).default;
  assert.equal(text['Guide me'], 'Guíame', 'the Move choice in Spanish');
}

// ---- where it is offered and drawn (the wiring, read from the source) ------------------------
{
  const html = read('renderers/web/index.html');
  assert.match(html, /data-arrive="guide"[^>]*>Guide me</, 'Move offers Guide me beside Teleport, Ride there and Fly over');
  const nav = read('renderers/web/js/navigation.js');
  assert.match(nav, /function paintMap\(\)[\s\S]*?strokeGuide\(ctx/, 'the round map draws the way');
  assert.match(nav, /function paintFull\(\)[\s\S]*?strokeGuide\(fullCtx/, 'and the whole-field pop-out');
  const map = read('renderers/web/js/apps/map-view.js');
  assert.match(map, /guideRoute[\s\S]*?drawGuide/, 'the Navigator\'s Map draws it');
  assert.match(map, /nav-map-guide/, 'and offers Guide me beside Go');
  const panel = read('renderers/web/js/jaunt-panel.js');
  assert.match(panel, /actions\.guideAhead\?\.\(state\)[\s\S]*?dataset\.action = 'guide'/, 'a Jaunt stop offers Guide me to the next stop');
  const main = read('renderers/web/js/main.js');
  assert.match(main, /guideTo: \(target, to, callbacks\) => guideMe\.start/, 'travel hands the place to the guide');
  assert.match(main, /e\.key !== 'Escape'[\s\S]{0,400}guideMe\.cancel\('escape'\)/, 'Esc (B on a controller) clears it');
  assert.match(main, /guideMe\.update\(frameDt\)/, 'it follows the visitor each frame');
  // No frame cost beyond the maps: the guide adds nothing to the 3-D scene.
  const src = read('renderers/web/js/guide-me.js');
  assert.ok(!/three|THREE|scene\.add/.test(src), 'nothing in the 3-D scene');
}

console.log('test_guide_me: the planner\'s walking way drawn on both maps, the chip along it, re-planned on straying, cleared on arrival, key or Esc; Move, Map and Jaunt stops offer it; English and Spanish');
