// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * human-tasks.js — T-3553. What a person at work actually does with their body and hands.
 *
 * The owner, 2026-11-29: *"if someone is not involved in the conversation they should be doing
 * something else which by the way many of the ask someone to do something does not work like ask
 * them to garden and they maybe just stand there they should actually do what they need, now we
 * have some better motions and movement you shouldn't be able to manage giving everyone there a
 * purpose"*. A day's span says what a person is at in words (`doing`: "mending a moccasin by the
 * lodge", "sweeping the entrance", "pounding corn in the mortar"), and its `activity` only says
 * `work`: the figures have no work clip (every body carries `idle` and `walk`), so a person at
 * work walked between two spots by their station and stood there idle. Asked to "Tend garden",
 * they walked to the garden and stood.
 *
 * Here each kind of work is a short looping motion of the whole body, made of the pieces the
 * newer motions are made of (human-motions.js): a body pose given by where its hip joint is, how
 * far the trunk is tipped, where each ankle and foot is and the spine's lean and the head's look
 * (`frame`, the format human-motions.js `motionFrame` returns, which humans.js places and
 * human-life.js solves the legs for), hands planted on the ground (`frame.hands`, as in getting
 * up off it), and hands that hold a tool (`hands`: each grip, the tool's axis, the palm and the
 * elbow, from that side's shoulder in the figure's frame, the format human-fight.js `fightTargets`
 * returns and human-actions.js solves the arms for). A tool goes in the fist that holds it
 * (task-props.js), and a few kinds put a thing on the ground before the worker (a chopping block,
 * a mortar, a kettle, a hide, a bucket).
 *
 * `taskFor(doing, who)` reads a span's words into a kind; nothing here invents a task the record
 * does not name, except that someone who stands at a span saying only where they are (a lodge
 * door in the evening, a yard in the morning) is given the ordinary work of that place and hour
 * (`idleTask`), as the owner asks. Every motion's keys and timings are reconstructed (liberty
 * L-human-tasks-3553): read from how people hoe, sweep, split wood, pound corn, sew and scrub,
 * not from a measured dataset. Each person goes at their own pace and with their own small
 * differences (drawn from their id), so two at the same work are never in step.
 *
 * Pure numbers: nothing here imports three.js, so tools/test_human_tasks.mjs runs it under node.
 */

/** A deterministic PRNG of a string (FNV-1a into mulberry32), as driver-life.js's. */
function seededRandom(key) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  let a = h || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
const lerp = (a, b, u) => a + (b - a) * u;
const mix = (x, y, u) => x.map((v, i) => v + (y[i] - v) * u);

// ── the body poses ─────────────────────────────────────────────────────────────────────────────
// A pose is built for this body from its hip height and thigh (`dims`, human-life.js): x forward
// of the spot it works at, y up, metres. Ankles on the ground stand at ANKLE_Y.
const ANKLE_Y = 0.075;
/** Standing at work, the trunk tipped `tip` forward and the knees eased by `soft` metres. */
const standing = (d, { tip = 0, soft = 0.02, lean = 0, look = -8, stance = 0.14 } = {}) => ({
  tip, hip: [0, d.hipY - soft], lean, look,
  a: { ankle: [stance / 2, ANKLE_Y], foot: 0 }, b: { ankle: [-stance / 2, ANKLE_Y], foot: 0 },
});
/** On both knees, sat back toward the heels by `back` (0 upright), the trunk tipped `tip` forward. */
const kneeling = (d, { tip = 0, back = 0, lean = 0, look = -10 } = {}) => {
  const up = d.thigh + 0.07 - back * 0.22;
  return { tip, hip: [-back * 0.12, up], lean, look, spread: 6,
    a: { ankle: [-0.45, 0.09], foot: -170 }, b: { ankle: [-0.47, 0.09], foot: -170 } };
};
/**
 * Crouched low on the heels, the knees up before the chest. The hips are set by this body's own
 * thigh and shin (a grown body's 0.3 m behind the feet and 0.38 m up), so a child folds as far as a
 * grown man. (owner, 2026-11-30: a boy and a girl at play on the plank walk were "not sitting on
 * anything": a grown man's hip on a child's short legs is a chair's seat with no chair under it.)
 */
const crouched = (d, { tip = 18, lean = -10, look = -18 } = {}) => ({
  tip, hip: [-0.3 * d.thigh / DIMS.thigh, ANKLE_Y + (0.38 - ANKLE_Y) * d.shin / DIMS.shin], lean, look, spread: 10,
  a: { ankle: [0.02, ANKLE_Y], foot: 6 }, b: { ankle: [-0.04, ANKLE_Y], foot: 4 },
});
/** Sitting on the ground, the knees up a little and the feet before him. */
const seated = (d, { tip = 4, lean = -8, look = -16, reach = 0.62 } = {}) => ({
  tip, hip: [-0.25, 0.13], lean, look, spread: 12,
  a: { ankle: [-0.25 + reach, ANKLE_Y], foot: 4 }, b: { ankle: [-0.25 + reach - 0.06, ANKLE_Y], foot: 2 },
});
/** Hands put down on the ground ([forward, up, out] of the spot) with the elbows out a little. */
const H = (pos, pole = [0.6, 0.4, -0.3]) => ({ pos, pole });

// ── the hands on a tool (human-fight.js's key format) ─────────────────────────────────────────
// `at` the fist, metres from that side's shoulder in the figure's frame (+x its left, +y up, +z
// ahead); `axis` the tool's long axis out of the thumb side of the right fist; `palm` the palm's
// facing; `pole` where the elbow points. The left hand is either its own key or `fore`: on the
// tool's axis that far from the right fist (negative: behind it, toward the end of the handle).
const R = (at, axis, palm = [1, 0, 0], pole = [-0.9, -0.4, -0.2]) => ({ at, axis, palm, pole });
const L = (at, axis, palm = [-1, 0, 0], pole = [0.9, -0.4, -0.2]) => ({ at, axis, palm, pole });
// T-3553: a hand's key on a round handle (a pole, a pestle, a ladle): the hand may turn round it as far
// as its wrist is easier for it (human-actions.js gripKeys `turn`), and `girth` the handle's radius
// (task-props.js), so the fist closes on a thick pestle or a thin rod as it is.
// `flip`: a pole the same either end, which the hand may take thumb toward either (a pestle, a rod).
const round = (k, girth, flip = false) => ({ ...k, girth, flip, turn: 0.05 });
// And a thin thing pinched in the fist (a spoon, a pipe), kept turned as keyed.
const thin = (k, girth) => ({ ...k, girth });
/**
 * T-4390: an open hand laid out flat (`open`), given by where its fingers point and its palm faces.
 * `side` 'r' or 'l'; `at` as R and L take it, or, in a `place` (below), metres from the spot worked at
 * ([left, up from the soles, ahead]), the height of a real counter.
 */
const flat = (side, at, fingers, palm, pole = [side === 'r' ? -0.8 : 0.8, -0.6, -0.2]) => {
  const n = (v) => { const m = Math.hypot(...v) || 1; return v.map((x) => x / m); };
  const f = n(fingers), dot = palm[0] * f[0] + palm[1] * f[1] + palm[2] * f[2];
  const p = n(palm.map((x, i) => x - dot * f[i]));
  const x = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  return { at, axis: side === 'r' ? x(f, p) : x(p, f), palm: p, pole, open: true };
};
/** T-4390: where a counter hand works when its place gives no height: a stand's worktop (m). */
const COUNTER_M = 0.96;
const DOWN = [0, -1, 0], AHEAD = [0, 0, 1];

/** How far before a player the jackstones lie (TASKS.jacks). */
const JACKS_AT = 0.34;
/**
 * The kinds of work. Each: `cycle` (seconds, before the person's own pace), `body(u, d, own)` the
 * pose a fraction `u` (0-1) into the cycle, `hands(u, own)` the held hands or null, `tool` what
 * each hand holds (task-props.js TOOLS), `props` things on the ground [kind, forward, out, turn],
 * and `carry`: the tool stays in the hand on the walk between spots (a pail of water, an armful
 * of wood) and the arms keep its hold; `rope`: a skipping rope between the hands (humans.js).
 */
