// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4315 (People H30): each foot on the real ground under it.
 *
 *   - heel and toe traced over the real ground queries, both ways, for four bodies (a man, a maid,
 *     a boy, the 1812 private): Kimball's 1904 front stoop (nine 0.16 m risers, treads as shallow
 *     as 0.20 m), the steepest even 1812 river bank near the wharf, and the highest 1871 plank-walk
 *     edge near the Sherman House corner. A planted (loaded) shoe's gap and penetration stay at
 *     most 10 mm at the 95th percentile, and the figure's root never moves more than 40 mm in one
 *     60 Hz frame (tools/qa_human_ground_trace.mjs, the same trace a reviewer reruns);
 *   - round 2: across that bank too (along its contour), and the worst single frame as well as the
 *     95th percentile: a planted shoe never more than 10 mm into the ground at any frame (the
 *     stoop's 133 mm toe dip at impact), a swinging one never more than 35 mm (a toe brushing a
 *     nosing for a frame); and stopped at the end of each trace, a stander's two soles each on the
 *     ground under it within 10 mm (the 1812 bank's 69 mm, a heel sunk on the downhill side);
 *   - round 2: a hand standing on a deck, heeled, heaving and under way (fleet-helm.js: his ground
 *     query is the river bed, his deck handed on as a matrix): he takes no step, his feet drift
 *     less than 10 mm over her deck, and each sole stays within 10 mm of it;
 *   - a crowd walker's ground, read every 0.6 m, looks along its way, so it is never left a plank's
 *     height under a raised walk it has stepped onto between reads (crowd.js groundReadAhead);
 *   - a figure joining a walked path (or stopped off it) eases to the path's height a step at a
 *     time, and a stopped one settles there; it never jumps 0.23 m in a frame (humans.js standOn,
 *     the Pullman groom's drop of PR 2685);
 *   - the 1812 Errands runner's covered-way stop stands on the ground by the sally port, in every
 *     telling, not in the air above the fort.
 *
 *   node tools/test_human_ground_trace.mjs
 *
 * The Pullman groom's walk is traced by tools/qa_human_ground_trace.mjs (his mark sat on the
 * conservatory's floor, 2 m over the yard; it is in the yard now). Not traced here: walking on a moving deck (no figure walks
 * one: fleet-helm.js stands its hands), and running. Node evidence only: device review is open.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { register } from 'node:module';
import { loadTerrain, city1871Ground, plankEdge } from './human_ground_trace.mjs';

const root = new URL('../', import.meta.url);
let checks = 0;
const ok = (cond, msg) => { assert(cond, msg); checks += 1; };

// ---- 1. Heel and toe over real ground ----
const LIMIT_MM = 10, DROP_MM = 40, SWING_MM = 35;
const BODIES = ['glessner_john_j_1904', 'reynolds_mary_1904_maid', 'child_boy_1904', 'private_first_infantry_1812'];
const out = execFileSync(process.execPath, [new URL('qa_human_ground_trace.mjs', import.meta.url).pathname,
  '--bodies', BODIES.join(','), '--fixtures', 'treads,slope,plank,cross'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 });
const rows = out.split('\n').filter(l => /\t(up|down)\t/.test(l)).map((l) => {
  const [asset, fixture, dir, samples, gapP95, gapMax, penP95, penMax, stanceMax, swingMax, drop, standN, standGap, standPen] = l.split('\t');
  return { asset, fixture, dir, samples: +samples, gapP95: +gapP95, gapMax: +gapMax, penP95: +penP95, penMax: +penMax, stanceMax: +stanceMax, swingMax: +swingMax, drop: +drop,
    standN: +standN, standGap: +standGap, standPen: +standPen };
});
ok(rows.length === BODIES.length * 4 * 2, `every body over every fixture both ways (${rows.length} rows)`);
ok(rows.some(r => r.fixture === 'treads-1904-kimball-stoop'), 'the stoop is traced');
const slope = rows.find(r => r.fixture.startsWith('slope-1812-bank-'))?.fixture;
ok(slope && Number(slope.match(/(\d+)pct/)[1]) >= 15, `the 1812 bank is a real slope (${slope})`);
const cross = rows.find(r => r.fixture.startsWith('cross-1812-bank-'))?.fixture;
ok(cross && Number(cross.match(/(\d+)pct/)[1]) >= 15, `walked across the 1812 bank too (${cross})`);
const plank = rows.find(r => r.fixture.startsWith('plank-1871-'))?.fixture;
ok(plank && Number(plank.match(/(\d+)cm/)[1]) >= 10, `the 1871 plank edge is a real rise (${plank})`);
for (const r of rows) {
  const at = `${r.asset} ${r.fixture} ${r.dir}`;
  ok(r.samples >= 60, `${at}: enough planted frames (${r.samples})`);
  ok(r.gapP95 <= LIMIT_MM, `${at}: a planted shoe's gap p95 ${r.gapP95} mm <= ${LIMIT_MM}`);
  ok(r.penP95 <= LIMIT_MM, `${at}: a planted shoe's penetration p95 ${r.penP95} mm <= ${LIMIT_MM}`);
  ok(r.drop <= DROP_MM, `${at}: the root's largest one-frame move ${r.drop} mm <= ${DROP_MM}`);
  ok(r.stanceMax <= LIMIT_MM, `${at}: a planted shoe never more than ${LIMIT_MM} mm in, any frame (${r.stanceMax} mm)`);
  ok(r.swingMax <= SWING_MM, `${at}: a swinging shoe never more than ${SWING_MM} mm in (${r.swingMax} mm)`);
  ok(r.standN >= 60, `${at}: stopped and standing at the end (${r.standN} frames)`);
  ok(r.standGap <= LIMIT_MM && r.standPen <= LIMIT_MM, `${at}: standing, each sole on its ground (gap ${r.standGap}, penetration ${r.standPen} mm <= ${LIMIT_MM})`);
}

// The same bodies under other numbers: where the feet fall on the treads differs from one person
// to the next (their own step, stride and phase). Before round 3 two maids in twelve and two boys
// in eighteen struck a riser with the back of the heel going down, 143-155 mm, and three boys cut
// 52-53 mm into the nosing they were leaving; none of 64 does now. Those seven, held here.
for (const [body, ids] of [['reynolds_mary_1904_maid', '2,5'], ['child_boy_1904', '1,2,5,8,13']]) {
  const text = execFileSync(process.execPath, [new URL('qa_human_ground_trace.mjs', import.meta.url).pathname,
    '--bodies', body, '--fixtures', 'treads', '--ids', ids], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 });
  const lines = text.split('\n').filter(l => /\t(up|down)\t/.test(l)).map(l => l.split('\t'));
  ok(lines.length === ids.split(',').length * 2, `${body} #${ids}: each up and down the stoop`);
  for (const [who, , dir, , , , , , stanceMax, swingMax, drop] of lines) {
    ok(+stanceMax <= LIMIT_MM, `${who} ${dir} the stoop: a planted shoe never more than ${LIMIT_MM} mm in (${stanceMax} mm)`);
    ok(+swingMax <= SWING_MM, `${who} ${dir} the stoop: a swinging shoe never more than ${SWING_MM} mm in (${swingMax} mm)`);
    ok(+drop <= DROP_MM, `${who} ${dir} the stoop: the root's largest one-frame move ${drop} mm`);
  }
}

