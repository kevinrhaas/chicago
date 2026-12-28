// SPDX-License-Identifier: GPL-3.0-or-later
// T-4109 (the owner, 2026-12-08: "a person walks through a horse ... fix people walking through
// horses overall"): renderers/web/js/team-bodies.js gathers every year's horse teams, and the
// people on foot keep out of them. With stand-in teams and figures, frame by frame:
//   - a team's pace is read along its own heading from where it was; a jump is not a pace;
//   - walkers crossing a team's road wait at its edge for it to go by, then cross (humans.js
//     keepOff's rule, played here as it is there: a step whose point ahead goes in is not taken);
//   - someone standing in the road steps out of a team's way, to the nearer side or, a wall
//     there, the other, and no drawn body is ever in a horse or the vehicle;
//   - a walker walks round a standing team, and a push of the spacing pass never puts anyone in one;
//   - one who can step nowhere is listed for the team to wait for.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const here = new URL('../', import.meta.url);
const data = (text) => `data:text/javascript;base64,${Buffer.from(text).toString('base64')}`;
const js = async (name) => fs.readFile(new URL(`renderers/web/js/${name}`, here), 'utf8');
const { createTeamBodies, KEEP_M, MOVING_M_S } = await import(data(await js('team-bodies.js')));
const { createHumanSpacing, BODY_R_M } = await import(data(await js('human-spacing.js')));
/** humans.js KEEP_OFF_AHEAD_M (that module needs three.js, so not imported bare here). */
const KEEP_OFF_AHEAD_M_FOR_TEST = 0.6;

// The 1871 farm-box team (data/transport rows): two horses and the wagon, x left, z ahead.
const ENV = [-1.05, -2.6, 1.05, 4.4];
const DT = 1 / 30;
// The transport frame: ahead is (sin yaw, -cos yaw); a team heading north has yaw = PI.
const NORTH = Math.PI, EAST = Math.PI / 2;

function figure(id, e, n, extra = {}) {
  const a = { id, e, n, heading: 0, state: 'standing', indoors: false, inRange: true, path: null, standY: null,
    spaceE: 0, spaceN: 0, root: { visible: true }, place() {}, ...extra };
  return a;
}
const drawn = (a) => ({ e: a.e + a.spaceE, n: a.n + a.spaceN });
/** A walker along a line at 1.3 m/s, by humans.js keepOff's rule (refusedStep). */
function walkOn(a, keepOff, dt, to) {
  const de = to.e - a.e, dn = to.n - a.n, L = Math.hypot(de, dn);
  if (L < 1e-3) { a.state = 'standing'; return; }
  const step = Math.min(L, 1.3 * dt), ne = a.e + de / L * step, nn = a.n + dn / L * step;
  a.heading = (Math.atan2(de, dn) * 180 / Math.PI + 360) % 360;
  if (keepOff.step(ne + de / L * KEEP_OFF_AHEAD_M_FOR_TEST, nn + dn / L * KEEP_OFF_AHEAD_M_FOR_TEST, a.e, a.n)) { a.waited = (a.waited ?? 0) + dt; a.waitingFor = 'way'; return; }
  a.waitingFor = null;
  a.e = ne; a.n = nn;
}
/** Whether a drawn body reaches into the team's own body (horses, pole, vehicle). */
function overlaps(team, p) {
  const c = Math.cos(team.yaw), s = Math.sin(team.yaw), de = p.e - team.e, dn = p.n - team.n;
  const x = c * de + s * dn, z = s * de - c * dn;
  return x > ENV[0] - BODY_R_M + 0.02 && x < ENV[2] + BODY_R_M - 0.02 && z > ENV[1] - BODY_R_M + 0.02 && z < ENV[3] + BODY_R_M - 0.02;
}