export const TASKS = Object.freeze({
  // Weeding and picking: on the knees at the edge of the bed, sat back toward the heels and leaning
  // over it, a hand trowel in the right hand worked into the soil and levered up, the left hand down
  // among the plants pulling what it loosened and up with it. (owner, 2026-12-07, of Frances Glessner
  // "apparently gardening but ... just all over the grass": the old pose had the trunk tipped 52
  // degrees and both hands planted out ahead, which reads as crawling, and on open lawn. Now she is
  // upright enough to read as kneeling, one hand holds a tool, and human-days.js puts her at a bed.)
  weed: {
    cycle: 3.4, label: 'weeding', tool: { r: 'hand_trowel' },
    body: (u, d, own) => ({ tip: 26 + 10 * pulse(u, 0.32, 0.3), hip: [-0.08, d.thigh + 0.06], lean: -6, look: -34, spread: 4,
      // On the right knee, the left foot set flat before it, as a gardener kneels to a border's edge.
      a: { ankle: [-0.48, 0.09], foot: -170 }, b: { ankle: [0.3, ANKLE_Y], foot: 0 },
      hands: { b: pull(u, 0.4, [0.46 + own.reach, 0.03, 0.18], [0.3, 0.3, 0.26]) } }),
    hands: (u) => {
      const dig = pulse(u, 0.32, 0.22), lever = pulse(u, 0.5, 0.14);
      return { r: thin(R(mix(mix([0.1, -0.46, 0.5], [0.12, -0.62, 0.64], dig), [0.11, -0.55, 0.58], lever),
        mix([0, -0.62, 0.78], [0, -0.3, 0.95], lever), [1, 0, 0], [-0.9, -0.3, -0.3]), 0.014) };
    },
  },
  // Hoeing (owner, 2026-11-29: "the tools they are using should be photographic match and they
  // should not disappear while using it"): keyed by where the blade is, so it strikes the ground and
  // is drawn back along it, never into it. Up ahead, chopped down into the bed, drawn back toward the
  // feet through the soil, lifted; the right hand on top near the end, the left lower down.
  hoe: {
    cycle: 1.7, label: 'hoeing', tool: { r: 'hoe' },
    body: (u, d) => standing(d, { tip: 14 + 8 * pulse(u, 0.42, 0.25), stance: 0.32, look: -24 }),
    hands: (u) => lineKeyed(u, 'r', [
      [0, [-0.02, 0.46, 1.25], [0.1, -0.26, 0.2]],
      [0.36, [-0.02, 0, 1.2], [0.1, -0.42, 0.3]],
      [0.62, [-0.02, 0, 0.9], [0.08, -0.36, 0.12]],
      [0.8, [-0.02, 0.1, 0.95], [0.09, -0.32, 0.12]],
      [1, [-0.02, 0.46, 1.25], [0.1, -0.26, 0.2]],
    ], { top: [0, -0.4, -1], low: [0, 0.5, 1], reach: 0.92 }),
  },
  // Raking: the head reached out onto the ground, drawn back toward the feet along it, lifted a
  // little and put out again.
  rake: {
    cycle: 2.0, label: 'raking', tool: { r: 'rake' },
    body: (u, d) => standing(d, { tip: 12 + 7 * pulse(u, 0.12, 0.3), stance: 0.3, look: -24 }),
    hands: (u) => lineKeyed(u, 'r', [
      [0, [0, 0, 1.35], [0.1, -0.34, 0.28]],
      [0.55, [0, 0, 0.85], [0.08, -0.32, 0.06]],
      [0.72, [0, 0.07, 0.9], [0.08, -0.3, 0.08]],
      [1, [0, 0, 1.35], [0.1, -0.34, 0.28]],
    ], { top: [0, -0.4, -1], low: [0, 0.5, 1], reach: 0.92 }),
  },
  // T-4317 (H32): raking hay about the stacks in the haying months, as Lee's son is "at the
  // haystacks across the branch" through an August afternoon of 1812: the rake's own stroke (the
  // head out on the ground, drawn back, lifted), with the rake's grip and carry, but in season from
  // June to September, when the leaves' raking is not.
  hay: {
    cycle: 2.2, label: 'raking hay', tool: { r: 'rake' },
    body: (u, d) => standing(d, { tip: 14 + 7 * pulse(u, 0.12, 0.3), stance: 0.32, look: -22 }),
    hands: (u) => lineKeyed(u, 'r', [
      [0, [0, 0, 1.4], [0.1, -0.34, 0.28]],
      [0.55, [0, 0, 0.82], [0.08, -0.32, 0.06]],
      [0.72, [0, 0.08, 0.88], [0.08, -0.3, 0.08]],
      [1, [0, 0, 1.4], [0.1, -0.34, 0.28]],
    ], { top: [0, -0.4, -1], low: [0, 0.5, 1], reach: 0.92 }),
  },
  // Sweeping, as Muybridge photographed a woman at it (Animal Locomotion, 1887; Library of Congress
  // 92502831): the broom held across the body, the left hand high on the handle before the chest, the
  // right hand lower down it, the head out on the ground to the right. Each stroke draws the head
  // round from beside the right foot to before the feet, the body bending into it, and the head is
  // carried back an inch off the ground. The head is on the ground through the stroke and never
  // under it (the head is placed first, humans.js; the hands are put on the handle from it).
  sweep: {
    cycle: 1.35, label: 'sweeping', tool: { r: 'broom' },
    body: (u, d) => standing(d, { tip: 12 + 12 * pulse(u, 0.4, 0.32), stance: 0.3, look: -28, lean: -4 * pulse(u, 0.4, 0.32) }),
    hands: (u) => lineKeyed(u, 'l', [
      [0, [-0.52, 0, 0.3], [-0.08, -0.12, 0.3]],
      [0.2, [-0.46, 0, 0.44], [-0.07, -0.14, 0.33]],
      [0.42, [-0.22, 0, 0.56], [-0.04, -0.17, 0.38]],
      [0.5, [-0.16, 0.025, 0.58], [-0.04, -0.17, 0.38]],
      [0.76, [-0.45, 0.025, 0.54], [-0.07, -0.14, 0.33]],
      [1, [-0.52, 0, 0.3], [-0.08, -0.12, 0.3]],
    ], { top: [0.3, -0.3, -1], low: [-0.3, 0.2, 1] }),
  },
  // Splitting wood at a block: the axe up over the shoulder, a pause, down into the round, a
  // moment to set the next one.
  split: {
    cycle: 2.6, label: 'splitting wood', tool: { r: 'axe' }, props: [['block', 0.95, 0, 0]],
    body: (u, d) => standing(d, { tip: 6 + 16 * pulse(u, 0.5, 0.2), stance: 0.34, look: -20 }),
    hands: (u, own, site, d) => axeStroke(u, own, d, false),
    skirt: { hands: (u, own, site, d) => axeStroke(u, own, d, true) },
  },
  // T-4317 (H32): a smith before his shop "cooling a piece in the trough" (Mirandeau, 1812): the
  // piece held in the tongs before him and looked at, plunged into the slack trough at his side and
  // held under while it hisses, lifted out and looked at again. Standing, the trunk going over to
  // the trough with the plunge; the tongs in the right hand.
  quench: {
    cycle: 4.2, label: 'cooling iron', tool: { r: 'tongs' }, props: [['trough', 0.78, 0.04, 0]],
    body: (u, d) => standing(d, { tip: 6 + 18 * pulse(u, 0.42, 0.3), soft: 0.02 + 0.05 * pulse(u, 0.42, 0.3), stance: 0.3, look: -18 - 16 * pulse(u, 0.42, 0.3) }),
    hands: (u) => keyed(u, [
      [0, R([0.12, -0.3, 0.36], [0, 0.32, 0.95], [1, 0, 0], [-0.9, -0.4, -0.2])],
      [0.18, R([0.12, -0.3, 0.38], [0, 0.3, 0.95], [1, 0, 0], [-0.9, -0.4, -0.2])],
      [0.34, R([0.1, -0.64, 0.36], [0, -0.86, 0.5], [1, 0, 0], [-0.9, -0.3, -0.3])],
      [0.6, R([0.11, -0.66, 0.38], [0, -0.88, 0.47], [1, 0, 0], [-0.9, -0.3, -0.3])],
      [0.78, R([0.12, -0.26, 0.36], [0, 0.36, 0.93], [1, 0, 0], [-0.9, -0.4, -0.2])],
      [1, R([0.12, -0.3, 0.36], [0, 0.32, 0.95], [1, 0, 0], [-0.9, -0.4, -0.2])],
    ]),
  },
  // Pounding corn: a long wooden pestle lifted and dropped into the mortar, both hands on it.
  pound: {
    cycle: 1.25, label: 'pounding corn', tool: { r: 'pestle' }, props: [['mortar', 0.6, 0, 0]],
    body: (u, d) => standing(d, { tip: 6 + 6 * pulse(u, 0.55, 0.2), stance: 0.26, look: -24 }),
    hands: (u) => keyed(u, [
      [0, round(R([0.16, -0.14, 0.42], [0, -1, 0.04], [1, 0, 0], [-0.9, -0.3, -0.2]), 0.02, true), { fore: -0.2 }],
      [0.45, round(R([0.16, 0.04, 0.42], [0, -1, 0.04], [1, 0, 0], [-0.9, -0.2, -0.2]), 0.02, true), { fore: -0.2 }],
      [0.62, round(R([0.16, -0.38, 0.44], [0, -1, 0.02], [1, 0, 0], [-0.9, -0.4, -0.1]), 0.02, true), { fore: -0.2 }],
      [1, round(R([0.16, -0.14, 0.42], [0, -1, 0.04], [1, 0, 0], [-0.9, -0.3, -0.2]), 0.02, true), { fore: -0.2 }],
    ]),
  },
  // At the fire: crouched before the kettle, stirring it round with a ladle.
  cook: {
    cycle: 2.4, label: 'cooking', tool: { r: 'ladle' }, props: [['kettle', 0.62, 0.02, 0]],
    body: (u, d) => crouched(d, { tip: 22, lean: -12, look: -26 }),
    hands: (u) => {
      const a = u * Math.PI * 2;
      return { r: round(R([0.08 + 0.07 * Math.cos(a), -0.46, 0.4 + 0.07 * Math.sin(a)], [0.05, -0.8, 0.6], [1, 0, 0], [-0.9, -0.2, -0.3]), 0.009),
        // The other hand laid flat on the knee (it held nothing: a fist round the air).
        l: { ...L([-0.02, -0.62, 0.3], [-1, 0, 0], [0, -1, 0], [0.9, -0.3, 0.1]), open: true } };
    },
    // T-3553 (the owner, 2026-11-30: "in 1904 i saw people holding brooms and they penetrated through
    // their dresses"): crouched in a full skirt, her hands and the ladle went into the skirt over her
    // knees. In one she stands bent over the kettle, stirring it with a long hearth ladle reached
    // down into it. T-4307 (H21): with the one hand: held out over the kettle, the ladle's handle was
    // beyond her other arm's reach (13 to 15 cm short anywhere along it), the hand left in the air.
    skirt: {
      // (The hands' keys are in the frame of the body tipped over: forward is down along her front.)
      tool: { r: 'ladle_long' }, props: [['kettle', 0.62, 0.04, 0]],
      body: (u, d) => standing(d, { tip: 30, soft: 0.04, stance: 0.16, look: -36 }),
      hands: (u) => {
        const a = u * Math.PI * 2;
        return { r: round(R([0.06 + 0.04 * Math.cos(a), -0.24, 0.5 + 0.04 * Math.sin(a)], [0.05, -0.57, 0.82], [1, 0, 0], [-0.9, -0.2, -0.3]), 0.009) };
      },
    },
  },
  // Sewing and mending: sat on the ground, the work in the left hand on the knees, the needle
  // drawn up and out with the right, and back in.
  sew: {
    cycle: 2.1, label: 'sewing', tool: { l: 'leather' },
    body: (u, d) => seated(d, { look: -30 }),
    hands: (u) => {
      const k = pulse(u, 0.35, 0.3);
      return { l: L([-0.06, -0.42, 0.34], [-0.7, 0.2, 0.68], [0, 0.6, 0.8], [0.9, -0.3, -0.3]),
        r: R(mix([0.02, -0.38, 0.36], [-0.12, -0.12, 0.3], k), [0.5, 0.3, 0.8], [0.3, -0.6, -0.7], [-0.9, -0.2, -0.3]) };
    },
    // T-3553: sat in a full skirt, the work is held up over her lap (the skirt over her knees), not in it.
    skirt: {
      hands: (u) => {
        const k = pulse(u, 0.35, 0.3);
        return { l: L([-0.06, -0.22, 0.38], [-0.7, 0.2, 0.68], [0, 0.6, 0.8], [0.9, -0.3, -0.3]),
          r: R(mix([0.02, -0.18, 0.4], [-0.12, 0.02, 0.32], k), [0.5, 0.3, 0.8], [0.3, -0.6, -0.7], [-0.9, -0.2, -0.3]) };
      },
    },
  },
  // Whittling and shaving (a bow stave, a fish spear, a pole): the stave held up before him in
  // the left hand, the knife stroked down it, away from the body.
  whittle: {
    cycle: 1.5, label: 'shaving wood', tool: { l: 'stave', r: 'knife' },
    body: (u, d) => seated(d, { look: -24 }),
    hands: (u) => {
      const k = pulse(u, 0.4, 0.45);
      return { l: round(L([-0.1, -0.3, 0.36], [0.25, 0.75, 0.6], [-1, 0, 0], [0.9, -0.4, -0.2]), 0.013),
        r: R(mix([0.04, -0.2, 0.38], [0.02, -0.4, 0.52], k), [0.3, 0.2, 0.93], [0.2, -1, 0], [-0.9, -0.3, -0.2]) };
    },
    // T-3553: sat in a full skirt, the stave held higher, its foot over her lap and not in it.
    skirt: {
      hands: (u) => {
        const k = pulse(u, 0.4, 0.45);
        return { l: round(L([-0.1, -0.14, 0.4], [0.25, 0.75, 0.6], [-1, 0, 0], [0.9, -0.4, -0.2]), 0.013),
          r: R(mix([0.04, -0.04, 0.42], [0.02, -0.22, 0.54], k), [0.3, 0.2, 0.93], [0.2, -1, 0], [-0.9, -0.3, -0.2]) };
      },
    },
  },
  // Cleaning a gun: sat with it upright between the knees, the rod worked down the barrel.
  clean_gun: {
    cycle: 1.6, label: 'cleaning a gun', tool: { l: 'gun_upright', r: 'rod' },
    body: (u, d) => standing(d, { tip: 4, stance: 0.24, look: -6 }),
    hands: (u) => {
      const k = pulse(u, 0.5, 0.5);
      return { l: L([-0.1, -0.22, 0.32], [0, 1, 0], [-1, 0, 0], [0.9, -0.4, -0.2]),
        r: round(R(mix([0.18, 0.08, 0.36], [0.18, -0.08, 0.36], k), [0, -1, 0], [1, 0, 0], [-0.9, -0.2, -0.2]), 0.005, true) };
    },
  },
  // Scrubbing a step or a pot, washing linen: on the knees over it, both hands working the
  // brush or the cloth back and forth.
  scrub: {
    cycle: 1.1, label: 'scrubbing', tool: { r: 'brush' }, props: [['bucket', 0.25, 0.52, 0]],
    body: (u, d, own) => ({ ...kneeling(d, { tip: 50, back: 0.4, lean: -12, look: -22 }),
      hands: {
        a: H([0.5 + own.reach + 0.12 * Math.sin(u * Math.PI * 2), 0.04, 0.06]),
        b: H([0.46 + own.reach + 0.08 * Math.sin(u * Math.PI * 2 + 0.6), 0.04, 0.18]),
      } }),
  },
  // Washing at the tub or the river: kneeling, the linen rubbed on itself and wrung.
  wash: {
    cycle: 1.6, label: 'washing', props: [['tub', 0.62, 0, 0]],
    body: (u, d, own) => ({ ...kneeling(d, { tip: 40, back: 0.3, lean: -10, look: -24 }),
      hands: {
        a: H([0.55 + own.reach + 0.07 * Math.sin(u * Math.PI * 2), 0.3, 0.06]),
        b: H([0.55 + own.reach - 0.07 * Math.sin(u * Math.PI * 2), 0.3, 0.08]),
      } }),
  },
  // Scraping a hide pegged out on the ground: kneeling at it, the scraper pushed away in long strokes.
  scrape: {
    cycle: 1.9, label: 'scraping a hide', tool: { r: 'scraper' }, props: [['hide', 0.72, 0, 0]],
    body: (u, d, own) => ({ ...kneeling(d, { tip: 46 + 10 * pulse(u, 0.45, 0.4), back: 0.35, lean: -12, look: -22 }),
      hands: {
        a: H([lerp(0.42, 0.72, pulse(u, 0.45, 0.4)) + own.reach, 0.05, 0.08]),
        b: H([lerp(0.4, 0.66, pulse(u, 0.45, 0.4)) + own.reach, 0.05, 0.14]),
      } }),
  },
  // Cutting meat or squash for the drying rack: kneeling at the board, the knife drawn through.
  cut: {
    cycle: 1.3, label: 'cutting', tool: { r: 'knife' }, props: [['board', 0.55, 0, 0]],
    body: (u, d, own) => ({ ...kneeling(d, { tip: 22, back: 0.55, lean: -8, look: -32 }),
      hands: { b: H([0.5 + own.reach, 0.08, 0.1]) } }),
    hands: (u) => {
      const k = pulse(u, 0.4, 0.35);
      return { r: R(mix([0.06, -0.5, 0.46], [0.08, -0.58, 0.36], k), [0.1, -0.3, 0.95], [0.4, -0.9, 0], [-0.9, -0.2, -0.2]) };
    },
  },
  // Carrying (owner, 2026-11-29: "she lifts and raises a box not off of a pile and then the box
  // disappears; she should either be carrying it between places or picking up and putting down or
  // moving it from one place to another"): a haul. At each place the work goes between, a box is
  // taken up off the pile there, or set down on it (humans.js keeps the piles and the box in the
  // hands); on the way between the box is held before the body in both hands. `haul` is the stoop:
  // `body(u, d, own, low)` a fraction `u` of the way down and up again to a thing `low` metres up.
  carry: {
    cycle: 3.0, label: 'carrying', tool: { r: 'crate' }, carry: true, haul: 'crate',
    body: (u, d, own, low = 0.3) => haulStoop(d, haulDepth(u), low),
    hands: null,
  },
  // An armful of firewood, taken up off the woodpile and stacked on another.
  wood: {
    cycle: 3.0, label: 'carrying wood', tool: { r: 'armful' }, carry: true, haul: 'armful',
    body: (u, d, own, low = 0.2) => haulStoop(d, haulDepth(u), low),
    hands: null,
  },
  // Water: a pail carried in the hand, and at each end of the way set down (at the river, the pump
  // or the barrel) and taken up again full.
  water: {
    cycle: 3.4, label: 'fetching water', tool: { r: 'pail' }, carry: true, haul: 'pail', walkHold: 'hand',
    body: (u, d, own, low = 0) => haulStoop(d, haulDepth(u), low),
    hands: null,
  },
  // Grooming and harness: a strap or a cloth held up in the left hand, the right rubbing it down.
  harness: {
    cycle: 1.6, label: 'working on harness', tool: { l: 'strap', r: 'rag' },
    body: (u, d) => standing(d, { tip: 8, stance: 0.24, look: -26 }),
    hands: (u) => {
      const k = pulse(u, 0.45, 0.45);
      return { l: L([-0.08, -0.32, 0.34], [-0.2, 0.9, 0.4], [-0.3, 0, -1], [0.9, -0.4, -0.2]),
        // T-3553: the rag rubbed down the strap where it rises from the other fist (it was rubbed down the
        // air 20 cm beside it), its palm toward the strap.
        r: round(R(mix([0.21, -0.02, 0.5], [0.25, -0.2, 0.42], k), [-0.2, 0.9, 0.4], [0.2, 0, -1], [-0.9, -0.3, -0.2]), 0.025, true) };
    },
  },
  // Brushing household things aired out: a garment over the left arm, brushed down with the right.
  brush: {
    cycle: 1.2, label: 'brushing', tool: { l: 'garment', r: 'clothes_brush' },
    body: (u, d) => standing(d, { tip: 6, stance: 0.22, look: -22 }),
    hands: (u) => {
      const k = pulse(u, 0.4, 0.4);
      return { l: L([-0.08, -0.36, 0.32], [-0.3, 0.2, 0.93], [0, 1, 0], [0.9, -0.5, -0.1]),
        r: R(mix([0.1, -0.22, 0.4], [0.12, -0.42, 0.4], k), [0, 0.3, 0.95], [0, -1, 0], [-0.9, -0.3, -0.2]) };
    },
    // T-3553: in a full skirt the garment would hang into her skirt: it is held up on a raised
    // forearm, out before her, and brushed down there.
    skirt: {
      hands: (u) => {
        const k = pulse(u, 0.4, 0.4);
        return { l: L([-0.06, -0.18, 0.42], [-0.3, 0.2, 0.93], [0, 1, 0], [0.9, -0.5, -0.1]),
          r: R(mix([0.1, -0.06, 0.48], [0.12, -0.24, 0.48], k), [0, 0.3, 0.95], [0, -1, 0], [-0.9, -0.3, -0.2]) };
      },
    },
  },
  // Fishing from the bank: the rod held out over the water, now and then lifted.
  fish: {
    cycle: 5.0, label: 'fishing', tool: { r: 'rod_fish' },
    body: (u, d) => standing(d, { tip: 4, stance: 0.28, look: -12 }),
    hands: (u) => {
      const k = pulse(u, 0.7, 0.12);
      return { r: round(R([0.06, lerp(-0.34, -0.24, k), 0.34], [0, lerp(0.62, 0.78, k), 0.75], [1, 0, 0], [-0.9, -0.4, -0.2]), 0.009), l: { fore: -0.22 } };
    },
  },
  // A pipe: drawn on now and then, held at the chest between times.
  smoke: {
    cycle: 7.0, label: 'smoking', tool: { r: 'pipe' },
    body: (u, d) => standing(d, { tip: 0, stance: 0.18, look: 2 }),
    hands: (u) => {
      const k = pulse(u, 0.25, 0.14);
      return { r: thin(R(mix([0.1, -0.48, 0.24], [0.17, -0.12, 0.16], k), [0.8, 0.1, 0.55], [0, 0.3, -1], [-0.9, -0.6, -0.1]), 0.006) };
    },
  },
  // Eating: sat with the bowl in the left hand, the right bringing it up to the mouth.
  eat: {
    cycle: 3.2, label: 'eating', tool: { l: 'bowl', r: 'spoon' },
    body: (u, d) => seated(d, { look: -8, lean: -4 }),
    hands: (u) => {
      const k = pulse(u, 0.45, 0.25);
      return { l: L([-0.1, -0.4, 0.3], [1, 0, 0], [0, 1, 0], [0.9, -0.5, -0.1]),
        r: thin(R(mix([0.06, -0.38, 0.34], [0.16, -0.08, 0.18], k), [0.2, 0.5, 0.85], [0, 1, 0], [-0.9, -0.5, -0.1]), 0.006) };
    },
    // The bowl on the left palm, turned up (its thumb out to the left: a thumb along the palm's
    // facing gave the hand no grip, and it hung). T-3553: sat in a full skirt, her lap is the
    // skirt over her knees: the bowl is held up over it.
    skirt: {
      hands: (u) => {
        const k = pulse(u, 0.45, 0.25);
        return { l: L([-0.06, -0.1, 0.36], [1, 0, 0], [0, 1, 0], [0.9, -0.5, -0.1]),
          r: thin(R(mix([0.06, -0.06, 0.38], [0.16, -0.08, 0.18], k), [0.2, 0.5, 0.85], [0, 1, 0], [-0.9, -0.5, -0.1]), 0.006) };
      },
    },
  },
  // Children at play: marbles, round a ring drawn on the walk (owner, 2026-12-09: "There were 4 kids
  // crouched together ... I think there is supposed to be some marble playing, but its kind of not
  // natural looking, they maybe are supposed to be sitting or kneeling but they look odd"). The boys
  // at marbles in the period's pictures kneel at the ring: down on one knee, the other foot set
  // flat, knuckling the shooter from the ring's edge (`knuckle`); or on both knees, sat back on the
  // heels while another shoots and up over the ring for their own shot (`kneel`). Each takes a turn:
  // sat back and watching, then leant in with the shooting hand's knuckle down at the ring's edge and
  // the shooter flicked, then back. Which way each kneels, and whether the left knee or the right, is
  // their own (playStyle); a girl in a full skirt kneels on both knees. Everyone at one ring is a
  // seat's distance (PLAY_RING) from its middle, turned to it, so the ring is the same one for each
  // (playRing; the game's things are drawn at its middle, task-props.js `marbles`).
  play: {
    cycle: 5.2, label: 'playing marbles', props: [['marbles', 0.62, 0, 0]],
    body: (u, d, own) => playBody(u, d, own, playStyle(own)),
    skirt: { body: (u, d, own) => playBody(u, d, own, playStyle(own, { skirt: true })) },
  },
  // T-3553 (owner, 2026-12-11: "there are an inordinate amount of kids playing marbles all over the
  // streets can you give them and any people other things to do"): the street games of the period's
  // children besides marbles, each read from how the games are drawn and described in the period's
  // books of games (jackstones, tops, the skipping rope); keys and timings reconstructed
  // (L-human-tasks-3553). Which game a child is at is their household's and their own (gameFor).
  // Jackstones: on both knees, sat back, the ball tossed up out of the right hand, the left hand down
  // to sweep up the jacks before it falls, the ball caught.
  jacks: {
    cycle: 2.4, label: 'playing jacks', tool: { r: 'jack_ball' }, props: [['jacks', JACKS_AT, 0, 0]],
    body: (u, d, own) => jacksBody(u, d, own),
    hands: (u) => keyed(u, [
      [0, R([0.1, -0.34, 0.26], [0, 0, 1], [0, 1, 0], [-0.9, -0.4, -0.2])],
      [0.16, R([0.1, -0.38, 0.27], [0, 0, 1], [0, 1, 0], [-0.9, -0.4, -0.2])],
      [0.26, R([0.1, -0.12, 0.24], [0, 0, 1], [0, 1, 0], [-0.9, -0.3, -0.2])],
      [0.5, R([0.1, -0.16, 0.25], [0, 0, 1], [0, 1, 0], [-0.9, -0.3, -0.2])],
      [0.62, R([0.1, -0.34, 0.26], [0, 0, 1], [0, 1, 0], [-0.9, -0.4, -0.2])],
      [1, R([0.1, -0.34, 0.26], [0, 0, 1], [0, 1, 0], [-0.9, -0.4, -0.2])],
    ]),
  },
  // A spinning top: the cord wound on, the arm back, the top flung down and the cord snapped back,
  // and then watched, bent over it, as it hums on the planks.
  top: {
    cycle: 3.6, label: 'spinning a top', tool: { r: 'cord' }, props: [['top', 0.6, 0.06, 0]],
    body: (u, d) => standing(d, { tip: 6 + 14 * pulse(u, 0.3, 0.14) + 12 * smooth((u - 0.4) / 0.15) * (1 - smooth((u - 0.9) / 0.1)),
      stance: 0.3, look: -14 - 20 * smooth((u - 0.32) / 0.1) * (1 - smooth((u - 0.9) / 0.1)), lean: 3 * pulse(u, 0.28, 0.12) }),
    hands: (u) => keyed(u, [
      [0, R([-0.02, -0.5, 0.14], [0, -0.3, 0.95], [1, 0, 0], [-0.9, -0.3, -0.3])],
      [0.18, R([0.0, 0.04, -0.04], [0, 0.3, -0.95], [1, 0, 0], [-0.7, 0.4, -0.4])],
      [0.3, R([0.0, -0.5, 0.46], [0, -0.6, 0.8], [1, 0, 0], [-0.9, -0.3, -0.2])],
      [0.42, R([0.02, -0.42, 0.3], [0, -0.3, 0.95], [1, 0, 0], [-0.9, -0.3, -0.3])],
      [0.6, R([-0.02, -0.5, 0.16], [0, -0.3, 0.95], [1, 0, 0], [-0.9, -0.3, -0.3])],
      [1, R([-0.02, -0.5, 0.14], [0, -0.3, 0.95], [1, 0, 0], [-0.9, -0.3, -0.3])],
    ]),
  },
  // The skipping rope: a handle in each hand at the hips, the wrists turning it over (humans.js lays
  // the rope between the hands, over the head and under the feet), a hop as it passes under.
  skip: {
    cycle: 0.9, label: 'skipping rope', tool: { r: 'rope_handle', l: 'rope_handle' }, rope: true,
    body: (u, d) => skipBody(u, d),
    hands: (u) => {
      const a = u * Math.PI * 2, c = Math.cos(a) * 0.05, sn = Math.sin(a) * 0.05;
      return { r: R([-0.1, -0.44 + c, 0.12 + sn], [0, 0.2, 0.98], [1, 0, 0], [-0.9, -0.4, -0.2]),
        l: L([0.1, -0.44 + c, 0.12 + sn], [0, 0.2, 0.98], [-1, 0, 0], [0.9, -0.4, -0.2]) };
    },
  },
  // Looking things over: walking the place, hands behind the back (human-actions.js `behind`).
  inspect: { cycle: 6, label: 'looking things over', handPose: 'behind', body: null },
  // ── T-4023: the 1871 city's trades at work (the owner, 2026-12-06: "people acting and doing tasks
  // and actions as they existed in 1871"). Each is read from how the trade is drawn and photographed
  // at it in the period (the carpenters and masons of the building trades' plates, the porters and
  // draymen at the store doors, the newsboys at the corners); every key and timing is reconstructed
  // (L-human-tasks-3553, L-1871-people-at-work-4023).
  // A carpenter sawing a board laid across a trestle: bent over it, the left hand flat on the board
  // holding it down, the handsaw driven down and forward through it and drawn back, stroke on stroke.
  saw: {
    cycle: 0.9, label: 'sawing', tool: { r: 'handsaw' }, props: [['sawhorse', 0.55, -0.12, 90]],
    body: (u, d, own) => ({ ...standing(d, { tip: 30 + 4 * pulse(u, 0.5, 0.4), stance: 0.36, look: -30, lean: 4 }),
      hands: { b: H([0.5 + own.reach, 0.64, 0.24], [0.6, 0.6, 0.2]) } }),
    hands: (u) => {
      const k = pulse(u, 0.5, 0.45);
      return { r: R(mix([0.06, -0.34, 0.3], [0.08, -0.5, 0.56], k), [0.02, -0.55, 0.83], [1, 0, 0], [-0.9, -0.3, -0.2]) };
    },
  },
  // Nailing a board on the trestle: the left hand holds the nail and the board, the hammer up and
  // down on it in short blows, a pause for the next nail.
  hammer: {
    cycle: 1.1, label: 'hammering', tool: { r: 'hammer' }, props: [['sawhorse', 0.55, 0.05, 90]],
    body: (u, d, own) => ({ ...standing(d, { tip: 26, stance: 0.3, look: -34 }),
      hands: { b: H([0.5 + own.reach, 0.66, 0.06], [0.6, 0.6, 0.2]) } }),
    hands: (u) => keyed(u, [
      [0, R([0.12, -0.22, 0.3], [0, 0.85, 0.5], [1, 0, 0], [-0.9, -0.2, -0.3])],
      [0.3, R([0.14, -0.1, 0.22], [0, 0.95, -0.25], [1, 0, 0], [-0.8, 0.1, -0.3])],
      [0.45, R([0.1, -0.42, 0.42], [0, -0.2, 0.98], [1, 0, 0], [-0.9, -0.4, -0.1])],
      [0.6, R([0.1, -0.4, 0.42], [0, -0.15, 0.99], [1, 0, 0], [-0.9, -0.4, -0.1])],
      [1, R([0.12, -0.22, 0.3], [0, 0.85, 0.5], [1, 0, 0], [-0.9, -0.2, -0.3])],
    ]),
  },
  // A bricklayer at his wall: the trowel in the right hand spreads the mortar along the top course,
  // the left takes up a brick and lays it on the bed, and the trowel's heel taps it down.
  trowel: {
    cycle: 2.6, label: 'laying brick', tool: { r: 'trowel', l: 'brick' }, props: [['courses', 0.62, 0, 0], ['mortar_box', 0.24, -0.62, 0]],
    body: (u, d) => standing(d, { tip: 30 + 8 * pulse(u, 0.7, 0.2), stance: 0.34, look: -34 }),
    hands: (u) => {
      const spread = pulse(u, 0.25, 0.25), lay = pulse(u, 0.68, 0.2), tap = pulse(u, 0.86, 0.06);
      return { r: R([lerp(0.22, -0.04, spread), -0.5 - 0.05 * tap, 0.46 + 0.04 * spread], [0.4, -0.3, 0.86], [0.2, -0.95, 0.1], [-0.9, -0.3, -0.2]),
        l: L(mix([-0.14, -0.5, 0.22], [-0.08, -0.56, 0.5], lay), [-0.95, 0, 0.3], [0, -1, 0], [0.9, -0.3, -0.2]) };
    },
  },
  // A hod carrier's bricks, a stack taken up off the pile by the cart and set down by the mason.
  bricks: {
    cycle: 3.2, label: 'carrying bricks', tool: { r: 'bricks' }, carry: true, haul: 'bricks',
    body: (u, d, own, low = 0.2) => haulStoop(d, haulDepth(u), low),
    hands: null,
  },
  // T-1407: stone for the cribs of the 1835 harbour piers, a piece at a time out along the deck.
  stone: {
    cycle: 3.4, label: 'carrying stone', tool: { r: 'stone' }, carry: true, haul: 'stone',
    body: (u, d, own, low = 0.2) => haulStoop(d, haulDepth(u), low),
    hands: null,
  },
  // Sacks of grain, flour or coffee, taken off the pile at the door and stacked by the dray.
  sack: {
    cycle: 3.2, label: 'carrying sacks', tool: { r: 'sack' }, carry: true, haul: 'sack',
    body: (u, d, own, low = 0.3) => haulStoop(d, haulDepth(u), low),
    hands: null,
  },
  // Kegs and half barrels of the packing and the commission houses, pile to pile.
  barrel: {
    cycle: 3.4, label: 'moving kegs', tool: { r: 'keg' }, carry: true, haul: 'keg',
    body: (u, d, own, low = 0.3) => haulStoop(d, haulDepth(u), low),
    hands: null,
  },
  // Boards of the lumber yard, an armful taken off the pile and laid on the next.
  boards: {
    cycle: 3.4, label: 'carrying boards', tool: { r: 'boards' }, carry: true, haul: 'boards',
    body: (u, d, own, low = 0.3) => haulStoop(d, haulDepth(u), low),
    hands: null,
  },
  // Shovelling coal, grain or earth: the blade driven into the heap along the ground, lifted, swung
  // to the side and turned over, and back; the right hand on the grip, the left low on the handle.
  shovel: {
    cycle: 2.2, label: 'shovelling', tool: { r: 'shovel' }, props: [['heap', 1.15, 0.1, 0]],
    body: (u, d) => standing(d, { tip: 18 + 14 * pulse(u, 0.22, 0.2), soft: 0.04 + 0.06 * pulse(u, 0.22, 0.2), stance: 0.38, look: -26 }),
    hands: (u) => lineKeyed(u, 'r', [
      [0, [0.02, 0.06, 0.92], [0.12, -0.5, 0.18]],
      [0.22, [0.02, 0, 1.08], [0.1, -0.58, 0.32]],
      [0.42, [0.02, 0.32, 0.88], [0.12, -0.42, 0.14]],
      [0.62, [-0.55, 0.42, 0.66], [0.06, -0.38, 0.1]],
      [0.74, [-0.6, 0.3, 0.62], [0.06, -0.42, 0.1]],
      [1, [0.02, 0.06, 0.92], [0.12, -0.5, 0.18]],
    ], { top: [0, -0.4, -1], low: [0, 0.5, 1], reach: 0.9 }),
  },
  // T-4023: the same shovel in the builders' sand for the mortar, and in the grain spilled at an
  // elevator's car doors, each before its own heap (task-props.js).
  shovel_sand: {
    cycle: 2.2, label: 'shovelling', tool: { r: 'shovel' }, props: [['sand_heap', 1.15, 0.1, 0]],
    body: (u, d) => standing(d, { tip: 18 + 14 * pulse(u, 0.22, 0.2), soft: 0.04 + 0.06 * pulse(u, 0.22, 0.2), stance: 0.38, look: -26 }),
    hands: (u) => lineKeyed(u, 'r', [
      [0, [0.02, 0.06, 0.92], [0.12, -0.5, 0.18]],
      [0.22, [0.02, 0, 1.08], [0.1, -0.58, 0.32]],
      [0.42, [0.02, 0.32, 0.88], [0.12, -0.42, 0.14]],
      [0.62, [-0.55, 0.42, 0.66], [0.06, -0.38, 0.1]],
      [0.74, [-0.6, 0.3, 0.62], [0.06, -0.42, 0.1]],
      [1, [0.02, 0.06, 0.92], [0.12, -0.5, 0.18]],
    ], { top: [0, -0.4, -1], low: [0, 0.5, 1], reach: 0.9 }),
  },
  // T-4171: the men clearing a ruin after the Great Fire, shovelling its brick and ashes (after-fire.js).
  shovel_rubble: {
    cycle: 2.4, label: 'clearing the ruin', tool: { r: 'shovel' }, props: [['rubble_heap', 1.15, 0.1, 0]],
    body: (u, d) => standing(d, { tip: 18 + 14 * pulse(u, 0.22, 0.2), soft: 0.04 + 0.06 * pulse(u, 0.22, 0.2), stance: 0.38, look: -26 }),
    hands: (u) => lineKeyed(u, 'r', [
      [0, [0.02, 0.06, 0.92], [0.12, -0.5, 0.18]],
      [0.22, [0.02, 0, 1.08], [0.1, -0.58, 0.32]],
      [0.42, [0.02, 0.32, 0.88], [0.12, -0.42, 0.14]],
      [0.62, [-0.55, 0.42, 0.66], [0.06, -0.38, 0.1]],
      [0.74, [-0.6, 0.3, 0.62], [0.06, -0.42, 0.1]],
      [1, [0.02, 0.06, 0.92], [0.12, -0.5, 0.18]],
    ], { top: [0, -0.4, -1], low: [0, 0.5, 1], reach: 0.9 }),
  },
  shovel_grain: {
    cycle: 2.2, label: 'shovelling', tool: { r: 'shovel' }, props: [['grain_heap', 1.15, 0.1, 0]],
    body: (u, d) => standing(d, { tip: 18 + 14 * pulse(u, 0.22, 0.2), soft: 0.04 + 0.06 * pulse(u, 0.22, 0.2), stance: 0.38, look: -26 }),
    hands: (u) => lineKeyed(u, 'r', [
      [0, [0.02, 0.06, 0.92], [0.12, -0.5, 0.18]],
      [0.22, [0.02, 0, 1.08], [0.1, -0.58, 0.32]],
      [0.42, [0.02, 0.32, 0.88], [0.12, -0.42, 0.14]],
      [0.62, [-0.55, 0.42, 0.66], [0.06, -0.38, 0.1]],
      [0.74, [-0.6, 0.3, 0.62], [0.06, -0.42, 0.1]],
      [1, [0.02, 0.06, 0.92], [0.12, -0.5, 0.18]],
    ], { top: [0, -0.4, -1], low: [0, 0.5, 1], reach: 0.9 }),
  },
  // T-4023 (the coordinator, 2026-12-06: "a real hod on the shoulder"): a hod carrier with the hod on
  // his right shoulder, his right hand on its pole before it and the trough of bricks over the shoulder
  // behind; at the pile he stoops to have it filled, at the wall he leans to tip it out to the mason,
  // and he carries it between the two (the work's places) on his shoulder all the way.
  hod: {
    cycle: 3.0, label: 'carrying the hod', tool: { r: 'hod' },
    body: (u, d) => standing(d, { tip: 6 + 16 * pulse(u, 0.5, 0.3), soft: 0.03 + 0.08 * pulse(u, 0.5, 0.3), stance: 0.3, look: -10 }),
    hands: () => ({ r: R([0.0, -0.12, 0.3], [0, 0.83, -0.555], [1, 0, 0], [-0.5, -0.8, -0.2]) }),
  },
  // A newsboy calling his papers: the bundle under the left arm, one paper held up in the right
  // hand and shaken at the passers-by.
  papers: {
    cycle: 1.6, label: 'calling papers', tool: { l: 'bundle', r: 'paper' },
    body: (u, d) => standing(d, { tip: -2, stance: 0.22, look: 6 }),
    hands: (u) => {
      const k = Math.sin(u * Math.PI * 2);
      return { l: L([-0.04, -0.46, 0.18], [0.2, 0.1, 0.97], [0.3, 0.9, 0], [0.9, -0.6, -0.1]),
        r: R([0.06 + 0.04 * k, 0.12 + 0.03 * Math.abs(k), 0.3], [0.1, 0.98, 0.1], [0, 0, 1], [-0.9, -0.2, -0.3]) };
    },
  },
  // Carry at the right side, then hold the wares out to a customer.
  // Counter the 6 degree forward lean at work so the grip stays level.
  basket: {
    cycle: 4.0, label: 'peddling', tool: { r: 'basket' }, carry: true,
    body: (u, d) => standing(d, { tip: 6, stance: 0.2, look: -10 }),
    hands: (u) => {
      const k = pulse(u, 0.5, 0.35);
      return { r: R(mix([-0.187, -0.52, 0.2], [-0.084, -0.4, 0.45], k), [0, 0.105, 1], [1, 0, 0], [-0.7, -0.3, -0.6]) };
    },
  },
  // Beating a rug hung over a trestle in the yard: the beater swung up over the shoulder and down
  // on the rug, the dust coming out of it.
  beat_rug: {
    cycle: 1.0, label: 'beating a rug', tool: { r: 'beater' }, props: [['rug_rack', 0.9, 0.1, 0]],
    body: (u, d) => standing(d, { tip: 4 + 6 * pulse(u, 0.55, 0.2), stance: 0.3, look: -4 }),
    hands: (u) => keyed(u, [
      [0, R([0.16, -0.12, 0.18], [0.1, 0.9, -0.3], [1, 0, 0], [-0.8, 0, -0.4])],
      [0.35, R([0.18, 0.08, 0.1], [0.05, 0.7, -0.7], [1, 0, 0], [-0.7, 0.3, -0.4])],
      [0.55, R([0.1, -0.3, 0.44], [0, 0.2, 0.98], [1, 0, 0], [-0.9, -0.3, -0.2])],
      [0.7, R([0.1, -0.28, 0.42], [0, 0.3, 0.95], [1, 0, 0], [-0.9, -0.3, -0.2])],
      [1, R([0.16, -0.12, 0.18], [0.1, 0.9, -0.3], [1, 0, 0], [-0.8, 0, -0.4])],
    ]),
  },
  // A policeman on his beat: walking it at a steady pace, his hands behind his back, and at each
  // end a look up and down the street.
  patrol: { cycle: 6, label: 'walking his beat', handPose: 'behind', body: null },
  // ── T-4390: the 1933 fair's staff at their posts (fair-people-1933.js staffTask1933). `site` is the
  // place they work at: { counter (its worktop over the soles, m), window (a booth's sill, the arm kept
  // short), pair (the two sides of one sale, in step) }. `place`: hands put on a thing in the world,
  // metres from the spot they stand on, so a cloth lies on the counter whatever the worker's height.
  // Every motion and its timing is reconstructed (L-1933-staff-at-work-4390).
  // Wiping down a counter or a table: the folded cloth under the flat of the right hand, carried across
  // in long strokes that work outward and back, the other hand steady on the edge. Over a low café
  // table the back goes down to it.
  wipe: {
    cycle: 3.2, label: 'wiping down', tool: { r: 'cloth' },
    body: (u, d, own, low, site) => {
      const down = clamp((0.98 - (site?.counter ?? COUNTER_M)) / 0.3, 0, 1), sway = Math.sin(u * Math.PI * 4);
      return standing(d, { tip: lerp(11, 47, down) + 2 * Math.sin(u * Math.PI * 2), soft: lerp(0.02, 0.07, down), stance: 0.24,
        lean: 2 * sway, look: lerp(-20, -14, down) });
    },
    hands: (u, own, site) => {
      const c = site?.counter ?? COUNTER_M, a = u * Math.PI * 4, out = 0.5 - 0.5 * Math.cos(u * Math.PI * 2);
      return { place: {
        r: flat('r', [-0.13 + 0.15 * Math.sin(a), c + 0.046, 0.4 + 0.12 * out], [0.3 - 0.14 * Math.sin(a), 0, 1], DOWN),
        l: flat('l', [0.22, c + 0.022, 0.3], [-0.45, 0, 1], DOWN) } };
    },
  },
  // Selling a ticket: one torn off the roll on the counter, held out through the window, let go into the
  // buyer's hand; the palm turned up for the coin, and the coin put in the till.
  sell_ticket: {
    cycle: 8, label: 'selling tickets', tool: { r: 'ticket' }, shows: { r: [0.14, 0.52] },
    body: (u, d) => standing(d, { tip: 4 + 4 * pulse(u, 0.46, 0.3), stance: 0.16, look: -14 + 12 * pulse(u, 0.46, 0.26) }),
    hands: (u, own, site) => counterSale(u, site),
  },
  // Serving at a stand: a wrapped packet taken from the counter, handed over it to the buyer, the coin
  // taken and put by.
  serve: {
    cycle: 8, label: 'serving a customer', tool: { r: 'packet' }, shows: { r: [0.14, 0.52] },
    body: (u, d) => standing(d, { tip: 5 + 6 * pulse(u, 0.46, 0.3), stance: 0.2, look: -14 + 12 * pulse(u, 0.46, 0.26) }),
    hands: (u, own, site) => counterSale(u, site),
  },
  // The customer's side of the same sale: the hand out for the packet as it is handed over, the packet
  // looked at and put away in the coat at the hip.
  buy: {
    cycle: 8, label: 'buying at a stand', tool: { r: 'packet' }, shows: { r: [0.52, 0.9] },
    body: (u, d) => standing(d, { tip: 2 + 6 * pulse(u, 0.5, 0.24), stance: 0.16, look: -6 - 14 * pulse(u, 0.72, 0.16) }),
    hands: (u, own, site) => {
      const c = site?.counter ?? COUNTER_M;
      return { weight: ramp(u, 0.3, 0.42) * (1 - ramp(u, 0.92, 1)), place: { r: placeKeyed(u, [
        [0.3, flat('r', [-0.2, 0.86, 0.2], [0.1, -0.3, 1], [0.4, 0.9, 0.2])],
        [0.46, flat('r', [-0.07, c + 0.16, 0.6], [0.15, 0, 1], [0.35, 0.94, 0])],
        [0.56, flat('r', [-0.07, c + 0.16, 0.58], [0.15, 0, 1], [0.35, 0.94, 0])],
        [0.7, flat('r', [-0.06, 1.14, 0.34], [0.5, 0.2, 0.84], [0.5, 0.8, -0.3])],
        [0.9, flat('r', [-0.24, 0.9, 0.12], [0.2, -0.8, 0.5], [0.96, 0, -0.2])],
        [1, flat('r', [-0.24, 0.86, 0.08], [0.1, -0.95, 0.3], [0.98, 0, -0.1])],
      ]) } };
    },
  },
  // An operator sending his cars off: he looks along them, the right arm straight up, palm out, held
  // while the last rider is settled, then brought down and out along the track; the hand falls.
  dispatch: {
    cycle: 9, label: 'sending off the cars',
    body: (u, d) => standing(d, { tip: -2 * pulse(u, 0.32, 0.2) + 5 * pulse(u, 0.6, 0.12), stance: 0.22, look: 4 }),
    hands: (u) => ({ weight: ramp(u, 0.08, 0.2) * (1 - ramp(u, 0.7, 0.84)), ...keyed(clamp(u, 0.1, 0.8), [
      [0.1, flat('r', [-0.08, -0.4, 0.2], [0, -0.7, 0.7], [1, 0, 0.2])],
      [0.24, flat('r', [-0.05, 0.5, 0.1], [0, 1, 0.12], AHEAD, [-0.9, 0.1, 0.2])],
      [0.52, flat('r', [-0.05, 0.51, 0.08], [0, 1, 0.1], AHEAD, [-0.9, 0.1, 0.2])],
      [0.6, flat('r', [-0.05, -0.02, 0.53], [0, 0.02, 1], [0.92, -0.35, 0])],
      [0.68, flat('r', [-0.05, -0.05, 0.53], [0, -0.04, 1], [0.92, -0.35, 0])],
      [0.8, flat('r', [-0.08, -0.45, 0.16], [0, -0.85, 0.5], [1, 0, 0.1])],
    ]) }),
  },
  // An usher or a guide passing visitors in: the open right hand comes up and out, palm up, shows the
  // way, and is let down again.
  usher: {
    cycle: 6.5, label: 'showing visitors in',
    body: (u, d) => standing(d, { tip: 2 + 3 * pulse(u, 0.45, 0.28), stance: 0.16, look: -4, lean: -2 * pulse(u, 0.45, 0.28) }),
    hands: (u) => ({ weight: ramp(u, 0.14, 0.3) * (1 - ramp(u, 0.66, 0.84)), ...keyed(clamp(u, 0.14, 0.84), [
      [0.14, flat('r', [-0.08, -0.46, 0.12], [-0.1, -0.8, 0.6], [1, 0.1, 0.2])],
      [0.34, flat('r', [-0.12, -0.24, 0.38], [-0.1, 0.05, 1], [0.5, 0.86, 0])],
      [0.5, flat('r', [-0.36, -0.2, 0.34], [-0.72, 0.08, 0.7], [0.2, 0.96, 0.1])],
      [0.62, flat('r', [-0.37, -0.21, 0.33], [-0.74, 0.04, 0.68], [0.2, 0.96, 0.1])],
      [0.84, flat('r', [-0.1, -0.47, 0.1], [-0.1, -0.88, 0.45], [1, 0.1, 0.2])],
    ]) }),
  },
});
export const TASK_KINDS = Object.freeze(Object.keys(TASKS));

