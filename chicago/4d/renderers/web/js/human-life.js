// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * human-life.js — the people on foot are alive, not posed (T-3402).
 *
 * A figure standing in a yard or walking a street played its clip and blinked every
 * four seconds on the dot; it never looked at you, never settled onto a hip, and its
 * chest only moved as much as the clip's one-degree breath. Kevin, 2026-11-06, of the
 * figures: "he looks too smooth and not real ... set us on a path for all humans to look
 * photographic realistic". Hans on his box got this kind of layer in driver-life.js
 * (T-1790); this is its counterpart for everyone in humans.js, layered on top of
 * whatever the clip wrote this frame:
 *
 *   - breathing: the chest lifts and the shoulders rise with it, about 14 a minute
 *     standing and quicker on the walk, the head held level against it;
 *   - postural sway: a standing body is never still; a slow drift of the upper spine
 *     that no two people share;
 *   - weight shifts (standing): every few seconds the weight goes onto one leg. The
 *     pelvis tips down to the free side, both soles stay planted, the
 *     free knee softens to meet the lowered hip, and the spine counters so the shoulders
 *     and eyes stay level: the contrapposto of anyone waiting;
 *   - looking around: eyes lead with quick saccades and tiny fixational ones, the head
 *     and neck follow, the torso joins a wide look. Standing, a person looks down the
 *     street, to either side, at the ground, now and then into the distance; walking,
 *     mostly ahead and at the ground in front, with glances aside. A visitor who comes
 *     within a few metres in front is looked at, then let go, then looked at again;
 *   - blinks: an irregular 2-6 s, sometimes a double, and one with a big change of gaze
 *     (people blink as their eyes jump).
 *
 * All of it is additive on each bone's local frame and rebuilt from the clip's pose every
 * frame. Axes are read once, at bind, in the figure's own frame (up; forward, the way
 * the asset faces, +Z; and right, from the left hip to the right). Positive yaw turns to
 * the figure's left, positive pitch lifts the chin, positive roll tips to the right; the
 * same conventions as driver-life.js.
 *
 * `attend(point, seconds)` makes the figure look at a world point for a while: the
 * interaction layer calls it when a visitor comes up to someone.
 *
 * On the walk, with the gait layer (human-gait.js, applied before this one and owning the
 * pelvis and the legs) passed in as `gait`, the trunk walks with it (see TRUNK below): the
 * thorax turns back against the pelvis, the trunk counters the hip's drop and leans a
 * little into the speed, and the head is held steady in the world, so the gaze does not
 * wobble with the steps. Without it (`gait` null) the walk reads the feet as before.
 *
 * Deterministic: the only randomness is a PRNG seeded from the person, so a harness sees
 * the same motion on every load. It is reconstructed animation, not recorded behaviour
 * (liberty L-human-life-3402). No assets, textures or extra draw calls: a few dozen
 * quaternion multiplies a figure a frame, only inside humans.js's animation range.
 */
import * as THREE from 'three';
import { seededRandom } from './driver-life.js';

const DEG = Math.PI / 180;
const MOMENTUM_TRIAL = new URLSearchParams(globalThis.location?.search).get('momentum') === '1';

// T-4691. A one-axis version of inertialization (Holden, Motion-Matching).
// Only the offset decays. A steady stride follows the authored pose exactly.
// Project the outgoing pose to the switch, then damp the position error and
// outgoing velocity. The first new sample supplies no incoming velocity.
export function createTwistTransition() {
  let previous = null, velocity = 0, mode = 0, x = 0, v = 0;
  return (goal, dt, walking, turnRate, free) => {
    if (!free || !Number.isFinite(goal) || dt > .1) {
      previous = null;
      velocity = x = v = 0;
      return 0;
    }
    if (!(dt > 0)) return x;
    // Hysteresis avoids continually restarting a transition on a bend.
    const bending = Math.abs(turnRate) > (mode & 2 ? 14 : 36);
    const next = (walking ? 1 : 0) | (bending ? 2 : 0);
    if (previous !== null && next !== mode) {
      x = clamp(previous + velocity * dt - goal, -.095, .095);
      v = velocity;
    } else if (x || v) {
      const w = 23, decay = Math.exp(-w * dt), step = (v + w * x) * dt;
      x = (x + step) * decay;
      v = (v - w * step) * decay;
      if (Math.abs(x) < .00001 && Math.abs(v) < .0001) x = v = 0;
    }
    mode = next;
    const now = goal + x;
    if (previous !== null) velocity = clamp((now - previous) / dt, -1.1, 1.1);
    previous = now;
    return x;
  };
}

/** T-4314: how far the head (in all) and chest lead a turn still to come, as shares of it, up to
 *  `max` radians of turn, eased at `omega` (1/s). People turn the head toward a new way about a
 *  step before the body, the trunk following (reconstructed; no reference capture yet). */
const LEAD = Object.freeze({ head: 0.6, chest: 0.2, max: 40 * Math.PI / 180, omega: 9 });

/** T-4314: the trunk shows the body's momentum. Getting up to pace it leans forward by
 *  `pitch` degrees for each m/s^2, and comes upright (back from the walk's lean) the same way as
 *  it brakes, up to `pitch_max`; round a corner it leans to the inside by `roll` of the angle
 *  that balances the turn (the arctangent of speed x turning rate over g), up to `roll_max`,
 *  the head kept level over it. Eased at `omega` (1/s). The sizes are reconstructed (a share of
 *  the statics, as a walker leans from the ankles more than the back); no capture of our own. */
export const MOMENTUM = Object.freeze({ pitch: 2.2, pitch_max: 4, roll: 0.6, roll_max: 6, omega: 7 });

/**
 * T-4299 (People H13): eyes, lids and head moving together among other people (reconstructed;
 * tools/test_human_gaze_scenes.mjs plays a dialogue, a passing visitor and a talking group).
 *   - saccade_dps: the eyes' fastest turn. A saccade's peak speed grows with its size and levels
 *     off at about 500-700 deg/s (the main sequence); the eye spring alone reached 1500 deg/s on
 *     a 100 degree change of target, which reads as a snap.
 *   - dwell_s: a look, once begun, is held at least this long before the next begins (a
 *     fixation). A talk that turned a listener away and, a moment later, back to a new speaker
 *     made the eyes dart away and straight back (0.03-0.27 s); the next look now waits its turn.
 *   - up_deg: how far up a look follows what it attends to (25 before: a girl a metre from a man
 *     looked 3.5 deg under his eyes).
 *   - visitor: a visitor near in front is looked at with chance `fresh`, rising to it from none
 *     over `rest_s` since they were last looked at, never twice running, each person by their own
 *     curiosity (`curious`, a share drawn from their id), and by `crowd.share` of that when someone
 *     within `crowd.reach_m` began watching them in the last `crowd.beat_s`; a waiting group
 *     looked at them 53-73 % of the time each, all three at once 14 %.
 *   - passing (T-4322, People H37, round 12: the review of 1871 State Street saw two oncoming
 *     walkers looking straight at the camera): one walking past a stranger gives them a brief
 *     glance while still some way off and then looks back to the way ahead (civil inattention), not
 *     the long look of one standing. On the walk the visitor is looked at with chance `fresh` of
 *     the standing chance's, only further off than `from_m`, for `hold_s`; a look still held
 *     inside `from_m` is let go; and nobody joins a look someone near by began in the last
 *     `crowd.beat_s` (one of a party walking together glances, not the whole party). Reconstructed.
 *   - blink: no two people within `reach_m` begin a blink within `beat_s` (blinks in step read as
 *     mechanical); one is put off at most `defer` times, so a crowd still blinks.
 */
export const GAZE = Object.freeze({
  saccade_dps: 560,
  dwell_s: 0.35,
  up_deg: 35,
  visitor: Object.freeze({ fresh: 0.75, rest_s: 6, curious: Object.freeze([0.5, 1]), crowd: Object.freeze({ beat_s: 3, reach_m: 4, share: 0.3 }) }),
  passing: Object.freeze({ fresh: 0.3, from_m: 2.6, hold_s: Object.freeze([0.45, 1.0]) }),
  blink: Object.freeze({ beat_s: 0.15, reach_m: 4, defer: 2 }),
});

/** A critically damped spring toward `target`; `omega` is its stiffness (1/s). */
function spring(s, target, omega, dt) {
  if (!(dt > 0)) return s.x;
  const x = s.x - target, e = Math.exp(-omega * dt), temp = (s.v + omega * x) * dt;
  s.v = (s.v - omega * temp) * e;
  s.x = target + (x + temp) * e;
  return s.x;
}
const S = (x = 0) => ({ x, v: 0 });
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/** The bones this layer moves. A rig missing any CORE bone is left alone (null). */
const CORE = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head', 'clavicle_l', 'clavicle_r'];
const LEGS = ['thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r'];
const ARMS = ['upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r'];
const EYES = ['eye_l', 'eye_r'];
// The eye-in-head limits (radians): sideways at most (each face its own, fitted: eyeYaw0), up and down.
const EYE_YAW = 28 * DEG, EYE_PITCH = 18 * DEG;
/**
 * T-4298 (People H12), round 11: looking down, the eyes carry most of the look and the lids
 * follow them. The head took all but 6 deg of any downward look (`tp - clamp(tp * .35, ±6)`), and
 * the eyes stopped at 18 deg in the head, so a glance at the ground barely moved the irises in
 * their lids ("the irises in 1m-gaze-down barely drop": the reviewer and the MacBook check, Metal
 * and software alike). People look down mostly with their eyes (the eye-head split of a vertical
 * gaze shift: the eyes take the first 10-20 deg and most of a larger one) and down to about 45
 * deg in the head; the upper lid drops with the eye (lid-eye coordination). Now:
 *   eyes      the first `free_deg` of a downward look as before (.35 of it), then `share` of the
 *             rest, to `most_deg` in the head (up is unchanged: EYE_PITCH)
 *   ground    a glance at the ground lands where the ground is a few metres ahead of a standing
 *             (or walking) person: `ground_deg` (`walk_ground_deg`) below level
 *   lids      the lids follow `lid` of the two eyes' pitch (radians summed), to `lid_most` of a blink
 *             (was .35, to .2); looking up, as before
 * Round 12 (the 3 m "open" frame: "upper lids cover about half of each iris, no pupil"): 32 deg in
 * the head took each iris under the LOWER lid's margin as well, and .36 of a blink brought the
 * upper one down to the pupil: straight on from 1 m, Mary Reynolds' eyes kept 41% of their level
 * iris and 10% of their pupil (test_human_eye_seat down_iris_share, down_pupil_share). The lid
 * margins of these heads let an eye go about 22 deg down before its iris passes under them, so
 * the eyes stop there (the head takes the rest of a glance at the ground) and the lids follow
 * .3 of it to .18 of a blink: 69% of the iris and 77% of the pupil stay in sight, the lids
 * still drop with the eyes.
 * Round 14 (T-4725; rounds 11-13's pictures: "at 3 m the upper lids cover 40-50% of the eye, no
 * catchlight, the iris reads as a slot"): that frame is a glance at the ground seen from level, and
 * the glance was steep: the ground 1.5-2.9 m in front of a standing person (28-44 deg), the head 17-24
 * deg down and the eyes at their 22 deg stop. Drawn as the review's camera sees it (3 m, level, a 5
 * degree lens; tools/test_skin_eye_r14.mjs), these heads' lower lid rests at the iris's lower edge,
 * so an eye 22 deg down put 37% of its iris and 15% of its pupil under the lower lid, and the .18 of
 * a blink the lids followed with lifted that lid further (a blink brings the lower lid up to meet
 * the upper). Round 13 stopped the eyes at 16 deg and let the head take the rest, and the heads
 * tipped further down (hair/peck-walk, eyes/3m-open). Now the look itself is shallower, so neither
 * has to take it: a glance at the ground lands 3-6 m ahead of a standing person (`ground_deg` 14-26
 * deg, the eye 1.5 m up) and 4-8.5 m ahead of a walking one (`walk_ground_deg` 10-22 deg: on level
 * ground walkers look some strides ahead), the eyes take `share` .6 of a look past `free_deg` (to at
 * most 13 deg in those glances; the stop `most_deg` is unchanged), and the lids follow `lid` .15 of
 * their pitch. For every draw of a glance the head tips no further than it did (standing 8-13 deg,
 * was 9-22; walking 6.5-11 deg, was 8-12), and at 3 m from level the whole pupil stays in sight, the
 * iris shows 0.73-0.76 of itself (level 0.68; was 0.60) and stands 0.91-1.0 of its level height (was
 * 0.71-0.82), at LOD0, LOD1 and LOD2 (Mary Reynolds). A look down at someone below (attention) still
 * goes through the same share, so the head takes more of it than before.
 */
