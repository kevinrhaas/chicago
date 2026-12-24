// SPDX-License-Identifier: GPL-3.0-or-later
// T-4329 (People H44). Deterministic motion fixtures for tools/people_motion_classify.mjs:
// a clean trace of three people walking, built from a seed, and one injector per defect
// class (plus the art-review cases that must NOT become errors). No renderer, no assets.
//
// The feet are not drawn rows: each shoe is three sole points (heel, mid-sole, toe) moved
// heel-strike to toe-off and through the swing, and its rows come from H04's own
// shoeProbe (tools/human_walk_contacts.mjs, T-4290), so a slip is injected into the shoe
// and has to be found through the same touchdown / loaded / toe-off separation the real
// walks use. GAIT's walking events are the ones T-4290's test uses (human-gait.js GAIT).
//
// p1 carries a stick in the right hand (`frame.carry`: the fist, the stick's two ends and the
// right thigh as a capsule, all moved by the same swing as the pose's upperarm_r and thigh_r),
// so the contact class's two prop kinds have a clean case and a defect each: the stick through
// the thigh (`prop`) and the stick out of the hand (`grip`).
import { shoeProbe } from './human_walk_contacts.mjs';

export const EVENTS = Object.freeze({ footFlat: 0.13, heelOff: 0.4, stance: 0.617 });
const OVERLAP_M = 0.34;            // qa_people_motion_t3553.mjs: two figures nearer than this overlap
// p1's carried stick: the shoulder, arm and stick along the swinging arm, beside a thigh capsule.
export const CARRY = Object.freeze({ id: 'p1', thing: 'stick', shoulder: [0, 1.4, -0.22], arm: 0.62, stick: 0.45,
  hip: [0, 0.92, -0.1], thigh: 0.45, thighR: 0.07 });
export const STICK = `${CARRY.id}/${CARRY.thing}`;
const BONES = Object.freeze({
  // bone: [axis, amplitude deg, phase offset (cycles), mean deg]
  hips: ['y', 5, 0, 0], thigh_l: ['x', 22, 0.25, 5], thigh_r: ['x', 22, 0.75, 5],
  calf_l: ['x', 28, 0.6, 30], calf_r: ['x', 28, 0.1, 30], upperarm_l: ['x', 14, 0.75, 0], upperarm_r: ['x', 14, 0.25, 0],
});
export const PAGES = Object.freeze({ a: 'faces/page-a.webp', b: 'faces/page-b.webp' });