/** 0 → 1 → 0 over the cycle: up by `at`, back down over `width` (fractions of the cycle). */
function pulse(u, at, width) {
  const d = Math.abs(((u - at + 1.5) % 1) - 0.5);
  return 1 - smooth(d / Math.max(1e-3, width));
}
/** T-4390: 0 → 1 between `a` and `b` of the cycle. */
function ramp(u, a, b) { return smooth((u - a) / Math.max(1e-6, b - a)); }
/** T-4390: one placed hand between keys [u, hand], eased. */
function placeKeyed(u, keys) {
  const k = keyed(clamp(u, keys[0][0], keys[keys.length - 1][0]), keys);
  return k.r;
}
/**
 * T-4390: the seller's hands over a counter `site.counter` up, through one sale: the right hand at the
 * stock by the left hand, out to the buyer, palm up for the coin, to the till at his right, and at rest
 * on the counter. At a booth's window (`site.window`) the arm reaches only as far as the sill.
 */
function counterSale(u, site) {
  const c = site?.counter ?? COUNTER_M, far = site?.window ? 0.4 : 0.62, near = site?.window ? 0.24 : 0.32;
  return { place: {
    r: placeKeyed(u, [
      [0, flat('r', [-0.19, c + 0.022, near], [0.35, 0, 1], DOWN)],
      [0.14, flat('r', [0.03, c + 0.035, near + 0.02], [0.75, -0.1, 0.7], DOWN)],
      [0.2, flat('r', [0.02, c + 0.06, near + 0.02], [0.7, 0, 0.75], [0.2, -0.95, 0])],
      [0.42, flat('r', [-0.08, c + 0.17, far], [0.1, 0.05, 1], [0.75, -0.6, 0])],
      [0.54, flat('r', [-0.08, c + 0.17, far], [0.1, 0, 1], [0.75, -0.6, 0])],
      [0.64, flat('r', [-0.09, c + 0.13, far - 0.03], [0.1, 0, 1], [0.3, 0.95, 0])],
      [0.72, flat('r', [-0.09, c + 0.13, far - 0.04], [0.1, 0, 1], [0.3, 0.95, 0])],
      [0.84, flat('r', [-0.25, c + 0.05, near], [-0.1, -0.35, 1], [0.5, -0.8, 0])],
      [1, flat('r', [-0.19, c + 0.022, near], [0.35, 0, 1], DOWN)],
    ]),
    l: flat('l', [0.17, c + 0.022, near], [-0.4, 0, 1], DOWN) } };
}
/** A ground hand that goes down at `ground` and comes up to `up` (a pull) once a cycle, offset by `off`. */
function pull(u, off, ground, up) {
  const k = pulse(u, (0.55 + off) % 1, 0.28);
  return H(mix(ground, up, k));
}
// An axe travels an arc in front of the worker. Mixing near-opposed
// shaft vectors took the handle through the face in a single frame.
// Ease the inclination instead. Keep both fists ahead of the hat brim
// as the shaft goes upright, with extra room below for a full skirt.
function axeStroke(u, own, d, skirt) {
  const rise = smooth(u / .28) - smooth((u - .33) / .17);
  const down = pulse(u, .5, .2);
  // The block has a fixed height. Pitch a shorter worker's stroke up
  // by the hip-height difference over the axe's 0.8 m length. Counter
  // the individual's extra forward tip applied by taskPose below.
  const hip = skirt ? .85 : .93;
  const contact = (skirt ? -2 : -1) + Math.atan2(hip - (d?.hipY ?? hip), .8) * 180 / Math.PI;
  const angle = (lerp(lerp(-17, contact, down), 114, rise) + (own?.tip ?? 0) * .5) * Math.PI / 180;
  const at = [.14, lerp(skirt ? -.44 : -.5, .32, rise),
    lerp(skirt ? .48 : .44, .36, rise) + .22 * rise * (1 - rise)];
  const right = R(at, [0, Math.sin(angle), Math.cos(angle)], [1, 0, 0],
    [-.88, lerp(-.4, .08, rise), lerp(-.14, -.35, rise)]);
  return { r: right, l: { fore: -.1 } };
}