const report = [];
// ── the pace along its heading, and a jump is no pace ──
{
  const t = { id: 'a', e: 0, n: 0, yaw: NORTH, env: ENV };
  const tb = createTeamBodies({ sources: () => [t] });
  tb.update(DT);
  for (let i = 0; i < 30; i++) { t.n += 3 * DT; tb.update(DT); }
  const b = tb.list[0];
  assert(b.moving && Math.abs(b.v - 3) < 0.1, `a team driven north at 3 m/s reads ${b.v.toFixed(2)} m/s ahead`);
  assert(tb.at(0, t.n + ENV[3] + 3), 'the road ahead of it is in its way');
  assert(!tb.at(3, t.n), 'beside it is not');
  t.n += 50; tb.update(DT);
  assert(Math.abs(tb.list[0].v - 3) < 0.1, 'a team put somewhere keeps the pace it had, not a 1,500 m/s one');
  for (let i = 0; i < 60; i++) tb.update(DT);
  assert(!tb.list[0].moving && !tb.at(0, t.n + 6), `a team standing (${tb.list[0].v.toFixed(2)} m/s) is a body only`);
  assert(tb.blocks(0, t.n, BODY_R_M) && !tb.blocks(0, t.n + 6, BODY_R_M), 'and its body still blocks');
  assert(MOVING_M_S < 0.5 && KEEP_M >= BODY_R_M, 'constants');
}

// ── walkers crossing a team's road wait for it; a stander in the road steps out; nobody in a horse ──
for (const [label, speed] of [['walk', 1.6], ['trot', 3.2], ['gallop (a fire engine)', 5.5]]) {
  const team = { id: 'engine', e: 0, n: -30, yaw: NORTH, env: ENV };
  const tb = createTeamBodies({ sources: () => [team] });
  const keepOff = { step: (e, n, fe, fn) => tb.stepInto(e, n, fe, fn) };
  // Crossing the road (x from -6 to 6) at different moments, both ways; standing in it; one by the walk.
  const walkers = [];
  for (let k = 0; k < 8; k++) walkers.push(figure(`w${k}`, k % 2 ? 6 : -6, -10 + k * 3, { state: 'walking', goal: { e: k % 2 ? -6 : 6, n: -10 + k * 3 } }));
  const standers = [figure('s0', 0.2, 5), figure('s1', -0.6, 12), figure('s2', 0.9, 20)];
  const all = [...walkers, ...standers];
  // A wall (a building front) just east of the team for s2's stretch: s2 must go west.
  const blockedAt = (e, n) => e >= 1.3 && n > 15 && n < 25;
  const sp = createHumanSpacing({ humans: { actors: all, shown: true }, teams: tb, blockedAt });
  let worst = 0, worstAt = '', frames = 0;
  for (let f = 0; f < 30 * 40; f++) {
    team.n += speed * DT;
    tb.update(DT);
    for (const w of walkers) { walkOn(w, keepOff, DT, w.goal); if (w.state === 'standing') { w.goal = { e: -w.goal.e, n: w.goal.n }; w.state = 'walking'; } }
    sp.update(DT);
    frames++;
    for (const a of all) {
      if (overlaps(team, drawn(a))) { worst++; worstAt ||= `${a.id} at frame ${f}, ${drawn(a).e.toFixed(2)},${drawn(a).n.toFixed(2)} (team at ${team.n.toFixed(2)})`; }
    }
  }
  assert.equal(worst, 0, `${label}: a body in the team (${worstAt})`);
  const waited = walkers.filter((w) => w.waited > 0).length;
  assert(waited >= 2, `${label}: walkers waited for it (${waited})`);
  assert(drawn(standers[2]).e < 0, `${label}: the one with a wall beside them stepped the other way (${drawn(standers[2]).e.toFixed(2)})`);
  for (const s of standers) assert(Math.hypot(s.spaceE, s.spaceN) <= 3.5 + 1e-6, `${label}: ${s.id} stepped no further than needed`);
  report.push(`${label}: ${frames} frames, ${waited} walkers waited, 3 standers stepped aside`);
}