export const EYE_DOWN = Object.freeze({ free_deg: 10, share: .6, most_deg: 22, ground_deg: Object.freeze([-26, -14]), walk_ground_deg: Object.freeze([-22, -10]), lid: .15, lid_most: .18 });
/** How much of a look `tp` (radians, + up) the eyes take in the head: the head takes the rest. */
export function eyeShareOf(tp) {
  if (!(tp < 0)) return clampShare(tp * .35, 0, 6 * DEG);
  const free = EYE_DOWN.free_deg * DEG, down = -tp;
  return -Math.min(EYE_DOWN.most_deg * DEG, .35 * Math.min(down, free) + EYE_DOWN.share * Math.max(0, down - free));
}
function clampShare(x, a, b) { return Math.min(b, Math.max(a, x)); }
// T-4298, round 9: while the eyes are held at their limit the head's spring is quickened, by one
// more of its own rate for each `per` (radians) they fall short, to `most` more.
const HEAD_CATCH = Object.freeze({ per: 3 * DEG, most: 1.5 });
const OPTIONAL = [...LEGS, ...ARMS, ...EYES];

/** What each behaviour state gets. `working` and `seated` keep their clip's body. */
export const LIFE_MODES = Object.freeze({
  standing: { breath: 1, sway: 1, weight: true, gaze: 1, visitor_m: 6 },
  talking: { breath: 1, sway: 1, weight: true, gaze: 0.7, visitor_m: 6 },
  walking: { breath: 1.25, sway: 0, weight: false, gaze: 0.8, visitor_m: 8 },
  working: { breath: 0.8, sway: 0.4, weight: false, gaze: 0.5, visitor_m: 4 },
  seated: { breath: 0.9, sway: 0.5, weight: false, gaze: 0.8, visitor_m: 5 },
});

/**
 * T-3553 (owner, 2026-11-14, of the 1812 jaunts: "for the natives they can be in groups
 * collected, laying down or kneeling in preparation for the attack"): a body held off its
 * feet, over whatever its clip plays. Each leg is pitched at the hip (`thigh`), the knee
 * (`calf`, negative bends it) and the ankle (`foot`), degrees, a positive pitch swinging a
 * hanging bone's lower end forward; `lean` pitches the spine (negative forward), `look` the
 * neck and head (positive up). The pelvis comes down to where the `planted` leg holds it,
 * worked out from this body's own thigh, shin and ankle at bind. `root` tips the whole
 * figure (humans.js): +90 lies it face down along its heading, -90 face up, head to its
 * heading; `still` stills breath, sway, gaze and the eyes (someone lying lifeless, shown
 * only as the aftermath: the owner's ruling for students, 2026-11-14, "Build-up and
 * aftermath"). Nothing here is a clip: it is a pose held, as a person kneels.
 */
export const POSTURES = Object.freeze({
  stand: null,
  // On the right knee, the left foot planted before him: a man waiting, or kneeling to listen.
  kneel: { l: { thigh: 100, calf: -100, foot: 0 }, r: { thigh: 'knee', calf: 'flat', foot: -80 }, planted: 'l', lean: -6, look: 4 },
  // On both knees, upright.
  kneel2: { l: { thigh: 'knee', calf: 'flat', foot: -80 }, r: { thigh: 'knee', calf: 'flat', foot: -80 }, planted: 'knees', lean: -3, look: 2 },
  // Low on the heels, the knees up before him: crouched, out of sight behind a bank.
  crouch: { l: { thigh: 108, calf: -128, foot: 22 }, r: { thigh: 104, calf: -122, foot: 20 }, planted: 'l', lean: -24, look: 14 },
  // Sitting on the ground, the knees a little up, the legs before him.
  sit: { l: { thigh: 84, calf: -28, foot: 6 }, r: { thigh: 80, calf: -18, foot: 4 }, planted: 'seat', lean: -6, look: 0 },
  // T-4419: sitting up on a bench or a chair (its seat is where the figure stands, standY): the
  // thighs level along the seat, the shins down to the ground before it, the back upright.
  bench: { l: { thigh: 86, calf: -84, foot: 0 }, r: { thigh: 82, calf: -78, foot: 2 }, planted: 'seat', lean: -2, look: 0 },
  // T-4175: sitting on a bench or a box about knee high with the figure placed on the ground
  // (where `bench` places it on the seat): the thighs along the seat and the shins straight down
  // to the feet before it (the ball players waiting their turn at bat); the pelvis comes down to
  // where the left leg, so bent, holds it, a seat's height.
  bench_feet: { l: { thigh: 86, calf: -86, foot: 2 }, r: { thigh: 80, calf: -74, foot: -4 }, planted: 'l', lean: 4, look: -2 },
  // Lying face down, the head up, watching ahead: the elbows out and the forearms on the
  // ground before the head, the legs a little apart (the owner, 2026-11-16, of a figure lying
  // in wait on the beach: "they would have their arms and legs in a different position").
  // The forearms are laid by the hands (`hands`: each wrist on the ground before the head, [x
  // forward of the toes, y up, out from the middle], the elbow out toward `pole` [out, up,
  // forward]; human-actions.js reaches them), as human-motions.js's way up starts from (owner,
  // 2026-11-27); laid by turning the arms, the standing arms of human-actions.js put them back
  // by the sides.
  prone: {
    root: 90, lift: 0.12, look: 52,
    hands: { pos: [1.62, 0.05, 0.16], pole: [1, -0.25, 0.35] },
    limbs: { thigh_l: { roll: 8 }, thigh_r: { roll: 8 } },
  },
  // Lying face up and still, as someone lies who has fallen or been laid down: one knee up and
  // fallen out, the other leg out a little, one arm out on the ground, the other hand on the
  // body, the head turned (the owner, 2026-11-16: the stiff straight figure floated).
  lie: {
    root: -90, lift: 0.08, look: 0, still: true,
    limbs: {
      thigh_a: { pitch: 34, roll: 26 }, calf_a: { pitch: -62 }, foot_a: { pitch: -20 },
      thigh_b: { roll: 9 }, foot_b: { pitch: -30 },
      upperarm_a: { out: 45 }, lowerarm_a: { flex: 12 }, hand_a: { flex: -60 },
      upperarm_b: { out: 8, twist: 60 }, lowerarm_b: { flex: 80 },
      head: { yaw: 24 },
    },
  },
  // Fallen face down and still, the head down on the ground and turned on its cheek: one arm
  // up by the head, the other out from the side, one leg drawn out (the adults jaunts,
  // 2026-11-15; the owner's word on the stiff figures, 2026-11-16).
  fallen: {
    root: 90, lift: 0.1, look: -6, still: true,
    limbs: {
      upperarm_a: { out: 130, twist: -90 }, lowerarm_a: { flex: 35 },
      upperarm_b: { out: 25 }, lowerarm_b: { flex: 5 },
      thigh_a: { roll: 22 }, calf_a: { pitch: -12 }, thigh_b: { roll: 6 },
      head: { yaw: 62 },
    },
  },
});
export const POSTURE_NAMES = Object.freeze(Object.keys(POSTURES));

/**
 * The trunk over the gait layer's pelvis. Walking at 1.2-1.4 m/s the pelvis turns a few
 * degrees each way with the stepping leg and the thorax turns back against it, so the
 * shoulders turn little in the world; the relative phase of the two moves toward
 * antiphase as the speed rises (van Emmerik & Wagenaar 1996; Murray, Drought & Kory 1964
 * measured both rotations in normal men). `counter` is the share of the pelvis's yaw the
 * thorax takes back relative to the pelvis, rising with speed from `min` to `max`
 * (reconstructed numbers inside those findings). The trunk also takes back most of the
 * pelvis's drop to the swing side, and leans forward a little more the faster the walk
 * (reconstructed: 2 deg at 1 m/s to 4 deg at 1.6). The head is stabilised in space, as
 * people's heads are on the walk (Pozzo, Berthoz & Lefort 1990): its yaw and roll take out
 * what the pelvis and thorax leave, and its pitch turns down as the body rises, so the
 * eyes stay on the same point of the way ahead (`fixation_m`, reconstructed).
 */
export const TRUNK = Object.freeze({
  counter: { min: 0.6, max: 1.0, at0: 0.55, perMS: 0.3 }, // k = clamp(at0 + perMS * speed): 0.91 at 1.2 m/s
  roll: 0.7, // share of the pelvis's roll the trunk takes back
  lean: { at1: 2, perMS: 3.3, min: 1.5, max: 4.5 }, // degrees of forward lean, by speed
  fixation_m: 2,
});
/**
 * T-3553: running, the trunk leans forward from the ankles more than on the walk, the more the
 * faster: degrees at a jog (2.5 m/s) and at a sprint (6 m/s). Reconstructed (liberty
 * L-human-gait-3472): the running dataset the legs come from measured no trunk.
 */
export const RUN_LEAN = Object.freeze({ at25: 8, at60: 15 });
const fin = (x, d = 0) => (Number.isFinite(x) ? x : d);

/**
 * T-4316 (People H31): each person carries their body their own way.
 *
 * This layer gave every walker the same trunk over the gait: the same share
 * of counter-rotation against the pelvis, the same head held steady in the world, the same
 * breath for a child as for a grown man, and the same upright trunk whether the hands were empty
 * or a basket, a bundle or a featherbed was carried. The audit (2026-12-15): "Use stable, bounded
 * variation in arm swing, shoulder counter-rotation, head stabilization, breathing and step width.
 * Condition it on build, action, load and terrain."
 *
 * This section answers three questions, all pure and deterministic, and createHumanLife uses them:
 *
 *   - bearingFor(): a person's own way of carrying the trunk and head, drawn once from their id on
 *     a stream of its own (so it moves no other draw) and held within bounds: the share of the
 *     pelvis's turn the thorax takes back, how steadily the head is held in space, and how deep
 *     the breath. It is conditioned on build (shoulder breadth against stature, measured on the
 *     body at bind: a broad heavy chest turns back a little less) and on age: a young child holds
 *     the head on the trunk rather than steady in space (Assaiante & Amblard 1995, the
 *     ontogenetic model of balance: the head is stabilised in space only from about seven, and
 *     then not fully), and breathes faster (BREATH below).
 *   - loadPosture(): how a carried thing changes the trunk. A body keeps its centre of mass over
 *     its feet: a load held at one side is balanced by leaning the trunk away from it, a load on
 *     the back by leaning forward, one held before the chest by leaning back (the forward lean
 *     under a back load grows with its mass: Hong & Brueggemann 2000, ten-year-old boys carrying
 *     up to 20 % of body mass). The lean here is worked out by statics from the load's mass and
 *     where it is held against the upper body's own (HAT: head, arms and trunk, 0.678 of body
 *     mass with its centre about 0.18 of stature above the hips, Winter 2009), and only a share
 *     of it is taken by the trunk (the rest by the hips moving over the stance foot and the free
 *     arm held out): reconstructed within those bounds.
 *   - the gesture ledger: people standing together do not do the same thing on the same beat. A
 *     figure about to look aside or shift its weight first asks whether someone within a couple
 *     of metres began the very same gesture within the last beat; if so it waits a moment. The
 *     ledger keeps its own clock, the furthest any figure's animation time has run since the
 *     clock stood where it did when that figure was made, so it is the animation's time (a
 *     harness stepping faster than real time sees the same result every run), and a figure that
 *     is let go stops stamping without stopping it.
 *
 * Everything here is reconstructed motion within published findings (liberty
 * L-human-life-3402): how any one person of 1812, 1835 or 1904 carried a basket is not recorded.
 */
const lerp = (a, b, t) => a + (b - a) * t;

/**
 * The bounds of a person's own bearing. `counter` multiplies human-life.js TRUNK's share of the
 * pelvis's yaw the thorax takes back; `headSteady` is the share of the pelvis's yaw, roll and bob
 * the head takes out (1 the head fully steady in space); `breath` multiplies the depth of the
 * breath. A child's head steadiness rises with age from `child.at` [age, share] to an adult's.
 * Reconstructed within the findings cited above.
 */
export const BEARING = Object.freeze({
  counter: Object.freeze([0.88, 1.1]),
  headSteady: Object.freeze([0.86, 1.0]),
  breath: Object.freeze([0.85, 1.15]),
  // Shoulder breadth (between the upper-arm joints) against stature for a middling build; a
  // broad chest turns back by `buildCounter` less per unit over it.
  shoulderRatio: 0.2, buildCounter: 0.6,
  child: Object.freeze({ from: Object.freeze([2, 0.55]), to: Object.freeze([9, 0.86]) }),
});