/** The hands between keys [u, r, l], eased. */
function keyed(u, keys) {
  let i = 0;
  while (i < keys.length - 2 && u >= keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1];
  const k = smooth((u - a[0]) / Math.max(1e-6, b[0] - a[0]));
  // (A key's own words, `girth`, `turn`, `flip` (human-actions.js gripKeys), come with it.)
  const hand = (x, y) => (x?.fore !== undefined ? { ...x, fore: lerp(x.fore, y?.fore ?? x.fore, k) }
    : { ...x, at: mix(x.at, y.at, k), axis: mix(x.axis, y.axis, k), palm: mix(x.palm, y.palm, k), pole: mix(x.pole, y.pole, k) });
  return { r: hand(a[1], b[1]), l: a[2] ? hand(a[2], b[2]) : null };
}

/**
 * A long-handled tool keyed by where its head is (owner, 2026-11-29: a broom's head "disappears into
 * the ground"): keys [u, head, top] eased as `keyed` eases, `head` [x left, y up, z ahead] metres
 * from the spot the worker stands on, y above the ground there (0: on it), and `top` the upper
 * hand, from its own shoulder in the figure's frame. human-actions.js puts the upper hand on the
 * handle on the line from the head to `top`, and the other hand lower down the same handle, where
 * its shoulder reaches it best; humans.js lays the tool along the line from the head on the ground
 * to the upper fist, so the head is where it was keyed and both hands are on the handle.
 * `palms`: each hand's palm, figure frame (top and low), and `reach` (optional): the lower arm hung that share
 * of its length down the handle (human-actions.js).
 */
