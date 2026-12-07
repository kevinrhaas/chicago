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
 * The kinds of work. Each: `cycle` (seconds, before the person's own pace), `body(u, d, own)` the
 * pose a fraction `u` (0-1) into the cycle, `hands(u, own)` the held hands or null, `tool` what
 * each hand holds (task-props.js TOOLS), `props` things on the ground [kind, forward, out, turn],
 * and `carry`: the tool stays in the hand on the walk between spots (a pail of water, an armful
 * of wood) and the arms keep its hold.
 */
export const TASKS = Object.freeze({
  // Weeding and picking: on the knees, bent over the bed, one hand then the other down into the
  // plants and up with what it pulled.
  weed: {
    cycle: 3.2, label: 'weeding',
    body: (u, d, own) => ({ ...kneeling(d, { tip: 52 + 6 * Math.sin(u * Math.PI * 2), back: 0.45, lean: -14, look: -18 }),
      hands: {
        a: pull(u, 0, [0.5 + own.reach, 0.03, 0.16], [0.34, 0.3, 0.34]),
        b: pull(u, 0.5, [0.56 + own.reach, 0.03, 0.12], [0.36, 0.28, 0.3]),
      } }),
    hands: null,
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
    hands: (u) => keyed(u, [
      [0, R([0.14, -0.58, 0.34], [0, -0.52, 0.85], [1, 0, 0], [-0.9, -0.4, 0.1]), { fore: -0.1 }],
      [0.3, R([0.16, 0.18, -0.02], [0, 0.55, -0.84], [1, 0, 0], [-0.7, 0.4, -0.3]), { fore: -0.1 }],
      [0.4, R([0.16, 0.26, 0.04], [0, 0.85, -0.5], [1, 0, 0], [-0.7, 0.5, -0.2]), { fore: -0.1 }],
      [0.5, R([0.14, -0.5, 0.42], [0, -0.6, 0.8], [1, 0, 0], [-0.9, -0.3, 0.2]), { fore: -0.1 }],
      [1, R([0.14, -0.58, 0.34], [0, -0.52, 0.85], [1, 0, 0], [-0.9, -0.4, 0.1]), { fore: -0.1 }],
    ]),
    // T-3553: in a full skirt the axe rests on the block and comes down to it with the hands further
    // out before her, so its handle stays clear of the skirt.
    skirt: {
      hands: (u) => keyed(u, [
        [0, R([0.14, -0.5, 0.46], [0, -0.52, 0.85], [1, 0, 0], [-0.9, -0.4, 0.1]), { fore: -0.1 }],
        [0.3, R([0.16, 0.18, -0.02], [0, 0.55, -0.84], [1, 0, 0], [-0.7, 0.4, -0.3]), { fore: -0.1 }],
        [0.4, R([0.16, 0.26, 0.04], [0, 0.85, -0.5], [1, 0, 0], [-0.7, 0.5, -0.2]), { fore: -0.1 }],
        [0.5, R([0.14, -0.44, 0.52], [0, -0.6, 0.8], [1, 0, 0], [-0.9, -0.3, 0.2]), { fore: -0.1 }],
        [1, R([0.14, -0.5, 0.46], [0, -0.52, 0.85], [1, 0, 0], [-0.9, -0.4, 0.1]), { fore: -0.1 }],
      ]),
    },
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
    // down into it, both hands on its handle.
    skirt: {
      // (The hands' keys are in the frame of the body tipped over: forward is down along her front.)
      tool: { r: 'ladle_long' }, props: [['kettle', 0.62, 0.04, 0]],
      body: (u, d) => standing(d, { tip: 30, soft: 0.04, stance: 0.16, look: -36 }),
      hands: (u) => {
        const a = u * Math.PI * 2;
        return { r: round(R([0.06 + 0.04 * Math.cos(a), -0.24, 0.5 + 0.04 * Math.sin(a)], [0.05, -0.57, 0.82], [1, 0, 0], [-0.9, -0.2, -0.3]), 0.009),
          l: { fore: 0.14 } };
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
  // Children at play: crouched over the ground, both hands at their game (pebbles, sticks, snow).
  // The hands reach as far before the feet as this body's own legs let them (a child's are short).
  play: {
    cycle: 2.4, label: 'playing', props: [['marbles', 0.3, 0.1, 0]],
    body: (u, d, own) => {
      const k = Math.min(1, d.thigh / DIMS.thigh);
      return { ...crouched(d, { tip: 20, lean: -14, look: -30 }),
        hands: {
          a: H([(0.32 + own.reach) * k + 0.06 * Math.sin(u * Math.PI * 2), 0.03 + 0.12 * pulse(u, 0.3, 0.2), 0.1]),
          b: H([(0.3 + own.reach) * k, 0.03 + 0.1 * pulse(u, 0.75, 0.2), 0.14]),
        } };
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
  // A pedlar with his basket on his arm, holding out his wares to a customer.
  basket: {
    cycle: 4.0, label: 'peddling', tool: { r: 'basket' }, carry: true,
    body: (u, d) => standing(d, { tip: 6, stance: 0.2, look: -10 }),
    hands: (u) => {
      const k = pulse(u, 0.5, 0.35);
      return { r: R(mix([0.06, -0.52, 0.2], [0.1, -0.4, 0.38], k), [0, 0.15, 1], [1, 0, 0], [-0.7, -0.3, -0.6]) };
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
});
export const TASK_KINDS = Object.freeze(Object.keys(TASKS));

/** 0 → 1 → 0 over the cycle: up by `at`, back down over `width` (fractions of the cycle). */
function pulse(u, at, width) {
  const d = Math.abs(((u - at + 1.5) % 1) - 0.5);
  return 1 - smooth(d / Math.max(1e-3, width));
}
/** A ground hand that goes down at `ground` and comes up to `up` (a pull) once a cycle, offset by `off`. */
function pull(u, off, ground, up) {
  const k = pulse(u, (0.55 + off) % 1, 0.28);
  return H(mix(ground, up, k));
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
  basket: { r: R([0.04, -0.52, 0.18], [0, 0.15, 1], [1, 0, 0], [-0.7, -0.3, -0.6]), slide: 0 },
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
  return { tempo: 0.85 + 0.3 * r(), off: r(), reach: (r() - 0.5) * 0.06, tip: (r() - 0.5) * 6 };
}

const DIMS = Object.freeze({ hipY: 0.94, thigh: 0.45, shin: 0.41 });
/**
 * The pose and the hands of `kind` at `time` seconds for a person (`own`, taskOwn), on a body of
 * `dims` (human-life.js). `body` is a frame as human-motions.js motionFrame returns (w 1), or null
 * where the person stands as they stand; `hands` the held hands ({ r, l }, l possibly `fore`).
 */
export function taskPose(kind, time, own = taskOwn('human'), dims = DIMS, { u: at = null, low = undefined, skirt = false } = {}) {
  let T = TASKS[kind];
  if (!T) return null;
  // In a full skirt, a kind that has its own way of doing it there (`skirt`) is done that way.
  if (skirt && T.skirt) T = { ...T, ...T.skirt };
  const cyc = T.cycle * own.tempo;
  const u = Number.isFinite(at) ? clamp(at, 0, 1) : (((time / cyc) + own.off) % 1 + 1) % 1;
  const d = { ...DIMS, ...dims };
  let body = T.body ? T.body(u, d, own, low) : null;
  if (body) body = { side: 'r', spread: 0, lean: 0, look: 0, ...body, tip: (body.tip ?? 0) + own.tip * 0.5, w: 1,
    hands: { a: body.hands?.a ?? null, b: body.hands?.b ?? null } };
  return { u, body, hands: T.hands ? T.hands(u, own) : null };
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
export const TASK_GROUND = Object.freeze({ sweep: 'hard', scrub: 'hard', hoe: 'soft', weed: 'soft', rake: 'soft' });
/** True when `kind` is done only at the places its span writes, never about them (TASK_GROUND). */
export const keepsPlace = (kind) => TASK_GROUND[kind] === 'hard';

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
  [/evening chores|morning at the yard/i, 'wood'],
  [/fatigue duty|opening for the day|clearing up|at work,? in the open/i, 'carry'],
  [/inspect|checking|looking over|seeing to|check the/i, 'inspect'],
];
const GROWING = new Set([4, 5, 6, 7, 8, 9]);
/**
 * The kind of work `doing` names, or null. `who`: { child, month (1-12), adult } (all optional).
 * A child is given only a child's share: play, or the carrying of wood and water.
 */
export function taskFor(doing, { child = false, month = null } = {}) {
  const text = String(doing ?? '');
  if (!text) return null;
  let kind = null;
  for (const [re, k] of RULES) if (re.test(text)) { kind = k; break; }
  if (kind === 'weed' && Number.isFinite(month) && !GROWING.has(month) && !/gather|picking|vegetables/i.test(text)) kind = 'rake';
  if (child && kind && !['play', 'wood', 'water', 'eat', 'carry', 'weed', 'fish'].includes(kind)) kind = /water/i.test(text) ? 'water' : /wood/i.test(text) ? 'wood' : 'play';
  return kind;
}

/**
 * Someone at a span that names only a place and an hour ("evening at the lodge door", "morning at
 * the yard", "back at the camp"), out of doors and not in a talk, is at the ordinary work of it:
 * the morning's fire, the evening pipe or the sewing, a child's play. Null where their words name
 * something else they are at (a council, a muster, a sentry's post, a watch): those stand as they
 * are. The choice per person is fixed by their id.
 */
export function idleTask(doing, { child = false, female = false, scene = null, id = 'human', month = null } = {}) {
  const text = String(doing ?? '');
  if (/council|muster|sentry|guard|watch|parade|tattoo|retreat|command|drill|orderly|gate|wharf|boat|landing|trading|waiting|standing|killed|fight|mounted|riding|column|march|shout|listening|defending|beside|behind|corporal|officer|orders/i.test(text)) return null;
  const found = taskFor(text, { child, month });
  if (found) return found;
  if (!/(at|before|by) (the|his|her) (lodge|yard|door|camp|house|quarters|fire)|^(up|morning|evening|back|resting|sitting|idling|up before)/i.test(text)) return null;
  if (child) return 'play';
  const r = seededRandom(`idle:${id}`)();
  if (String(scene) === '1904') return null;   // a Prairie Avenue household does not sit in the street
  if (/morning|up |up$|first light|dawn/i.test(text)) return female ? (r < 0.6 ? 'cook' : 'water') : (r < 0.5 ? 'wood' : 'split');
  if (/evening|night|sitting|resting|idling/i.test(text)) return female ? (r < 0.7 ? 'sew' : 'cook') : (r < 0.55 ? 'smoke' : 'whittle');
  return female ? (r < 0.5 ? 'sew' : 'water') : (r < 0.5 ? 'whittle' : 'wood');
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
const DAYLIGHT = new Set(['weed', 'hoe', 'rake', 'sweep', 'split', 'pound', 'sew', 'whittle', 'clean_gun', 'scrub',
  'wash', 'scrape', 'cut', 'fish', 'play',
  // T-4023: and the 1871 trades out of doors: no building, yard or street trade after dark.
  'saw', 'hammer', 'trowel', 'bricks', 'shovel', 'boards', 'beat_rug', 'basket', 'papers', 'hod', 'shovel_sand', 'shovel_grain']);
/** Months each seasonal kind is done in: the garden grows April to September, its leaves are raked
 *  in the fall and the spring clearing, the wash and the fishing stop while the ground is frozen. */
const MONTHS = { weed: [4, 5, 6, 7, 8, 9], hoe: [4, 5, 6, 7, 8, 9, 10], rake: [3, 4, 9, 10, 11],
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
    if (kind === 'fish' || kind === 'play') return null;
    return female ? (r < 0.6 ? 'cook' : 'water') : (r < 0.6 ? 'smoke' : 'wood');
  }
  // Out of season: a garden in the cold months becomes the firewood; a wash or a scrub indoors work.
  const alt = ['weed', 'hoe', 'rake'].includes(kind) ? (Number.isFinite(month) && [3, 10, 11].includes(month) && kind !== 'rake' ? 'rake' : 'wood')
    : kind === 'fish' ? 'wood' : female ? 'water' : 'wood';
  return taskUnfit(alt, { hour, month }) ? taskNow(alt, { hour, month, child, female, id }) : alt;
}
