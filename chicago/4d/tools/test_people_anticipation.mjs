// SPDX-License-Identifier: GPL-3.0-or-later
// T-4320 (People H35, "Anticipate other people and transport"): 100 seeded crossings against the
// real avoidance code, frame by frame at 30 Hz:
//   - renderers/web/js/human-spacing.js (the spacing pass, giveWay, the visitor, the teams);
//   - renderers/web/js/team-bodies.js (every horse team's body, pace and road ahead);
//   - humans.js's walk, played here as it is there (it needs three.js, so not imported bare):
//     a path's bearing turned toward at PATH_TURN_DEG_S, the pace cut while facing well off the
//     way (PATH_STAND_TURN_DEG), a step into a moving team's way refused (keepOff, T-4109), the
//     walk's own `paceK` (the spacing pass's slowing, T-4320) and a sill's heights (standY);
//   - a doorway's way one way at a time, as far as coming out goes (human-days.js exitBy waits for
//     wayFree, T-3524): nobody comes out while someone is on the way in. Not played (so these are
//     harder than the town, not easier): one going in waiting aside of the foot while someone is on
//     the way out (enterBy, T-4321), and followers the same way held PASSAGE.follow_s apart.
// Three fixtures, seeded: the garrison door (1812's commanding officer's quarters and 1835's
// barracks, their doors from data/humans/doors_*.json: people out of the door one after another,
// in at it, children standing by it, passers along the front); a busy 1871 street (a horse car and
// a wagon, both sidewalks walked both ways, people crossing the road, people standing at the
// kerb); and Prairie Avenue 1904 (a brougham at a trot, a carriage standing at the kerb with the
// household walking out to it, a family talking on the walk, passers, a maid crossing the road).
// The visitor on foot walks or stands in most of them.
// Measured, as the ticket's acceptance asks:
//   - overlap: two bodies (0.3 m each), a body and the visitor (0.34 m), or a body and a team's
//     own body, into each other by more than OVERLAP_M for more than OVERLAP_S;
//   - stand-off: someone on a walk whose drawn body has got nowhere (STANDOFF_M) for STANDOFF_S;
//   - skating: a walker whose drawn body moves more than SKATE_DEG off where it faces, faster than
//     SKATE_M_S across it, for more than SKATE_S; someone standing whose drawn body slides faster
//     than SKATE_M_S for more than SKATE_S (a stander has no steps under them), except one the
//     visitor keeps pressing into, who steps aside at STANDER_RATE_M_S (T-3553, owner-approved)
//     with human-gait.js's shuffle under them: that is tallied apart (`shuffled`, seconds).
// The visitor is walker.js's own: held off every drawn body and slid round it (clearOfBodies, run
// from walker.js's source), pressing on (main.js `pressing`) while held off someone.
// What this cannot see (stated in the report): the drawn pose, the feet, the gait's own slip, the
// renderer's frame pacing. It is the motion the spacing pass hands the renderer, nothing more.
//
//   node tools/test_people_anticipation.mjs                 the gate: no more events than CEILING
//   node tools/test_people_anticipation.mjs --report        every event, and the tallies
//   node tools/test_people_anticipation.mjs --spacing <f>   another human-spacing.js (a before run)
//   node tools/test_people_anticipation.mjs --json <f>      the results as JSON (evidence)
//   node tools/test_people_anticipation.mjs --trace 142 --json <f>   every drawn position at 30 Hz
//   node tools/test_people_anticipation.mjs --from <n> --report   100 other crossings (seeds 1000+n..),
//                                                           not gated: how the gate's own 100 hold up
//                                                           beyond the crossings the code was tuned on
//   ... --reciprocal   with each walker taking half of a shared turn (T-4698; not gated)
//   ... --hz 60        at another frame rate (not gated)
//   ... --fair         open paving at a fair, walkers from every side (fairCourt), instead of the three
import fs from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const here = new URL('../', import.meta.url);
const data = (text) => `data:text/javascript;base64,${Buffer.from(text).toString('base64')}`;
const js = async (name) => fs.readFile(new URL(`renderers/web/js/${name}`, here), 'utf8');
const argv = process.argv.slice(2);
const opt = (k) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : null);
const spacingFile = opt('--spacing');
const spacingSrc = spacingFile ? await fs.readFile(spacingFile, 'utf8') : await js('human-spacing.js');
const spacingMod = await import(data(spacingSrc));
const { createHumanSpacing, BODY_R_M } = spacingMod;
const STANDER_RATE_M_S = spacingMod.STANDER_RATE_M_S ?? 0.6;
const { createTeamBodies } = await import(data(await js('team-bodies.js')));
// walker.js clearOfBodies, the visitor's own slide round people (walker.js needs three.js, so its
// pure function is taken from its source and run as it is there).
const clearOfBodies = (() => {
  const src = readFileSync(new URL('renderers/web/js/walker.js', here), 'utf8');
  const at = src.indexOf('export function clearOfBodies(');
  const body = src.slice(at, src.indexOf('\n}\n', at) + 2).replace('export function', 'function');
  return new Function(`${body}; return clearOfBodies;`)();
})();
const doors1812 = JSON.parse(await fs.readFile(new URL('data/humans/doors_1812.json', here), 'utf8'));
const doors1835 = JSON.parse(await fs.readFile(new URL('data/humans/doors_1835.json', here), 'utf8'));