function lineKeyed(u, top, keys, palms) {
  let i = 0;
  while (i < keys.length - 2 && u >= keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1];
  const k = smooth((u - a[0]) / Math.max(1e-6, b[0] - a[0]));
  return { line: { top, head: mix(a[1], b[1], k), at: mix(a[2], b[2], k), palms } };
}

/** 0 → 1 → 0 over a haul's stoop: down by 0.42, held at the bottom to 0.56 (the hands close on the
 *  thing, or let it go), up by 0.95. */
export function haulDepth(u) {
  if (u < 0.42) return smooth(u / 0.42);
  if (u < 0.56) return 1;
  return 1 - smooth((u - 0.56) / 0.39);
}
/** The fraction of a haul's stoop at which the hands close on the thing or let it go. */
export const HAUL_CONTACT = 0.5;
/**
 * Stooped `k` (0-1) to a thing `low` metres up: lower and further over the lower it is, the knees
 * bent as the back bends, as one lifts a box off the ground and not with straight legs.
 */
function haulStoop(d, k, low) {
  const deep = clamp((0.75 - low) / 0.75, 0, 1);
  const tip = k * lerp(16, 52, deep), soft = 0.02 + k * lerp(0.05, 0.36, deep);
  return standing(d, { tip, soft, stance: 0.3, look: -14 - 18 * k });
}

/**
 * How each tool is carried on the walk between places and to and from the work (owner,
 * 2026-11-29: "they should not disappear while using it"): the right hand's grip [at, axis, palm,
 * pole] as R keys, and `slide`, how far along the tool's own +Y (task-props.js: from its head for a
 * long tool, from the fist for the rest) the fist holds it. A broom, a hoe or a rake is carried by
 * the handle in the right hand at the side, head down clear of the ground and the handle up against
 * the shoulder; an axe by the handle near its head; small things in the hand as it hangs.
 */
export const CARRY_HOLDS = Object.freeze({
  broom: { r: R([0.02, -0.56, 0.1], [0.05, 0.96, -0.26], [1, 0, 0], [-0.9, -0.3, -0.3]), slide: 0.56 },
  hoe: { r: R([0.02, -0.56, 0.1], [0.05, 0.96, -0.26], [1, 0, 0], [-0.9, -0.3, -0.3]), slide: 0.6 },
  rake: { r: R([0.02, -0.56, 0.1], [0.05, 0.96, -0.26], [1, 0, 0], [-0.9, -0.3, -0.3]), slide: 0.62 },
  axe: { r: R([0.02, -0.6, 0.08], [0, -0.96, 0.26], [1, 0, 0], [-0.9, -0.3, -0.3]), slide: 0.5 },
  pestle: { r: R([0.02, -0.56, 0.08], [0, -0.98, 0.18], [1, 0, 0], [-0.9, -0.3, -0.3]), slide: 0.05 },
  gun_upright: { r: R([0.02, -0.5, 0.08], [0, 0.98, 0.15], [1, 0, 0], [-0.9, -0.3, -0.3]), slide: 0 },
  rod_fish: { r: R([0.02, -0.5, 0.1], [0, 0.85, 0.5], [1, 0, 0], [-0.9, -0.3, -0.3]), slide: 0 },
  // A pail by its bail, the arm hanging a little out from the side with its weight.
  pail: { r: R([-0.05, -0.6, 0.04], [0, 0.15, 1], [1, 0, 0], [-0.7, -0.2, -0.7]), slide: 0 },
  // T-4023: the shovel by its handle at the side, blade down clear of the ground; the handsaw and the
  // hammer in the hanging hand; the pedlar's basket by its handle on the arm; the rug beater.
  shovel: { r: R([0.02, -0.56, 0.1], [0.05, 0.96, -0.26], [1, 0, 0], [-0.9, -0.3, -0.3]), slide: 0.55 },
  handsaw: { r: R([0.02, -0.6, 0.06], [0, -0.3, 0.95], [1, 0, 0], [-0.9, -0.3, -0.3]), slide: 0 },
  hammer: { r: R([0.02, -0.6, 0.06], [0, -0.96, 0.26], [1, 0, 0], [-0.9, -0.3, -0.3]), slide: 0 },
  basket: { r: R([-0.187, -0.52, 0.18], [0, 0, 1], [1, 0, 0], [-0.7, -0.3, -0.6]), slide: 0 },
  beater: { r: R([0.02, -0.6, 0.06], [0, -0.96, 0.26], [1, 0, 0], [-0.9, -0.3, -0.3]), slide: 0 },
  // T-4023: the hod stays on the shoulder between the pile and the wall, the hand on its pole.
  hod: { r: R([0.0, -0.12, 0.3], [0, 0.83, -0.555], [1, 0, 0], [-0.5, -0.8, -0.2]), slide: 0 },
});
/**
 * T-3553 (the owner, 2026-11-30: "in 1904 i saw people holding brooms and they penetrated through
 * their dresses"): a woman in a full skirt does not carry a long tool head down at her side, where
 * the head would be inside the skirt's bell: she carries it on her shoulder, the right hand on the
 * handle before the shoulder near its end, the handle up over the shoulder and the head behind and
 * above, as women going to and from the fields are drawn and photographed carrying a hoe or a rake
 * (and a sweeper her broom). The hand before the shoulder, the handle laid back over its top.
 */
const SHOULDERED = (slide) => ({ r: R([0.0, -0.12, 0.3], [0, -0.555, 0.832], [1, 0, 0], [-0.5, -0.8, -0.2]), slide });
export const SKIRT_CARRY_HOLDS = Object.freeze({
  broom: SHOULDERED(1.25),
  hoe: SHOULDERED(1.3),
  rake: SHOULDERED(1.35),
  // A pestle stood up over the shoulder, its heavy end behind it.
  pestle: { r: R([0.0, -0.12, 0.3], [0, 0.555, -0.832], [1, 0, 0], [-0.5, -0.8, -0.2]), slide: 0 },
  // The long hearth ladle (cook, above) held up before her, its bowl at her shoulder.
  ladle_long: { r: R([0.1, -0.38, 0.34], [0.05, 0.97, 0.22], [1, 0, 0], [-0.7, -0.6, -0.2]), slide: 0 },
  // A stave to be shaved (whittle) the same, upright in the left hand before her.
  stave: { l: L([-0.1, -0.38, 0.34], [0, 0.97, 0.24], [-1, 0, 0], [0.7, -0.6, -0.2]), slide: 0 },
});
/**
 * T-3553: and a small thing in the hand (a scrubbing brush, a ladle, a rag, a piece of sewing) is
 * not swung at her side into the skirt either: it is held before her at the waist, over the apron,
 * as a woman in a full skirt carries her hands (the clasp, T-3434). Either hand, whichever holds it.
 */