// ---- 1b. A hand standing on a deck, heeled, heaving, under way ----
const deckOut = execFileSync(process.execPath, [new URL('qa_human_ground_trace.mjs', import.meta.url).pathname,
  '--bodies', BODIES.join(','), '--deck'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 });
const decks = deckOut.split('\n').filter(l => /\tdeck\t/.test(l)).map((l) => {
  const [asset, id, , frames, steps, drift, gap, pen] = l.split('\t');
  return { asset, id, frames: +frames, steps: +steps, drift: +drift, gap: +gap, pen: +pen };
});
ok(decks.length === BODIES.length * 2 && decks.some(d => d.id === 'deck-under-way'), `every body on a deck under way and moored (${decks.length} rows)`);
for (const d of decks) {
  const at = `${d.asset} ${d.id}`;
  ok(d.frames >= 300 && d.steps === 0, `${at}: stands, no step taken over ${d.frames} frames`);
  ok(d.drift < LIMIT_MM, `${at}: his feet stay where they stand on her deck (${d.drift} mm)`);
  ok(d.gap <= LIMIT_MM && d.pen <= LIMIT_MM, `${at}: each sole on her deck (gap ${d.gap}, penetration ${d.pen} mm <= ${LIMIT_MM})`);
}
const helm = fs.readFileSync(new URL('renderers/web/js/fleet-helm.js', root), 'utf8');
ok(/h\.actor\.deck = m\b/.test(helm), 'fleet-helm hands each hand her deck as she is drawn');