// humans.js, as it is there (it needs three.js, so not imported bare): kept equal by the check below.
const PATH_TURN_DEG_S = 220, PATH_STAND_TURN_DEG = 75, KEEP_OFF_AHEAD_M = 0.6, TURN_FRAME_MAX_DEG = 14;
{
  const src = await js('humans.js');
  for (const [k, v] of Object.entries({ PATH_TURN_DEG_S, PATH_STAND_TURN_DEG, KEEP_OFF_AHEAD_M, TURN_FRAME_MAX_DEG })) {
    const m = src.match(new RegExp(`(?:export\\s+)?(?:const|let)\\s+${k}\\s*=\\s*([\\d.]+)`));
    assert(m && +m[1] === v, `humans.js ${k} is ${m?.[1]}, the harness plays ${v}: update the harness`);
  }
}

const RECIPROCAL = argv.includes('--reciprocal'), FAIR = argv.includes('--fair');
export const DT = 1 / (+(opt('--hz') ?? 30));
export const OVERLAP_M = 0.05, OVERLAP_S = 0.2;
export const STANDOFF_S = 5, STANDOFF_M = 0.5;
export const SKATE_DEG = 25, SKATE_M_S = 0.3, SKATE_S = 0.2;
const VISITOR_R = 0.34;
const D2R = Math.PI / 180;