export const SKIRT_WAIST_HOLDS = Object.freeze({
  r: Object.freeze({ r: R([0.1, -0.38, 0.34], [0.25, 0.3, 0.92], [0, -0.95, 0.31], [-0.7, -0.6, -0.2]), slide: 0 }),
  l: Object.freeze({ l: L([-0.1, -0.38, 0.34], [-0.25, 0.3, 0.92], [0, -0.95, 0.31], [0.7, -0.6, -0.2]), slide: 0 }),
});
/** Tools long enough to be keyed by their head (lineKeyed) and carried by `slide`. */
export const LINE_TOOLS = Object.freeze(['broom', 'hoe', 'rake', 'shovel']);

/** Each person's own: their pace and a little of their own in the pose. */
export function taskOwn(id) {
  const r = seededRandom(`task:${id}`);
  return { tempo: 0.85 + 0.3 * r(), off: r(), reach: (r() - 0.5) * 0.06, tip: (r() - 0.5) * 6, pick: r() };
}

// ── a child's game of marbles (TASKS.play) ─────────────────────────────────────────────────────
/**
 * The ring the players kneel round: `ring_m` its drawn radius, `seat_m` how far from its middle
 * each player's spot is (task-props.js draws the game `seat_m` before the spot, so everyone at one
 * ring draws it in one place), `most` players at one ring, and `apart_m` the least room between two
 * neighbours (human-spacing.js MIN_M and a little), which widens the ring for five.
 */
export const PLAY_RING = Object.freeze({ ring_m: 0.3, seat_m: 0.62, most: 5, apart_m: 0.66 });
/** The knee on the ground: its middle this far up. */
const KNEE_Y = 0.05;
/**
 * The knee of a leg from `hip` to `ankle` ([forward, up]) on a thigh and shin of `d`, solved as
 * human-life.js frameOn solves it (the knee forward of the hip-ankle line): [forward, up].
 */
export function kneeOf(hip, ankle, d) {
  const dx = ankle[0] - hip[0], dy = ankle[1] - hip[1];
  const len = clamp(Math.hypot(dx, dy), Math.abs(d.thigh - d.shin) + 1e-3, (d.thigh + d.shin) * 0.999);
  const phi = Math.atan2(dx, -dy);
  const alpha = Math.acos(clamp((d.thigh * d.thigh + len * len - d.shin * d.shin) / (2 * d.thigh * len), -1, 1));
  const w = phi + alpha;
  return [hip[0] + d.thigh * Math.sin(w), hip[1] - d.thigh * Math.cos(w)];
}
/**
 * How this player kneels at the ring (`own`: taskOwn): { kind: 'knuckle' (on one knee, the other
 * foot flat) or 'kneel' (both knees, sat back between shots), side: 'r' or 'l' (the knee that is
 * down, and the hand that shoots) }. A full skirt kneels on both knees.
 */
export function playStyle(own, { skirt = false } = {}) {
  const p = Number.isFinite(own?.pick) ? own.pick : 0.5;
  const side = (p * 7.31) % 1 < 0.22 ? 'l' : 'r';
  if (skirt) return { kind: 'kneel', side };
  return { kind: p < 0.58 ? 'knuckle' : 'kneel', side };
}
/** 0 sat back and watching, 1 leant in over the ring for the shot: in by 0.42, out from 0.62. */
export const playLean = (u) => smooth((u - 0.26) / 0.16) * (1 - smooth((u - 0.62) / 0.18));
/**
 * T-4742: whose shot it is. Those at one ring of marbles go round it, each TURN_S after the one before, so
 * one leans in while the rest sit back and watch: how far into their shot player `i` of `n` is (0: watching)
 * at `t` seconds of the ring's clock. Before, each shot on a beat of their own, two and three at a time.
 */
export const TURN_S = 2.6;
export function playTurn(t, i, n) {
  const cycle = TASKS.play.cycle, round = Math.max(cycle, n * TURN_S);
  const into = (((t - (i * round) / Math.max(1, n)) % round) + round) % round;
  return into < cycle ? into / cycle : 0;
}
/** The pose of a player at the ring, `u` into their turn. */
function playBody(u, d, own, style) {
  const k = d.thigh / DIMS.thigh;
  const lean = playLean(u);
  // The shot: the knuckle set down at the ring's edge (before the spot by the seat less the ring), and
  // the thumb's flick lifting it a little and on.
  const flick = pulse(u, 0.52, 0.05);
  const edge = PLAY_RING.seat_m - PLAY_RING.ring_m - 0.02 + own.reach * 0.5;
  const shot = [edge + 0.03 * flick, 0.03 + 0.015 * flick, 0.05];
  const kneeX = 0.03 * k;
  // A knee on the ground, and the hip on its thigh from that knee, `back` degrees behind upright; the
  // ankle behind the knee by the shin's own length (the foot's top on the ground), so the leg's solve
  // (kneeOf, human-life.js) puts the knee back where it was set down, on the ground, at every lean.
  const hipOn = (back) => [kneeX - d.thigh * Math.sin(back * Math.PI / 180), KNEE_Y + d.thigh * Math.cos(back * Math.PI / 180)];
  const ANKLE_DOWN = 0.085;
  const backAnkle = (skew = 0) => ({ ankle: [kneeX - Math.sqrt(d.shin * d.shin - (ANKLE_DOWN - KNEE_Y) ** 2) - skew, ANKLE_DOWN], foot: -170 });
  let body;
  if (style.kind === 'knuckle') {
    // Down on one knee, the thigh near upright over it; leaning in, the hip comes forward over the
    // knee as the front foot takes the weight.
    const hip = hipOn(lerp(6, -10, lean));
    const down = backAnkle();
    const up = { ankle: [kneeX + d.thigh * 0.85, ANKLE_Y], foot: 0 };
    const frontKnee = kneeOf(hip, up.ankle, d);
    const thighOn = [kneeX, KNEE_Y];
    body = { tip: lerp(14, 44, lean), hip, lean: lerp(-4, -8, lean), look: lerp(-26, -12, lean), spread: 7, a: down, b: up,
      hands: {
        // Watching: the shooting hand on the thigh of the knee that is down; leant in, its knuckle down.
        a: H(mix([lerp(thighOn[0], hip[0], 0.45) + 0.05, lerp(thighOn[1], hip[1], 0.45) + 0.04, 0.12], shot, smooth(Math.min(1, lean * 2))), [0.6, 0.4, -0.3]),
        // The other forearm across the knee that is up, the hand over it.
        b: H([frontKnee[0] + 0.02, frontKnee[1] + 0.05, 0.11], [0.5, 0.5, -0.2]),
      } };
  } else {
    // On both knees: sat back on the heels while the others shoot, up off them and over the ring for
    // the shot (the thigh near upright then), the other hand set down beside for the reach.
    const hip = hipOn(lerp(46, 12, lean));
    const a = backAnkle(), b = backAnkle(0.012);
    const onThigh = (out) => [lerp(kneeX, hip[0], 0.4) + 0.04, lerp(KNEE_Y, hip[1], 0.4) + 0.05, out];
    body = { tip: lerp(8, 48, lean), hip, lean: lerp(-2, -6, lean), look: lerp(-24, -14, lean), spread: 9, a, b,
      hands: {
        a: H(mix(onThigh(0.11), shot, smooth(lean)), [0.6, 0.4, -0.3]),
        b: H(mix(onThigh(0.11), [edge * 0.7, 0.03, 0.2], smooth(lean)), [0.6, 0.4, -0.3]),
      } };
  }
  return { ...body, side: style.side };
}
/** A child at jackstones (TASKS.jacks): sat back on the heels as at marbles, leant in over the jacks
 *  as the left hand goes down to them while the ball is up. */
function jacksBody(u, d, own) {
  const body = playBody(0.05, d, own, { kind: 'kneel', side: 'r' });
  const pick = pulse(u, 0.4, 0.16);
  const k = d.thigh / DIMS.thigh;
  const rest = [lerp(0.03 * k, body.hip[0], 0.4) + 0.04, lerp(KNEE_Y, body.hip[1], 0.4) + 0.05, 0.11];
  return { ...body, tip: body.tip + 30 * pick, look: body.look - 10 * pick,
    hands: { a: null, b: H(mix(rest, [JACKS_AT - 0.06, 0.03, 0.04], pick), [0.6, 0.4, -0.3]) } };
}
/** A child at the skipping rope (TASKS.skip): up off the ground as the rope passes under (mid-cycle,
 *  when humans.js has it at the feet), down and the knees eased between. */
const SKIP_HOP_M = 0.07;
function skipBody(u, d) {
  const hop = SKIP_HOP_M * pulse(u, 0.5, 0.2) * (d.thigh / DIMS.thigh + 0.4) / 1.4;
  const give = 0.035 * pulse(u, 0.0, 0.2);
  return { tip: 2, hip: [0, d.hipY - 0.02 - give + hop], lean: 0, look: -4,
    a: { ankle: [0.05, ANKLE_Y + hop], foot: -8 * pulse(u, 0.5, 0.2) }, b: { ankle: [-0.05, ANKLE_Y + hop], foot: -8 * pulse(u, 0.5, 0.2) } };
}

/**
 * The places round one marbles ring at `centre` ({e, n}) for `count` players: player `i`'s spot,
 * a seat's distance from the middle (PLAY_RING; wider when five would sit closer than `apart_m`),
 * turned to it (`heading`, degrees). `turn` (degrees) sets where round the ring the first sits.
 * At most PLAY_RING.most at one ring.
 */
export function playRing(centre, count, i, turn = 0) {
  const n = clamp(Math.floor(count), 1, PLAY_RING.most);
  const r = n < 2 ? PLAY_RING.seat_m : Math.max(PLAY_RING.seat_m, PLAY_RING.apart_m / (2 * Math.sin(Math.PI / n)));
  const deg = turn + (360 / n) * (i % n);
  const a = (deg * Math.PI) / 180;
  const e = centre.e + Math.sin(a) * r, nn = centre.n + Math.cos(a) * r;
  return { e, n: nn, heading: (deg + 180) % 360, r };
}

const DIMS = Object.freeze({ hipY: 0.94, thigh: 0.45, shin: 0.41 });
/**
 * The pose and the hands of `kind` at `time` seconds for a person (`own`, taskOwn), on a body of
 * `dims` (human-life.js). `body` is a frame as human-motions.js motionFrame returns (w 1), or null
 * where the person stands as they stand; `hands` the held hands ({ r, l }, l possibly `fore`).
 */
export function taskPose(kind, time, own = taskOwn('human'), dims = DIMS, { u: at = null, low = undefined, skirt = false, site = null } = {}) {
  let T = TASKS[kind];
  if (!T) return null;
  // In a full skirt, a kind that has its own way of doing it there (`skirt`) is done that way.
  if (skirt && T.skirt) T = { ...T, ...T.skirt };
  const cyc = T.cycle * own.tempo;
  const u = Number.isFinite(at) ? clamp(at, 0, 1) : (((time / cyc) + own.off) % 1 + 1) % 1;
  const d = { ...DIMS, ...dims };
  let body = T.body ? T.body(u, d, own, low, site) : null;
  if (body) body = { side: 'r', spread: 0, lean: 0, look: 0, ...body, tip: (body.tip ?? 0) + own.tip * 0.5, w: 1,
    hands: { a: body.hands?.a ?? null, b: body.hands?.b ?? null } };
  return { u, body, hands: T.hands ? T.hands(u, own, site, d) : null };
}

/** T-4390: whether the tool in hand `side` is there at `u` of the cycle (a ticket until the buyer has it). */
export function toolShown(kind, side, u) {
  const span = TASKS[kind]?.shows?.[side];
  return !span || !Number.isFinite(u) || (u >= span[0] && u < span[1]);
}

/** The hold a tool is carried in on the walk: in a full skirt, SKIRT_CARRY_HOLDS where it has one. */
export function carryHold(tool, { skirt = false } = {}) {
  return (skirt && SKIRT_CARRY_HOLDS[tool]) || CARRY_HOLDS[tool] || null;
}

/** The hands of a carried task on the walk (null: the arms swing as they walk); `skirt`: in a full skirt. */
export function walkHands(kind, { skirt = false } = {}) {
  const T = TASKS[kind];
  if (T?.walkHands) return T.walkHands();
  const tool = (skirt && T?.skirt?.tool?.r) || T?.tool?.r;
  const hold = carryHold(tool, { skirt });
  if (!skirt || T?.haul) return hold ? { r: hold.r, l: null } : null;
  // In a full skirt nothing swings at her side: what has no carry of its own is held at the waist.
  const r = hold?.r ?? (tool ? SKIRT_WAIST_HOLDS.r.r : null);
  const l = T?.tool?.l ? (carryHold(T.tool.l, { skirt })?.l ?? SKIRT_WAIST_HOLDS.l.l) : null;
  return r || l ? { r, l } : null;
}

// ── the ground each kind of work is done on ──────────────────────────────────────────────────────
// The owner, 2026-12-04: "I have seen lots of maids sweeping the lawn which does not make sense".
// A broom is for a floor, a step, a walk, a porch, an area-way or a deck, and a scrubbing brush the
// same; a hoe, a rake and the weeding are for the earth of a garden, a field or a lawn. So work done
// on `hard` ground is done only at the places its span writes (the records lay those on paving: the
// entrance's step and walk, the deck, the shop's door), and is never moved about to places a day
// invents near them (human-days.js jobAbout), which fall where they will, on the grass beside;
// work done on `soft` ground may potter about its place, as it always has.
export const TASK_GROUND = Object.freeze({ sweep: 'hard', scrub: 'hard', hoe: 'soft', weed: 'soft', rake: 'soft', hay: 'soft' });
/** True when `kind` is done only at the places its span writes, never about them (TASK_GROUND). */
export const keepsPlace = (kind) => TASK_GROUND[kind] === 'hard';

// ── where a garden's work is done (owner, 2026-12-07) ─────────────────────────────────────────────
// Of Frances Glessner, weeding in the middle of her court's lawn: "this does not look natural she is
// apparently gardening but is just all over the grass. if you have people gardening they should
// garden. she can walk around and inspect the house". Weeding and hoeing are done at a bed: the worker
// kneels (or stands, with the hoe) just off its edge, turned into it, and moves along that edge between
// its places. Where no bed is near the place the day writes, there is nothing to weed, and the worker
// walks the grounds and looks things over instead (human-days.js). Raking stays where it was: leaves
// are raked off a lawn.
export const BED_TASKS = Object.freeze(new Set(['weed', 'hoe']));
/** Whether a span's work of `kind` is a garden's, done at a bed: weeding or hoeing that its words put in
 *  a garden, a bed or among plants (gathering rushes by the river, hoeing a field, need none). */