/** mulberry32: a small seeded generator, so a fixture is a function of its seed. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const smooth = (u) => u * u * (3 - 2 * u);
const axisQuat = (axis, deg) => {
  const h = (deg * Math.PI) / 360, s = Math.sin(h), c = Math.cos(h);
  return axis === 'x' ? [s, 0, 0, c] : axis === 'y' ? [0, s, 0, c] : [0, 0, s, c];
};
const r6 = (x) => +x.toFixed(6);

/** The raw walk: every person's place, gait and pose, and each shoe's three sole points. */
function raw({ seed = 1, hz = 30, seconds = 4 } = {}) {
  const rand = rng(seed);
  const people = [['p1', 0], ['p2', 2], ['p3', -2]].map(([id, lane]) => {
    const speed = 1.2 + 0.2 * rand(), stride = 1.3 + 0.15 * rand();
    return { id, lane, speed, stride, cadence: speed / stride, p0: rand(), e0: -3 + rand() };
  });
  const frames = [];
  const n = Math.round(seconds * hz);
  for (let i = 0; i < n; i++) {
    const t = i / hz;
    const rows = [], shoes = {};
    let carry = null;
    for (const P of people) {
      const u = t * P.cadence + P.p0, phase = u % 1;
      const e = P.e0 + P.speed * t, nn = P.lane;
      const pose = {};
      for (const [bone, [axis, amp, off, mean]] of Object.entries(BONES)) pose[bone] = axisQuat(axis, mean + amp * Math.sin(2 * Math.PI * (phase + off))).map(r6);
      rows.push({ id: P.id, on: true, w: 1, d: r6(Math.hypot(e, nn)), e: r6(e), n: r6(nn), tier: 'figure', look: `asset_${P.id}`,
        gait: { mode: 'walk', phase: r6(phase), weight: 1, run: 0 }, pose });
      if (P.id === CARRY.id) carry = carryAt(e, nn, phase);
      shoes[P.id] = {};
      for (const side of ['l', 'r']) {
        const off = side === 'r' ? 0.5 : 0, uu = u + off, k = Math.floor(uu), c = uu - k;
        const plant = P.e0 + P.stride * (k - off - P.p0) + 0.3;
        let x = plant, y = 0;
        if (c >= EVENTS.stance) {
          // The swing lifts straight above the 8 mm band: a clean trace has nothing to review.
          const w = (c - EVENTS.stance) / (1 - EVENTS.stance);
          x = plant + P.stride * smooth(w); y = 0.02 + 0.03 * Math.sin(Math.PI * w);
        }
        const z = nn + (side === 'l' ? 0.1 : -0.1);
        shoes[P.id][side] = [x, y, z, x + 0.12, y, z, x + 0.24, y, z];
      }
    }
    frames.push({ f: i, t: r6(t), page: t < 2 ? PAGES.a : PAGES.b, people: rows, shoes, carry });
  }
  return { hz, seed, frames };
}

/** The angle `bone` swings to at `phase` (BONES), degrees forward. */
const swing = (bone, phase) => { const [, amp, off, mean] = BONES[bone]; return mean + amp * Math.sin(2 * Math.PI * (phase + off)); };
/** p1's fist, stick and right thigh at (e, n) and `phase`, world [east, up, north-ish] metres. */
function carryAt(e, n, phase) {
  const a = (swing('upperarm_r', phase) * Math.PI) / 180, h = (swing('thigh_r', phase) * Math.PI) / 180;
  const at = ([x, y, z]) => [e + x, y, n + z];
  const sh = at(CARRY.shoulder), hip = at(CARRY.hip);
  const dir = [Math.sin(a), -Math.cos(a), 0];
  const hand = sh.map((v, k) => v + CARRY.arm * dir[k]);
  return { id: CARRY.id, thing: CARRY.thing, hand: hand.map(r6), from: hand.map(r6), to: hand.map((v, k) => r6(v + CARRY.stick * dir[k])),
    hip: hip.map(r6), knee: hip.map((v, k) => r6(v + CARRY.thigh * [Math.sin(h), -Math.cos(h), 0][k])), r: CARRY.thighR };
}
/** The distance from point p to the segment a-b. */
function toSegment(p, a, b) {
  const ab = [0, 1, 2].map((k) => b[k] - a[k]), ap = [0, 1, 2].map((k) => p[k] - a[k]);
  const l2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1;
  const u = Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / l2));
  return Math.hypot(...[0, 1, 2].map((k) => ap[k] - u * ab[k]));
}

/**
 * Each pair of drawn people's signed gap (centre distance less the overlap distance), and the
 * carried stick's two: its deepest point's gap to the thigh capsule (`prop`) and how far the fist
 * is from it (`grip`, which the classifier holds to its tolerance).
 */