/**
 * Breathing at rest by age, breaths a minute: about the medians of Fleming et al. 2011 (Lancet
 * 377:1011, a systematic review of children's rates from birth to 18 years) and an adult's 12-16.
 * human-life.js scales its own drawn adult rate by the ratio to `adult`, so grown people keep the
 * breath they had.
 */
export const BREATH = Object.freeze({
  ages: Object.freeze([1, 2, 4, 6, 9, 12, 15, 18]),
  perMin: Object.freeze([35, 31, 26, 23, 21, 19, 17, 14]),
  adult: 14,
});
export function breathsAtAge(age) {
  const A = BREATH.ages, R = BREATH.perMin;
  if (!Number.isFinite(age) || age >= A[A.length - 1]) return BREATH.adult;
  if (age <= A[0]) return R[0];
  let i = 0;
  while (age > A[i + 1]) i++;
  return lerp(R[i], R[i + 1], (age - A[i]) / (A[i + 1] - A[i]));
}

/**
 * The reference ranges a walk is checked against (tools/test_human_bearing.mjs). Adults: cadence
 * of comfortable walking 95-135 steps a minute (Oberg, Karsznia & Oberg 1993; Bohannon & Andrews
 * 2011 give means of 105-125 by sex and age); the pelvis rises and falls 15-60 mm a step at those
 * speeds. Children: Sutherland et al. 1980's means (176 steps a minute at one, 143 at seven)
 * within 12 %. The waiting group's no-repeat beat is `beat_s`.
 */
export const REFERENCE = Object.freeze({
  adultCadence: Object.freeze([95, 135]),
  pelvisTravel_m: Object.freeze([0.015, 0.06]),
  childCadence: Object.freeze({ ages: Object.freeze([1, 7]), perMin: Object.freeze([176, 143]), tolerance: 0.12 }),
  beat_s: 0.25,
});

/** A child's walking cadence by Sutherland's means, steps a minute, straight between one and seven. */
export function childCadenceAt(age) {
  const C = REFERENCE.childCadence, t = clamp((age - C.ages[0]) / (C.ages[1] - C.ages[0]), 0, 1);
  return lerp(C.perMin[0], C.perMin[1], t);
}

/**
 * A person's own bearing. `id` seeds it; `age` (years) and the body's own `stature` and
 * `shoulders` (metres between the upper-arm joints) condition it. Stable for a person across LOD
 * swaps and loads.
 */
export function bearingFor({ id = 'human', age = null, stature = null, shoulders = null } = {}) {
  const r = seededRandom(`bearing:${id}`);
  const draw = ([a, b]) => lerp(a, b, r());
  let counter = draw(BEARING.counter), headSteady = draw(BEARING.headSteady);
  const breath = draw(BEARING.breath);
  // Build: shoulders broad for the stature turn back a little less (bounded to +/- 10 %).
  const build = Number.isFinite(stature) && stature > 0.5 && Number.isFinite(shoulders) && shoulders > 0
    ? clamp(shoulders / stature / BEARING.shoulderRatio, 0.8, 1.25) : 1;
  counter *= clamp(1 - BEARING.buildCounter * (build - 1), 0.9, 1.1);
  // A young child holds the head with the trunk (Assaiante & Amblard 1995).
  const C = BEARING.child;
  if (Number.isFinite(age) && age < C.to[0]) {
    const t = clamp((age - C.from[0]) / (C.to[0] - C.from[0]), 0, 1);
    headSteady = Math.min(headSteady, lerp(C.from[1], C.to[1], t) + (headSteady - BEARING.headSteady[0]) * 0.5);
  }
  const breathRate = breathsAtAge(age) / BREATH.adult;
  return { counter, headSteady, breath, build, breathRate };
}

/**
 * Carried things, kilograms (reconstructed: what such a thing of the period weighs). The kinds are
 * stage-props.js GOODS's and the garrison's; a hand hold with no kind (a dress's market basket) is
 * a basket.
 */
export const LOAD_KG = Object.freeze({
  basket: 4, shawl_bundle: 3, birdcage: 2, papers: 1, bucket: 9, bundle: 8, bolt: 6, bolt_blue: 6,
  boards: 12, featherbed: 9, keg: 18, muskets: 13, blanket_bale: 12, trunk: 25, musket: 4.6, fife: 0.3, drum: 5,
});
/** Where a load of each mode sits against the body (metres; + to the held side, + forward). */
const MODE = Object.freeze({
  hand: { lateral: null, forward: null },   // from the hold
  shoulder: { lateral: 0.15, forward: -0.04 },
  back: { lateral: 0, forward: -0.2 },
  front: { lateral: 0, forward: 0.28 },
  drag: { lateral: 0, forward: 0 },
  head: { lateral: 0, forward: 0 },
});
/**
 * T-4316: the trunk on a slope (the gait's `grade`, rise over run along the way): forward going up,
 * a little back coming down (Leroux, Fung & Barbeau 2002, Gait & Posture 15:64, report the
 * directions; the sizes here, degrees of lean per degree of slope, are reconstructed), bounded.
 */
export const SLOPE_LEAN = Object.freeze({ up: 0.5, down: 0.25, max_deg: 5, min_deg: -3 });
export function slopeLean(grade) {
  const deg = Math.atan(Number.isFinite(grade) ? grade : 0) * (180 / Math.PI);
  return clamp(deg * (deg > 0 ? SLOPE_LEAN.up : SLOPE_LEAN.down), SLOPE_LEAN.min_deg, SLOPE_LEAN.max_deg);
}
/** The trunk's share of the balancing lean, and its bounds (degrees). Reconstructed. */
export const LOAD_LEAN = Object.freeze({ share: 0.5, maxRoll_deg: 6, maxPitch_deg: 8, drag_deg_per_kg: 0.25, effort_per_bw: 1.5 });

/** A person's mass from stature (kg): a body-mass index of 22 grown, 16 a child. Reconstructed. */
export function bodyMassKg(stature = 1.7, age = 35) {
  const bmi = Number.isFinite(age) && age < 15 ? lerp(16, 20, clamp((age - 5) / 10, 0, 1)) : 22;
  return bmi * stature * stature;
}

/**
 * The trunk's lean under a load. `load` is { kind, mode, hold, kg } (hold a figure-frame hold as
 * human-actions.js setCarry takes it: `side`, `wrist_from_shoulder` [+x the figure's left, y up, +z
 * forward]); `stature` the body's (m), `shoulderHalf` the shoulder joint's distance from the
 * middle. Returns { roll, pitch } in degrees (roll + tips the trunk to the figure's right, pitch +
 * leans it forward) and `effort`, a multiplier on the breath; all 0 / 1 with nothing carried.
 */
export function loadPosture(load, { stature = 1.7, age = 35, shoulderHalf = 0.19 } = {}) {
  if (!load) return { roll: 0, pitch: 0, effort: 1, kg: 0, share: 0, mode: null };
  const mode = MODE[load.mode] ? load.mode : (load.hold ? 'hand' : 'shoulder');
  const kg = Number.isFinite(load.kg) ? load.kg : LOAD_KG[load.kind] ?? (mode === 'hand' ? LOAD_KG.basket : 6);
  const M = bodyMassKg(stature, age), hat = 0.678 * M, lever = 0.18 * stature;
  const side = load.hold?.side ?? load.side ?? 'r';
  const w = load.hold?.wrist_from_shoulder;
  // Lateral and forward offsets of the load from the trunk's axis.
  let lateral = MODE[mode].lateral, forward = MODE[mode].forward;
  if (mode === 'hand') {
    lateral = shoulderHalf + (Array.isArray(w) ? Math.abs(w[0]) : 0.12);
    forward = Array.isArray(w) ? w[2] : 0.03;
  }
  const lean = (d) => Math.atan2(kg * d, hat * lever) * (180 / Math.PI) * LOAD_LEAN.share;
  // Away from the held side: a load at the left tips the trunk right (+ roll).
  let roll = clamp(lean(lateral), 0, LOAD_LEAN.maxRoll_deg) * (side === 'l' ? 1 : -1);
  // A load behind (forward < 0) leans the trunk forward (+ pitch); one in front, back.
  let pitch = clamp(-lean(forward), -LOAD_LEAN.maxPitch_deg, LOAD_LEAN.maxPitch_deg);
  if (mode === 'drag') { roll = 0; pitch = clamp(kg * LOAD_LEAN.drag_deg_per_kg, 0, LOAD_LEAN.maxPitch_deg); }
  const effort = 1 + clamp(LOAD_LEAN.effort_per_bw * kg / M, 0, 0.35);
  // T-4316: its share of the body's mass and where it is held, for the walk (human-gait.js CARRIED).
  return { roll, pitch, effort, kg, share: kg / M, mode };
}

/**
 * The gesture ledger: who began which gesture where, on the ledger's clock (`ledgerNow`). A cell is
 * `cell_m` square; a gesture is matched in its cell and the eight round it, within `beat` seconds
 * of its owner's clock. Entries older than `keep_s` are dropped as they are met.
 */
// T-4299: kept 3 s (1.5 before) so a neighbour's look at the visitor is still known (GAZE.visitor.crowd).
export const LEDGER = Object.freeze({ cell_m: 2.5, keep_s: 3, wait_s: Object.freeze([0.18, 0.45]), maxCells: 1024, perCell: 12 });
const cells = new Map();
let ledgerNow = 0;
/** The ledger's clock (seconds of animation): a figure made now counts its own time from here. */
export function ledgerClock() { return ledgerNow; }
/** A figure made at `birth` has run `elapsed` seconds: the ledger's clock is at least there. */
function ledgerReach(birth, elapsed) { if (birth + elapsed > ledgerNow) ledgerNow = birth + elapsed; }
const cellKey = (i, j) => `${i},${j}`;
function prune(list) {
  for (let k = list.length - 1; k >= 0; k--) if (ledgerNow - list[k].t > LEDGER.keep_s) list.splice(k, 1);
}
/**
 * Has someone else near (x, z) begun `gesture` within the last beat (REFERENCE.beat_s)? `owner` is
 * the asking figure's ledger handle, so its own entries do not count.
 */
export function gestureTaken(gesture, x, z, owner, { beat = REFERENCE.beat_s, reach = LEDGER.cell_m } = {}) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
  const i = Math.floor(x / LEDGER.cell_m), j = Math.floor(z / LEDGER.cell_m);
  // T-4299: a wider `reach` looks in as many cells round as it needs (a blink, 4 m).
  const k = Math.max(1, Math.ceil(reach / LEDGER.cell_m));
  for (let di = -k; di <= k; di++) for (let dj = -k; dj <= k; dj++) {
    const list = cells.get(cellKey(i + di, j + dj));
    if (!list) continue;
    prune(list);
    for (const e of list) {
      if (e.owner === owner || e.gesture !== gesture) continue;
      const near = Math.hypot(e.x - x, e.z - z) <= reach;
      if (near && ledgerNow - e.t < beat) return true;
    }
  }
  return false;
}
/**
 * Record that `owner` began `gesture` at (x, z) now. Each cell keeps only its `perCell` newest
 * entries and the ledger is emptied once it reaches `maxCells` cells: it never holds more.
 */
export function gestureBegun(gesture, x, z, owner) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return;
  const key = cellKey(Math.floor(x / LEDGER.cell_m), Math.floor(z / LEDGER.cell_m));
  let list = cells.get(key);
  if (!list) {
    if (cells.size >= LEDGER.maxCells) cells.clear();
    cells.set(key, list = []);
  }
  prune(list);
  if (list.length >= LEDGER.perCell) list.shift();
  list.push({ gesture, x, z, owner, t: ledgerNow });
}
/** Forget every entry (a harness between runs). */
export function clearGestures() { cells.clear(); ledgerNow = 0; }

// T-4393: A short dip, then a longer return. The head leads the neck by 60 ms,
// with both hinges slowing to rest at the bottom and the end of the nod.
function nodCurve(t) {
  if (t <= 0 || t >= .84) return 0;
  const w = t < .36 ? t / .36 : (.84 - t) / .48;
  return w * w * (3 - 2 * w);
}

/** One natural blink, 0..1..0 over its duration: a fast close and a slower open. */
function blinkCurve(t, dur, step) {
  if (t < 0 || t >= dur) return 0;
  // T-4379: the top of a single arc was almost never sampled. Allow contact
  // for one frame at 30 Hz and ease away from both the open and shut poses.
  const close = dur * 0.32, open = close + 1 / 30;
  // T-4859: an uneven frame can straddle the entire contact. Show that
  // contact once, without delaying the reopening or the next blink.
  // Beyond 70 ms (a stall or seek), keep the pose at the new time.
  if (step > 1 / 30 && step <= .07 && t > open && t - step < close) return 1;
  const w = t < close ? t / close : t < open ? 1 : (dur - t) / (dur - open);
  return w * w * (3 - 2 * w);
}