export const needsBed = (doing, kind) => BED_TASKS.has(kind) && /garden|weed|flower|plant|vegetable|currant|\bbeds?\b/i.test(String(doing ?? ''));
/** How far from the place a day writes a bed may be and still be the one its words mean. */
export const BED_REACH_M = 14;
/** How far off the bed's edge the worker is put: the knees just off it, or the hoe's reach back. */
export const BED_STAND_M = Object.freeze({ weed: 0.4, hoe: 0.8 });
/** How far apart along the edge the places of the work are. */
const BED_STEP_M = 1.2;

/** A garden's bed rectangle row ([e, n, half_length, half_width, heading_deg, ...], the yards' row
 *  format) as a polygon [[e, n], ...]. */
function rowPoly([e, n, hl, hw, deg]) {
  const h = (deg * Math.PI) / 180, a = [Math.sin(h) * hl, Math.cos(h) * hl], b = [Math.cos(h) * hw, -Math.sin(h) * hw];
  return [[e + a[0] + b[0], n + a[1] + b[1]], [e - a[0] + b[0], n - a[1] + b[1]], [e - a[0] - b[0], n - a[1] - b[1]], [e + a[0] - b[0], n + a[1] - b[1]]];
}
/**
 * Every bed of a scene, world {e, n} polygons: `gardens` (data/gardens/<scene>.json records, each
 * bed's `poly` in its garden's frame), `lots` (the front and back yards' lots: `beds` rows, and back
 * yards' `surfaces` of kind garden_bed). -> [{ id, pts: [[e, n], ...] }].
 */
export function gardenBeds({ gardens = [], lots = [] } = {}) {
  const out = [];
  for (const g of gardens ?? []) {
    const f = g?.frame;
    if (!f?.origin || !f.u || !f.v) continue;
    const at = ([u, v]) => [f.origin[0] + f.u[0] * u + f.v[0] * v, f.origin[1] + f.u[1] * u + f.v[1] * v];
    for (const b of g.beds ?? []) if (Array.isArray(b.poly) && b.poly.length >= 3) out.push({ id: `${g.id}:${b.id}`, pts: b.poly.map(at) });
  }
  for (const lot of lots ?? []) {
    (lot?.beds ?? []).forEach((row, i) => { if (Array.isArray(row) && row.length >= 5) out.push({ id: `${lot.parcel}:bed:${i}`, pts: rowPoly(row) }); });
    for (const sf of lot?.surfaces ?? []) {
      if (sf?.kind === 'garden_bed' && Array.isArray(sf.polygon_local_m) && sf.polygon_local_m.length >= 3) out.push({ id: sf.id, pts: sf.polygon_local_m });
    }
  }
  return out;
}
const inPoly = (p, pts) => {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > p.n) !== (yj > p.n) && p.e < ((xj - xi) * (p.n - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};
/** The nearest point of segment a-b to p, and its share t along it. */
const onSeg = (p, a, b) => {
  const de = b[0] - a[0], dn = b[1] - a[1], L = de * de + dn * dn || 1e-12;
  const t = clamp(((p.e - a[0]) * de + (p.n - a[1]) * dn) / L, 0, 1);
  return { t, e: a[0] + de * t, n: a[1] + dn * t };
};
const bearingOf = (de, dn) => (((Math.atan2(de, dn) * 180) / Math.PI) + 360) % 360;
/** Cells of side `size` holding the items whose box ({e0, n0, e1, n1}) reaches them. */
function boxCells(items, boxOf, size) {
  const cells = new Map();
  for (const it of items) {
    const b = boxOf(it);
    if (!b) continue;
    for (let ce = Math.floor(b.e0 / size); ce <= Math.floor(b.e1 / size); ce++) {
      for (let cn = Math.floor(b.n0 / size); cn <= Math.floor(b.n1 / size); cn++) {
        const k = `${ce},${cn}`;
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k).push(it);
      }
    }
  }
  return (p, r) => {
    const seen = new Set();
    for (let ce = Math.floor((p.e - r) / size); ce <= Math.floor((p.e + r) / size); ce++) {
      for (let cn = Math.floor((p.n - r) / size); cn <= Math.floor((p.n + r) / size); cn++) for (const it of cells.get(`${ce},${cn}`) ?? []) seen.add(it);
    }
    return [...seen];
  };
}
const boxOfPts = (pts) => {
  if (!Array.isArray(pts) || pts.length < 2) return null;
  let e0 = Infinity, n0 = Infinity, e1 = -Infinity, n1 = -Infinity;
  for (const [e, n] of pts) { e0 = Math.min(e0, e); n0 = Math.min(n0, n); e1 = Math.max(e1, e); n1 = Math.max(n1, n); }
  return { e0, n0, e1, n1 };
};
/**
 * `bedNear(p, { reach, kind, clear })` over `beds` (gardenBeds): the bed nearest {e, n} within
 * `reach` metres, and where its work is done: `spots` ({e, n}, the first nearest p) just off the
 * edge of it nearest p (BED_STAND_M[kind] out), each clear (`clear(q)`) and in no bed, and `face`
 * the bearing into the bed; or, for p already in a bed (a field, a big plot written on its ground),
 * spots about p in that bed and face null. Null where no bed is near or none of its edges is clear.
 */
export function bedFinder(beds = []) {
  const near = boxCells(beds, (b) => boxOfPts(b.pts), 16);
  return (p, { reach = BED_REACH_M, kind = 'weed', clear = () => true } = {}) => {
    if (!p || !Number.isFinite(p.e) || !Number.isFinite(p.n)) return null;
    const list = near(p, reach);
    const inAny = (q) => list.some((b) => inPoly(q, b.pts));
    const ranked = [];
    for (const b of list) {
      if (inPoly(p, b.pts)) {
        // In the bed already: its work about that place, inside the same bed.
        const spots = [p];
        for (const [de, dn] of [[1.1, 0], [-1.1, 0], [0, 1.1], [0, -1.1]]) {
          const q = { e: p.e + de, n: p.n + dn };
          if (spots.length < 3 && inPoly(q, b.pts) && clear(q)) spots.push(q);
        }
        return { id: b.id, spots, face: null, inside: true };
      }
      const pts = b.pts;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], c = pts[(i + 1) % pts.length], q = onSeg(p, a, c), d = Math.hypot(p.e - q.e, p.n - q.n);
        if (d <= reach) ranked.push({ b, a, c, q, d });
      }
    }
    ranked.sort((x, y) => x.d - y.d);
    const stand = BED_STAND_M[kind] ?? BED_STAND_M.weed;
    for (const { b, a, c, q } of ranked) {
      const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (len < 0.4) continue;
      const ue = (c[0] - a[0]) / len, un = (c[1] - a[1]) / len;
      // Out of the bed: the edge's normal on the side its middle's step does not fall in the bed.
      let oe = un, on = -ue;
      const mid = { e: (a[0] + c[0]) / 2, n: (a[1] + c[1]) / 2 };
      if (inPoly({ e: mid.e + oe * 0.05, n: mid.n + on * 0.05 }, b.pts)) { oe = -oe; on = -on; }
      const s0 = q.t * len, lo = Math.min(0.3, len / 2), hi = Math.max(len - 0.3, len / 2);
      const spots = [];
      for (const s of [s0, s0 - BED_STEP_M, s0 + BED_STEP_M, s0 - 2 * BED_STEP_M, s0 + 2 * BED_STEP_M]) {
        const k = clamp(s, lo, hi);
        const sp = { e: a[0] + ue * k + oe * stand, n: a[1] + un * k + on * stand };
        if (spots.length >= 3 || spots.some((o) => Math.hypot(o.e - sp.e, o.n - sp.n) < 0.6)) continue;
        if (!inAny(sp) && clear(sp)) spots.push(sp);
      }
      if (spots.length) return { id: b.id, spots, face: bearingOf(-oe, -on), inside: false };
    }
    return null;
  };
}
/**
 * `lookAt(p)` over building `footprints` (human-days.js clearWayOf's: `pts` polygons or `walls`
 * segments; `ground` ones skipped): the bearing from {e, n} to the nearest wall within `reach`
 * metres, or null. Someone walking the grounds stops and looks the house over.
 */
export function wallFacer(footprints = [], { reach = 14 } = {}) {
  const usable = (footprints ?? []).filter((fp) => fp && !fp.ground && (Array.isArray(fp.walls) || (Array.isArray(fp.pts) && fp.pts.length >= 3)));
  const boxOf = (fp) => (Array.isArray(fp.walls)
    ? boxOfPts(fp.walls.flatMap((w) => [[w.a.e, w.a.n], [w.b.e, w.b.n]])) : boxOfPts(fp.pts));
  let near = null;
  return (p) => {
    if (!p || !Number.isFinite(p.e)) return null;
    near ??= boxCells(usable, boxOf, 24);
    let best = null;
    for (const fp of near(p, reach)) {
      const segs = Array.isArray(fp.walls) ? fp.walls.map((w) => [[w.a.e, w.a.n], [w.b.e, w.b.n]])
        : fp.pts.map((x, i) => [x, fp.pts[(i + 1) % fp.pts.length]]);
      for (const [a, c] of segs) {
        const q = onSeg(p, a, c), d = Math.hypot(q.e - p.e, q.n - p.n);
        if (d > 0.05 && d <= reach && (!best || d < best.d)) best = { d, q };
      }
    }
    return best ? bearingOf(best.q.e - p.e, best.q.n - p.n) : null;
  };
}