export function recontact(frame) {
  const on = frame.people.filter((r) => r.on);
  frame.contacts = [];
  for (let i = 0; i < on.length; i++) for (let j = i + 1; j < on.length; j++) {
    frame.contacts.push({ a: on[i].id, b: on[j].id, kind: 'body', gap_m: r6(Math.hypot(on[i].e - on[j].e, on[i].n - on[j].n) - OVERLAP_M) });
  }
  const c = frame.carry;
  if (c && on.some((r) => r.id === c.id)) {
    let gap = Infinity;
    for (let k = 0; k <= 9; k++) {
      const p = [0, 1, 2].map((j) => c.from[j] + ((c.to[j] - c.from[j]) * k) / 9);
      gap = Math.min(gap, toSegment(p, c.hip, c.knee) - c.r);
    }
    const b = `${c.id}/${c.thing}`;
    frame.contacts.push({ a: c.id, b, kind: 'prop', part: 'thigh_r', gap_m: r6(gap) }, { a: c.id, b, kind: 'grip', off_m: r6(toSegment(c.hand, c.from, c.to)) });
  }
}
/** Move the carried stick (both ends) by [de, dy, dn] in frame `fr`, and measure again. */
function shiftStick(fr, d) {
  for (const end of ['from', 'to']) fr.carry[end] = fr.carry[end].map((v, k) => r6(v + d[k]));
  recontact(fr);
}
/** Move the carrier's right thigh (hip and knee) in frame `fr` until its middle is the stick's: the leg through the stick it carries. */
function thighOnStick(fr) {
  const c = fr.carry, mid = (a, b, k) => (a[k] + b[k]) / 2;
  const d = [0, 1, 2].map((k) => mid(c.from, c.to, k) - mid(c.hip, c.knee, k));
  for (const end of ['hip', 'knee']) c[end] = c[end].map((v, k) => r6(v + d[k]));
  recontact(fr);
}

/** Measure the shoes with H04's probe, as the real walks do, and drop the raw points. */
function finish(R) {
  const mesh = { name: 'shoe', material: { name: 'footwear__fixture' } };
  const verts = [[mesh, 0], [mesh, 1], [mesh, 2]];
  const probes = new Map();
  let prev = {};
  for (const fr of R.frames) {
    for (const row of fr.people) {
      row.feet = {};
      for (const side of ['l', 'r']) {
        const key = `${row.id}:${side}`;
        if (!probes.has(key)) probes.set(key, shoeProbe(verts, side, EVENTS));
        const cur = fr.shoes[row.id][side];
        const s = probes.get(key)(cur, prev[key] ?? null, row.gait);
        row.feet[side] = { interval: s.interval, travel_m: s.travel_m == null ? null : r6(s.travel_m), min_m: r6(s.min_m) };
        prev[key] = cur;
      }
    }
    delete fr.shoes;
    recontact(fr);
  }
  return { hz: R.hz, source: `fixture seed ${R.seed}`, frames: R.frames };
}

export function cleanTrace(opts) { return finish(raw(opts)); }

/** The first frame from `from` where `side`'s cycle stays in `interval` for `run` frames. */
function findRun(R, id, side, interval, from, run) {
  const shoeMesh = { name: 'shoe', material: { name: 'footwear__fixture' } };
  const probe = shoeProbe([[shoeMesh, 0], [shoeMesh, 1], [shoeMesh, 2]], side, EVENTS);
  const labels = [];
  let prev = null;
  for (const fr of R.frames) {
    const cur = fr.shoes[id][side];
    labels.push(probe(cur, prev, fr.people.find((r) => r.id === id).gait).interval);
    prev = cur;
  }
  for (let i = from; i + run <= labels.length; i++) if (labels.slice(i, i + run).every((x) => x === interval)) return i;
  throw Error(`no ${run}-frame ${interval} run for ${id} ${side}`);
}
const person = (fr, id) => fr.people.find((r) => r.id === id);

/**
 * One defect, injected into an otherwise clean trace. Returns the trace and what the
 * classifier must report: { class, severity, id, f } (f the failing frame), or for an
 * art-review case { review: class } with no error expected at all.
 */