/**
 * The life of one figure. It outlives a LOD swap: `bind(scene)` attaches it to a new
 * body and keeps where it was looking and how it was standing. Returns null when the
 * first body is not the contract skeleton.
 */
export function createHumanLife({ id = 'human', scene = null, age = null } = {}) {
  const carryTwist = (globalThis.__chicago4d?.streetRealism?.momentum ?? MOMENTUM_TRIAL) ? createTwistTransition() : null;
  const rand = seededRandom(`life:${id}`);
  const between = (a, b) => a + (b - a) * rand();

  // Body binding (replaced on a LOD swap).
  let bones = {}, axes = {}, held = {}, bound = false;
  const qa = new THREE.Quaternion(), chestRest = new THREE.Quaternion();
  const turn = (name, yaw = 0, pitch = 0, roll = 0) => {
    const b = bones[name], ax = axes[name];
    if (!b) return;
    if (yaw) b.quaternion.multiply(qa.setFromAxisAngle(ax.up, yaw));
    if (pitch) b.quaternion.multiply(qa.setFromAxisAngle(ax.right, pitch));
    if (roll) b.quaternion.multiply(qa.setFromAxisAngle(ax.forward, roll));
  };

  function bind(next) {
    const found = {};
    let skeleton;
    next.traverse((o) => {
      if (o.isBone && (CORE.includes(o.name) || OPTIONAL.includes(o.name))) found[o.name] = o;
      if (!skeleton && o.isSkinnedMesh && o.skeleton?.boneInverses?.length) skeleton = o.skeleton;
    });
    if (!CORE.every((n) => found[n])) { bound = false; return false; }
    // play() already sampled the incoming clip, possibly at full inhale.
    // Recover inverse local rest rotation from the skin's bind matrices.
    const chest = found.spine_02;
    const inverse = bone => skeleton?.boneInverses[skeleton.bones.indexOf(bone)];
    const childInv = inverse(chest), parentInv = inverse(chest.parent);
    if (childInv && parentInv) {
      const localInv = new THREE.Matrix4().multiplyMatrices(childInv, parentInv.clone().invert());
      localInv.decompose(new THREE.Vector3(), chestRest, new THREE.Vector3());
    } else chestRest.copy(chest.quaternion).invert();
    next.updateMatrixWorld(true);
    const sceneInv = next.getWorldQuaternion(new THREE.Quaternion()).invert();
    const sceneInvM = next.matrixWorld.clone().invert();
    const at = (name) => found[name].getWorldPosition(new THREE.Vector3()).applyMatrix4(sceneInvM);
    // The figure's frame: up; right from the left hip to the right (or the clavicles);
    // forward = up x right, which is +Z for a contract asset.
    const up = new THREE.Vector3(0, 1, 0);
    const right = (found.thigh_l && found.thigh_r ? at('thigh_r').sub(at('thigh_l')) : at('clavicle_r').sub(at('clavicle_l')))
      .projectOnPlane(up);
    if (!(right.lengthSq() > 1e-6)) right.set(-1, 0, 0);
    right.normalize();
    const forward = up.clone().cross(right).normalize();
    axes = {};
    for (const [name, bone] of Object.entries(found)) {
      const q = sceneInv.clone().multiply(bone.getWorldQuaternion(new THREE.Quaternion())).invert();
      axes[name] = { up: up.clone().applyQuaternion(q), forward: forward.clone().applyQuaternion(q), right: right.clone().applyQuaternion(q) };
    }
    // T-3836: gaze starts between the eyes, not at the lower head-bone pivot.
    // Keep the clone's scale (a person's stature) in this actor-local frame.
    const left = found.eye_l ? at('eye_l').applyMatrix4(next.matrix) : null;
    const rightEye = found.eye_r ? at('eye_r').applyMatrix4(next.matrix) : null;
    gazeOrigin.copy(left && rightEye ? left.clone().add(rightEye).multiplyScalar(.5) : at('head').applyMatrix4(next.matrix));
    eyeHome = {};
    eyePaths = {};
    for (const name of EYES) {
      if (!found[name]) continue;
      // Include the fitted socket carrier and the clone's scale, but not
      // the actor root. Its heading has already been taken out of the target.
      const path = [];
      for (let node = found[name]; node; node = node.parent) {
        path.push(node);
        if (node === next) break;
      }
      eyePaths[name] = path.reverse();
      const f = next.userData.chiEyeForward?.[name];
      if (!Array.isArray(f) || f.length !== 3 || !f.every(Number.isFinite)) continue;
      const d = new THREE.Vector3(...f).transformDirection(next.matrix);
      eyeHome[name] = { yaw: Math.atan2(d.x, d.z), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)) };
    }
    // T-4298, round 9: each eye's sideways limits fitted to its face (human-skin.js GAZE_FIT),
    // else the old ±28°.
    eyeYaw0 = {}; eyeShort = 0;
    for (const name of EYES) {
      const l = next.userData.chiEyeYawLimits?.[name];
      eyeYaw0[name] = Array.isArray(l) && l.length === 2 && l.every(Number.isFinite) && l[0] <= 0 && l[1] >= 0
        ? [Math.max(-EYE_YAW, l[0]), Math.min(EYE_YAW, l[1])] : [-EYE_YAW, EYE_YAW];
    }
    // The pair's own range: both turn together, so each way the nearer limit.
    eyePair = [Math.max(...EYES.map(n => eyeYaw0[n][0])), Math.min(...EYES.map(n => eyeYaw0[n][1]))];
    // three's PropertyMixer writes a track only when its value changed, so a held
    // channel is not rewritten each frame: a bone still carrying last frame's output was
    // not touched by the clip and goes back to its base before this frame's layer.
    held = Object.fromEntries(Object.entries(found).map(([n, b]) =>
      [n, { base: b.quaternion.clone(), out: new THREE.Quaternion(NaN, NaN, NaN, NaN) }]));
    const pelvis = found.pelvis;
    held.__pelvisPos = { base: pelvis.position.clone(), out: new THREE.Vector3(NaN, NaN, NaN) };
    // Measure each leg in the body frame. Preserve the person's own
    // proportions when the actor is scaled or changes level of detail.
    // T-4322 (H37): from the body as it was made (its skin's bind pose, as human-gait.js restPose
    // reads it), not as the clip has it now. A level swapped in mid-walk was measured in the walk
    // clip's crouch: the hip 4 cm low (0.825 m for a boy whose hip stands at 0.867), and a held pose
    // put on him (his papers, eased off as he walks) lifted both his feet 6-10 cm off the walk.
    const bindToBody = skeleton?.bones?.[0] && !skeleton.bones[0].parent?.isBone ? sceneInvM.clone().multiply(skeleton.bones[0].matrixWorld).multiply(skeleton.boneInverses[0]) : null;
    const rest = (name) => {
      const i = bindToBody ? skeleton.bones.indexOf(found[name]) : -1;
      return i >= 0 ? new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(skeleton.boneInverses[i]).invert().premultiply(bindToBody)) : at(name);
    };
    legs = [];
    if (LEGS.every(name => found[name])) {
      const pivot = rest('pelvis');
      for (const side of ['l', 'r']) {
        const thigh = 'thigh_' + side, calf = 'calf_' + side, foot = 'foot_' + side;
        const hip = rest(thigh), knee = rest(calf), offset = hip.clone().sub(pivot);
        const upper = hip.distanceTo(knee), lower = knee.distanceTo(rest(foot));
        if (upper < .001 || lower < .001) continue;
        legs.push({ thigh, calf, foot, upper, lower, x: -offset.dot(right), y: offset.dot(up),
          z: offset.dot(forward), dx: 0, dz: 0, lift: 0, drop: 0 });
      }
    }
    const toParent = sceneInv.clone().multiply(pelvis.parent.getWorldQuaternion(new THREE.Quaternion())).invert();
    pelvisUpLocal = up.clone().applyQuaternion(toParent);
    pelvisRightLocal = right.clone().applyQuaternion(toParent);
    legLen = found.thigh_l && found.foot_l ? rest('thigh_l').distanceTo(rest('foot_l')) : 0.86;
    // T-3553: this body's own thigh, shin and ankle, for a posture's pelvis.
    if (found.thigh_l && found.calf_l && found.foot_l) {
      hipY0 = rest('thigh_l').y; thighLen = rest('thigh_l').distanceTo(rest('calf_l'));
      shinLen = rest('calf_l').distanceTo(rest('foot_l')); ankleY = Math.max(0.04, rest('foot_l').y);
    } else { hipY0 = legLen + 0.08; thighLen = legLen * 0.52; shinLen = legLen * 0.48; ankleY = 0.08; }
    pelvisUpScale = 1 / pelvis.parent.getWorldScale(new THREE.Vector3()).y;
    stanceScale = next.getWorldScale(new THREE.Vector3()).y * pelvisUpScale;
    // T-4316 (People H31): this person's own bearing, from their id, age and build (the body's
    // stature and shoulder breadth, metres as drawn), drawn at the first bind and kept through
    // LOD swaps; and what the dress itself carries by the hand (a market basket).
    if (!bearing) {
      const sy = next.scale.y || 1;
      stature = Math.max(0.5, (at('head').y / 0.88) * sy);
      const sh = found.upperarm_l && found.upperarm_r ? at('upperarm_l').distanceTo(at('upperarm_r')) : at('clavicle_l').distanceTo(at('clavicle_r')) * 1.6;
      shoulderHalf = (sh * sy) / 2;
      bearing = bearingFor({ id, age, stature, shoulders: sh * sy });
    }
    const wardrobe = next.userData?.chicago4d_human?.wardrobe_assembly_json ?? '';
    let worn = null;
    if (typeof wardrobe === 'string' && wardrobe.includes('"carry"')) { try { worn = JSON.parse(wardrobe).carry ?? null; } catch { worn = null; } }
    dressLoad = worn && typeof worn === 'object' && worn.side ? { kind: worn.kind ?? 'basket', mode: 'hand', hold: worn } : null;
    ownLoad = wornLoad ?? dressLoad;
    loadNow = null;
    bones = found;
    bound = true;
    return true;
  }
  // T-4316: a person's bearing (bearingFor above) and the load carried now (own: the dress's).
  let bearing = null, stature = 1.7, shoulderHalf = 0.19, ownLoad = null, stageLoad, loadNow = null, wornLoad = null, dressLoad = null;
  const loadLean = { roll: S(), pitch: S(), slope: S() };
  const beat = { gazePicks: 0, gaze: '', shifts: 0, shift: '', waits: 0 };
  let legs = [], legLen = 0.86, pelvisUpScale = 1, stanceScale = 1;
  const gazeOrigin = new THREE.Vector3();
  let eyeHome = {}, eyePaths = {}, eyeYaw0 = {}, eyePair = [-EYE_YAW, EYE_YAW], eyeShort = 0, lidFollow = 0;
  const looked = { eye_l: [0, 0], eye_r: [0, 0] };
  const aim = new THREE.Vector3(), ray = new THREE.Vector3();
  let hipY0 = 0.94, thighLen = 0.45, shinLen = 0.41, ankleY = 0.08;
  let pelvisUpLocal = new THREE.Vector3(0, 1, 0), pelvisRightLocal = new THREE.Vector3(-1, 0, 0);

  // T-4560. Carry the hips across the two planted ankles. Turning the
  // pelvis moves each socket forward or back too. Use the full offset
  // from the joint so even a small turn leaves the soles where they were.
  function plantFeet(shift, yaw, tip, ease) {
    const ct = Math.cos(tip), st = Math.sin(tip), cy = Math.cos(yaw), sy = Math.sin(yaw);
    for (let i = 0; i < legs.length; i++) {
      const leg = legs[i], x = ct * leg.x - st * leg.y;
      leg.dx = shift + leg.x - (cy * x + sy * leg.z);
      leg.dz = leg.z - (cy * leg.z - sy * x);
      leg.lift = st * leg.x + (ct - 1) * leg.y;
      const reach = leg.upper + leg.lower;
      leg.drop = leg.lift + reach - Math.sqrt(Math.max(0, reach * reach - leg.dx * leg.dx - leg.dz * leg.dz));
    }
    // A hard maximum here locks both knees as the load crosses centre.
    // Round that corner and leave a little flex in the supporting knee.
    const l = legs[0].drop, r = legs[1].drop, slack = legLen * .003 * ease * ease;
    const drop = (l + r + Math.sqrt((l - r) ** 2 + slack * slack)) * .5 + .10 * slack;
    bones.pelvis.position.addScaledVector(pelvisUpLocal, -drop * stanceScale)
      .addScaledVector(pelvisRightLocal, shift * stanceScale);
    for (let i = 0; i < legs.length; i++) {
      const { thigh, calf, foot, upper, lower, dx, dz, lift } = legs[i];
      const down = upper + lower + lift - drop, vertical = Math.sqrt(dx * dx + down * down);
      const roll = Math.atan2(dx, down), pitch = Math.atan2(dz, vertical);
      // The thigh and shin usually differ in length. Solve the triangle
      // for both angles, then undo the accumulated turn at the ankle.
      const d2 = vertical * vertical + dz * dz, d = Math.sqrt(d2);
      const across = upper * upper - lower * lower;
      const a = Math.acos(clamp((d2 + across) / (2 * d * upper), -1, 1));
      const b = Math.acos(clamp((d2 - across) / (2 * d * lower), -1, 1));
      turn(thigh, 0, 0, -tip);
      turn(thigh, -yaw, 0, roll);
      turn(thigh, 0, pitch + a);
      turn(calf, 0, -a - b);
      turn(foot, 0, b - pitch, -roll);
    }
  }

  // T-4325: `held` listed once per bind (bind makes a new one), not as fresh entry arrays twice
  // a frame for every posed figure. Same rows, same order.
  let heldNames = [], heldRows = [], heldOf = null;
  const heldList = () => {
    if (heldOf !== held) { heldNames = Object.keys(held); heldRows = heldNames.map((n) => held[n]); heldOf = held; }
    return heldRows;
  };
  const rebase = () => {
    const rows = heldList();
    for (let i = 0; i < rows.length; i++) {
      const n = heldNames[i];
      if (n === '__pelvisPos') continue;
      const h = rows[i], q = bones[n].quaternion;
      if (q.equals(h.out)) q.copy(h.base); else h.base.copy(q);
    }
    const hp = held.__pelvisPos, p = bones.pelvis.position;
    if (p.equals(hp.out)) p.copy(hp.base); else hp.base.copy(p);
  };
  // T-3553: the pelvis's height off the ground in a posture, and the legs that put it there.
  const hipIn = (def) => {
    const leg = (L) => ankleY + shinLen * Math.cos((L.thigh + L.calf) * DEG) + thighLen * Math.cos(L.thigh * DEG);
    if (def.planted === 'l' || def.planted === 'r') return leg(def[def.planted]);
    if (def.planted === 'seat') return 0.12;
    if (def.planted === 'knees') return thighLen + 0.07;
    return hipY0;
  };
  // T-3553: how far a held posture has brought the pelvis down this frame (metres, the
  // figure's frame), for the arms (human-actions.js) to reach from where the body now is.
  let sunk = 0;
  // T-3553: a lying figure's limbs (POSTURES `limbs`). `_a` is this figure's own side, drawn
  // once from its id, so the fallen do not all lie alike (`_l` / `_r` name a side outright).
  // A leg takes `pitch` as in a posture's legs and `roll` out from the body. An arm takes
  // `flex` (forward, as raising it before you), `out` (away from the side) and `twist` (inward),
  // turned in that order: out, then forward, then about its own length.
  // `head` takes `yaw`, turned to the figure's `_a` side.
  const aSide = seededRandom(`lie:${id}`)() < 0.5 ? 'l' : 'r';
  const headSign = aSide === 'l' ? 1 : -1;
  function layLimbs(limbs, w) {
    for (const [key, L] of Object.entries(limbs)) {
      if (key === 'head') {
        const y = (L.yaw ?? 0) * headSign * DEG * w;
        turn('neck_01', y * 0.6, 0, 0); turn('head', y * 0.4, 0, 0);
        continue;
      }
      const [part, which] = key.split('_');
      const s = which === 'a' ? aSide : which === 'b' ? (aSide === 'l' ? 'r' : 'l') : which;
      const m = s === 'l' ? 1 : -1;
      if (part === 'upperarm' || part === 'lowerarm' || part === 'hand') {
        // Out from the side first, then forward, then turned about its own length.
        const name = `${part}_${s}`;
        turn(name, 0, 0, (L.out ?? 0) * m * DEG * w);
        turn(name, 0, (L.flex ?? 0) * DEG * w, 0);
        turn(name, -(L.twist ?? 0) * m * DEG * w, 0, 0);
      }
      else turn(`${part}_${s}`, 0, (L.pitch ?? 0) * DEG * w, (L.roll ?? 0) * m * DEG * w);
    }
  }
  // T-3553 (owner, 2026-11-27): a motion's pose this frame (human-motions.js motionFrame): the
  // legs solved to their ankles on this body's own thigh and shin, in the plane of the figure,
  // under a trunk tipped `tip` forward (the root's tip, humans.js), the spine and head over it.
  // Leg `a` is the figure's side `frame.side`.
  function frameOn(f, w) {
    sunk = 0;
    // Enter from the held legs, then leave the ankle solve for the resting limbs.
    const legW = w * (1 - (f.laid ?? 0) - (f.start ?? 0));
    const sideOf = { a: f.side, b: f.side === 'l' ? 'r' : 'l' };
    for (const k of ['a', 'b']) {
      const s = sideOf[k], L = f[k];
      if (!L) continue;
      const dx = L.ankle[0] - f.hip[0], dy = L.ankle[1] - f.hip[1];
      const d = clamp(Math.hypot(dx, dy), Math.abs(thighLen - shinLen) + 1e-3, (thighLen + shinLen) * 0.999);
      const phi = Math.atan2(dx, -dy); // from straight down, + forward
      const alpha = Math.acos(clamp((thighLen * thighLen + d * d - shinLen * shinLen) / (2 * thighLen * d), -1, 1));
      const beta = Math.acos(clamp((shinLen * shinLen + d * d - thighLen * thighLen) / (2 * shinLen * d), -1, 1));
      let thighW = phi + alpha, shinW = phi - beta; // the knee forward of the line, as knees go
      // Once a knee meets the ground the trailing ankle can slide back, but
      // the thigh cannot continue through the ground to reach its keyed target.
      if (f.from && f.hip[1] < thighLen + 0.075 && f.hip[1] - thighLen * Math.cos(thighW) < 0.075) {
        thighW = -Math.acos(clamp((f.hip[1] - 0.075) / thighLen, 0, 1));
        shinW = -Math.acos(clamp((0.075 - L.ankle[1]) / shinLen, -1, 1));
      }
      const thigh = thighW / DEG + f.tip, calf = (shinW - thighW) / DEG, foot = L.foot - shinW / DEG;
      const held = f.start && POSTURES[f.from];
      const H = held?.[s];
      const startThigh = H?.thigh === 'knee' ? -Math.acos(clamp((hipIn(held) - 0.07) / thighLen, 0, 1)) / DEG : H?.thigh ?? 0;
      const startCalf = H?.calf === 'flat' ? -90 - startThigh : H?.calf ?? 0;
      const enter = (f.start ?? 0) * w;
      turn(`thigh_${s}`, 0, (thigh * legW + startThigh * enter) * DEG, (f.spread ?? 0) * (s === 'l' ? 1 : -1) * DEG * legW);
      turn(`calf_${s}`, 0, (calf * legW + startCalf * enter) * DEG, 0);
      turn(`foot_${s}`, 0, (foot * legW + (H?.foot ?? 0) * enter) * DEG, 0);
    }
    if (f.laid) layLimbs(POSTURES.fallen.limbs, f.laid * w);
    if (f.lean) { turn('spine_01', 0, f.lean * 0.5 * DEG * w, 0); turn('spine_02', 0, f.lean * 0.3 * DEG * w, 0); turn('spine_03', 0, f.lean * 0.2 * DEG * w, 0); }
    if (f.look) { turn('neck_01', 0, f.look * 0.55 * DEG * w, 0); turn('head', 0, f.look * 0.45 * DEG * w, 0); }
  }
  function postureOn(def, w) {
    sunk = 0;
    if (def.frame) { frameOn(def.frame, w); return; }
    if (def.root) {   // lying: the whole figure is tipped in humans.js; the look and the limbs here
      if (def.look) { turn('neck_01', 0, def.look * 0.55 * DEG * w, 0); turn('head', 0, def.look * 0.45 * DEG * w, 0); }
      if (def.limbs) layLimbs(def.limbs, w);
      return;
    }
    const h = hipIn(def);
    for (const s of ['l', 'r']) {
      const L = def[s];
      if (!L) continue;
      // 'knee': the thigh hangs back from the hip to put the knee on the ground; 'flat': the
      // shin then lies back along it.
      const thigh = L.thigh === 'knee' ? -Math.acos(clamp((h - 0.07) / thighLen, 0, 1)) / DEG : L.thigh;
      const calf = L.calf === 'flat' ? -90 - thigh : L.calf;
      turn(`thigh_${s}`, 0, thigh * DEG * w, 0);
      turn(`calf_${s}`, 0, calf * DEG * w, 0);
      turn(`foot_${s}`, 0, L.foot * DEG * w, 0);
    }
    const drop = Math.max(0, hipY0 - h) * w;
    sunk = drop;
    bones.pelvis.position.addScaledVector(pelvisUpLocal, -drop * pelvisUpScale);
    if (def.lean) { turn('spine_01', 0, def.lean * 0.5 * DEG * w, 0); turn('spine_02', 0, def.lean * 0.3 * DEG * w, 0); turn('spine_03', 0, def.lean * 0.2 * DEG * w, 0); }
    if (def.look) { turn('neck_01', 0, def.look * 0.5 * DEG * w, 0); turn('head', 0, def.look * 0.5 * DEG * w, 0); }
  }
  const settle = () => {
    const rows = heldList();
    for (let i = 0; i < rows.length; i++) {
      const n = heldNames[i], h = rows[i];
      if (n === '__pelvisPos') h.out.copy(bones.pelvis.position); else h.out.copy(bones[n].quaternion);
    }
  };

  // State that survives a LOD swap.
  let time = rand() * 100;
  // Breaths a second standing, about 13-16 a minute; T-4316: a child's faster by age (BREATH).
  const breathRate = between(0.21, 0.26) * (breathsAtAge(age) / BREATH.adult);
  const swayPhase = [rand() * 6.28, rand() * 6.28, rand() * 6.28];
  const effort = S(), sway = S();
  // T-4560. These pass through changes of clip, gait and level of detail.
  // Use separate seeds to keep each person's gaze and gesture sequence.
  const restSlope = .85 + .55 * seededRandom(`shoulders:${id}`)();
  const natural = S(), shoulder = S(), release = S(), support = S(1);
  let breathPhase = null;
  const gaze = { yaw: S(), pitch: S(), eyeYaw: S(), eyePitch: S(), torso: S(), tracking: S(), inverseRange: S() };
  let gazeTarget = { yaw: 0, pitch: -4 * DEG }, gazeHold = between(0.5, 2), gazeKind = 'ahead';
  let micro = { yaw: 0, pitch: 0 }, microNext = between(0.3, 0.9);
  let lookedAtVisitor = GAZE.visitor.rest_s; // seconds since the visitor was last looked at (T-4299: never yet)
  // T-4299: this person's own interest in a visitor (GAZE.visitor.curious), drawn apart from `rand`
  // so everything else they do keeps its sequence; and what the eyes were on when a look ended.
  const curious = (([a, b]) => a + (b - a) * seededRandom(`curious:${id}`)())(GAZE.visitor.curious);
  let lookAge = Infinity, pending, blinkPutOff = 0, lastRoot = null, lastDrop = 0;
  // T-4299: where the last thing attended to was (figure frame), and whether its look just ended.
  const lastSeen = { yaw: 0, pitch: 0 };
  let avert = false;
  let attention = null; // { point: Vector3, left: seconds }
  // A personal timing and preferred side, independent of the blink and
  // gaze sequence. The times and ranges are reconstructed for this rig.
  const stance = seededRandom(`stance:${id}`);
  const senior = Number.isFinite(age) ? clamp((age - 50) / 30, 0, 1) : 0;
  const pace = (1.95 + .5 * stance()) * (1 - .18 * senior);
  const bias = (stance() - .5) * .14;
  const weight = { side: S(), soft: S(), yaw: S() };
  let firstPose = true;
  let weightTarget = { side: between(-1, 1), yaw: between(-2, 2) * DEG }, weightHold = between(2, 6);
  let blinkNext = between(1, 4), blinkT = -1, blinkDur = 0.2, blinkStep = 0, lastBlinkYaw = 0;
  let nodT = -1; // a small nod of greeting (T-3415), seconds into it
  const walkTwist = S();
  // T-4314 (People H29): the turn ahead (humans.js `turnLead`), which the head and chest lead.
  const turnLead = S();
  const walkLean = S(); // the trunk's forward lean on the walk, radians
  const momPitch = S(), momRoll = S(); // T-4314: the trunk's lean with a change of speed, and into a turn
  let momV = null;                     // the gait's speed a frame ago
  const vf = new THREE.Vector3();
  const v = new THREE.Vector3();
  const born = ledgerNow;
  let lived = 0; // seconds this figure has run, for the ledger's clock

  const pickGaze = (mode, walking, seen) => {
    // A visitor close in front: looked at, but not stared at for ever. T-4299: let go, then looked
    // at again the likelier the longer since (fully after GAZE.visitor.rest_s), never twice running,
    // and by each person their own amount, so a group does not all watch the visitor.
    const V = GAZE.visitor;
    const P = GAZE.passing;
    if (seen && seen.dist < mode.visitor_m && (!walking || seen.dist > P.from_m) && Math.abs(seen.yaw) < (walking ? 70 : 100) * DEG && gazeKind !== 'visitor') {
      // One already watching near by makes another less likely to join in (V.crowd); on the walk,
      // nobody joins in (GAZE.passing).
      const x = lastRoot?.position.x, z = lastRoot?.position.z;
      const crowd = gestureTaken('gaze:visitor', x, z, life, { beat: V.crowd.beat_s, reach: V.crowd.reach_m }) ? (walking ? 0 : V.crowd.share) : 1;
      if (rand() < V.fresh * (walking ? P.fresh : 1) * Math.min(1, lookedAtVisitor / V.rest_s) * curious * crowd) {
        gazeKind = 'visitor'; gazeHold = walking ? between(...P.hold_s) : between(1.6, 4.2); lookedAtVisitor = 0;
        gestureBegun('gaze:visitor', x, z, life);
        return;
      }
    }
    const r = rand(), g = mode.gaze;
    if (walking) {
      if (r < 0.5) { gazeKind = 'ahead'; gazeTarget = { yaw: between(-5, 5) * DEG, pitch: between(-14, -4) * DEG }; gazeHold = between(1.5, 4); }
      else if (r < 0.75) { gazeKind = 'ground'; gazeTarget = { yaw: between(-8, 8) * DEG, pitch: between(...EYE_DOWN.walk_ground_deg) * DEG }; gazeHold = between(0.5, 1.2); }
      else { gazeKind = 'aside'; const s = rand() < 0.5 ? -1 : 1; gazeTarget = { yaw: s * between(18, 50) * g * DEG, pitch: between(-6, 6) * DEG }; gazeHold = between(0.6, 1.6); }
      return;
    }
    if (r < 0.32) { gazeKind = 'ahead'; gazeTarget = { yaw: between(-10, 10) * DEG, pitch: between(-5, 2) * DEG }; gazeHold = between(2, 5); }
    else if (r < 0.66) { gazeKind = 'aside'; const s = rand() < 0.5 ? -1 : 1; gazeTarget = { yaw: s * between(20, 65) * g * DEG, pitch: between(-6, 5) * DEG }; gazeHold = between(1, 3.2); }
    else if (r < 0.84) { gazeKind = 'ground'; gazeTarget = { yaw: between(-20, 20) * g * DEG, pitch: between(...EYE_DOWN.ground_deg) * DEG }; gazeHold = between(0.8, 2.2); }
    else { gazeKind = 'far'; const s = rand() < 0.5 ? -1 : 1; gazeTarget = { yaw: s * between(5, 35) * g * DEG, pitch: between(2, 9) * DEG }; gazeHold = between(1.5, 3.5); }
  };

  const life = {
    get bound() { return bound; },
    /** T-3553: the pelvis's drop under a held posture this frame (0 standing). */
    get sink() { return sunk; },
    /** T-3553: this body's hip height and leg, metres at bind (human-motions.js places the root by them). */
    get laidSide() { return aSide; },
    get dims() { return { hipY: hipY0, thigh: thighLen, shin: shinLen, ankle: ankleY }; },
    /**
     * T-3754: take back what this layer wrote last frame, before the clip and the gait layer
     * (humans.js calls it ahead of the mixer). The gait layer, which also writes the pelvis and
     * the legs, then finds its own output and goes back to the clip's; otherwise it took this
     * layer's seated pelvis for the clip's and the seat's drop was laid on again each frame,
     * once the walk that brought a castmate to a boat ended (Kinzie sank out of his pirogue).
     */
    unwind() { if (bound) rebase(); },
    get bones() { return Object.keys(bones); },
    bind,
    /**
     * T-4316: carry `load` ({ kind, mode, hold } as stage-props.js GOODS names it, or a hold as
     * human-actions.js setCarry takes it); null puts it down and gives back the dress's own.
     */
    carry(load) {
      stageLoad = load ? (load.hold || load.mode || load.kind ? load : { kind: null, mode: 'hand', hold: load }) : undefined;
      loadNow = null;
      return life;
    },
    /**
     * T-4316: what the person carries as their own, kept through LOD swaps and under a stage's
     * load (a soldier's musket, human-garrison.js); null gives back the dress's.
     */
    wear(load) {
      wornLoad = load ? (load.hold || load.mode || load.kind ? load : { kind: null, mode: 'hand', hold: load }) : null;
      ownLoad = wornLoad ?? dressLoad;
      loadNow = null;
      return life;
    },
    /** T-4316: this person's bearing (bearingFor above), null before the first bind. */
    get bearing() { return bearing; },
    /** T-4316: the trunk's lean for the load carried now (degrees, loadPosture above). */
    get load() { return loadNow ?? loadPosture(stageLoad !== undefined ? stageLoad : ownLoad, { stature, age: age ?? 35, shoulderHalf }); },
    /** T-4316: counts and keys of the gestures begun (gaze picks, weight shifts) and waits for a neighbour's. */
    get beat() { return beat; },
    /** A small nod, as with a greeting (human-actions.js asks for it). */
    nod() { if (nodT < 0) nodT = 0; return life; },
    /**
     * Look at `point` (a world Vector3) for `seconds`; null lets go. T-4299: `of`, another person's
     * life, keeps the look on their eyes as they move (its `eyePoint`), `point` until it can say.
     */
    attend(point, seconds = 3, of = null) {
      const next = point ? { point: point.clone(), left: Math.max(0, seconds), of: of?.eyePoint ? of : null } : null;
      const same = next && attention && (next.of ? next.of === attention.of : !attention.of && attention.point.distanceToSquared(next.point) < 0.01);
      // T-4299: a new look waits until the eyes have dwelt on the last one (GAZE.dwell_s).
      if (!same && lookAge < GAZE.dwell_s && (next || attention)) { pending = next; return life; }
      pending = undefined;
      if (!same && (next || attention)) lookAge = 0;
      avert = !next && !!attention;
      attention = next;
      if (attention) gazeHold = 0;
      return life;
    },
    /**
     * One frame on top of the clip's pose. `dt` is the seconds the clip advanced (0 holds
     * the pose); `state` the actor's behaviour state; `root` its root (position and
     * heading); `viewer` the visitor's eye in world space, or null; `gait` the gait
     * layer's state this frame (phase, weight, speed, pelvisYaw, pelvisRoll, bob), or null.
     * naturalStanding identifies idle_natural_v1. busy keeps the shoulders
     * steady for a task, a grasp or a planted hand.
     */
    apply(dt, { state = 'standing', root = null, viewer = null, gait = null, posture = null, lead = 0, turnRate = 0, naturalStanding = false, busy = false, basket = false, reply = null } = {}) {
      if (!bound) return;
      // T-3553: a held posture ({ kind, w }), and how much of a lifeless stillness it asks.
      const pose = posture?.frame && posture.frame.w > 0 ? { def: { frame: posture.frame }, w: clamp(posture.frame.w, 0, 1) }
        : posture && POSTURES[posture.kind] && posture.w > 0 ? { def: POSTURES[posture.kind], w: clamp(posture.w, 0, 1) } : null;
      const calm = pose?.def.still ? 1 - pose.w : 1 - (pose?.def.frame?.laid ?? 0);
      dt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;
      const mode = LIFE_MODES[state] ?? LIFE_MODES.standing;
      const walking = state === 'walking';
      // The gait layer's share now (0 with none, and standing), and the pelvis it set. Its
      // yaw, roll and bob are taken at that share, so a gait at weight 0 changes nothing
      // whether or not it reports them faded.
      const gw = gait ? clamp(fin(gait.weight), 0, 1) : 0;
      const pYaw = gait ? fin(gait.pelvisYaw) * gw : 0, pRoll = gait ? fin(gait.pelvisRoll) * gw : 0, bob = gait ? fin(gait.bob) * gw : 0;
      const speed = gait ? fin(gait.speed, 1.25) : 0;
      const contact = busy || state === 'working' || state === 'seated';
      // A market basket moves with the person, unlike a planted grip.
      // Keep the load close by shortening the transfer over the feet.
      const freedom = contact ? 0 : basket ? .55 : 1;
      const stanceRoom = basket ? .45 : 1;
      if (breathPhase === null) {
        natural.x = naturalStanding ? 1 : 0;
        release.x = freedom;
        effort.x = mode.breath; sway.x = mode.sway;
        breathPhase = time * 2 * Math.PI * breathRate * effort.x;
      }
      time += dt;
      lived += dt; ledgerReach(born, lived);
      lookedAtVisitor += dt;
      rebase();

      // Upright work leaves room for a glance. Keep the eyes on the job
      // when bent to lift, swinging a tool or rising through a motion.
      const work = posture?.task && pose?.def.frame;
      const lookUp = reply?.look && work && Math.abs(work.tip) <= 12 && Math.abs(work.look) <= 15;
      // An upright task can still tip the root slightly. Undo that tip
      // as well as heading when looking up from a load.
      const drop = pose?.def.planted ? Math.max(0, hipY0 - hipIn(pose.def)) * pose.w : 0;
      lastRoot = root; lastDrop = drop;
      const toFigure = (p) => {
        if (!root || !p) return null;
        v.copy(p).sub(root.position);
        if (lookUp) v.applyQuaternion(qa.copy(root.quaternion).invert());
        else v.applyAxisAngle(THREE.Object3D.DEFAULT_UP, -root.rotation.y);
        v.sub(gazeOrigin);
        v.y += drop;
        const dist = v.length();
        return { dist, yaw: Math.atan2(v.x, v.z), pitch: Math.atan2(v.y, Math.hypot(v.x, v.z)) };
      };
      const seen = toFigure(viewer);
      if (attention) { attention.left -= dt; if (attention.left <= 0) { attention = null; gazeHold = 0; avert = true; } }
      lookAge += dt;
      if (pending !== undefined && lookAge >= GAZE.dwell_s) life.attend(pending?.point ?? null, pending?.left ?? 0, pending?.of);
      if (attention?.of && attention.of !== life) attention.of.eyePoint(attention.point);
      // The eye already follows the moving viewer. Give it precedence
      // during a direct exchange, with deliberate breaks on phrase edges.
      // Keep other attention requests intact while their timers run down.
      const direct = reply?.look && seen && !walking && !pose?.def.root && (!pose?.def.frame || lookUp);
      const attended = direct ? seen : attention ? toFigure(attention.point) : null;
      if (direct && Math.abs(seen.yaw) < 105 * DEG) {
        attended.yaw = seen.yaw * (1 - reply.indicate) + reply.yaw * DEG;
        attended.pitch += reply.pitch * DEG;
      }
      if (attended) { lastSeen.yaw = clamp(attended.yaw, -85 * DEG, 85 * DEG); lastSeen.pitch = clamp(attended.pitch, -30 * DEG, GAZE.up_deg * DEG); }

      // Gaze: a hold, then somewhere new to look.
      gazeHold -= dt;
      // On the walk a glance away is short: the way ahead comes first.
      if (walking) { avert = false; if (gazeKind === 'away') gazeHold = Math.min(gazeHold, 0.5); }
      // T-4322 (GAZE.passing): walking past, a look at the visitor is let go before they meet.
      if (walking && gazeKind === 'visitor' && !attended && (!seen || seen.dist <= GAZE.passing.from_m)) gazeHold = Math.min(gazeHold, 0);
      if (avert && !attended) {
        // T-4299: a look let go (a talk's listener glancing away) goes a little aside and down from
        // what was looked at, not to a new look anywhere (a turn of the head to the visitor and,
        // a moment later, back the other way to the next speaker).
        avert = false;
        const side = rand() < 0.5 ? -1 : 1;
        gazeKind = 'away'; lookAge = 0;
        gazeTarget = { yaw: clamp(lastSeen.yaw + side * between(8, 20) * DEG, -85 * DEG, 85 * DEG), pitch: clamp(lastSeen.pitch - between(3, 12) * DEG, -30 * DEG, GAZE.up_deg * DEG) };
        // Held about as long as a talk's glance away lasts (group-talk.js away_s, speaker_away_s), so
        // the look comes back from here, not from a fresh look across the street.
        gazeHold = between(1.4, 2.6);
      } else if (gazeHold <= 0 && !attended) {
        const was = { kind: gazeKind, target: gazeTarget };
        pickGaze(mode, walking, seen);
        // T-4316: not the same look as a neighbour on the same beat (the gesture ledger above): wait a moment.
        if (gazeKind !== 'visitor') {
          const key = `gaze:${gazeKind}:${gazeKind === 'aside' || gazeKind === 'far' ? Math.sign(gazeTarget.yaw) : 0}`;
          const x = root?.position.x, z = root?.position.z;
          if (gestureTaken(key, x, z, life)) {
            gazeKind = was.kind; gazeTarget = was.target; gazeHold = between(...LEDGER.wait_s); beat.waits++;
          } else { gestureBegun(key, x, z, life); beat.gazePicks++; beat.gaze = key; }
        }
        if (gazeKind !== was.kind || gazeTarget !== was.target) lookAge = 0;
      }
      if (gazeKind === 'visitor' && !attended) lookedAtVisitor = 0;
      let target = gazeTarget;
      const follow = attended ?? (gazeKind === 'visitor' ? seen : null);
      if (follow) {
        if (Math.abs(follow.yaw) > 130 * DEG) { if (!attended) gazeHold = 0; }
        // T-4299: up to GAZE.up_deg, so a child a metre from a grown-up meets their eyes (28 deg up).
        else target = { yaw: clamp(follow.yaw, -85 * DEG, 85 * DEG), pitch: clamp(follow.pitch, -30 * DEG, GAZE.up_deg * DEG) };
      } else if (gazeKind === 'visitor') gazeHold = 0;
      // Fixational micro-saccades: the eyes never rest exactly still.
      microNext -= dt;
      if (microNext <= 0) { micro = { yaw: between(-0.7, 0.7) * DEG, pitch: between(-0.5, 0.5) * DEG }; microNext = between(0.25, 0.9); }
      const ty = target.yaw, tp = target.pitch;
      const ey0 = gaze.eyeYaw.x, ep0 = gaze.eyePitch.x;
      let eyeYaw = spring(gaze.eyeYaw, ty + micro.yaw, 30, dt), eyePitch = spring(gaze.eyePitch, tp + micro.pitch, 30, dt);
      // T-4299: no faster than a saccade's peak (GAZE.saccade_dps): a large change of target is
      // a quick sweep, not a jump.
      const sweep = Math.hypot(eyeYaw - ey0, eyePitch - ep0), most = GAZE.saccade_dps * DEG * dt;
      if (sweep > most) {
        const k = most / sweep;
        eyeYaw = gaze.eyeYaw.x = ey0 + (eyeYaw - ey0) * k; eyePitch = gaze.eyePitch.x = ep0 + (eyePitch - ep0) * k;
        gaze.eyeYaw.v = (eyeYaw - ey0) / dt; gaze.eyePitch.v = (eyePitch - ep0) / dt;
      }
      const tracking = follow && Math.abs(follow.yaw) <= 85 * DEG && !pose?.def.root && (!pose?.def.frame || direct);
      const blend = spring(gaze.tracking, tracking ? 1 : 0, 20, dt);
      const inverseRange = spring(gaze.inverseRange, tracking ? 1 / Math.max(.35, follow.dist) : 0, 20, dt);
      // Turn the chin up from a seated or kneeling lean when attending to
      // someone. Otherwise the eyes can hit their upper stop during a nod.
      const posturePitch = pose?.def.planted ? (pose.def.lean + pose.def.look) * DEG * pose.w * blend
        : work && reply ? ((work.lean ?? 0) + (work.look ?? 0)) * DEG * pose.w * blend : 0;
      // The neck follows a glance without turning the nose all the way to
      // the target. Small shifts stay mostly in the eyes as the head catches up.
      // T-4298, round 9: the eyes' share of a turn is at most half their own range that way (an
      // eye that turns little leaves the head the more), and while the eyes are held at their
      // limit the head turns faster (HEAD_CATCH) to bring the look back within them.
      const share = clamp(ty * .25, -Math.min(8 * DEG, -eyePair[0] * .5), Math.min(8 * DEG, eyePair[1] * .5));
      const headYaw = spring(gaze.yaw, ty - share, (walking ? 5 : 4.2) * (1 + Math.min(HEAD_CATCH.most, eyeShort / HEAD_CATCH.per)), dt);
      // T-4298, round 11: looking down, the eyes take most of it (EYE_DOWN).
      const headPitch = spring(gaze.pitch, tp - eyeShareOf(tp), walking ? 5 : 4.2, dt);
      // Point with the chin. Turning the chest would pull a load sideways.
      const wide = work && direct ? 90 : walking ? 45 : 30;
      const torso = spring(gaze.torso, Math.abs(ty) > wide * DEG ? (ty - Math.sign(ty) * wide * DEG) * 0.5 : 0, 2.4, dt);

      const shifting = mode.weight && !busy;
      // People already waiting are partway over one foot on entry. A
      // walker or a seated figure starts on the clip's own pose instead.
      if (firstPose) {
        if (shifting && !pose && !gw) {
          weightTarget.side = Math.sign(weightTarget.side) * (.32 + .60 * Math.abs(weightTarget.side));
          weight.side.x = weightTarget.side;
          weight.soft.x = stanceRoom;
          weight.yaw.x = weightTarget.yaw;
        }
        firstPose = false;
      }
      // Weight shifts: onto one leg, then the other, then square, every few seconds.
      if (shifting) {
        weightHold -= dt;
        if (weightHold <= 0) {
          const r = rand(), was = weightTarget;
          weightTarget = { side: r < 0.2 ? between(-0.25, 0.25) : (weight.side.x > 0 ? -1 : 1) * between(0.55, 1), yaw: between(-2.5, 2.5) * DEG };
          weightHold = between(4, 11);
          // T-4316: not onto the same leg as a neighbour on the same beat.
          const key = `weight:${Math.abs(weightTarget.side) < 0.3 ? 0 : Math.sign(weightTarget.side)}`;
          const x = root?.position.x, z = root?.position.z;
          if (gestureTaken(key, x, z, life)) { weightTarget = was; weightHold = between(...LEDGER.wait_s); beat.waits++; }
          else { gestureBegun(key, x, z, life); beat.shifts++; beat.shift = key; }
        }
      }
      // The gait layer owns the pelvis and the legs while it drives: what is left of a
      // weight shift (its springs settle over a second after the walk starts) yields to it.
      const own = (1 - gw) * (pose ? 1 - pose.w : 1);
      const ease = spring(weight.soft, shifting ? stanceRoom : 0, 6, dt) * own;
      const side = spring(weight.side, shifting ? weightTarget.side : 0, pace, dt) * ease; // +1: weight on the RIGHT leg
      const wYaw = spring(weight.yaw, shifting ? weightTarget.yaw : 0, .85 * pace, dt) * ease;

      // Keep the same breath when setting off or coming to rest. Multiplying
      // the whole elapsed clock by a new rate could drop the shoulders from
      // full inhale to full exhale in one frame. Only advance by this tick.
      // T-4316: a load quickens and deepens the breath; each person breathes their own depth.
      const load = loadNow ??= loadPosture(stageLoad !== undefined ? stageLoad : ownLoad, { stature, age: age ?? 35, shoulderHalf });
      const depth = spring(effort, mode.breath * load.effort, 7, dt);
      // A short intake, a longer release and a little variation between
      // breaths. Keep the rhythm going during tasks and through clip changes.
      const tempo = 1 + .045 * Math.sin(time * .43 + swayPhase[2]);
      breathPhase += dt * 2 * Math.PI * breathRate * depth * tempo;
      const ph = breathPhase;
      const volume = (bearing?.breath ?? 1) * (1 + .10 * Math.sin(time * .32 + swayPhase[0]));
      const breath = (Math.sin(ph) + .18 * Math.sin(2 * ph + .6)) * volume;
      const idle = spring(natural, naturalStanding ? 1 : 0, 8, dt);
      const loose = spring(release, freedom, 9, dt);
      // The authored idle already extends the chest by a degree. Follow
      // its actual pitch for the shoulders rather than playing a second
      // cycle against it. A spring lets them trail the chest just a little.
      let inhale = breath;
      if (naturalStanding) {
        qa.multiplyQuaternions(chestRest, held.spine_02.base);
        const r = axes.spine_02.right;
        inhale = clamp(2 * Math.sign(qa.w) * (qa.x * r.x + qa.y * r.y + qa.z * r.z) / DEG, -1, 1);
      }
      const lift = spring(shoulder, inhale, 12, dt);
      const expansion = breath * DEG * calm * (1 - .88 * idle) * (.48 + .52 * loose) * (pose ? 1 - .7 * pose.w : 1);
      const sw = spring(sway, mode.sway, 10, dt) * calm;
      const swayRoll = sw * (0.35 * Math.sin(time * 0.37 + swayPhase[0]) + 0.2 * Math.sin(time * 0.71 + swayPhase[1])) * DEG;
      const swayPitch = sw * (0.3 * Math.sin(time * 0.29 + swayPhase[2]) + 0.15 * Math.sin(time * 0.83 + swayPhase[0])) * DEG;

      // T-3520. A small child needs a smaller shift. Fade the tip
      // quadratically on handoff so the knees release with the pelvis.
      const small = clamp(legLen / .8, .4, 1);
      const tip = -side * ease * 2.7 * small * DEG;
      const shift = side * .035 * small * (1 + bias * side);
      turn('pelvis', wYaw, 0, tip);
      if (legs.length === 2 && ease > 1e-5) plantFeet(shift, wYaw, tip, ease);
      // Walking, the shoulders turn against the hips (T-3415): the chest follows the arm
      // that swings forward, which goes with the opposite leg. Read from where the feet
      // were last frame, so it follows any walk clip's stride and stops when they stop.
      let twistTarget = 0;
      if (walking && bones.foot_l && bones.foot_r && root) {
        const d = bones.foot_l.getWorldPosition(v).sub(bones.foot_r.getWorldPosition(vf))
          .dot(vf.set(0, 0, 1).applyAxisAngle(THREE.Object3D.DEFAULT_UP, root.rotation.y));
        twistTarget = clamp(d * 0.2, -0.09, 0.09); // about 4 deg at a 0.36 m lead
      }
      let twist = spring(walkTwist, twistTarget, 12, dt);
      // T-4314: into a corner, a reversal or a turn on the spot the head turns first and the chest
      // after it (a share of the turn still to come, + to the figure's left), eased in and out.
      const leadNow = spring(turnLead, clamp(-fin(lead) * DEG, -LEAD.max, LEAD.max), LEAD.omega, dt);
      // With the gait layer (TRUNK above), the thorax turns back by its share of the
      // pelvis's turn, from the phase (no lag); the feet's reading fades out as it fades in.
      // The trunk takes back most of the hip's roll, and leans into the speed.
      // (The lean eases, so a gait that goes away lets it go without a jerk.)
      let rollBack = 0;
      if (gait) {
        // T-4316: this person's own share (bearingFor above), within TRUNK's bounds.
        const c = TRUNK.counter, k = clamp((c.at0 + c.perMS * speed) * (bearing?.counter ?? 1), c.min, c.max);
        twist = twist * own - k * pYaw;
        rollBack = -TRUNK.roll * pRoll;
      }
      // The gait owns the hips. Carry only the residual rotation of the
      // upper body in the figure's frame. Keep fixed grips and loads exact.
      if (carryTwist) {
        const freeWalk = !contact && !basket && !pose && !load.kg && (walking || state === 'standing');
        twist += carryTwist(twist + pYaw, dt, walking, turnRate, freeWalk);
      }
      const l = TRUNK.lean;
      // T-3553: a runner leans further into the pace (RUN_LEAN), by the gait's run share.
      const rr = gait ? clamp(fin(gait.run), 0, 1) : 0, vNow = gait ? fin(gait.speedNow, speed) : 0;
      const walkLeanDeg = clamp(l.at1 + l.perMS * (Math.min(vNow > 0.3 ? vNow : speed, 2) - 1), l.min, l.max);
      const runLeanDeg = RUN_LEAN.at25 + (RUN_LEAN.at60 - RUN_LEAN.at25) * clamp((vNow - 2.5) / 3.5, 0, 1);
      const trunkLean = spring(walkLean, gw * (walkLeanDeg + (runLeanDeg - walkLeanDeg) * rr) * DEG, 3 + 5 * rr, dt);
      // T-4316: the trunk leans to balance what is carried (away from a hand's load, forward under
      // one on the back), not in a held posture; the head is kept level over it.
      const free = (pose ? 1 - pose.w : 1) * calm;
      // T-4314: and with its momentum: forward getting up to pace, upright as it brakes, and to
      // the inside of a corner it walks round (`turnRate`, degrees a second, + to the right).
      const accel = gait && momV !== null && dt > 0 ? clamp((vNow - momV) / dt, -4, 4) : 0;
      momV = gait ? vNow : null;
      // (Not with a tool or a load in the hands: the arms are placed on the thing, and a
      // shouldered broom's forearm, which already flips now and then, flipped more often under it.)
      const unladen = busy ? 0 : free;
      const mPitch = spring(momPitch, gw * clamp(accel * MOMENTUM.pitch, -MOMENTUM.pitch_max, MOMENTUM.pitch_max) * DEG * unladen, MOMENTUM.omega, dt);
      const bank = Math.atan2(vNow * fin(turnRate) * DEG, 9.81) / DEG * MOMENTUM.roll;
      const mRoll = spring(momRoll, gw * clamp(bank, -MOMENTUM.roll_max, MOMENTUM.roll_max) * DEG * unladen, MOMENTUM.omega, dt);
      // T-4316: and forward up a slope, a little back down one (the gait's grade, SLOPE_LEAN).
      // Let the chest lean into a soft voice. Do this before the head
      // compensation and eye solve, without moving feet or loaded grips.
      const spokenLean = reply && !walking && !contact && !load.kg ? reply.lean * DEG * free : 0;
      const lRoll = spring(loadLean.roll, load.roll * DEG * free, 3, dt) + mRoll, lPitch = spring(loadLean.pitch, load.pitch * DEG * free, 3, dt)
        + spring(loadLean.slope, gw * slopeLean(gait ? fin(gait.grade, 0) : 0) * DEG * free, 3, dt) + mPitch + spokenLean;
      // Standing at ease, the upper back rounds slightly above a supported
      // lower back. Leave the clip in charge of the shape under a load,
      // when sitting, or when the hands must reach a particular spot.
      const available = loose * free * spring(support, 1 - .7 * clamp(load.kg / 7, 0, 1), 8, dt);
      const rest = available * sw * (1 - gw) * restSlope * DEG;
      const lower = .45 * rest, middle = .82 * expansion * depth - .52 * rest, upper = .49 * expansion - .83 * rest;
      // The spine counters the hips so the shoulders sit level; the chest breathes. The
      // walk's lean is a forward (negative) pitch, mostly low in the back.
      turn('spine_01', -wYaw * 0.4, lower + swayPitch * 0.4 - (trunkLean + lPitch) * 0.45, -tip * 0.45 + swayRoll * 0.3 + rollBack * 0.45 + lRoll * 0.45);
      turn('spine_02', torso * 0.35 + twist * 0.4 + leadNow * LEAD.chest * 0.4, middle + swayPitch * 0.4 - (trunkLean + lPitch) * 0.35, -tip * 0.35 + swayRoll * 0.4 + rollBack * 0.35 + lRoll * 0.35);
      turn('spine_03', torso * 0.65 - wYaw * 0.3 + twist * 0.6 + leadNow * LEAD.chest * 0.6, upper + swayPitch * 0.2 - (trunkLean + lPitch) * 0.2, -tip * 0.2 + swayRoll * 0.3 + rollBack * 0.2 + lRoll * 0.2);
      let neckDip = 0, headDip = 0;
      if (nodT >= 0) {
        nodT += dt;
        // A smaller acknowledgement on the move leaves the eyes room to
        // keep looking up through the stride without hitting their stops.
        const dip = (9 - 3 * gw) * DEG;
        headDip = dip * .6 * nodCurve(nodT);
        neckDip = dip * .4 * nodCurve(nodT - .06);
        if (nodT >= .9) nodT = -1;
      }
      // The head is held level against the chest's breath, the hips and the sway. On the
      // gait layer's walk it is held steady in the world: it takes out the pelvis's turn and
      // roll that the thorax left, the trunk's lean, and pitches down as the body rises so
      // the eyes keep the same point of the way ahead (all 0 with no gait).
      // T-4316: each person holds the head their own share steady in space (a young child less:
      // the head rides the trunk), over what the pelvis and the walk leave.
      const hs = bearing?.headSteady ?? 1;
      const acting = reply && !walking && !pose?.def.root && !pose?.def.frame ? DEG : 0;
      const steadyRoll = -swayRoll * 0.6 - (pRoll + rollBack) * hs - lRoll + (acting ? reply.tilt * acting : 0);
      const steadyPitch = -(lower + middle + upper + swayPitch) - posturePitch + trunkLean + lPitch - Math.atan2(bob, TRUNK.fixation_m) * hs + (acting ? reply.chin * acting : 0);
      const headTurn = (headYaw - torso - (twist + pYaw) * hs + leadNow * (LEAD.head - LEAD.chest) + (acting ? reply.turn * acting : 0)) * calm;
      turn('neck_01', headTurn * 0.4, (headPitch * 0.35 + steadyPitch * 0.5 - neckDip) * calm, steadyRoll * 0.5 * calm);
      turn('head', headTurn * 0.6, (headPitch * 0.65 + steadyPitch * 0.5 - headDip) * calm, (steadyRoll * 0.5 + headTurn * -0.05) * calm);
      // The collarbones hang forward and down, then draw back and up
      // together on the intake. A little more give over the free leg,
      // and the counterturn already in the walk, break the symmetry.
      const rise = lift * available * DEG * (.72 - .22 * gw) - .75 * rest;
      const draw = lift * available * DEG * .68 - .88 * rest;
      const settleSide = .50 * side * rest;
      const swing = .13 * twist * gw * available;
      turn('clavicle_l', draw + swing, 0, rise - settleSide);
      turn('clavicle_r', -draw + swing, 0, -rise - settleSide);

      // T-3553: a held posture over all of it: the legs folded and the pelvis brought down to
      // where the planted leg (or the knees, or the seat) holds it; the spine and the look.
      if (pose) postureOn(pose.def, pose.w); else sunk = 0;

      // T-4379: solve a directed look from both moving sockets, after the nod,
      // weight shift and seated pose. Fade the correction out when attention
      // lapses. A free glance needs only the difference between eyes and head.
      if (blend > .0001) {
        // A homogeneous point with w = inverse range, so distant looks tend
        // smoothly to parallel rays. Keep the small fixational movements.
        const c = Math.cos(eyePitch);
        aim.set(c * Math.sin(eyeYaw), Math.sin(eyePitch), c * Math.cos(eyeYaw)).addScaledVector(gazeOrigin, inverseRange);
        aim.y -= drop * inverseRange;
      }
      let pitchSum = 0, over = 0, under = 0;
      for (const name of EYES) {
        if (!bones[name]) continue;
        const ax = axes[name];
        let yaw = eyeYaw - headYaw, pitch = eyePitch - headPitch;
        if (blend > .0001) {
          // Transform just this ray into the eye's posed frame. No update
          // of the whole skeleton or allocation of world matrices per tick.
          ray.copy(aim);
          for (const node of eyePaths[name]) {
            ray.addScaledVector(node.position, -inverseRange).applyQuaternion(qa.copy(node.quaternion).invert()).divide(node.scale);
          }
          const x = -ray.dot(ax.right), y = ray.dot(ax.up), z = ray.dot(ax.forward);
          yaw += (Math.atan2(x, z) - yaw) * blend;
          pitch += (Math.atan2(y, Math.hypot(x, z)) - pitch) * blend;
        }
        const [lo, hi] = eyeYaw0[name] ?? [-EYE_YAW, EYE_YAW];
        over = Math.max(over, yaw - hi); under = Math.max(under, lo - yaw);
        looked[name][0] = yaw; looked[name][1] = clamp(pitch, -EYE_DOWN.most_deg * DEG, EYE_PITCH);
      }
      // T-4298, round 9: both eyes held back together at the first one's limit, so the pair
      // keeps its convergence (an eye stopped alone would cross or splay the gaze); each
      // then within its own limits.
      const keep = over > 0 && under <= 0 ? -over : under > 0 && over <= 0 ? under : 0;
      // What the eyes could not take, the head takes sooner (next frame's headYaw).
      eyeShort = Math.abs(keep);
      for (const name of EYES) {
        if (!bones[name]) continue;
        const home = eyeHome[name], [lo, hi] = eyeYaw0[name] ?? [-EYE_YAW, EYE_YAW];
        const yaw = clamp(looked[name][0] + keep, lo, hi), pitch = looked[name][1];
        // Undo the fitted iris axis in reverse order. Simply subtracting
        // its yaw before pitching sends left and right rays to different depths.
        turn(name, yaw * calm, (pitch - (home?.pitch ?? 0)) * calm);
        if (home) turn(name, -home.yaw * calm);
        pitchSum += pitch;
      }
      // Move the lids with the vertical eye motion, before age, emotion and
      // blink are composed. This is a fraction of the existing fitted target.
      // T-4298, round 11: further down the upper lid follows the eye further (EYE_DOWN).
      lidFollow = (pitchSum < 0 ? Math.min(EYE_DOWN.lid_most, -pitchSum * EYE_DOWN.lid) : Math.max(-.07, -pitchSum * .35)) * calm;

      // Blinks: irregular, sometimes doubled, and one when the gaze jumps.
      blinkNext -= dt;
      const jump = Math.abs(ty - lastBlinkYaw) > 25 * DEG;
      const blinkDue = blinkT < 0 && (blinkNext <= 0 || (jump && rand() < 0.6));
      // T-4299: not in step with someone near by (GAZE.blink): a moment later instead.
      const B = GAZE.blink, bx = root?.position.x, bz = root?.position.z;
      if (blinkDue && blinkPutOff < B.defer && gestureTaken('blink', bx, bz, life, { beat: B.beat_s, reach: B.reach_m })) {
        blinkPutOff++; blinkNext = between(...LEDGER.wait_s) * 0.5; lastBlinkYaw = ty;
      } else if (blinkDue) {
        gestureBegun('blink', bx, bz, life); blinkPutOff = 0;
        blinkT = 0; blinkDur = between(0.16, 0.26);
        blinkNext = rand() < 0.12 ? 0.3 : between(2, 6);
        lastBlinkYaw = ty;
      } else if (jump) lastBlinkYaw = ty;
      if (blinkT >= 0 && dt > 0) {
        blinkStep = dt; // a held frame keeps its sampled pose
        blinkT += dt;
        if (blinkT >= blinkDur) blinkT = -1;
      }
      settle();
    },
    get lidFollow() { return lidFollow; },
    /**
     * T-4299: where this person's eyes are now, between the two, in the world (into `out`), for
     * someone else's look at them (human-days.js and human-duties.js `headOf`, `attend`'s `of`): a
     * look aimed at a fixed 1.6 m over the feet missed a woman's eyes by 3.8 degrees at 1.4 m and a
     * girl's by 28, and one aimed where the eyes were when the look began missed by 4 once the
     * other turned their head. Read from the posed eye bones up to the root (no world matrices);
     * null before the first frame.
     */
    eyePoint(out) {
      if (!bound || !lastRoot) return null;
      let n = 0;
      out.set(0, 0, 0);
      for (const name of EYES) {
        const path = eyePaths[name];
        if (!path) continue;
        ray.set(0, 0, 0);
        for (let i = path.length - 1; i >= 0; i--) { const node = path[i]; ray.multiply(node.scale).applyQuaternion(node.quaternion).add(node.position); }
        out.add(ray); n++;
      }
      if (n) out.multiplyScalar(1 / n); else { out.copy(gazeOrigin); out.y -= lastDrop; }
      return out.applyAxisAngle(THREE.Object3D.DEFAULT_UP, lastRoot.rotation.y).add(lastRoot.position);
    },
    /** The eyelids now, 0 open .. 1 shut, for humans.js to write into the face. */
    get blink() { return blinkT >= 0 ? blinkCurve(blinkT, blinkDur, blinkStep) : 0; },
    snapshot() {
      return {
        gaze: gazeKind, attending: !!attention, yaw_deg: +(gaze.yaw.x / DEG).toFixed(2), pitch_deg: +(gaze.pitch.x / DEG).toFixed(2),
        weight: +weight.side.x.toFixed(3), blink: +life.blink.toFixed(3),
        load_roll_deg: +(loadLean.roll.x / DEG).toFixed(2), load_pitch_deg: +(loadLean.pitch.x / DEG).toFixed(2), slope_pitch_deg: +(loadLean.slope.x / DEG).toFixed(2),
      };
    },
  };
  if (scene && !bind(scene)) return null;
  return life;
}