// ── which work a span's words name ────────────────────────────────────────────────────────────
// First match wins; read in order. `adult`: a child does not split wood or pound corn (a child
// helping at the mortar or with the wood carries); `season`: a garden in the growing months is
// weeded and in the rest raked.
const RULES = [
  // T-4023: the 1871 city's trades, read before the older words they share ('sacks', 'carrying').
  [/calling (the |his )?(evening |morning )?papers|newspapers/i, 'papers'],
  [/beating (the )?(rugs?|carpets?)/i, 'beat_rug'],
  [/walking (his|the) beat|on (his|the) beat|his rounds/i, 'patrol'],
  [/pedd?l|basket of|his basket|her basket/i, 'basket'],
  [/laying (the )?brick|the mason'?s? (line|wall)/i, 'trowel'],
  [/\bhod\b/i, 'hod'],
  [/carrying (the )?bricks/i, 'bricks'],
  [/hammering|nailing/i, 'hammer'],
  [/\bsawing\b|at the trestle/i, 'saw'],
  [/shovell?ing (the )?sand/i, 'shovel_sand'],
  [/shovell?ing (the )?grain/i, 'shovel_grain'],
  [/shovell?ing/i, 'shovel'],
  [/(carrying|rolling|moving|loading|stacking) (the )?(kegs|barrels)/i, 'barrel'],
  [/carrying (the )?(boards|planks|lumber)|unloading the lumber|piling (the )?(boards|lumber)/i, 'boards'],
  [/carrying (the )?(sacks|grain bags)|sacks of|loading (the )?sacks/i, 'sack'],
  [/play|toddling/i, 'play'],
  // T-4317 (H32): the haying, and a smith's piece cooled in the trough.
  [/at the haystacks|haying|haymaking|making hay|raking (the )?hay/i, 'hay'],
  [/cooling (a|the) piece|in the (slack )?trough|quench/i, 'quench'],
  [/eating|evening meal with|meal at the|meal with the lodge|early meal/i, 'eat'],
  [/smoking|his pipe|a pipe/i, 'smoke'],
  [/fishing/i, 'fish'],
  [/clean(ing)? (his|the) gun|cleaning and mending equipment|arms inspected/i, 'clean_gun'],
  [/pound|mortar|grinding corn|horse mill/i, 'pound'],
  [/splitt|cutting (and splitting )?(fire)?wood|cutting wood|chopp|woodpile|cutting poles/i, 'split'],
  [/harness|carriage washed|\brubbing down/i, 'harness'],
  [/over the men|seeing the|staved|overseeing/i, 'inspect'],
  [/sweep|swept|servants' entry/i, 'sweep'],
  [/\brack\b|scaffold|game/i, 'cut'],
  [/pirogue|bailing/i, 'water'],
  [/sugar/i, 'carry'],
  [/scrub|scour/i, 'scrub'],
  [/wash|wring|linen/i, 'wash'],
  [/scrap|hide|deerskin|skin/i, 'scrape'],
  [/cutting meat|meat for the rack|meat to dry|slicing|butcher|cleaning the fish/i, 'cut'],
  [/hoe|cornfield|field|plough|garden fatigue|fencing/i, 'hoe'],
  [/fallen leaves|leaves/i, 'rake'],
  [/dormant/i, 'inspect'],
  // T-3553 (owner, 2026-12-07: "she can walk around and inspect the house"): walking the court or the
  // grounds and looking over the house is looking things over, whatever plants the words name.
  [/walk(ing)? (round |about |around )?(the|her|his) (court|grounds|yard|garden)|look(ing)? over the house/i, 'inspect'],
  [/garden|weeding|picking|flowers|plants|gathering|vegetables|currant/i, 'weed'],
  [/cook|kettle|hearth|fire made up|making up the fire|feeding the .*fire|east fire|banking the fire|lighting the fire|the fire in the morning|fires banked/i, 'cook'],
  [/water|milking|pails/i, 'water'],
  [/firewood|wood|sticks/i, 'wood'],
  [/whittl|shaving|bow stave|fish spear|paddle|poles for/i, 'whittle'],
  [/mend|sew|moccasin|strap|\btack|saddle|bridle|cord|weav|mat\b|cloth/i, 'sew'],
  [/harness|pony|horse|\bteam|stable|carriage washed|\brubbing down/i, 'harness'],
  [/air and brush|brush/i, 'brush'],
  [/carry|carrying|deliver|goods|chests|boxes|bundles|bedding|baggage|provisions|loading|stowing|packing|stacking|kitchen work|sacks/i, 'carry'],
  [/minding|(?<!a walk )with the children/i, 'sew'],   // out on a walk with them she does not sit down to sew
  [/canoe/i, 'whittle'],
  [/dairy|cattle|stock|fodder/i, 'water'],
  [/farm|about (his|the) place/i, 'hoe'],
  // T-4317 (H32): a farm known by its owner's name (Charles Lee's farm up the South Branch, 1812,
  // "Lee's Place" in the 1812 records): a day there is the farm's work.
  [/^at [A-Z][a-z]+'s Place\b/, 'hoe'],
  [/evening chores|morning at the yard/i, 'wood'],
  [/fatigue duty|opening for the day|clearing up|at work,? in the open/i, 'carry'],
  [/inspect|checking|looking over|seeing to|check the/i, 'inspect'],
];
const GROWING = new Set([4, 5, 6, 7, 8, 9]);
/** The children's games (GAMES): play, never work; in after dark. */
export const GAME_KINDS = new Set(['play', 'jacks', 'top', 'skip']);
/**
 * The kind of work `doing` names, or null. `who`: { child, month (1-12), adult } (all optional).
 * A child is given only a child's share: play, or the carrying of wood and water.
 */
export function taskFor(doing, who = {}) {
  const { child = false, youth = false, month = null } = who;
  const text = String(doing ?? '');
  if (!text) return null;
  let kind = null;
  for (const [re, k] of RULES) if (re.test(text)) { kind = k; break; }
  if (kind === 'weed' && Number.isFinite(month) && !GROWING.has(month) && !/gather|picking|vegetables/i.test(text)) kind = 'rake';
  // A working youth (a newsboy of fourteen, Kevin 2026-12-11: "he played marbles" at his corner) is
  // at the work their day names; a younger child at a child's share of it, or at play.
  if (child && !youth && kind && !CHILD_KINDS.has(kind)) kind = /water/i.test(text) ? 'water' : /wood/i.test(text) ? 'wood' : 'play';
  if (kind === 'play') kind = gameFor(who);
  else if (kind && VARIETY[kind] && String(who.scene) === '1871' && VARIETY[kind].when.test(text)) kind = pick(VARIETY[kind].of, `chore:${who.id ?? 'human'}`);
  return kind;
}

/** What a child (not a working youth) is given of the work a span names. */
const CHILD_KINDS = new Set(['play', 'wood', 'water', 'eat', 'carry', 'weed', 'fish', 'papers', 'sweep', 'basket']);
/** `[kind, weight]` drawn by a seed. */
function pick(of, key) {
  const total = of.reduce((a, [, w]) => a + w, 0);
  let r = seededRandom(key)() * total;
  for (const [k, w] of of) { r -= w; if (r < 0) return k; }
  return of.at(-1)[0];
}
/**
 * T-3553 (Kevin 2026-12-11: "an inordinate amount of kids playing marbles all over the streets can you
 * give them and any people other things to do"). The games of the walk. A household's children are at
 * one sort of game together (`group`: their home): down on the planks round one ring (marbles, and
 * jackstones), or up on their feet (tops, and the skipping rope), so town-1871.js rings only the
 * kneelers; within it the girls more often at jacks and the rope, the boys at marbles and tops, as the
 * period's books of children's games have them. One child in four is at a small chore of the house
 * instead (the step swept, water or wood carried in). A toddler kneels at the ring with the others,
 * and only watches a game that wants a big child's hands (null: they stand by).
 */
export const GAMES = Object.freeze({
  kneel: Object.freeze({ m: Object.freeze([['play', 4], ['jacks', 1]]), f: Object.freeze([['jacks', 3], ['play', 1]]) }),
  stand: Object.freeze({ m: Object.freeze([['top', 3], ['skip', 1]]), f: Object.freeze([['skip', 3], ['top', 1]]) }),
  chores: Object.freeze([['sweep', 2], ['water', 1], ['wood', 1]]),
});
/** Of households, the share whose children kneel round a ring (the rest are on their feet). */
const KNEEL_SHARE = 0.55;
const CHORE_SHARE = 0.25;
/** The sort of game a household's children are at: 'kneel' (a ring) or 'stand'. */
export function householdGame(group) {
  return seededRandom(`games:${group ?? 'human'}`)() < KNEEL_SHARE ? 'kneel' : 'stand';
}
export function gameFor({ id = 'human', group = null, female = false, toddler = false, scene = null } = {}) {
  // The 1871 city's (where Kevin saw it): the other years' children keep their own play.
  if (String(scene) !== '1871') return 'play';
  if (!toddler && seededRandom(`chore-or-game:${id}`)() < CHORE_SHARE) return pick(GAMES.chores, `chore:${id}`);
  const sort = householdGame(group ?? id);
  if (toddler && sort === 'stand') return null;
  return pick(GAMES[sort][female ? 'f' : 'm'], `game:${id}`);
}
/**
 * A span every one of a kind of person has at the same hour (every housewife's morning "scrubbing the
 * step and the washing") is done each in their own way at it: one scrubs the step, one sweeps the
 * walk, one beats a rug, one is at the tub (Kevin 2026-12-11, "and any people other things to do").
 * `when` the words it applies to; `of` the kinds and their weights, drawn by the person.
 */
const VARIETY = Object.freeze({
  scrub: Object.freeze({ when: /scrubbing the step and the washing/i, of: [['scrub', 3], ['sweep', 3], ['beat_rug', 1.5], ['wash', 2]] }),
  // T-4172 (L9, left by PR 2607: "cargo is carried as the town's crate"): the lake's freight over a
  // gangway, along a deck, up a dock or between the wagons and a commission house's door is sacks,
  // barrels and boxes, each hand at one of them by their id (salt, flour, pork and whisky came in
  // barrels, grain and flour in sacks, merchandise in cases; Andreas vol. 2, the trade tables).
  carry: Object.freeze({ when: /\bcargo\b|the goods (off|on|from|down|up|between)|trucking the goods|stacking the goods/i,
    of: [['sack', 3], ['barrel', 3], ['carry', 2]] }),
});

/**
 * T-3553: the other work a span's words name once its garden is taken out of them ("milking, the hens
 * and the garden" -> the milking pail), for someone whose garden has no bed near the place their day
 * writes; null when the words name nothing else (they walk the grounds and look things over).
 */
export function besideGarden(doing, who = {}) {
  const rest = String(doing ?? '').replace(/\b(the |his |her |a )?(kitchen |spring |courtyard )?(garden|gardens|weeding|hoeing|flowers|plants|vegetables|currant bushes)\b/gi, ' ');
  const kind = /[a-z]{3}/i.test(rest) ? taskFor(rest, who) : null;
  return kind && !BED_TASKS.has(kind) && kind !== 'rake' ? kind : null;
}

/**
 * Someone at a span that names only a place and an hour ("evening at the lodge door", "morning at
 * the yard", "back at the camp"), out of doors and not in a talk, is at the ordinary work of it:
 * the morning's fire, the evening pipe or the sewing, a child's play. Null where their words name
 * something else they are at (a council, a muster, a sentry's post, a watch): those stand as they
 * are. The choice per person is fixed by their id.
 */
export function idleTask(doing, { child = false, youth = false, female = false, scene = null, id = 'human', month = null, group = null, toddler = false } = {}) {
  const text = String(doing ?? '');
  if (/council|muster|sentry|guard|watch|parade|tattoo|retreat|command|drill|orderly|gate|wharf|boat|landing|trading|waiting|standing|killed|fight|mounted|riding|column|march|shout|listening|defending|beside|behind|corporal|officer|orders/i.test(text)) return null;
  const found = taskFor(text, { child, youth, month, id, female, group, toddler, scene });
  if (found) return found;
  if (!/(at|before|by) (the|his|her) (lodge|yard|door|camp|house|quarters|fire)|^(up|morning|evening|back|resting|sitting|idling|up before)/i.test(text)) return null;
  if (child && !youth) return gameFor({ id, female, group, toddler, scene });
  const r = seededRandom(`idle:${id}`)();
  if (String(scene) === '1904') return null;   // a Prairie Avenue household does not sit in the street
  if (/morning|up |up$|first light|dawn/i.test(text)) return female ? (r < 0.6 ? 'cook' : 'water') : (r < 0.5 ? 'wood' : 'split');
  if (/evening|night|sitting|resting|idling/i.test(text)) return female ? (r < 0.7 ? 'sew' : 'cook') : (r < 0.55 ? 'smoke' : 'whittle');
  return female ? (r < 0.5 ? 'sew' : 'water') : (r < 0.5 ? 'whittle' : 'wood');
}

/**
 * T-4317 (H32): the work a `work` span has someone at. Its words' kind (taskFor), else, for a span
 * that names only a place ("at home before his house", "at the yard"), the ordinary work of that
 * place and hour as someone standing there is given it (idleTask), so a span written as work is
 * never stood through where a span written as standing would be worked.
 */
export function workTask(doing, who = {}) {
  const found = taskFor(doing, who);
  if (found) return found;
  return idleTask(doing, who);
}

/**
 * T-4317 (H32): the outdoor `work` spans that are rested on purpose: words that name work done in a
 * formation or with no thing in the hands, which no task here would make truer. Each is [words,
 * why]. Someone at one walks between the places their span writes and stands at each (human-days.js
 * startActivity), as before; tools/test_human_tasks.mjs holds every other work span to a task.
 */
export const WORK_RESTS = Object.freeze([
  // The 1835 garrison's morning drill before the barracks (inside_1835.json routine `soldier`,
  // 102 men): a drill is the company's marching and halting in rank, which their walk between the
  // places of the front and the halt at each is; a chore or a tool would make it less true.
  Object.freeze([/^drill$/i, 'a company drill: marched and halted in rank, nothing in the hands']),
]);
/** The documented reason a `work` span with no task is rested (WORK_RESTS), or null. */
export function workRest(doing) {
  const text = String(doing ?? '');
  return WORK_RESTS.find(([re]) => re.test(text))?.[1] ?? null;
}

// ── the hour and the season (owner, 2026-11-29: "time of day and season dependent activities so
// people don't garden at night in winter") ──────────────────────────────────────────────────────
// Sunrise and sunset at Chicago (41.9° N) on the middle of each month, in local standard hours,
// from the ordinary solar formulas (no daylight time before 1918). Work out of doors that wants
// the light starts half an hour before sunrise and ends half an hour after sunset.
const SUN = [null, [7.3, 16.7], [6.9, 17.3], [6.2, 17.9], [5.4, 18.4], [4.7, 19.0], [4.3, 19.4],
  [4.5, 19.3], [5.0, 18.8], [5.6, 18.0], [6.1, 17.1], [6.8, 16.5], [7.2, 16.3]];
const TWILIGHT_H = 0.5;
/** Kinds that need daylight: none of them is done by a lantern or the fire's light. */
const DAYLIGHT = new Set(['weed', 'hoe', 'rake', 'hay', 'sweep', 'split', 'pound', 'sew', 'whittle', 'clean_gun', 'scrub',
  'wash', 'scrape', 'cut', 'fish', 'play', 'jacks', 'top', 'skip',
  // T-4023: and the 1871 trades out of doors: no building, yard or street trade after dark.
  'saw', 'hammer', 'trowel', 'bricks', 'shovel', 'boards', 'stone', 'beat_rug', 'basket', 'papers', 'hod', 'shovel_sand', 'shovel_grain']);
/** Months each seasonal kind is done in: the garden grows April to September, its leaves are raked
 *  in the fall and the spring clearing, the wash and the fishing stop while the ground is frozen. */
const MONTHS = { weed: [4, 5, 6, 7, 8, 9], hoe: [4, 5, 6, 7, 8, 9, 10], rake: [3, 4, 9, 10, 11], hay: [6, 7, 8, 9],
  wash: [3, 4, 5, 6, 7, 8, 9, 10, 11], fish: [3, 4, 5, 6, 7, 8, 9, 10, 11], scrub: [3, 4, 5, 6, 7, 8, 9, 10, 11],
  // T-4023: brick is not laid in the frost (the mortar freezes), and rugs are beaten in the open months.
  trowel: [4, 5, 6, 7, 8, 9, 10, 11], bricks: [4, 5, 6, 7, 8, 9, 10, 11], hod: [4, 5, 6, 7, 8, 9, 10, 11], beat_rug: [3, 4, 5, 6, 7, 8, 9, 10, 11] };
/** True when `hour` (0-24, local) is light enough for out-of-doors work in `month` (1-12). */
export function daylight(hour, month) {
  if (!Number.isFinite(hour)) return true;
  const [rise, set] = SUN[month] ?? [6, 18];
  return hour >= rise - TWILIGHT_H && hour <= set + TWILIGHT_H;
}
/** Null when `kind` can be done at `hour` in `month`; else why not ('too dark', 'out of season'). */
export function taskUnfit(kind, { hour = null, month = null } = {}) {
  if (!kind) return null;
  if (Number.isFinite(month) && MONTHS[kind] && !MONTHS[kind].includes(month)) return 'out of season';
  if (DAYLIGHT.has(kind) && !daylight(hour, Number.isFinite(month) ? month : 6)) return 'too dark';
  return null;
}
/**
 * The work someone at `kind` does at this hour and season: `kind` itself when it fits, else the
 * ordinary work that does (after dark the fire, the pipe or the water pail; in the frozen months the
 * firewood), or null when they would only stand (a child after dark).
 */
export function taskNow(kind, { hour = null, month = null, child = false, female = false, id = 'human' } = {}) {
  const why = taskUnfit(kind, { hour, month });
  if (!why) return kind;
  if (child && !daylight(hour, Number.isFinite(month) ? month : 6)) return null;   // a child is in after dark
  const r = seededRandom(`now:${id}`)();
  if (why === 'too dark') {
    if (child) return null;
    if (kind === 'fish' || GAME_KINDS.has(kind)) return null;
    return female ? (r < 0.6 ? 'cook' : 'water') : (r < 0.6 ? 'smoke' : 'wood');
  }
  // Out of season: a garden in the cold months becomes the firewood; a wash or a scrub indoors work.
  const alt = ['weed', 'hoe', 'rake'].includes(kind) ? (Number.isFinite(month) && [3, 10, 11].includes(month) && kind !== 'rake' ? 'rake' : 'wood')
    : kind === 'fish' ? 'wood' : female ? 'water' : 'wood';
  return taskUnfit(alt, { hour, month }) ? taskNow(alt, { hour, month, child, female, id }) : alt;
}