// ── a walker walks round a standing team; the spacing pass never pushes anyone into one ──
{
  const team = { id: 'dray', e: 0, n: 0, yaw: EAST, env: ENV };       // standing across the walker's way, facing east
  const tb = createTeamBodies({ sources: () => [team] });
  const w = figure('w', 0.3, -10, { state: 'walking', goal: { e: 0.3, n: 40 } });
  const a = figure('a', 1.3, -1.5), b = figure('b', 1.3, -1.5);            // two on a point by its side
  const sp = createHumanSpacing({ humans: { actors: [w, a, b], shown: true }, teams: tb });
  let into = 0, at = '';
  for (let f = 0; f < 30 * 20; f++) {
    tb.update(DT);
    walkOn(w, { step: (e, n, fe, fn) => tb.stepInto(e, n, fe, fn) }, DT, w.goal);
    sp.update(DT);
    for (const x of [w, a, b]) if (overlaps(team, drawn(x))) { into++; at ||= `${x.id} frame ${f} ${drawn(x).e.toFixed(2)},${drawn(x).n.toFixed(2)}`; }
  }
  assert.equal(into, 0, `a body in the standing team (${at})`);
  assert(w.n > 9.9, `the walker got past it (${w.n.toFixed(2)})`);
  assert(Math.hypot(w.spaceE, w.spaceN) < 0.5, `and let the step round go again (${Math.hypot(w.spaceE, w.spaceN).toFixed(2)})`);
  report.push('a walker round a standing team, none pushed into it');
}

// ── T-4320: just into a standing team's front corner, they step out by its nearest side ──
{
  const team = { id: 'carriage', e: 0, n: 0, yaw: NORTH, env: ENV };    // facing north, its horses' heads at n 4.4
  const tb = createTeamBodies({ sources: () => [team] });
  tb.update(DT);
  assert.equal(tb.outOf(3, 0, BODY_R_M), null, 'clear of it, there is nothing to step out of');
  const [q] = tb.outOf(-1.2, 1, BODY_R_M);
  assert(q.e < -1.05 - BODY_R_M && Math.abs(q.n - 1) < 1e-9, `out by the near side (${q.e.toFixed(2)},${q.n.toFixed(2)})`);
  assert(!tb.blocks(q.e, q.n, BODY_R_M), 'and clear of it there');
  // Their own way runs down the far side of it (e 2), and they are round its near front corner:
  // drawn back toward that way, they went across the horses' heads.
  const w = figure('w', 2, 4.5, { state: 'walking', heading: 180, spaceE: -3.25 });
  const sp = createHumanSpacing({ humans: { actors: [w], shown: true }, teams: tb });
  let worst = 0;
  for (let f = 0; f < 30; f++) { tb.update(DT); sp.update(DT); if (tb.blocks(drawn(w).e, drawn(w).n, BODY_R_M - 0.06)) worst++; }
  assert.equal(worst, 0, 'never taken into the horses');
  report.push('out of a standing team by its nearest side');
}

// ── one who can step nowhere is listed for the team to wait for ──
{
  const team = { id: 'cart', e: 0, n: -10, yaw: NORTH, env: ENV };
  const tb = createTeamBodies({ sources: () => [team] });
  const s = figure('s', 0, 3);
  const sp = createHumanSpacing({ humans: { actors: [s], shown: true }, teams: tb, blockedAt: (e) => Math.abs(e) > 0.5 });   // an alley
  for (let f = 0; f < 60; f++) { team.n += 3 * DT; tb.update(DT); sp.update(DT); }
  assert.deepEqual(sp.inTeamsWay().map((x) => x.id), ['s'], 'in an alley, the stander is listed for the team');
  report.push('one stuck in an alley is waited for');
}
console.log(`team bodies: ${report.join('; ')}: PASS`);