// ---- 2. A crowd walker's read ground looks ahead over a raised walk ----
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
  if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
  return next(s, c);
}`)}`, import.meta.url);
const { groundReadAhead, GROUND_AHEAD_FLAT_M } = await import('../renderers/web/js/crowd.js');
const t1871 = loadTerrain('e1871_prefire'), city = city1871Ground(t1871), edge = plankEdge(city, 120, 40);
ok(edge && edge.points.length >= 2, 'a real 1871 plank edge to walk over');
const [a, b] = [edge.points[0], edge.points[edge.points.length - 1]];
const sunk = (ahead) => {
  // Walk a to b and back in 5 cm steps, reading the ground every 0.6 m as crowd.js does.
  let worst = 0;
  for (const [p, q] of [[a, b], [b, a]]) {
    const len = Math.hypot(q.e - p.e, q.n - p.n);
    let read = null, readAt = -Infinity, last = null;
    for (let s = 0; s <= len; s += 0.05) {
      const e = p.e + (q.e - p.e) * s / len, n = p.n + (q.n - p.n) * s / len;
      if (s - readAt >= 0.6) {
        read = ahead && last ? groundReadAhead(city.heightAt, e, n, last.e, last.n, 0.6) : city.heightAt(e, n);
        last = { e, n }; readAt = s;
      }
      worst = Math.max(worst, city.heightAt(e, n) - read);
    }
  }
  return worst;
};
const before = sunk(false), after = sunk(true);
ok(before > 0.1, `reading only where it stands, a walker is left ${before.toFixed(3)} m under the plank walk (the fault)`);
ok(after <= GROUND_AHEAD_FLAT_M + 1e-6, `reading ahead, never more than ${GROUND_AHEAD_FLAT_M} m under it (${after.toFixed(3)} m)`);
ok(groundReadAhead((e) => (e >= 10 ? 0.18 : 0), 10.4, 0, 11, 0, 0.6) === 0.18, 'stepping down, the read keeps the walk it is on until it is off it');

// ---- 3. Joining a walked path eases, and a stopped figure settles ----
const { HumanActor, STEP_MAX_M, STEP_RUN_M, STEP_CREEP_M } = await import('../renderers/web/js/humans.js');
const instance = { id: 'hi_test', person_id: 'test', appearance: { asset_id: 'none' },
  placement: { local_e: 0, local_n: 0, heading_deg: 90 }, behaviour: { state: 'standing' }, animation: { clip: 'idle' } };
const actor = new HumanActor({ instance, assets: {}, heightAt: () => 0 });
actor.root.visible = true; actor.inRange = true;
ok(actor.standOn(0, 0, 0) === 0, 'first stand: on its height');
let y = 0, e = 0, worst = 0;
for (let k = 0; k < 4; k++) { e += 0.02; const next = actor.standOn(e, 0, 0.23); worst = Math.max(worst, next - y); y = next; }
ok(worst <= Math.max(0.02 * STEP_MAX_M / STEP_RUN_M, STEP_CREEP_M) + 1e-9, `joining a path 0.23 m up, at most a step's rise a frame (${worst.toFixed(3)} m)`);
ok(y < 0.23 - 0.05, 'not there yet after four short frames');
ok(actor.stepped.off === true, 'it knows it is off the path height');
for (let k = 0; k < 40 && actor.stepped.off; k++) { const next = actor.standOn(e, 0, 0.23); worst = Math.max(worst, next - y); y = next; }
ok(Math.abs(y - 0.23) < 1e-6 && !actor.stepped.off, `stopped, it settles on the path (${y.toFixed(3)} m)`);
ok(worst <= Math.max(0.02 * STEP_MAX_M / STEP_RUN_M, STEP_CREEP_M) + 1e-9, 'and never by more than a step a frame on the way');
const src = fs.readFileSync(new URL('renderers/web/js/humans.js', root), 'utf8');
ok(/this\.stepped\?\.off && this\.state !== 'walking'\) this\.place\(\)/.test(src), 'a stopped figure off its height is placed every frame until it settles');

// ---- 4. The 1812 runner stands on the ground at the covered way ----
const scene = JSON.parse(fs.readFileSync(new URL('data/scenes/1812.json', root), 'utf8'));
const anchors = new Map(scene.anchors.map(x => [x.id, x]));
const tellings = fs.readdirSync(new URL('data/jaunts/', root)).filter(f => /^errands-before-the-march.*\.json$/.test(f));
ok(tellings.length === 5, `five tellings of Errands before the March (${tellings.length})`);
for (const f of tellings) {
  const j = JSON.parse(fs.readFileSync(new URL(`data/jaunts/${f}`, root), 'utf8'));
  const stop = j.stops.find(s => s.id === 'covered-way');
  ok(stop, `${f}: has the covered-way stop`);
  const anchor = anchors.get(stop.destination.id);
  ok(anchor && anchor.altitude_m == null, `${f}: the covered-way stop's anchor ${stop.destination.id} is on the ground`);
  ok(!/above the fort/i.test(stop.text), `${f}: its words no longer put the visitor above the fort`);
}
console.log(`test_human_ground_trace: ${checks} checks passed`);