function rngOf(seed) {
  let s = (seed * 2654435761) >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const bearing = (de, dn) => (Math.atan2(de, dn) / D2R + 360) % 360;
const angDiff = (a, b) => ((a - b + 540) % 360) - 180;

function figure(id, e, n, extra = {}) {
  const a = { id, personId: id, e, n, heading: 0, state: 'standing', indoors: false, inRange: true, path: null, standY: null,
    spaceE: 0, spaceN: 0, root: { visible: true }, place() {}, ...extra };
  return a;
}
const drawn = (a) => ({ e: a.e + (a.spaceE ?? 0), n: a.n + (a.spaceN ?? 0) });
/** Where the figure faces, drawn: its heading and any turn the spacing pass gives it (T-4320 `steer`). */
const facing = (a) => (a.heading + (a.steer ?? 0) + 360) % 360;

/** A walker on its way, played as humans.js followPath plays it. */
function walkerOf(id, pts, pace, t0, extra = {}) {
  const a = figure(id, pts[0].e, pts[0].n, { state: 'walking', indoors: true, t0, pace, pathV: pace, yields: true, paceK: 1, ...extra });
  a.heading = bearing(pts[1].e - pts[0].e, pts[1].n - pts[0].n);
  a.path = { pts: pts.map((p) => ({ e: p.e, n: p.n, y: p.y ?? null })), leg: 0, t: 0, arrived: false, pauseHeading: null };
  a.standY = a.path.pts[0].y != null && a.path.pts[1].y != null ? a.path.pts[0].y : null;
  return a;
}
function stepWalker(a, dt, keepOff) {
  const p = a.path;
  if (!p || p.arrived) return;
  const b1 = p.pts[p.leg + 1];
  const want = bearing(b1.e - a.e, b1.n - a.n);
  const diff = angDiff(want, a.heading);
  const turn = Math.sign(diff) * Math.min(Math.abs(diff), Math.min(PATH_TURN_DEG_S * dt, TURN_FRAME_MAX_DEG));
  a.heading = (a.heading + turn + 360) % 360;
  const off = Math.abs(diff - turn);
  let left = a.pace * (a.paceK ?? 1) * dt * Math.max(0, Math.cos(Math.min(90, off * 90 / PATH_STAND_TURN_DEG) * D2R));
  const was = { leg: p.leg, t: p.t, e: a.e, n: a.n, y: a.standY };
  while (left > 0 && p.leg < p.pts.length - 1) {
    const q0 = p.pts[p.leg], q1 = p.pts[p.leg + 1], len = Math.hypot(q1.e - q0.e, q1.n - q0.n);
    const step = Math.min(left, len * (1 - p.t));
    p.t = len > 1e-9 ? p.t + step / len : 1;
    left -= step;
    if (p.t >= 1 - 1e-9) { p.leg += 1; p.t = 0; if (step <= 0 && len > 1e-9) break; }
  }
  const q0 = p.pts[Math.min(p.leg, p.pts.length - 1)], q1 = p.pts[Math.min(p.leg + 1, p.pts.length - 1)];
  a.e = q0.e + (q1.e - q0.e) * p.t; a.n = q0.n + (q1.n - q0.n) * p.t;
  a.standY = q0.y != null && q1.y != null ? q0.y + (q1.y - q0.y) * p.t : null;
  if (a.e !== was.e || a.n !== was.n) {
    const de = a.e - was.e, dn = a.n - was.n, L = Math.hypot(de, dn) || 1;
    if (keepOff.step(a.e + de / L * KEEP_OFF_AHEAD_M, a.n + dn / L * KEEP_OFF_AHEAD_M, was.e, was.n)) {
      p.leg = was.leg; p.t = was.t; a.e = was.e; a.n = was.n; a.standY = was.y; a.waitingFor = 'way'; return;
    }
    a.waitingFor = null;
  }
  if (p.leg >= p.pts.length - 1) {
    p.arrived = true; a.state = 'standing'; a.path = null; a.standY = null;
    if (a.inside) a.indoors = true;
  }
}

/** A horse team along a straight road: yaw in the transport frame (ahead is (sin yaw, -cos yaw)). */
function teamOf(id, e, n, headingDeg, speed, env, extra = {}) {
  return { id, e, n, yaw: Math.PI - headingDeg * D2R, headingDeg, speed, env, dwell: null, ...extra };
}
function stepTeam(t, dt, clock, held) {
  if (t.dwell && clock >= t.dwell[0] && clock < t.dwell[1]) return;
  if (held) return;                     // town-transport.js waits for one stuck in its way
  const h = t.headingDeg * D2R;
  t.e += Math.sin(h) * t.speed * dt; t.n += Math.cos(h) * t.speed * dt;
}

// ── fixtures ──
function placeClear(rng, taken, gen, gap = 0.75, tries = 60) {
  for (let i = 0; i < tries; i++) {
    const p = gen();
    if (taken.every((q) => Math.hypot(p.e - q.e, p.n - q.n) >= gap)) { taken.push(p); return p; }
  }
  return null;
}

/** The garrison door: 1812's commanding officer's quarters (0.72 m) or 1835's barracks (1.1 m). */
function garrisonDoor(seed) {
  const rng = rngOf(seed);
  const y1835 = seed % 2 === 1;
  const st = y1835 ? doors1835.structures.find((s) => s.structure === 'fort_dearborn_barracks')
    : doors1812.structures.find((s) => s.structure === 'first_fort_dearborn_commanding_officers_barracks');
  const door = st.doors[0];
  const S = door.step, h = door.outward_deg * D2R, ue = Math.sin(h), un = Math.cos(h), we = un, wn = -ue;
  const half = (door.width_m ?? 0.9) / 2;
  const P = (s, a, y = null) => ({ e: S.local_e + ue * s + we * a, n: S.local_n + un * s + wn * a, y });
  const local = (e, n) => { const de = e - S.local_e, dn = n - S.local_n; return [de * ue + dn * un, de * we + dn * wn]; };
  const blockedAt = (e, n) => { const [s, a] = local(e, n); return s < -0.35 && Math.abs(a) < 14 && !(Math.abs(a) < half && s > -4); };
  const figures = [], taken = [];
  let t = rng() * 1.5;
  const exits = 3 + Math.floor(rng() * 4);
  for (let i = 0; i < exits; i++) {
    const child = rng() < 0.4;
    const to = P(4 + rng() * 10, (rng() - 0.5) * 20);
    figures.push(walkerOf(`out${i}`, [P(-2, 0, 0.02), P(-0.3, 0, 0.02), P(0.8, (rng() - 0.5) * 0.3), to], child ? 1.6 + rng() * 0.6 : 1.1 + rng() * 0.4, t, { child }));
    t += 0.6 + rng() * 1.8;
  }
  const entries = 1 + Math.floor(rng() * 2);
  for (let i = 0; i < entries; i++) {
    const from = P(8 + rng() * 6, (rng() - 0.5) * 16);
    figures.push(walkerOf(`in${i}`, [from, P(0.8, 0), P(-0.3, 0, 0.02), P(-2, 0, 0.02)], 1.1 + rng() * 0.4, rng() * 9, { inside: true }));
  }
  const standers = 1 + Math.floor(rng() * 3);
  for (let i = 0; i < standers; i++) {
    const p = placeClear(rng, taken, () => P(1.2 + rng() * 2.3, (rng() - 0.5) * 6));
    if (p) figures.push(figure(`stand${i}`, p.e, p.n, { heading: rng() * 360, child: rng() < 0.6 }));
  }
  const passers = 1 + Math.floor(rng() * 3);
  for (let i = 0; i < passers; i++) {
    const s = 1.5 + rng() * 2, dir = rng() < 0.5 ? 1 : -1;
    figures.push(walkerOf(`pass${i}`, [P(s, -13 * dir), P(s + (rng() - 0.5), 13 * dir)], 1.1 + rng() * 0.4, rng() * 10));
  }
  let visitor = null;
  if (rng() < 0.6) {
    const p = placeClear(rng, taken, () => P(3 + rng() * 3, (rng() - 0.5) * 8), 0.9);
    if (p) visitor = { e: p.e, n: p.n, walkTo: null };
  }
  // human-days.js (T-3524): the doorway's way, from its foot outside.
  const way = { foot: P(0.8, 0) };
  return { label: `garrison door ${y1835 ? 1835 : 1812}`, scene: y1835 ? '1835' : '1812', figures, teams: [], visitor, blockedAt, door: way, duration: 28 };
}

/** A busy 1871 street: roadway |e| < 6, sidewalks 6.5..10.5 either side, buildings beyond. */
function street1871(seed) {
  const rng = rngOf(seed);
  const blockedAt = (e) => Math.abs(e) > 10.6;
  const CAR = [-1.15, -3.4, 1.15, 5.6], WAGON = [-1.05, -2.6, 1.05, 4.4];
  const teams = [];
  const north = rng() < 0.5;
  const car = teamOf('horse-car', north ? 2 : -2, north ? -70 + rng() * 20 : 70 - rng() * 20, north ? 0 : 180, 2.2 + rng(), CAR);
  if (rng() < 0.4) car.dwell = [6 + rng() * 6, 10 + rng() * 6];
  teams.push(car);
  if (rng() < 0.7) teams.push(teamOf('wagon', north ? -3 : 3, north ? 60 + rng() * 15 : -60 - rng() * 15, north ? 180 : 0, 1.6 + rng() * 1.4, WAGON));
  const figures = [], taken = [];
  const side = (east) => (east ? 1 : -1);
  const walks = 5 + Math.floor(rng() * 4);
  for (let i = 0; i < walks; i++) {
    const east = rng() < 0.65, up = rng() < 0.5, e = side(east) * (7 + rng() * 3);
    figures.push(walkerOf(`walk${i}`, [{ e, n: up ? -32 : 32 }, { e: e + (rng() - 0.5) * 0.8, n: up ? 32 : -32 }], 1.1 + rng() * 0.45, rng() * 14));
  }
  const crossers = 2 + Math.floor(rng() * 3);
  for (let i = 0; i < crossers; i++) {
    const east = rng() < 0.5, n0 = (rng() - 0.5) * 24;
    figures.push(walkerOf(`cross${i}`, [{ e: side(east) * 9, n: n0 }, { e: side(east) * 6.2, n: n0 + (rng() - 0.5) * 2 }, { e: -side(east) * 6.2, n: n0 + (rng() - 0.5) * 4 }, { e: -side(east) * 9, n: n0 + (rng() - 0.5) * 4 }], 1.15 + rng() * 0.4, rng() * 18));
  }
  const standers = 2 + Math.floor(rng() * 3);
  for (let i = 0; i < standers; i++) {
    const p = placeClear(rng, taken, () => ({ e: side(rng() < 0.7) * (6.8 + rng() * 3.4), n: (rng() - 0.5) * 30 }));
    if (p) figures.push(figure(`stand${i}`, p.e, p.n, { heading: rng() * 360 }));
  }
  let visitor = null;
  const vr = rng();
  if (vr < 0.5) visitor = { e: 8.2, n: -24, walkTo: { e: 8.2, n: 30 } };
  else if (vr < 0.8) { const p = placeClear(rng, taken, () => ({ e: 7 + rng() * 2, n: (rng() - 0.5) * 20 }), 0.9); if (p) visitor = { e: p.e, n: p.n, walkTo: null }; }
  return { label: '1871 street', scene: '1871', figures, teams, visitor, blockedAt, duration: 30 };
}

/** Prairie Avenue 1904: roadway |e| < 5, the east walk 5.6..8.4, lawns to 15, houses beyond. */
function prairie1904(seed) {
  const rng = rngOf(seed);
  const blockedAt = (e) => e > 15 || e < -9;
  const BROUGHAM = [-0.9, -2.6, 0.9, 3.9];
  const north = rng() < 0.5;
  const teams = [teamOf('brougham', north ? -2 : 2, north ? -70 + rng() * 25 : 70 - rng() * 25, north ? 0 : 180, 2.8 + rng() * 1.4, BROUGHAM)];
  const cn = (rng() - 0.5) * 16;
  // The family's carriage waits at the kerb, facing north.
  teams.push(teamOf('carriage', 4.1, cn, 0, 0, BROUGHAM));
  const figures = [], taken = [];
  // The household from the front door (e 14) down the front walk to the carriage step.
  const house = cn + (rng() - 0.5) * 6, out = 1 + Math.floor(rng() * 3);
  let t = rng() * 6;
  for (let i = 0; i < out; i++) {
    figures.push(walkerOf(`house${i}`, [{ e: 14, n: house }, { e: 9.2, n: house }, { e: 7, n: (house + cn) / 2 }, { e: 5.65, n: cn + 0.7 * i }], 1.0 + rng() * 0.4, t));
    t += 0.9 + rng() * 1.5;
  }
  // The family talking on the walk: a ring of three or four.
  const ringN = 3 + Math.floor(rng() * 2), rc = { e: 7 + rng() * 0.8, n: cn + (rng() < 0.5 ? -1 : 1) * (4 + rng() * 6) };
  for (let i = 0; i < ringN; i++) {
    const ang = (i / ringN) * 2 * Math.PI + rng() * 0.3, r = 0.62;
    const p = { e: rc.e + Math.sin(ang) * r, n: rc.n + Math.cos(ang) * r };
    taken.push(p);
    figures.push(figure(`talk${i}`, p.e, p.n, { heading: bearing(rc.e - p.e, rc.n - p.n) }));
  }
  const walks = 3 + Math.floor(rng() * 4);
  for (let i = 0; i < walks; i++) {
    const up = rng() < 0.5, e = 6.2 + rng() * 1.6;
    figures.push(walkerOf(`walk${i}`, [{ e, n: up ? -30 : 30 }, { e: e + (rng() - 0.5) * 0.6, n: up ? 30 : -30 }], 1.1 + rng() * 0.4, rng() * 14));
  }
  if (rng() < 0.8) {
    const n0 = (rng() - 0.5) * 20;
    figures.push(walkerOf('maid', [{ e: 7.5, n: n0 }, { e: 5.4, n: n0 }, { e: -5.4, n: n0 + (rng() - 0.5) * 3 }, { e: -8, n: n0 + (rng() - 0.5) * 3 }], 1.2 + rng() * 0.3, rng() * 16));
  }
  let visitor = null;
  const vr = rng();
  if (vr < 0.55) visitor = { e: 7, n: north ? 26 : -26, walkTo: { e: 7, n: north ? -26 : 26 } };
  else if (vr < 0.85) { const p = placeClear(rng, taken, () => ({ e: 6 + rng() * 2.4, n: cn + (rng() - 0.5) * 16 }), 0.9); if (p) visitor = { e: p.e, n: p.n, walkTo: null }; }
  return { label: 'Prairie Ave 1904', scene: '1904', figures, teams, visitor, blockedAt, duration: 30 };
}

/** T-4740: a fair's open paving (1893, 1933), 24 m across, walkers from every side, some standing about. */
function fairCourt(seed) {
  const rng = rngOf(seed), figures = [], taken = [];
  const walks = 10 + Math.floor(rng() * 8);
  for (let i = 0; i < walks; i++) {
    const from = rng() * 2 * Math.PI, to = from + Math.PI + (rng() - 0.5) * 1.6, r = 13;
    figures.push(walkerOf(`walk${i}`, [{ e: Math.sin(from) * r, n: Math.cos(from) * r }, { e: Math.sin(to) * r, n: Math.cos(to) * r }], 0.85 + rng() * 0.5, rng() * 12));
  }
  const standers = 2 + Math.floor(rng() * 4);
  for (let i = 0; i < standers; i++) {
    const p = placeClear(rng, taken, () => ({ e: (rng() - 0.5) * 16, n: (rng() - 0.5) * 16 }));
    if (p) figures.push(figure(`stand${i}`, p.e, p.n, { heading: rng() * 360 }));
  }
  let visitor = null;
  const vr = rng();
  if (vr < 0.5) visitor = { e: 0, n: -12, walkTo: { e: 0, n: 12 } };
  else if (vr < 0.8) { const p = placeClear(rng, taken, () => ({ e: (rng() - 0.5) * 10, n: (rng() - 0.5) * 10 }), 0.9); if (p) visitor = { e: p.e, n: p.n, walkTo: null }; }
  return { label: 'fair court', scene: '1893', figures, teams: [], visitor, blockedAt: () => false, duration: 32 };
}

/** One crossing, played frame by frame; returns its events and tallies. */
export function playCrossing(fx, { trace = false } = {}) {
  const { figures, teams, visitor, blockedAt } = fx;
  const tb = createTeamBodies({ sources: () => teams.map((t) => ({ id: t.id, e: t.e, n: t.n, yaw: t.yaw, env: t.env })) });
  const keepOff = { step: (e, n, fe, fn) => tb.stepInto(e, n, fe, fn) };
  const vis = visitor ? { ...visitor, bearing: visitor.walkTo ? bearing(visitor.walkTo.e - visitor.e, visitor.walkTo.n - visitor.n) : 0, pressing: false } : null;
  const spacing = createHumanSpacing({ humans: { actors: figures, shown: true }, teams: tb, blockedAt, reciprocal: RECIPROCAL ? () => true : null,
    visitor: () => (vis ? { e: vis.e, n: vis.n } : { e: figures[0].e, n: figures[0].n }),
    body: () => (vis ? { e: vis.e, n: vis.n, pressing: vis.pressing, bearing: vis.bearing } : null) });
  const events = [];
  const runs = new Map();
  const run = (key, on, dt) => { const v = on ? (runs.get(key) ?? 0) + dt : 0; runs.set(key, v); return v; };
  const hit = new Set();
  const note = (kind, key, at, what) => { if (hit.has(`${kind}|${key}`)) return; hit.add(`${kind}|${key}`); events.push({ kind, key, at: +at.toFixed(2), what }); };
  const last = new Map(), hist = new Map();
  let minPair = Infinity, minTeam = Infinity, maxWait = 0, frames = 0, shuffled = 0;
  const waits = new Map();
  for (let clock = 0; clock < fx.duration; clock += DT) {
    frames++;
    // The teams move, then the people (main.js: teamBodies.update before humans.update).
    const stuck = new Set(spacing.inTeamsWay?.().map((s) => s.id) ?? []);
    for (const t of teams) stepTeam(t, DT, clock, stuck.size > 0 && t.speed > 0 && figures.some((a) => stuck.has(a.id) && aheadOf(t, drawn(a))));
    tb.update(DT);
    // human-days.js wayFree (T-3524): a doorway's way is one way at a time; going in, one is on it
    // from its foot until indoors.
    const door = fx.door;
    const inOnWay = () => figures.some((b) => b.inside && b.onWay && !b.indoors);
    for (const a of figures) {
      if (a.t0 != null && clock < a.t0) continue;
      if (a.t0 != null && a.indoors && !a.inside && !a.started) {
        // Out of the door, or onto their walk, once nobody is on the spot they come out at; out of
        // a door, once nobody is on its way in either (exitBy waits for wayFree 'out').
        const p = a.path.pts[0];
        if (figures.some((b) => b !== a && !b.indoors && Math.hypot(drawn(b).e - p.e, drawn(b).n - p.n) < 0.8)) continue;
        const fromDoor = !!door && p.y != null;
        if (fromDoor && inOnWay()) continue;
        a.indoors = false; a.started = true;
      }
      if (a.inside && !a.started) { a.indoors = false; a.started = true; }
      // Going in, one is on the way from its foot (claimed as they come up to it). (human-days.js
      // enterBy also waits aside of the foot while someone is on the way out; not played here, so
      // one going in may meet one coming out on it: harder than the town, not easier.)
      if (door && a.inside && !a.onWay && a.path && (a.path.leg >= 1 || Math.hypot(a.e - door.foot.e, a.n - door.foot.n) < 0.6)) a.onWay = true;
      stepWalker(a, DT, keepOff);
    }
    if (vis) {
      vis.pressing = false;
      if (vis.walkTo) {
        const de = vis.walkTo.e - vis.e, dn = vis.walkTo.n - vis.n, L = Math.hypot(de, dn);
        if (L > 0.05) {
          const se = de / L, sn = dn / L, step = Math.min(L, 1.3 * DT);
          // walker.js: the visitor is held off every drawn body and slides round it (clearOfBodies),
          // and stops at a team's own body; held off someone while walking on, they are pressing.
          const bodies = figures.filter((a) => !a.indoors && Math.hypot(drawn(a).e - vis.e, drawn(a).n - vis.n) < 2.5).map((a) => ({ ...drawn(a), r: BODY_R_M }));
          const to = clearOfBodies(vis.e + se * step, vis.n + sn * step, vis.e, vis.n, bodies, VISITOR_R);
          vis.pressing = to.hit;
          if (!tb.blocks(to.e, to.n, VISITOR_R)) { vis.e = to.e; vis.n = to.n; }
        }
      }
    }
    spacing.update(DT);
    // ── measure ──
    const out = figures.filter((a) => !a.indoors);
    for (let i = 0; i < out.length; i++) {
      const a = out[i], pa = drawn(a);
      for (let j = i + 1; j < out.length; j++) {
        const b = out[j], pb = drawn(b), d = Math.hypot(pa.e - pb.e, pa.n - pb.n);
        minPair = Math.min(minPair, d);
        const key = a.id < b.id ? `${a.id}/${b.id}` : `${b.id}/${a.id}`;
        if (run(`o|${key}`, d < 2 * BODY_R_M - OVERLAP_M, DT) > OVERLAP_S) note('overlap', key, clock, `bodies ${d.toFixed(2)} m apart`);
      }
      if (vis) {
        const d = Math.hypot(pa.e - vis.e, pa.n - vis.n);
        if (run(`v|${a.id}`, d < VISITOR_R + BODY_R_M - OVERLAP_M, DT) > OVERLAP_S) note('overlap', `${a.id}/visitor`, clock, `${d.toFixed(2)} m from the visitor`);
      }
      for (const t of teams) {
        const pen = intoTeam(t, pa);
        minTeam = Math.min(minTeam, -pen);
        if (run(`t|${a.id}|${t.id}`, pen > OVERLAP_M, DT) > OVERLAP_S) note('overlap', `${a.id}/${t.id}`, clock, `${pen.toFixed(2)} m into the ${t.id}`);
      }
      if (blockedAt(pa.e, pa.n) && a.standY == null && run(`w|${a.id}`, true, DT) > OVERLAP_S) note('overlap', `${a.id}/wall`, clock, 'in a building');
      else if (!blockedAt(pa.e, pa.n)) run(`w|${a.id}`, false, DT);
      // skating: the drawn body's motion against where it faces
      const prev = last.get(a);
      last.set(a, { ...pa });
      if (prev) {
        const ve = (pa.e - prev.e) / DT, vn = (pa.n - prev.n) / DT, sp = Math.hypot(ve, vn);
        const onWay = !!a.path && !a.path.arrived;
        let skate = false;
        if (onWay && a.standY == null) {
          const f = facing(a) * D2R, lat = Math.abs(ve * Math.cos(f) - vn * Math.sin(f));
          skate = sp > 0.05 && lat > SKATE_M_S && Math.abs(angDiff(bearing(ve, vn), facing(a))) > SKATE_DEG;
        } else if (!onWay) skate = sp > SKATE_M_S;
        // T-3553 (owner-approved): a stander the visitor keeps pressing into steps aside at
        // STANDER_RATE_M_S, and human-gait.js steps their feet after such a shove (`shoved`,
        // SHUFFLE). That is counted apart (`shuffled`), and is a skate only if it is any faster.
        const pressed = skate && !onWay && vis?.pressing && sp <= STANDER_RATE_M_S + 0.05 &&
          Math.hypot(pa.e - vis.e, pa.n - vis.n) < VISITOR_R + BODY_R_M + 0.15;
        if (run(`s|${a.id}`, skate && !pressed, DT) > SKATE_S) note('skate', a.id, clock, onWay ? `walking ${Math.abs(angDiff(bearing(ve, vn), facing(a))).toFixed(0)} deg off facing at ${sp.toFixed(2)} m/s` : `standing, sliding at ${sp.toFixed(2)} m/s`);
        if (pressed) shuffled += DT;
      }
      // stand-off: on a walk and got nowhere
      if (a.path && !a.path.arrived) {
        const hs = hist.get(a) ?? []; hs.push({ t: clock, ...pa }); while (hs.length && hs[0].t < clock - STANDOFF_S) hs.shift(); hist.set(a, hs);
        if (hs.length && clock - hs[0].t >= STANDOFF_S - DT && Math.hypot(pa.e - hs[0].e, pa.n - hs[0].n) < STANDOFF_M) note('standoff', a.id, clock, a.waitingFor ? 'waiting on a team' : 'held by people');
        if (a.waitingFor) { const w = (waits.get(a) ?? 0) + DT; waits.set(a, w); maxWait = Math.max(maxWait, w); } else waits.set(a, 0);
      } else hist.delete(a);
    }
    if (trace) trace(clock, figures, teams, vis);
  }
  const unfinished = figures.filter((a) => a.path && !a.path.arrived && a.started).length;
  return { events, minPair, minTeam, maxWait, frames, people: figures.length, unfinished, shuffled };
}
function intoTeam(t, p) {
  const c = Math.cos(t.yaw), s = Math.sin(t.yaw), de = p.e - t.e, dn = p.n - t.n;
  const x = c * de + s * dn, z = s * de - c * dn, [x0, z0, x1, z1] = t.env;
  // How far a 0.3 m body reaches into the rectangle (negative: how far clear of it).
  const dx = Math.max(x0 - x, x - x1), dz = Math.max(z0 - z, z - z1);
  const out = dx > 0 && dz > 0 ? Math.hypot(dx, dz) : Math.max(dx, dz);
  return BODY_R_M - out;
}
function aheadOf(t, p) {
  const c = Math.cos(t.yaw), s = Math.sin(t.yaw), de = p.e - t.e, dn = p.n - t.n;
  const x = c * de + s * dn, z = s * de - c * dn;
  return x > t.env[0] - 1 && x < t.env[2] + 1 && z > t.env[1] && z < t.env[3] + 8;
}

export const FIXTURES = [garrisonDoor, street1871, prairie1904];
export function crossing(i) { return FAIR ? fairCourt(1000 + i) : FIXTURES[i % 3](1000 + i); }

if (opt('--trace') != null) {
  // One crossing, every figure every half second: where it is, its step aside, pace and turn.
  const fx = crossing(+opt('--trace'));
  const frames = opt('--json') ? [] : null;
  let next = 0;
  const r = playCrossing(fx, { trace: (t, figs, teams, vis) => {
    if (frames) frames.push({
      t,
      people: figs.filter((a) => !a.indoors).map((a) => ({
        id: a.id, ...drawn(a), heading: facing(a), off: Math.hypot(a.spaceE, a.spaceN), waiting: !!a.waitingFor,
      })),
      teams: teams.map(({ id, e, n, yaw, env }) => ({ id, e, n, yaw, env })),
      visitor: vis ? { e: vis.e, n: vis.n } : null,
    });
    if (t < next) return; next += +(process.env.TRACE_STEP ?? 0.5);
    console.log(`t ${t.toFixed(1)}` + (vis ? ` visitor ${vis.e.toFixed(1)},${vis.n.toFixed(1)}` : '') + teams.map((x) => ` ${x.id} ${x.e.toFixed(1)},${x.n.toFixed(1)}`).join(''));
    for (const a of figs) if (!a.indoors) console.log(`   ${a.id.padEnd(8)} ${drawn(a).e.toFixed(2)},${drawn(a).n.toFixed(2)} off ${a.spaceE.toFixed(2)},${a.spaceN.toFixed(2)} h ${a.heading.toFixed(0)} steer ${(a.steer ?? 0).toFixed(0)} k ${(a.paceK ?? 1).toFixed(2)} ${a.path ? 'walk' : 'stand'}${a.waitingFor ? ' WAIT' : ''}`);
  } });
  for (const e of r.events) console.log(e);
  if (frames) await fs.writeFile(opt('--json'), JSON.stringify({ i: +opt('--trace'), frames, result: r }));
  process.exit(0);
}
const results = [];
const FROM = +(opt('--from') ?? 0);
for (let i = FROM; i < FROM + 100; i++) {
  const fx = crossing(i);
  const r = playCrossing(fx);
  results.push({ i, seed: 1000 + i, label: fx.label, ...r });
}
const kinds = ['overlap', 'standoff', 'skate'];
const tally = Object.fromEntries(kinds.map((k) => [k, results.reduce((s, r) => s + r.events.filter((e) => e.kind === k).length, 0)]));
const bad = results.filter((r) => r.events.length);
const byScene = {};
for (const r of results) {
  const s = (byScene[r.label] ??= { crossings: 0, people: 0, overlap: 0, standoff: 0, skate: 0, minPair: Infinity, minTeam: Infinity, maxWait: 0, shuffledS: 0 });
  s.shuffledS += r.shuffled; s.crossings++; s.people += r.people; s.minPair = Math.min(s.minPair, r.minPair); s.minTeam = Math.min(s.minTeam, r.minTeam); s.maxWait = Math.max(s.maxWait, r.maxWait);
  for (const e of r.events) s[e.kind]++;
}
if (argv.includes('--report')) {
  for (const r of bad) for (const e of r.events) console.log(`#${r.i} ${r.label}: ${e.kind} ${e.key} at ${e.at}s (${e.what})`);
  console.table(Object.fromEntries(Object.entries(byScene).map(([k, s]) => [k, { ...s, minPair: +s.minPair.toFixed(3), minTeam: +s.minTeam.toFixed(3), maxWait: +s.maxWait.toFixed(1), shuffledS: +s.shuffledS.toFixed(1) }])));
}
// Count long waits for traffic separately as well as in the full stand-off total.
const onTeam = results.reduce((s, r) => s + r.events.filter((e) => e.kind === 'standoff' && e.what === 'waiting on a team').length, 0);
if (opt('--json')) await fs.writeFile(opt('--json'), JSON.stringify({ ticket: 'T-4320', spacing: spacingFile ?? 'renderers/web/js/human-spacing.js', dt: DT,
  thresholds: { OVERLAP_M, OVERLAP_S, STANDOFF_S, STANDOFF_M, SKATE_DEG, SKATE_M_S, SKATE_S }, tally, standoffWaitingOnTeam: onTeam, byScene, crossings: results.map(({ i, seed, label, events, people, minPair, maxWait }) => ({ i, seed, label, people, minPair: +minPair.toFixed(3), maxWait: +maxWait.toFixed(2), events })) }, null, 2));
const summary = `${results.length} crossings, ${results.reduce((s, r) => s + r.people, 0)} people: ${kinds.map((k) => `${tally[k]} ${k}`).join(', ')} (${onTeam} of the stand-offs waiting on a team, ${tally.standoff - onTeam} held by people); ${bad.length} crossings with an event; standers shuffled aside by the visitor ${results.reduce((s, r) => s + r.shuffled, 0).toFixed(1)} s`;
// T-4320. Turning into a short sidestep clears the last two slides in the gated
// crossings, by a carriage on Prairie Avenue (#23) and at the barracks door (#99).
// Keep the same thresholds and require zero events. The next 300 crossings
// (--from 100, 200, 300) remain diagnostic. Replay #142 separately for T-4845.
const CEILING = { overlap: 0, standoff: 0, skate: 0, crossings: 0 };
if (!argv.includes('--report') && !opt('--json') && FROM === 0 && !RECIPROCAL && !FAIR && !opt('--hz')) {
  const first = bad[0] ? ` (first: #${bad[0].i} ${bad[0].label} ${bad[0].events[0].kind} ${bad[0].events[0].key} ${bad[0].events[0].what}); run with --report` : '';
  for (const k of kinds) assert.ok(tally[k] <= CEILING[k], `${summary}: ${k} over its ceiling ${CEILING[k]}${first}`);
  assert.ok(bad.length <= CEILING.crossings, `${summary}: crossings with an event over ${CEILING.crossings}${first}`);
  // T-4845. This walker ran 3 m alongside the horse car, turned back and stalled.
  // Keep them within one passing width of their line and check that they get across.
  const fx = crossing(142);
  const walker = fx.figures.find((a) => a.id === 'cross3');
  const route = walker.path;
  let peak = 0;
  const replay = playCrossing(fx, { trace() {
    if (route.leg === 1) peak = Math.max(peak, Math.hypot(walker.spaceE, walker.spaceN));
  } });
  assert.ok(peak <= spacingMod.PASS_M, `#142: cross3 detoured ${peak.toFixed(2)} m beside the horse car`);
  assert.ok(route.arrived, '#142: cross3 did not finish crossing');
  assert.deepEqual(replay.events, [], '#142: crossing events');
}
console.log(FROM === 0 ? `people anticipation (H35): ${summary}: PASS (ceiling ${JSON.stringify(CEILING)})`
  : `people anticipation (H35), crossings ${FROM}-${FROM + 99} (not gated): ${summary}`);