export const INJECT = Object.freeze({
  // A planted shoe drifting 1.5 mm a frame through its loaded stance.
  slip(opts) {
    const R = raw(opts), i0 = findRun(R, 'p1', 'l', 'loaded', R.hz, 5) + 1;
    let total = 0, f = null;
    for (let k = 0; k < 6; k++) {
      total += 0.0015;
      if (f == null && total > 0.004) f = i0 + k;
    }
    for (let i = i0; i < R.frames.length; i++) {
      const drift = 0.0015 * Math.min(6, i - i0 + 1), s = R.frames[i].shoes.p1.l;
      if (s[1] !== 0) break;   // lifted into the swing: the drift goes with it, the next plant is clean
      for (const j of [0, 3, 6]) s[j] += drift;
    }
    return { trace: finish(R), expect: { class: 'slip', severity: 'error', id: 'p1', f } };
  },
  // Two people walking through each other for six frames.
  contact(opts) {
    const T = cleanTrace(opts), i0 = T.hz * 2;
    for (let i = i0; i < i0 + 6; i++) { const a = person(T.frames[i], 'p1'), b = person(T.frames[i], 'p2'); b.e = a.e; b.n = r6(a.n + 0.2); recontact(T.frames[i]); }
    return { trace: T, expect: { class: 'contact', severity: 'error', id: 'p1|p2', f: i0 + 2 } };
  },
  // The carrier's thigh through the stick in the hand for six frames (the leg through the tool).
  contactProp(opts) {
    const T = cleanTrace(opts), i0 = T.hz + 5;
    for (let i = i0; i < i0 + 6; i++) thighOnStick(T.frames[i]);
    return { trace: T, expect: { class: 'contact', severity: 'error', id: `${CARRY.id}|${STICK}`, f: i0 + 2 } };
  },
  // The stick 3.5 cm out of the fist for six frames: daylight in the hand, but no jump.
  contactGrip(opts) {
    const T = cleanTrace(opts), i0 = T.hz + 13;
    for (let i = i0; i < i0 + 6; i++) shiftStick(T.frames[i], [0.035, 0, 0]);
    return { trace: T, expect: { class: 'contact', severity: 'error', id: `${CARRY.id}|${STICK}`, f: i0 + 2 } };
  },
  // The stick jumping 12 cm out of the hand for one frame and back: an error at once.
  contactGripPop(opts) {
    const T = cleanTrace(opts), i0 = T.hz * 2 + 3;
    shiftStick(T.frames[i0], [0.12, 0, 0]);
    return { trace: T, expect: { class: 'contact', severity: 'error', id: `${CARRY.id}|${STICK}`, f: i0 } };
  },
  // A calf that snaps 40 degrees for one frame and comes back (past T-4379's 840 deg/s
  // walking limit at 30 Hz, and many times the calf's own steps either side).
  poseSpike(opts) {
    const T = cleanTrace(opts), i0 = T.hz + 7, row = person(T.frames[i0], 'p1');
    row.pose.calf_l = mul(row.pose.calf_l, axisQuat('x', 40));
    return { trace: T, expect: { class: 'pose', severity: 'error', id: 'p1', f: i0, bone: 'calf_l' } };
  },
  // An upper arm that jumps 35 degrees and stays there.
  poseStep(opts) {
    const T = cleanTrace(opts), i0 = T.hz + 11;
    for (let i = i0; i < T.frames.length; i++) { const row = person(T.frames[i], 'p3'); row.pose.upperarm_r = mul(row.pose.upperarm_r, axisQuat('x', 35)); }
    return { trace: T, expect: { class: 'pose', severity: 'error', id: 'p3', f: i0, bone: 'upperarm_r' } };
  },
  // The face page swapped out for a fifth of a second and the old one uploaded again.
  churn(opts) {
    const T = cleanTrace(opts), a = Math.round(3.1 * T.hz), b = Math.round(3.3 * T.hz);
    for (let i = a; i < b; i++) T.frames[i].page = PAGES.a;
    return { trace: T, expect: { class: 'churn', severity: 'error', id: 'page', f: b } };
  },
  // A drawn person turning into somebody else's body mid-stride.
  substitution(opts) {
    const T = cleanTrace(opts), i0 = T.hz + 4;
    for (let i = i0; i < T.frames.length; i++) person(T.frames[i], 'p3').look = 'asset_somebody_else';
    return { trace: T, expect: { class: 'substitution', severity: 'error', id: 'p3', f: i0 } };
  },
  // One frame that took half as long again (a hitch in the scripted clock).
  timingClock(opts) {
    const T = cleanTrace(opts), i0 = T.hz + 2;
    for (let i = i0; i < T.frames.length; i++) T.frames[i].t = r6(T.frames[i].t + 0.5 / T.hz);
    return { trace: T, expect: { class: 'timing', severity: 'error', id: 'clock', f: i0 } };
  },
  // A walking gait's phase stepping back for a frame.
  timingPhase(opts) {
    const T = cleanTrace(opts), i0 = T.hz + 9, g = person(T.frames[i0], 'p2').gait, before = person(T.frames[i0 - 1], 'p2').gait.phase;
    g.phase = r6((((before - 0.05) % 1) + 1) % 1);
    return { trace: T, expect: { class: 'timing', severity: 'error', id: 'p2', f: i0 } };
  },
  // ── art review only: none of these may be an error ──
  // A low swinging shoe skimming the 8 mm band as it leaves the ground (H04's caution).
  bandSwing(opts) {
    const R = raw(opts), i0 = findRun(R, 'p2', 'r', 'air', R.hz, 3);
    for (let i = i0; i < i0 + 3; i++) { const s = R.frames[i].shoes.p2.r; for (const j of [1, 4, 7]) s[j] = 0.004; }
    return { trace: finish(R), expect: { review: 'slip', id: 'p2' } };
  },
  // Two people brushing for two frames.
  brush(opts) {
    const T = cleanTrace(opts), i0 = T.hz * 2;
    for (let i = i0; i < i0 + 2; i++) { const a = person(T.frames[i], 'p1'), b = person(T.frames[i], 'p2'); b.e = a.e; b.n = r6(a.n + 0.3); recontact(T.frames[i]); }
    return { trace: T, expect: { review: 'contact', id: 'p1|p2' } };
  },
  // The stick grazing the thigh for two frames, and slack in the fist (3 cm) for two: review.
  propBrush(opts) {
    const T = cleanTrace(opts), i0 = T.hz + 5;
    for (let i = i0; i < i0 + 2; i++) thighOnStick(T.frames[i]);
    return { trace: T, expect: { review: 'contact', id: `${CARRY.id}|${STICK}` } };
  },
  gripSlack(opts) {
    const T = cleanTrace(opts), i0 = T.hz + 13;
    for (let i = i0; i < i0 + 2; i++) shiftStick(T.frames[i], [0.03, 0, 0]);
    return { trace: T, expect: { review: 'contact', id: `${CARRY.id}|${STICK}` } };
  },
  // An arm that jerks in one frame (16.5 degrees at 30 Hz): sudden, but within T-4379's
  // walking-joint speed, so a person looks at it rather than CI failing it.
  poseJerk(opts) {
    const T = cleanTrace(opts), i0 = T.hz + 15, deg = (5 + 840 / T.hz) / 2;   // between the review floor and the error speed
    for (let i = i0; i < T.frames.length; i++) { const row = person(T.frames[i], 'p1'); row.pose.upperarm_l = mul(row.pose.upperarm_l, axisQuat('x', deg)); }
    return { trace: T, expect: { review: 'pose', id: 'p1' } };
  },
  // A whole figure handed to the crowd's body while drawn.
  tierHandoff(opts) {
    const T = cleanTrace(opts), i0 = T.hz * 3;
    for (let i = i0; i < T.frames.length; i++) person(T.frames[i], 'p2').tier = 'crowd';
    return { trace: T, expect: { review: 'substitution', id: 'p2' } };
  },
});

function mul(a, b) {
  const [ax, ay, az, aw] = a, [bx, by, bz, bw] = b;
  return [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz].map(r6);
}
