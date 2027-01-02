// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * human-actions.js — what a person on foot does with their arms (T-3419).
 *
 * The figures' clips hold the arms in one place: the idle hangs them a little away
 * from the body, and the walk clip carries them stiff at the sides through the whole
 * stride (measured: the hands do not move a centimetre in a cycle). Kevin, 2026-11-06,
 * approving the photographic-humans plan: everyday actions, and a walk with arm swing.
 * This layer sits after the life layer (human-life.js, which owns the pelvis, spine,
 * head and eyes) and owns only the arms and hands:
 *
 *   - at rest, the arms hang in by the sides with the elbows soft;
 *   - standing, a person changes what they do with their hands every so often: hands
 *     on the hips, hands clasped behind the back, or just hanging;
 *   - a visitor who comes up in front is greeted with a hand to the hat's brim, from
 *     outside it (T-3515), or bareheaded to the brow (the forelock), and a small nod;
 *   - walking, the arms swing opposite to the legs. With the gait layer (human-gait.js,
 *     passed in as `gait`) the swing is driven from its phase and speed along measured
 *     arm curves (see ARM_SWING below); without it, read from where the feet are, so the swing follows
 *     any walk clip's stride and stops when the feet stop.
 *
 * Hand placements are solved by two-bone IK in the figure's own frame, from landmarks
 * read off the body (the hips, the small of the back, the brow), so they fit any body
 * on the contract skeleton. Each pose blends in and out over most of a second.
 *
 * A duty (human-duties.js, T-3490) can hold one standing pose (`hold`: a man in a rank, his
 * hands at his sides) and raise a talking hand (`setTalk`: a slow beat of the forearm before
 * him, palm half up), while the others in his knot look at him.
 *
 * Sweeping and carrying need props, and the
 * coat-tail sway needs coats: they follow with the wardrobe kit and the next people.
 * T-3481: carrying by the hand. A dress that carries something (a market basket) names
 * the hand and its hold in the GLB's wardrobe extras (`carry`): that arm is held there,
 * a little out from the skirt, in every state, and does not swing or take a pose.
 *
 * T-3553: a person whose face has a smile to move into gives it with the greeting and to a
 * visitor near in front of them, and moves their jaw as they talk; everyone else talks with
 * their jaw and smiles at nobody. The mouth's play is human-mouth.js's, left on the figure by
 * human-skin.js (`userData.chiMouth`); this layer knows when the person greets and talks, and
 * tells it each frame (`mouth`).
 *
 * Deterministic (seeded from the person id), additive over the clip, rebuilt each frame.
 * Reconstructed motion: liberty L-human-actions-3415.
 */
import * as THREE from 'three';
import { seededRandom } from './driver-life.js';

const DEG = Math.PI / 180;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const SIDES = ['l', 'r'];
const FINGERS = ['index', 'middle', 'ring', 'pinky'];
const CASCADE = Object.freeze({ index: 0.93, middle: 1, ring: 1.04, pinky: 1.08 });
// A positive lead narrows the difference between the index and little
// finger as the hand begins to close. A negative lead opens the index first.
const cascade = (f, lead) => CASCADE[f] + (1 - CASCADE[f]) * lead;
// T-4367. Extra spacing across small hands relative to the middle knuckle.
const KNUCKLE_SPREAD = Object.freeze({ index: 0.25, middle: 0, ring: -1, pinky: -2 });
// T-4379. On a detailed adult hand, share clearance toward the index
// (metres), then turn the three following fingers toward it (degrees).
// The little finger stays on its own knuckle.
const GATHER = Object.freeze({ index: 0.0014, middle: 0.0024, ring: 0.0021, pinky: 0 });
const ADDUCTION = Object.freeze({ index: 0, middle: 3.7, ring: 3.3, pinky: 2.9 });
// How a curl shares out along each finger: the knuckle, the middle joint and the last one.
// A loose hand bends about as much at the knuckle as at the middle joint, and the last joint
// half that; a hand bent mostly past the knuckle is a claw.
const FLEX = Object.freeze([['01', 0.85], ['02', 1.1], ['03', 0.55]]);
// T-4325: the bone names shapeHand reads every frame, spelt once (`index_02_l`), not built anew per joint.
const FINGER_BONES = Object.freeze({ l: FINGERS.map((f) => FLEX.map(([seg]) => `${f}_${seg}_l`)), r: FINGERS.map((f) => FLEX.map(([seg]) => `${f}_${seg}_r`)) });
const HAND_BONE = Object.freeze({ l: 'hand_l', r: 'hand_r' }), CURL_AXIS = Object.freeze({ l: 'curl_l', r: 'curl_r' }), THUMB_ROOT_BONE = Object.freeze({ l: 'thumb_01_l', r: 'thumb_01_r' });
// The thumb's bones, in THUMB's order, and the cloth probes' joints (each finger's and the thumb's 02 and 03).
const THUMB_BONES = Object.freeze({ l: ['01', '02', '03'].map((seg) => `thumb_${seg}_l`), r: ['01', '02', '03'].map((seg) => `thumb_${seg}_r`) });
const PROBE_BONES = Object.freeze({ l: [...FINGERS, 'thumb'].map((g) => [`${g}_02_l`, `${g}_03_l`]), r: [...FINGERS, 'thumb'].map((g) => [`${g}_02_r`, `${g}_03_r`]) });
// How far a knuckle stands up for each 30 degrees its finger bends (metres; see shapeHand).
const KNUCKLE = 0.0025;
// The relaxed thumb's three bones, each as (along the hand, toward the palm, toward the index).
// Its root bone goes only THUMB_ROOT of the way: turned all the way in from the model's flat
// hand, the web at the root of the thumb folds through itself and tears.
const THUMB_ROOT = 0.55;
// T-4367. A loose hand leaves the thumb web open and the two end
// segments lying along the index, clear of the palm.
const LOOSE_THUMB = [[0.85, -0.1, 0.75], [1, -0.1, 0], [0.85, 0.4, -0.1]];
const THUMB = Object.freeze([['01', [0.8, 0.45, 0.4]], ['02', [0.92, 0.32, -0.12]], ['03', [0.85, 0.42, -0.15]]]);
// T-3903: carrying folds the thumb beside the grip. Its middle segment stays on the
// back of the handle before the tip curls toward it: the hanging thumb's palmward
// arc passes through Christine's basket handle and her closed index finger.
// A loose clasp (T-4367) needs the same open web so the thumb stays
// alongside the index without folding through the palm.
const CARRY_THUMB = Object.freeze([['01', [0.6, 0, 0.8]], ['02', [0.98, -0.15, 0.1]], ['03', [0.85, 0.4, -0.1]]]);
// The greeting's touch of a worn hat (hatBrim): how far round from straight ahead toward the
// right hand, and how wide a bearing the brim's edge is looked for in (radians); the lowest
// share of the hat's height that is its brim; how far every part of the hand stays off the
// hat, and the fingertips below the brim's underside (metres).
const BRIM = Object.freeze({ side: 55 * DEG, cone: 10 * DEG, band: 0.35, gap: 0.003, below: 0.002 });
// The hand at a brim: how much its fingers point up and how much in toward the crown, the
// palm's tilt down from facing the head, and the fingers' curl.
const BRIM_HAND = Object.freeze({ up: 0.85, in: 0.45, palmDown: 0.2, curl: 0.18 });
// T-3553 (the owner, 2026-12-04: "the way they hold a broom with their hands looks wildly
// unnatural ... everyone in general there is a problem with their hands"): a hand closed round a
// handle is a power grip. The handle lies across the palm from the heel of the hand below the little
// finger up to the root of the index (`slant` from square across the hand), under the knuckles
// (`along` of the way from the wrist to the middle finger's knuckle), its middle a radius off the
// palm's own skin; the fingers close round it together, each joint its share of the bend (`share`:
// the middle joint most, as a hand closes), until the finger meets the handle, and the last joint
// on until its tip does (gripShape), within what a finger bends (`limits`, degrees at the knuckle,
// the middle joint and the last one) and never further than `tip` of the middle joint's bend (a last
// joint bent past the middle one is a hook, not a grip); the thumb comes round over the fingers on the far side
// (GRIP_THUMB). `radius` is a broom's or a hoe's handle,
// `finger` the half thickness of a finger, both as shares of the hand's length (a child's hand is
// smaller round a smaller handle). Napier 1956 (the power grip); reconstructed as numbers, liberty
// L-human-actions-3415. T-4307: each finger now closes until its own skin meets the handle (the
// figure's mesh, not a line along its bones), so no finger is held to the middle one's closing; and
// `along` went from 0.92 to 0.82, the handle in the palm below the knuckles' crease, where the fingers
// wrap it (at 0.92 the fingers met it with their roots and a hand could hold it palm out).
// T-4329 (H44): back to 0.92, the palm's pad now giving under the handle (GRIP_FIT.pad) and each finger
// wrapped round it: at 0.82 the maid's fingers came 157-186 deg round her broom, at 0.92 169-203
// (tools/test_people_broom_grip.mjs).
// T-4307: how far skin may press into a handle (metres, the palm's flesh and a finger's pad give that
// much), the step a finger is closed by while fitted (degrees, then halved five times), and what each
// millimetre a finger closed as far as it goes still stands off the handle costs a hold (fist), in
// degrees of wrist: laid too slantwise, the handle runs out from under the little finger.
// A carried tool's hold (`carry`, the broom on the shoulder) pays half: its search, the walk turning
// the arm under it, flapped between two holds 108 deg apart at the full price (qa_people_motion_cpu).
// T-4329 (H44): `pad`, how far the palm's own pad gives under the handle (metres): held off the palm's
// furthest skin (press, 1 mm) the handle lay 13 mm off the pad under the fingers, too far out for them
// to come round it; `press` is now a finger's pad (3 mm, the flesh of a fingertip) and `wrap` the
// furthest round the handle a finger's last bone is closed (degrees from the palm's side; WRAP).
const GRIP_FIT = Object.freeze({ press: 0.003, pad: 0.008, wrap: 250, step: 3, miss: 1, carry: 0.5 });
// T-4329: the search for each finger's wrap (gripShape): joint bends tried `coarse` degrees apart, the
// last joint at each of `last` of the middle one's bend, then `fine` steps about the best; `touch` what a
// millimetre of the last two bones off the handle (past `near`) costs, in degrees of wrap.
// T-4329: a carried tool's hold (fist `carry`: an axe hanging at the side, a broom on the shoulder) keeps
// the fit it had (`along` 0.82, the handle off the palm's furthest skin by `press`, the fingers closed
// together until they meet it): fitted as the work's, the hold the carry first takes changed, and a man
// walking up with his axe found it 11-13 cm into his coat skirts for three frames (the soldier's hoe
// already did: tools/people_motion_baseline.json), his hand turned 10-12 deg in a 120 Hz frame every few
// strides (qa_people_motion_cpu.mjs). The hands round a carried handle are left open there.
const GRIP_CARRY = Object.freeze({ along: 0.82, press: 0.001 });
const WRAP = Object.freeze({ coarse: 8, last: Object.freeze([0.45, 0.65, 0.8]), fine: Object.freeze([4, 2, 1]), touch: 3000, near: 0.002 });
// T-4307: a finger or thumb on a handle, taking it up, changing its hold or letting it go, turns no faster
// than `rate` (radians a second; a hand closing on a tool in about a fifth of a second), and for `linger`
// seconds after its last hold, so the hand opens off a let-go handle as fingers do. Taken at once, the
// fit changed in one frame by up to 111 deg at a joint (a thumb flipping round a pestle, a hold's slant
// changed; tools/test_tool_grip.mjs). Liberty L-human-actions-3415. T-4329 (H44): exported for
// tools/test_people_finger_grip.mjs, which holds the maid's fingers on her brush, broom and pail to it.
export const GRIP_SLEW = Object.freeze({ rate: 480 * DEG, linger: 0.6 });
const GRIP = Object.freeze({ along: 0.92, slant: 16 * DEG, radius: 0.075, finger: 0.036, squeeze: 0.3, thumb: 0.045, share: Object.freeze([0.62, 1, 0.5]), limits: Object.freeze([80, 105, 75]), tip: 0.8 });
// T-3553: how far a free hand and forearm keep outside a skirt (metres), the most they are put out for
// it, and how fast they come back in once it no longer needs them out (m/s).
// T-4456: `straight`, how near its full length (figure metres) a hand put out of the cloth may
// take an arm: no nearer than that, nor nearer than it already was (keepOutOfCloth).
// T-4718: seated in a skirt, a hand at rest on the lap: the wrist `along` of the way from the hip to the knee,
// `lift` over the thigh's top (the skirt's lap over it, and half the wrist's depth), `inward` toward the other
// knee; the fingers turned `turn` in toward it and `droop` down over the thigh's round, loosely curled.
export const LAP_HANDS = Object.freeze({ along: 0.45, lift: 0.05, inward: 0.015, turn: 0.35, droop: 0.15, curl: 0.3 });
const CLOTH = Object.freeze({ clear: 0.012, hand: 0.017, max: 0.25, back: 0.25, straight: 0.01 });
// Two fists on one handle are at least a hand's breadth apart along it (metres).
const HAND_APART = 0.09;
// T-3553: a fist on a round handle turns about it, thumb either way, the handle across the palm at one of
// `slants` (Napier 1956: the power grip holds it obliquely), chosen where the wrist is least bent: `step`
// either way of the last hold each frame, and `per` more of all the holds (`all` x `slants` x `swivels`,
// GRASPS) in turn, one taken over the last for `better` degrees' less strain; the elbow swung round the
// reach within `swivel`; and `fore` of the wrist's twist goes to the forearm
// (pronation, supination). Chosen by eye against the gesture; liberty L-human-actions-3415.
// `flip`: what a hold the other way round (thumb toward the handle's other end) costs over the one the
// hand has, in degrees of strain, whether found a step away or by the look round all of them (T-4329).
const ROLL = Object.freeze({ flip: 25, step: 10 * DEG, swivel: 90 * DEG, per: 8, better: 4, all: Object.freeze([-135, -90, -45, 0, 45, 90, 135, 180].map((d) => d * DEG)), slants: Object.freeze([16, 24, 32, 45].map((d) => d * DEG)), swivels: Object.freeze([-50, 0, 50].map((d) => d * DEG)) });
// T-4316: the hand goes over to a new hold on the handle over a moment, not in one frame: its turn about
// the handle and the elbow's swing round the reach ease toward the hold chosen, critically damped at
// `omega` (1/s; most of a 10 deg change in about 0.3 s) and no faster than `max` a second. Taken at once:
// a hold thumb the other way; a hand's first hold on a thing (the search's first steps, until a step
// keeps the hold, within `settle_s`, unless the hand was shown at a hold just before), or one taken
// again after `gap_s`. T-4307: the slant across the palm eases too, the fingers' shape between two
// slants mixed from theirs (gripShape; the finger joints themselves held to GRIP_SLEW). Liberty
// L-human-actions-3415.
const REGRIP = Object.freeze({ omega: 12, max: 240 * DEG, gap_s: 0.5, settle_s: 0.25 });
const GRASPS = Object.freeze([false, true].flatMap((flip) => ROLL.all.flatMap((roll) => ROLL.slants.flatMap((slant) => ROLL.swivels.map((swivel) => Object.freeze({ flip, roll, swivel, slant }))))));
// The holds with the thumb toward the asked end only (fist `flip` false).
const GRASPS_ON = Object.freeze(GRASPS.filter((g) => !g.flip));
const TWIST = Object.freeze({ fore: 0.7 });
// T-3553: what a degree of a keyed hand turned about its tool's handle from the keyed palm costs (fist `turn`).
const KEY_TURN = 0.3;
// The thumb of a power grip, each bone as (along the hand, toward the palm, toward the index): round
// the radial side of the handle and over the index's and middle finger's middle bones.
const GRIP_THUMB = Object.freeze([['01', [0.5, 0.6, 0.62]], ['02', [0.3, 0.85, -0.45]], ['03', [0.1, 0.45, -0.9]]]);
const ARM = (s) => [`upperarm_${s}`, `lowerarm_${s}`, `hand_${s}`,
  ...FINGERS.flatMap((f) => ['01', '02', '03'].map((k) => `${f}_${k}_${s}`)), `thumb_01_${s}`, `thumb_02_${s}`, `thumb_03_${s}`];
const NEEDED = ['pelvis', 'spine_03', 'head', 'thigh_l', 'thigh_r', 'foot_l', 'foot_r', 'upperarm_l', 'upperarm_r',
  'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r'];

/** The standing hand poses a person moves between; `rest` is no IK at all. */
export const HAND_POSES = Object.freeze(['rest', 'hips', 'behind', 'clasp']);
/** T-3553: hands behind the back, the elbows turned out to the sides rather than back, so the arm
 * opens from the body and does not wring the cloth in the pit ("armpits are still a problem",
 * the owner, 2026-11-29: a man's coat and a woman's dress pinched in front of the arm). */
const BEHIND_POLE = (sx) => new THREE.Vector3(sx, -0.15, -0.1);
/** The morph human-pits.js leaves on a piece whose armpit tuck can be let go (its PIT_OPEN.name;
 * written out here, as this module is loaded on its own by its test). */
const PIT_OPEN_MORPH = 'pit_open';
// A woman in a full skirt (T-3434) never lets her hands hang, nor sets them on her hips: in
// both the hand sinks into the skirt's bell. She stands with them clasped in front at the
// waist, over the apron, or held at the waist behind.
export const SKIRT_POSES = Object.freeze(['clasp', 'behind']);
// T-4745 (People H23 follow-up; the review of round 14's run 53147207411, clothing/potawatomi-woman-
// blanket-close): the clasp's elbows, drawn out to the sides and back, took the upper arm out from under
// the Potawatomi woman's trade blanket, which hangs from her shoulders and back (weighted to the spine
// below the arm), and the red calico sleeve cut a notch up into its lower edge. A woman wearing a wrap
// over her shoulders (`piece`, by the garment's name) clasps with her elbows down at her sides, `out` and
// `back` of the pole's pull against straight down, so the upper arm stays under the wrap.
export const SHOULDER_WRAP = Object.freeze({ piece: /_(trade_blanket|blanket_wrap)(_lod\d+)?$/, out: 0.1, back: 0 });

/**
 * The arm swing on the gait layer's walk, read from motion capture rather than drawn as a
 * sine. Each arm swings with the opposite leg. `upper` is the upper arm against the
 * vertical over one cycle from the same side's heel strike (+ elbow ahead of the shoulder),
 * and `elbow` the elbow's flexion: Horst et al. 2019, 57 young adults
 * (data/humans/gait/normative_gait.json, alt.arm_vs_vertical_deg and
 * cycle_tables.elbow_flexion_deg). What the curves say, and the sine said wrongly:
 *   - the arm swings mostly BEHIND the body: from about 19 deg back to 6 forward of the
 *     vertical, so the hand comes only a little ahead of the thigh but well back of it;
 *   - the arm is furthest back just after its own heel strike and furthest forward at the
 *     other heel strike, and the elbow follows the shoulder late (its peak about 4 % of the
 *     cycle later), so the forearm trails the upper arm like a loose pendulum;
 *   - the elbow is never straight: about 20 deg at the back of the swing to about 50 at
 *     the front (the dataset's shoulder point is the acromion, which reads the elbow some
 *     8 deg too bent, `elbowOffset_deg`).
 * The swing is scaled from the measured range of each sex at its measured speed (`rom`:
 * women 31.2 deg at 1.49 m/s, men 22.4 at 1.40) to the walker's own speed, and less with
 * age (`older`, reconstructed: the decline is reported, Mirelman 2015, not tabled). The hand
 * hangs loose from the wrist and trails the forearm (`wristLag`, a fraction of the cycle),
 * fingers loosely curled (`curl`), the palm to the thigh and turning back as the arm goes
 * back (`palmBack`). A woman in a full skirt swings about half as far (a lady's
 * arm-swinging was "ill-breeding" to Hill's Manual, Chicago 1887; data/humans/gait/README.md)
 * and carries the arm out over the skirt's bell, a little outward as it comes forward,
 * never in toward it. The shapes are measured; the scalings, the wrist and the hand are
 * reconstructed (liberty L-human-gait-3472).
 */
export const ARM_SWING = Object.freeze({
  upper: Object.freeze([-19.4, -19.4, -18.0, -15.7, -12.8, -9.0, -5.0, -1.3, 1.9, 4.4, 5.8, 5.5, 3.4, 0.4, -2.1, -4.7, -8.1, -11.7, -15.0, -17.6, -19.0]),
  elbow: Object.freeze([22.6, 21.3, 20.4, 21.3, 23.9, 27.4, 32.4, 38.1, 43.8, 48.4, 51.0, 51.5, 49.8, 45.6, 39.6, 33.8, 29.9, 27.5, 25.9, 24.6, 23.2]),
  rom: Object.freeze({ female: [31.2, 1.49], male: [22.4, 1.40], all: [26.9, 1.44] }),
  elbowOffset_deg: 8, older: 0.3, wristLag: 0.06, wrist_deg: 6, curl: 0.36, palmBack: 0.35,
  // Two people never swing alike (reconstructed): each draws how far (`range`), how far back
  // the arm hangs (`mean_deg`), how bent the elbow (`elbow_deg`), and one arm a little more than the other (`side`).
  person: Object.freeze({ range: [0.85, 1.15], mean_deg: [-3, 3], elbow_deg: [-4, 4], side: [0.92, 1.08] }),
  inward: 0.25, skirt: { scale: 0.5, inward: -0.2 },
});
/**
 * T-4316 (People H31): the swing under a load (the gait layer's `load`, its share of the body's
 * mass). A body carrying weight stiffens and swings the arms less (`swingPerShare`, no less than
 * `minSwing` of the walk's); a weight in one hand is balanced by carrying the free arm out from the
 * side (`outPerShare`, at most `maxOut`, as a share of the arm's length to the side). The directions
 * are commonly reported for one-handed carrying; the sizes are reconstructed (liberty
 * L-human-gait-3472). The carrying arm is held as before (T-3481).
 */
export const CARRY_ARM = Object.freeze({ swingPerShare: 1.0, minSwing: 0.7, outPerShare: 1.2, maxOut: 0.2 });
/**
 * T-3553: the arms of a runner (the gait layer's `run` share, human-gait.js). A runner carries
 * the elbows bent near a right angle and swings the arms from the shoulder, further the faster,
 * each with the opposite leg as on the walk: furthest back as its own foot lands, furthest
 * forward as the other does, the elbow opening a little behind and closing in front, the hands
 * in a gentle fist (`curl`, past a loose hand's 1; the thumb laid over the fingers, `thumb`; the
 * owner, 2026-12-24: at 0.55 the fingers stood out straight) and coming in toward the middle of
 * the chest as they come forward. No arm
 * motion was in the running dataset the legs come from: these numbers are reconstructed
 * (liberty L-human-gait-3472), from 28 degrees each way at a jog to 42 at a sprint, about a mean 10 degrees back. A woman in a
 * full skirt swings less.
 */
export const RUN_ARM = Object.freeze({
  mean_deg: -10, amp_deg: Object.freeze([28, 42]), at_m_s: Object.freeze([2.5, 6.0]),
  elbow_deg: Object.freeze([82, 94]), elbowSwing_deg: 12, lag: 0.03, curl: 1.15, thumb: 1, inward: 0.35, skirt: 0.7,
});
/** A periodic table of 21 values (0..100 % of the cycle, the last repeating the first) at cycle fraction `c`. */
function cycleAt(table, c) {
  const x = (((c % 1) + 1) % 1) * 20, i = Math.floor(x), t = x - i;
  const p = (k) => table[((k % 20) + 20) % 20];
  const p0 = p(i - 1), p1 = p(i), p2 = p(i + 1), p3 = p(i + 2);
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
}
const tableMean = (t) => t.slice(0, 20).reduce((a, b) => a + b, 0) / 20;
const UPPER_MEAN = tableMean(ARM_SWING.upper), UPPER_ROM = Math.max(...ARM_SWING.upper) - Math.min(...ARM_SWING.upper);
const ELBOW_MEAN = tableMean(ARM_SWING.elbow);
const fin = (x, d = 0) => (Number.isFinite(x) ? x : d);
const X_AXIS = new THREE.Vector3(1, 0, 0);

/**
 * Whether a standing person greets a visitor unasked: the visitor at (x, z) in the figure's frame
 * (metres, +Z its front) is near and in front. T-4322 (H37, round 10): never while in company
 * (talking with someone): a man mid-conversation does not turn from it to touch his hat to a
 * passer-by; the one he talks with has the greeting.
 */
export function greetsVisitor(x, z, company = false) {
  if (company) return false;
  const flat = Math.hypot(x, z), yaw = Math.atan2(x, z);
  return flat < 4.2 && flat > 0.9 && Math.abs(yaw) < 55 * DEG;
}

export function createHumanActions({ id = 'human', scene = null, greeting = 'brow', skirt = false, carry = null, fightMotions = null } = {}) {
  // The adults jaunts' motions (human-fight.js), handed in by humans.js so this module stays
  // free of imports beyond three; with none, nothing here ever holds a weapon.
  // T-3627: or a function answering them, since they load with the first outing.
  const fightOf = typeof fightMotions === 'function' ? fightMotions : () => fightMotions;
  const motions = () => { const m = fightOf(); return m && typeof m.fightTargets === 'function' ? m : null; };
  const rand = seededRandom(`actions:${id}`);
  // This person's own arm swing (ARM_SWING.person), from its own stream so it moves no other draw.
  const own = (() => {
    const r = seededRandom(`arms:${id}`), p = ARM_SWING.person, pick = ([a, b]) => a + (b - a) * r();
    const range = pick(p.range), mean = pick(p.mean_deg), elbow = pick(p.elbow_deg), side = pick(p.side);
    return { range, mean, elbow, l: side, r: 2 - side };
  })();
  const between = (a, b) => a + (b - a) * rand();
  let bones = {}, held = {}, bound = false, root = null, body = null;
  let taskLine = null; // T-3553: the long tool's line as the hands were last put on it (humans.js lays the tool on it)
  let mouth = null; // T-3553: the figure's mouth (its smile and talking jaw), where its face has one
  let brim = null; // the worn hat's brim where the greeting touches it, head bone's frame (hatBrim)
  // The greeting hand as it is shaped for the greeting, from its wrist in its own axes (metres
  // along the fingers, toward the palm, and across): its leading fingertip pad and the balls
  // along its fingers (fingertip, read after each greeting frame, so the next puts the pad, not
  // the wrist, at the brim). `pads` is where the balls sit on the skin, read once (padOf).
  let tip = null, pads = null;
  // T-3553: each hand's power grip, measured on first use (gripShape): where the handle lies in the
  // hand's own frame and the bend of each finger joint round it.
  let grips = {};
  const headInv = new THREE.Matrix4();
  const L = {}; // landmarks and lengths, figure frame, from the bind pose
  const local = {}; // per-bone local axes: along the bone, and the palm's normal for hands
  const fig = { up: new THREE.Vector3(0, 1, 0), fwd: new THREE.Vector3(0, 0, 1), left: new THREE.Vector3(1, 0, 0) };
  // T-3481: the carrying hand's hold, figure frame (the dress module drew the thing it holds there).
  const vec = (a) => (Array.isArray(a) && a.length === 3 && a.every(Number.isFinite) ? new THREE.Vector3(...a) : null);
  const holdOf = (c) => (c && SIDES.includes(c.side) && vec(c.wrist_from_shoulder) && vec(c.fingers) && vec(c.palm)
    ? { side: c.side, offset: vec(c.wrist_from_shoulder), pole: vec(c.elbow_pole) ?? new THREE.Vector3(0.7, -0.1, -0.7),
      fingers: vec(c.fingers), palm: vec(c.palm), curl: Number.isFinite(c.curl) ? c.curl : 0.7, wrist: null }
    : null);
  // T-3814: a jaunt stage may hand a figure something to carry after it is made (setCarry), over
  // the dress's own (`carry`, T-3481), which comes back when the stage's load is put down.
  const ownHold = holdOf(carry);
  let hold = ownHold;

  // T-3553: the pieces whose armpit tuck can be let go (human-pits.js PIT_OPEN, its morph's name).
  let pitOpen = [];
  // T-4745: a wrap worn over the shoulders (SHOULDER_WRAP).
  let wrapped = false;
  function bind(next) {
    const found = {};
    pitOpen = [];
    wrapped = false;
    let skinVertices = 0;
    next.traverse((o) => {
      if (o.isBone) found[o.name] = o;
      if (o.morphTargetDictionary?.[PIT_OPEN_MORPH] !== undefined && o.morphTargetInfluences) pitOpen.push(o);
      if (o.isSkinnedMesh && SHOULDER_WRAP.piece.test(o.name ?? '') && o.visible !== false) wrapped = true;
      // Drawn teeth share the body's skin material and skeleton. Their
      // small, separate mesh can come last even while the mouth is closed.
      if (o.isSkinnedMesh && o.userData?.chiTeeth !== true && /^skin($|__)/.test(o.material?.name ?? '')) {
        skinVertices = Math.max(skinVertices, o.geometry.attributes.position.count);
      }
    });
    if (!NEEDED.every((n) => found[n])) { bound = false; return false; }
    next.updateMatrixWorld(true);
    const inv = next.matrixWorld.clone().invert();
    const at = (n) => found[n].getWorldPosition(new THREE.Vector3()).applyMatrix4(inv);
    // The figure's frame, as human-life.js reads it: right from the left hip to the right.
    const right = at('thigh_r').sub(at('thigh_l')).projectOnPlane(fig.up);
    if (right.lengthSq() < 1e-6) { bound = false; return false; }
    fig.left.copy(right).normalize().negate();
    fig.fwd.copy(fig.up).cross(right.normalize()).normalize();
    for (const s of SIDES) {
      L[`upper_${s}`] = at(`lowerarm_${s}`).distanceTo(at(`upperarm_${s}`));
      L[`lower_${s}`] = at(`hand_${s}`).distanceTo(at(`lowerarm_${s}`));
      for (const n of [`upperarm_${s}`, `lowerarm_${s}`]) {
        const child = found[n === `upperarm_${s}` ? `lowerarm_${s}` : `hand_${s}`];
        local[n] = { along: child.position.clone().normalize() };
      }
      // A hand: along to the middle finger's knuckle, and its palm's normal, from the
      // knuckles' order: index to pinky across the hand, palm = along x across on the right
      // hand and across x along on the left (the mirror). Read from the skeleton, so it
      // holds whatever pose the clip has the hand in. T-3456 (owner, 2026-11-07: "are his
      // hands backwards? ... when i stand and let my hands loose, my thumbs point forward"):
      // the two products were the other way round, which is the BACK of the hand (in the
      // bind pose, palm down, they gave +Y), so every placed hand showed its back where its
      // palm was asked for: a hanging hand turned palm out, thumb back.
      const knuckle = found[`middle_01_${s}`];
      const along = knuckle ? knuckle.position.clone().normalize() : new THREE.Vector3(0, 1, 0);
      let palm = new THREE.Vector3(1, 0, 0);
      if (found[`index_01_${s}`] && found[`pinky_01_${s}`]) {
        const across = found[`pinky_01_${s}`].position.clone().sub(found[`index_01_${s}`].position);
        palm = s === 'r' ? along.clone().cross(across) : across.cross(along);
        if (palm.lengthSq() < 1e-10) palm.set(1, 0, 0);
        palm.addScaledVector(along, -palm.dot(along)).normalize();
      }
      // Across the knuckles toward the index finger, square to the other two.
      let index = new THREE.Vector3(0, 0, 1);
      if (found[`index_01_${s}`] && found[`pinky_01_${s}`]) {
        index = found[`index_01_${s}`].position.clone().sub(found[`pinky_01_${s}`].position);
        index.addScaledVector(along, -index.dot(along)).addScaledVector(palm, -index.dot(palm)).normalize();
      }
      local[`hand_${s}`] = { along, palm, index, q0: found[`hand_${s}`].quaternion.clone() };
      // Where each finger's knuckle bone sits on the hand, to lift it from (shapeHand).
      for (const f of FINGERS) if (found[`${f}_01_${s}`]) local[`${f}_01_${s}`] = { rest: found[`${f}_01_${s}`].position.clone() };
      if (found[`thumb_01_${s}`]) local[`hand_${s}`].thumbRest = found[`thumb_01_${s}`].position.clone();
      // The thumb's bones, each along to its child; the last, which has none, along its own
      // offset from its parent (the line of the bone before it).
      for (const [n, c] of [[`thumb_01_${s}`, `thumb_02_${s}`], [`thumb_02_${s}`, `thumb_03_${s}`]]) {
        if (found[n] && found[c] && found[c].position.lengthSq() > 1e-12) local[n] = { along: found[c].position.clone().normalize() };
      }
      const t3 = found[`thumb_03_${s}`];
      if (t3 && t3.position.lengthSq() > 1e-12) local[`thumb_03_${s}`] = { along: t3.position.clone().normalize().applyQuaternion(t3.quaternion.clone().invert()) };
      // Which way about each finger's local X closes it toward the palm.
      const f2 = found[`index_02_${s}`], tip = found[`index_03_${s}`];
      if (f2 && tip) {
        const t0 = tip.position.clone().applyQuaternion(f2.quaternion);
        const t1 = tip.position.clone().applyQuaternion(f2.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.3)));
        // Both are in index_01's frame; carry the palm normal there through the chain.
        const toF1 = found[`index_01_${s}`].quaternion.clone().invert();
        local[`curl_${s}`] = t1.sub(t0).dot(palm.clone().applyQuaternion(toF1)) >= 0 ? 1 : -1;
      } else local[`curl_${s}`] = 1;
    }
    L.handLen = found.middle_03_r ? at('middle_03_r').distanceTo(at('hand_r')) + 0.025 : 0.17;
    // The simplified skin (~2,050 vertices versus 4,400+ at the nearer
    // levels) bridges the finger webs. Keep its wider clearance, as for
    // a child's thicker fingers. No vertex scan at bind or during motion.
    L.gather = skinVertices >= 3000 ? clamp((L.handLen - 0.145) / 0.03, 0, 1) : 0;
    // The shoulder joints, where a fight's hand targets are measured from (human-fight.js).
    L.shR = at('upperarm_r'); L.shL = at('upperarm_l');
    const hipL = at('thigh_l'), hipR = at('thigh_r');
    L.hipHalf = hipL.distanceTo(hipR) / 2;
    L.pelvisY = at('pelvis').y;
    const eyes = found.eye_l && found.eye_r ? at('eye_l').add(at('eye_r')).multiplyScalar(0.5) : at('head').add(new THREE.Vector3(0, 0.05, 0.09));
    L.brow = eyes.add(new THREE.Vector3(0, 0.055, 0.035));
    // T-4329 (H44): the fingers as last shown (slewQ, GRIP_SLEW) are kept through a new level's bind:
    // the same rig's bones, and the grip fitted to the new level's own skin (grips, reset here) is eased
    // to from them. Reset with the rest, the first frame of a level showed its fit at once: a maid's
    // little finger stepped 32.7 deg in one frame as her figure went from lod3 back to lod2 with the
    // brush in hand (lod3's simplified skin closes the pinky 8-23 deg less round the handle).
    brim = null; tip = null; pads = null; grips = {};
    L.backZ = Math.min(at('pelvis').z, at('spine_03').z) - 0.13; // the small of the back's surface, roughly
    // A smaller hand keeps the thumb further out. On a large hand the
    // root slides forward as it comes to rest along the index.
    L.longHand = clamp((L.handLen - 0.186) / 0.014, 0, 1);
    L.frontZ = Math.max(at('pelvis').z, at('spine_03').z) + 1.3 * L.handLen + 0.003; // clear the apron, within reach on a small body
    L.waistY = (at('pelvis').y + at('spine_03').y) / 2;
    // T-3553 (the owner, 2026-12-04, of a woman's hands clasped behind her: "this still seems like her
    // hand is slicing through"): the back of what she wears there, a jacket's skirts or a bodice's peplum
    // over the waist where the skirt's own surface (human-skirt.js depth) does not reach, read once a body
    // off what the waist carries (skirted wearers only); the clasp behind (poseTargets) lies on it.
    L.backCloth = Infinity;
    if (skirt) {
      const v = new THREE.Vector3(), M = new THREE.Matrix4(), cx = 0.14, y0 = L.waistY - 0.2, y1 = L.waistY + 0.04;
      const waist = new Set(['pelvis', 'spine_01', 'spine_02']);
      next.traverse((o) => {
        if (!o.isSkinnedMesh || !o.visible || /^(headwear|hair|eyes|footwear)_/.test(o.material?.name ?? '')) return;
        const g = o.geometry, pos = g?.attributes?.position, sw = g?.attributes?.skinWeight, si = g?.attributes?.skinIndex;
        if (!pos || !sw || !si) return;
        // Only what the waist itself carries is skinned here (once a body), as it is posed now.
        const mine = o.skeleton.bones.map((b) => waist.has(b.name));
        M.multiplyMatrices(inv, o.matrixWorld);
        for (let i = 0; i < pos.count; i++) {
          let best = 0, bi = -1;
          for (let c = 0; c < 4; c++) { const w = sw.getComponent(i, c); if (w > best) { best = w; bi = si.getComponent(i, c); } }
          if (!mine[bi]) continue;
          o.getVertexPosition(i, v).applyMatrix4(M);
          if (Math.abs(v.x) < cx && v.y > y0 && v.y < y1 && v.z < L.backCloth) L.backCloth = v.z;
        }
      });
    }
    // T-4718: in a skirt, how far each thigh's front stands off the line from the hip to the knee where
    // the hand rests seated (LAP_HANDS.along of the way down it), read once a body off the skin as it stands:
    // seated, that front is the top of the thigh the hand lies on (over the skirt's lap).
    L.thighTop = { l: 0, r: 0 };
    if (skirt) {
      const v = new THREE.Vector3();
      next.traverse((o) => {
        if (!o.isSkinnedMesh || o.userData?.chiTeeth === true || !/^skin($|__)/.test(o.material?.name ?? '')) return;
        const g = o.geometry, pos = g?.attributes?.position, sw = g?.attributes?.skinWeight, si = g?.attributes?.skinIndex;
        if (!pos || !sw || !si) return;
        // Each vertex through its thigh's bind (boneInverses, the bind matrix) to where that thigh is now.
        const bones = o.skeleton.bones, side = bones.map((b) => (b.name === 'thigh_l' ? 'l' : b.name === 'thigh_r' ? 'r' : null));
        const to = {};
        for (const [s, n] of [['l', 'thigh_l'], ['r', 'thigh_r']]) {
          const j = bones.findIndex((b) => b.name === n);
          if (j >= 0) to[s] = new THREE.Matrix4().multiplyMatrices(inv, bones[j].matrixWorld).multiply(o.skeleton.boneInverses[j]).multiply(o.bindMatrix);
        }
        const hip = { l: at('thigh_l'), r: at('thigh_r') }, knee = { l: at('calf_l'), r: at('calf_r') };
        for (let i = 0; i < pos.count; i++) {
          let best = 0, bi = -1;
          for (let c = 0; c < 4; c++) { const w = sw.getComponent(i, c); if (w > best) { best = w; bi = si.getComponent(i, c); } }
          const s = side[bi];
          if (!s || best < 0.5 || !to[s]) continue;
          v.fromBufferAttribute(pos, i).applyMatrix4(to[s]);
          const ab = knee[s].clone().sub(hip[s]), u = v.clone().sub(hip[s]).dot(ab) / ab.lengthSq();
          if (Math.abs(u - LAP_HANDS.along) > 0.12) continue;
          const off = v.clone().sub(hip[s]).addScaledVector(ab, -u);
          L.thighTop[s] = Math.max(L.thighTop[s], off.dot(fig.fwd));
        }
      });
    }
    // T-3814: the shoulders kept (figure frame), so a hold set later finds its wrist.
    for (const h of [ownHold, hold]) if (h) h.wrist = at(`upperarm_${h.side}`).add(h.offset);
    held = {};
    for (const s of SIDES) for (const n of ARM(s)) if (found[n]) held[n] = { base: found[n].quaternion.clone(), out: new THREE.Quaternion(NaN, NaN, NaN, NaN), rest: found[n].quaternion.clone() };
    bones = found;
    body = next;
    bound = true;
    return true;
  }

  // T-3553 (the owner, 2026-12-05: "this person lost their arm make sure that does not happen
  // anywhere"): a turn that is not a number (NaN, from a reach at a point that is not one) is never
  // taken for the clip's pose, and never left on a bone: the arm would be drawn nowhere, coat
  // sleeve, shoulder and hand with it, and, since NaN equals nothing, rebase would have kept it as
  // the clip's own pose for good. A bone left so is put back to this frame's clip pose (mend), or
  // its bind pose where the clip's was lost too; `mended` counts them.
  const finiteQ = (q) => Number.isFinite(q.x + q.y + q.z + q.w);
  // T-4325: `held`'s names and rows listed once per bind (bind makes a new `held`), not as
  // fresh entry arrays three times a frame for every posed figure. Same rows, same order.
  let heldNames = [], heldRows = [], heldOf = null;
  const heldList = () => {
    if (heldOf !== held) { heldNames = Object.keys(held); heldRows = heldNames.map((n) => held[n]); heldOf = held; }
    return heldRows;
  };
  const rebase = () => {
    const rows = heldList();
    for (let i = 0; i < rows.length; i++) {
      const h = rows[i], q = bones[heldNames[i]].quaternion;
      if (!finiteQ(q)) { q.copy(finiteQ(h.base) ? h.base : h.rest); mended++; }
      if (q.equals(h.out)) q.copy(h.base); else h.base.copy(q);
    }
  };
  let mended = 0;
  const mend = () => {
    const rows = heldList();
    for (let i = 0; i < rows.length; i++) {
      const h = rows[i], q = bones[heldNames[i]].quaternion;
      if (finiteQ(q)) continue;
      q.copy(finiteQ(h.base) ? h.base : h.rest);
      mended++;
    }
  };
  const settle = () => { mend(); const rows = heldList(); for (let i = 0; i < rows.length; i++) rows[i].out.copy(bones[heldNames[i]].quaternion); };

  // Figure-frame vector → world, and the scene's world frame.
  const sceneQ = new THREE.Quaternion(), sceneM = new THREE.Matrix4();
  const toWorldDir = (v) => v.clone().applyQuaternion(sceneQ);
  // T-3553: kneeling, crouched or seated (human-life.js POSTURES), the body is `sink` metres
  // lower than the landmarks the hands are placed from, so every reach is taken down with it.
  let sink = 0;
  const toWorldPos = (v) => v.clone().setY(v.y - sink).applyMatrix4(sceneM);
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), va = new THREE.Vector3(), vb = new THREE.Vector3();
  // T-4325: scratch kept for the per-frame hand work (aim, aimAlong, orientHand, layThumb, the
  // cloth probes), each used only inside its own function, so a posed hand allocates none.
  const aimQ = [new THREE.Quaternion(), new THREE.Quaternion()];
  const alongQ = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()], alongV = [new THREE.Vector3(), new THREE.Vector3()];
  const orientQ = [new THREE.Quaternion(), new THREE.Quaternion()], orientV = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], orientM = [new THREE.Matrix4(), new THREE.Matrix4()];
  const thumbQ = new THREE.Quaternion(), thumbV = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const probeV = Array.from({ length: 4 + 3 * (FINGERS.length + 1) }, () => new THREE.Vector3()), probePts = [];
  // T-4325 (H40): a bone's world rotation where the line before has just brought its world matrix up
  // to date (updateWorldMatrix(true, false)): Object3D.getWorldQuaternion would walk the same chain
  // again to the same matrices, then decompose; this decomposes. `wP`/`wS` take the unused parts.
  const wP = new THREE.Vector3(), wS = new THREE.Vector3(), reachV = Array.from({ length: 6 }, () => new THREE.Vector3());
  const worldQuat = (o, q) => { o.matrixWorld.decompose(wP, q, wS); return q; };
  // T-4325: over a run of reads in which no bone moves (the cloth probes), each object's world matrix
  // made once, its parent first (updateWorldMatrix(false, false) down the chain, as
  // updateWorldMatrix(true, false) does it), not once for every getWorldPosition that passes it.
  // The matrices made are the same a second walk would make; `freshN = 0` starts a run. (A kept
  // list, searched: a figure's chains are a few dozen objects, and a Set's clear() reallocates.
  // One not listed, past its length, is only walked again, to the same matrix.)
  const fresh = new Array(96).fill(null);
  let freshN = 0;
  const isFresh = (o) => { for (let i = 0; i < freshN; i++) if (fresh[i] === o) return true; return false; };
  const freshen = (o) => {
    if (!isFresh(o)) { if (o.parent) freshen(o.parent); o.updateWorldMatrix(false, false); if (freshN < fresh.length) fresh[freshN++] = o; }
    return o.matrixWorld;
  };
  const freshAt = (o, v) => v.setFromMatrixPosition(freshen(o));

  /**
   * T-3515 (owner, 2026-11-08: "when the coachman or glessner greet you their hand goes
   * through their hat"): where the greeting's fingertips meet the hat. Read off the worn
   * hat itself, every headwear piece on the body that shows (a livery hat put on later
   * counts, one left off does not): the edge of its lowest part (the brim, or a cap's
   * edge) ahead and to the right, BRIM.side of the way round, at its underside; and the
   * whole hat's triangles, which the hand keeps clear of (clear). Kept in the head bone's
   * frame, so it nods and turns with the head; measured once for each hat. Null bareheaded
   * (the old brow touch).
   */
  function hatBrim() {
    const hats = [];
    body.traverse((o) => { if (o.isSkinnedMesh && o.visible && /^headwear__/.test(o.material?.name ?? '') && o.geometry?.attributes?.position) hats.push(o); });
    if (brim && brim.hats.length === hats.length && brim.hats.every((h, i) => h === hats[i])) return brim.touch ? brim : null;
    brim = { hats, touch: null, out: null, up: null, tris: null, balls: null };
    if (!hats.length) return null;
    const head = bones.head;
    head.updateWorldMatrix(true, true);
    const toHead = head.matrixWorld.clone().invert(), headQ = head.getWorldQuaternion(new THREE.Quaternion()).invert();
    const pts = [], v = new THREE.Vector3(), tris = [];
    for (const m of hats) {
      m.updateWorldMatrix(true, false);
      const p = m.geometry.attributes.position, ix = m.geometry.index, at = [];
      for (let i = 0; i < p.count; i++) at.push(m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).applyMatrix4(toHead).clone());
      // Every piece is kept clear of the hand, a plume too ...
      // A triangle with no area (a cap's peak runs out to nothing round the back: its rows meet
      // in one point) is no surface to keep clear of, and closestPointToPoint on it is NaN, which
      // took the whole right arm off every man in a cap who greeted the visitor (T-3553).
      for (let t = 0, n = ix ? ix.count : p.count; t + 2 < n; t += 3) {
        const tri = new THREE.Triangle(at[ix ? ix.getX(t) : t], at[ix ? ix.getX(t + 1) : t + 1], at[ix ? ix.getX(t + 2) : t + 2]);
        if (tri.getArea() > 1e-10) tris.push(tri);
      }
      // ... but a plume stands up off the hat and is no part of its shape.
      if (!/plume|feather/.test(m.material.name)) pts.push(...at);
    }
    if (pts.length < 8) return null;
    // The hat's frame in the head bone's: up, left and ahead as the body was made (the asset
    // stands up +Y, faces +Z, its left +X), through the head's bind, so nothing here depends
    // on how the head is turned or pitched when the hat is measured.
    const span = (dir) => { let lo = Infinity, hi = -Infinity; for (const q of pts) { const d = q.dot(dir); lo = Math.min(lo, d); hi = Math.max(hi, d); } return [lo, hi]; };
    const mean = (list) => list.reduce((acc, q) => acc.add(q), new THREE.Vector3()).multiplyScalar(1 / list.length);
    const k = hats[0].skeleton?.bones.indexOf(head) ?? -1;
    const toBone = k >= 0 ? new THREE.Matrix4().multiplyMatrices(hats[0].skeleton.boneInverses[k], hats[0].bindMatrix) : null;
    const axis = (x, y, z, live) => (toBone ? new THREE.Vector3(x, y, z).transformDirection(toBone) : toWorldDir(live).applyQuaternion(headQ).normalize());
    const up = axis(0, 1, 0, fig.up), left = axis(1, 0, 0, fig.left);
    left.addScaledVector(up, -left.dot(up)).normalize();
    const ahead = left.clone().cross(up).normalize(); // left x up = ahead, as +X x +Y = +Z
    const out = ahead.multiplyScalar(Math.cos(BRIM.side)).addScaledVector(left, -Math.sin(BRIM.side));
    const [lo, hi] = span(up);
    const band = pts.filter((q) => q.dot(up) <= lo + BRIM.band * (hi - lo));
    // The edge is where the hat's lowest part ends along that bearing from its middle, not
    // whatever reaches furthest that way: a cocked hat worn fore and aft has its front point
    // far out ahead of the face, and the hand goes to its side, by the temple.
    const mid = mean(band), across = up.clone().cross(out);
    const flat = (q) => { const d = q.clone().sub(mid); return d.addScaledVector(up, -d.dot(up)); };
    let edge = null, reachOut = -Infinity;
    for (const q of band) {
      const d = flat(q), along = d.dot(out);
      if (along > 0 && Math.abs(d.dot(across)) < along * Math.tan(BRIM.cone) && along > reachOut) { reachOut = along; edge = q; }
    }
    if (!edge) { edge = band[0]; for (const q of band) if (q.dot(out) > edge.dot(out)) edge = q; }
    // The underside there: the lowest of the hat right at the edge.
    let under = edge.dot(up);
    for (const q of band) {
      const d = q.clone().sub(edge);
      if (d.addScaledVector(up, -d.dot(up)).length() < 0.01) under = Math.min(under, q.dot(up));
    }
    brim.touch = edge.clone().addScaledVector(up, under - edge.dot(up));
    brim.out = out;
    brim.up = up;
    brim.tris = tris;
    brim.balls = tris.map((t) => { const c = t.a.clone().add(t.b).add(t.c).multiplyScalar(1 / 3); return { c, r: Math.max(c.distanceTo(t.a), c.distanceTo(t.b), c.distanceTo(t.c)) }; });
    return brim;
  }

  /**
   * The right hand's fingers and thumb as balls along their skin (a glove's, where one is
   * worn), each kept in its own bone's frame: the last two bones of each, from where its skin
   * starts to where it ends, the ball at the end being the fingertip's pad; and how thick the
   * finger is there, so a thick glove stands off a brim as far as a bare finger. Read once,
   * off the skin as it is drawn (a varied body's fingers included).
   */
  function padOf() {
    pads = [];
    const meshes = [];
    // Not the hat, the hair, the eyes or the boots: nothing of those is on a hand.
    body.traverse((o) => { if (o.isSkinnedMesh && o.visible && !/^(headwear|hair|eyes|footwear)_/.test(o.material?.name ?? '') && o.geometry?.attributes?.skinWeight) meshes.push(o); });
    // Each vertex goes to the bone that moves it most; one pass over the body for all of them.
    const want = new Map();
    for (const g of [...FINGERS, 'thumb']) for (const k of ['02', '03']) if (bones[`${g}_${k}_r`]) want.set(bones[`${g}_${k}_r`], []);
    for (const m of meshes) {
      const g = m.geometry, sw = g.attributes.skinWeight, si = g.attributes.skinIndex;
      const mine = m.skeleton.bones.map((b) => want.get(b) ?? null);
      if (!mine.some(Boolean)) continue;
      // The packed arrays where they are plain (the weights' scale is the same within a vertex).
      const plain = !sw.isInterleavedBufferAttribute && !si.isInterleavedBufferAttribute && sw.itemSize === 4 && si.itemSize === 4;
      const W = sw.array, I = si.array;
      for (let i = 0, n = g.attributes.position.count; i < n; i++) {
        let best = 0, bi = -1;
        if (plain) { for (let k = 4 * i; k < 4 * i + 4; k++) if (W[k] > best) { best = W[k]; bi = I[k]; } }
        else for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > best) { best = w; bi = si.getComponent(i, k); } }
        if (bi >= 0 && mine[bi]) mine[bi].push(m.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(m.matrixWorld));
      }
    }
    const skinOf = (b) => want.get(b) ?? [];
    const mean = (list) => list.reduce((acc, q) => acc.add(q), new THREE.Vector3()).multiplyScalar(1 / list.length);
    for (const g of [...FINGERS, 'thumb']) {
      const b2 = bones[`${g}_02_r`], b3 = bones[`${g}_03_r`];
      if (!b2 || !b3) continue;
      const s2 = skinOf(b2), s3 = skinOf(b3);
      if (s2.length < 4 || s3.length < 4) continue;
      const along = mean(s3).sub(mean(s2)).normalize();
      for (const [b, skin, last] of [[b2, s2, false], [b3, s3, true]]) {
        const mid = mean(skin);
        let lo = 0, hi = 0;
        const round = skin.map((q) => { const d = q.clone().sub(mid), a = d.dot(along); lo = Math.min(lo, a); hi = Math.max(hi, a); return d.addScaledVector(along, -a).length(); }).sort((x, y) => x - y);
        const r = clamp(round[Math.floor(round.length * 0.8)], 0.004, 0.02);
        // Balls close enough together that no thin brim slips between two of them.
        const from = Math.min(lo + r, 0), to = Math.max(hi - r, 0);
        for (let i = 0; i <= 3; i++) {
          pads.push({ bone: b, at: b.worldToLocal(mid.clone().addScaledVector(along, from + (to - from) * i / 3)), r, tip: last && i === 3 && (g === 'index' || g === 'middle') });
        }
      }
    }
  }

  /**
   * Read where the right hand's balls are from its wrist, in its own axes (`tip.probes`),
   * and which fingertip pad, index or middle, is further up the fingers (`tip`): that one
   * meets the brim first.
   */
  function fingertip() {
    const h = bones.hand_r;
    h.updateMatrixWorld(true);
    if (!pads) padOf();
    const q = h.getWorldQuaternion(qa), ax = local.hand_r, wrist = h.getWorldPosition(new THREE.Vector3());
    const f = ax.along.clone().applyQuaternion(q), p = ax.palm.clone().applyQuaternion(q), c = f.clone().cross(p);
    const probes = pads.map(({ bone, at, r, tip: isTip }) => {
      const off = bone.localToWorld(at.clone()).sub(wrist);
      return { at: new THREE.Vector3(off.dot(f), off.dot(p), off.dot(c)), r, isTip };
    });
    tip = null;
    for (const b of probes) if (b.isTip && (!tip || b.at.x > tip.x)) tip = { x: b.at.x, y: b.at.y, z: b.at.z, r: b.r, probes };
  }

  /**
   * How far the hand must stand further out (metres, along the brim's own outward bearing)
   * so that none of its balls (`tip.probes`, placed for a wrist at world `wrist` with the
   * hand's axes `f`, `p`, `c`) comes within BRIM.gap of the hat: where a brim turns up or a
   * cocked hat's side flares out above its edge. Worked in the head bone's frame, against
   * only the hat's triangles near the hand.
   */
  function clear(wrist, f, p, c) {
    if (!tip?.probes?.length || !brim?.tris) return 0;
    const head = bones.head, k = va.setFromMatrixColumn(head.matrixWorld, 0).length();
    headInv.copy(head.matrixWorld).invert();
    const balls = tip.probes.map(({ at, r }) => ({ c: wrist.clone().addScaledVector(f, at.x).addScaledVector(p, at.y).addScaledVector(c, at.z).applyMatrix4(headInv), r: r / k }));
    const mid = balls.reduce((acc, b) => acc.add(b.c), new THREE.Vector3()).multiplyScalar(1 / balls.length);
    const room = Math.max(...balls.map((b) => b.c.distanceTo(mid) + b.r)) + 0.05 / k;
    const near = brim.tris.filter((t, i) => brim.balls[i].c.distanceTo(mid) < room + brim.balls[i].r);
    const at = new THREE.Vector3();
    let push = 0;
    for (let pass = 0; pass < 4 && near.length; pass++) {
      let need = 0;
      for (const b of balls) {
        let d = Infinity;
        for (const t of near) { const e = t.closestPointToPoint(b.c, at).distanceTo(b.c); if (e < d) d = e; }
        if (Number.isFinite(d)) need = Math.max(need, b.r + BRIM.gap / k - d);
      }
      if (need <= 1e-4 / k) break;
      push += need;
      for (const b of balls) b.c.addScaledVector(brim.out, need);
    }
    return Number.isFinite(push * k) ? push * k : 0;
  }

  /** Rotate bone `n` (blend `w`) so its `along` axis points along world `dir`. */
  function aim(n, dir, w) {
    const b = bones[n];
    b.parent.updateWorldMatrix(true, false);
    const parentQ = worldQuat(b.parent, qa);
    const worldQ = qb.copy(parentQ).multiply(b.quaternion);
    const cur = va.copy(local[n].along).applyQuaternion(worldQ);
    const delta = aimQ[0].setFromUnitVectors(cur.normalize(), vb.copy(dir).normalize());
    const target = delta.multiply(worldQ);
    const next = aimQ[1].copy(parentQ).invert().multiply(target);
    if (!finiteQ(next)) return;
    b.quaternion.slerp(next, w);
  }

  /** Two-bone IK: put side `s`'s wrist at world `T`, the elbow toward world `pole`. */
  function reach(s, T, pole, w, fromShoulder = false) {
    if (!(w > 1e-4)) return;
    if (!Number.isFinite(T.x + T.y + T.z) || !Number.isFinite(pole.x + pole.y + pole.z)) return;
    const up = bones[`upperarm_${s}`];
    up.updateWorldMatrix(true, false);
    // T-4325: the shoulder from the matrix just made, and the working vectors kept (reachV).
    const S = reachV[0].setFromMatrixPosition(up.matrixWorld);
    // The lengths are the figure's; a figure drawn larger or smaller than it was made (a
    // person's own height) reaches as far as its arm is drawn.
    const k = va.setFromMatrixColumn(sceneM, 0).length();
    const a = L[`upper_${s}`] * k, b = L[`lower_${s}`] * k;
    // A carried basket is free to follow a shift of the shoulder.
    // Its authored offset stays in the figure frame so the handle stays upright.
    const d = fromShoulder ? reachV[1].copy(T).applyQuaternion(sceneQ).multiplyScalar(k) : reachV[1].copy(T).sub(S);
    const dist = clamp(d.length(), Math.abs(a - b) + 1e-3, a + b - 1e-3);
    d.normalize();
    const cosA = clamp((a * a + dist * dist - b * b) / (2 * a * dist), -1, 1);
    const n = reachV[2].copy(pole).addScaledVector(d, -pole.dot(d));
    if (n.lengthSq() < 1e-8) n.copy(toWorldDir(fig.up)).addScaledVector(d, -d.y);
    n.normalize();
    const E = reachV[3].copy(S).addScaledVector(d, a * cosA).addScaledVector(n, a * Math.sqrt(1 - cosA * cosA));
    const W = reachV[4].copy(S).addScaledVector(d, dist);
    aim(`upperarm_${s}`, E.sub(S), w);
    up.updateMatrixWorld(true);
    const elbow = bones[`lowerarm_${s}`].getWorldPosition(reachV[5]);
    aim(`lowerarm_${s}`, W.sub(elbow), w);
  }

  /**
   * T-3553: hands on a work tool (human-tasks.js keys): each fist where the key puts it (`at` from
   * its shoulder, figure frame), the tool's axis out of the thumb side, the palm turned to the
   * handle, the elbow toward its pole; a left hand `fore` is on the handle that far from the right
   * fist. Blended in by `w`. `carry`: the keys are the hold a tool is carried in (`task.hold`), whose
   * hand keeps its own hold on the handle (fist's `carry`).
   */
  function gripKeys(task, w, carry = false) {
    const sh = { r: L.shR, l: L.shL };
    for (const s of ['r', 'l']) {
      let k = task[s];
      if (!k || s === hold?.side) continue;
      // T-3553: the second hand on a two-handed tool (`fore`) goes on its handle where the first hand
      // put it (gripFrame), not where the first hand was keyed to: a key the arm could not quite reach,
      // or a hold turned for an easier wrist, left it beside the pestle (3 to 5 cm off).
      if (k.fore !== undefined) {
        const r = task.r?.at && hold?.side !== 'r' ? gripNow('r') : null;
        if (!r) continue;
        const pole = toWorldDir(new THREE.Vector3(0.9, -0.4, -0.2)), girth = task.r.girth ?? task.girth?.r ?? null;
        // T-4307 (H21): where its arm does not reach that far along the handle (a long hearth ladle held
        // out over the kettle: the second hand 42 to 48 mm short of its handle), the hand takes it as far
        // along as it reaches, never nearer the first fist than a hand's breadth.
        let fore = k.fore;
        const G = gripShape(s, GRIP.slant, girth), { f, p } = gripFrameFor(s, r.a, r.p.clone().negate());
        const up = bones[`upperarm_${s}`].getWorldPosition(new THREE.Vector3()), arm = (L[`upper_${s}`] + L[`lower_${s}`]) * r.scale * 0.985;
        const wristAt = (x) => r.pos.clone().addScaledVector(r.a, x * r.scale).addScaledVector(f, -G.along * r.scale).addScaledVector(p, -G.palm * r.scale);
        const near = Math.sign(fore || 1) * HAND_APART;
        for (let i = 1; i <= 8 && wristAt(fore).distanceTo(up) > arm && Math.abs(fore) > Math.abs(near); i++) fore = k.fore + (near - k.fore) * i / 8;
        fist(s, r.pos.clone().addScaledVector(r.a, fore * r.scale), r.a.clone(), r.p.clone().negate(), pole, w, true,
          { girth, flip: false, turn: task.r.turn ?? KEY_TURN, carry });
        continue;
      }
      const axis = new THREE.Vector3(...k.axis).normalize();
      const palm = new THREE.Vector3(...k.palm).addScaledVector(axis, -new THREE.Vector3(...k.palm).dot(axis));
      if (palm.lengthSq() < 1e-6) continue;
      palm.normalize();
      const grip = toWorldPos(new THREE.Vector3(...k.at).add(sh[s]));
      // T-3553 ("we want these hands to work well here so we can use them all over the place", the
      // owner, 2026-12-04): a hand on a keyed tool looks for its easiest wrist as one on a broom does
      // (fist's hold), the tool laid as keyed and the hand turned round it: never thumb the other way
      // unless the key lets it (`flip`), and turned from the keyed palm only as far as it is worth
      // (`turn`, KEY_TURN); `girth` the handle's radius where it is not a tool's usual.
      if (!k.open) {
        fist(s, grip, toWorldDir(axis), toWorldDir(palm), toWorldDir(new THREE.Vector3(...k.pole)), w, true,
          { girth: k.girth ?? task.girth?.[s] ?? null, flip: !!k.flip, turn: k.turn ?? KEY_TURN, carry, pin: !!task.pin });
        continue;
      }
      // An open hand (a rag, a brush's back): flat on it, the fingers loosely out.
      const f = (s === 'r' ? palm.clone().cross(axis) : axis.clone().cross(palm)).normalize();
      const kk = va.setFromMatrixColumn(sceneM, 0).length() || 1;
      const wrist = grip.addScaledVector(toWorldDir(f), -L.handLen * 0.42 * kk).addScaledVector(toWorldDir(palm), -0.02 * kk);
      reach(s, wrist, toWorldDir(new THREE.Vector3(...k.pole)), w);
      bones[`lowerarm_${s}`].updateMatrixWorld(true);
      orientHand(s, toWorldDir(f), toWorldDir(palm), w);
      curl(s, 0.3, w); thumbIn(s, 0.6, w);
    }
  }

  /** Turn hand `s` (blend `w`) so its fingers point along `fingers` and its palm faces `palm` (world). */
  function orientHand(s, fingers, palm, w) {
    if (!(w > 1e-4)) return;
    const h = bones[HAND_BONE[s]], ax = local[HAND_BONE[s]];
    h.parent.updateWorldMatrix(true, false);
    const parentQ = worldQuat(h.parent, orientQ[0]);
    const f = orientV[0].copy(fingers).normalize(), p = orientV[1].copy(palm).addScaledVector(f, -palm.dot(f)).normalize();
    const basisTo = orientM[0].makeBasis(f, p, orientV[2].copy(f).cross(p));
    const lf = ax.along, lp = ax.palm;
    const basisFrom = orientM[1].makeBasis(lf, lp, orientV[3].copy(lf).cross(lp));
    const world = orientQ[1].setFromRotationMatrix(basisTo.multiply(basisFrom.transpose()));
    h.quaternion.slerp(parentQ.invert().multiply(world), w);
  }

  /**
   * Ask for side `s`'s fingers curled by `k` (0 open .. 1 a loose fist), blended in by `w`
   * over what was asked before in this frame: the hanging hand asks first, then the walk, a
   * pose, the talk, the greeting or a held thing each take over as far as their own weight.
   * The curl is laid on once, in shapeHand() at the end of the frame, so two askers never
   * add up (T-3496: the hanging hand's curl and the walk's together closed every walking
   * hand to 0.74, a claw).
   */
  function curl(s, k, w = 1, g = 0, pose = null, lead = 0) {
    if (!(w > 1e-4)) return;
    const a = handAsk[s], t = Math.min(1, w);
    a.curl += (k - a.curl) * t; a.grip += (g - a.grip) * t; a.clasp += ((pose === 'clasp' ? 1 : 0) - a.clasp) * t;
    a.loose += ((pose === 'loose' ? 1 : 0) - a.loose) * t;
    a.lead += (lead - a.lead) * t;
  }
  /** T-3553: ask for side `s`'s hand closed round a handle (gripShape), blended by `w`. */
  const fistAsk = (s, w = 1) => { curl(s, 0.86, w, 1); thumbIn(s, 0.95, w); };
  /** Ask for side `s`'s thumb laid in along the index (0 as the clip has it .. 1), blended by `w`. */
  function thumbIn(s, k, w = 1) { if (w > 1e-4) handAsk[s].thumb += (k - handAsk[s].thumb) * Math.min(1, w); }
  const handAsk = { l: { curl: 0, thumb: 0, grip: 0, clasp: 0, loose: 0, lead: 0 }, r: { curl: 0, thumb: 0, grip: 0, clasp: 0, loose: 0, lead: 0 } };

  /** Lay side `s`'s asked curl and thumb on its fingers, once, at the end of the frame. */
  function shapeHand(s) {
    const ask = handAsk[s], k = ask.curl, g = clamp(ask.grip, 0, 1), G = g > 1e-3 ? gripShape(s, handSlant[s], handHold[s].girth, handHold[s].wrap) : null;
    if (g > 1e-3 || s === hold?.side) slewUntil[s] = time + GRIP_SLEW.linger;
    // The outer fingers rise out of a thicker pad. Lifting them farther
    // back and starting most of the curl at the second joint hooks their
    // silhouette when the palm rolls past the hip. On a loose hand carry
    // that bend at the knuckle instead, keeping the tip's angle unchanged.
    // Short hands have less room across the opposite palm at a rear
    // clasp. Even the longest keep a quarter of the knuckle lift.
    const cup = 0.75 * L.longHand * L.gather * ask.loose;
    const atKnuckle = 0.4 * cup * k * 60;
    // First close each finger in its own plane. Only a free hand
    // gathers across the palm, after the curl is set.
    const names = FINGER_BONES[s], curlAxis = local[CURL_AXIS[s]];
    if (Math.abs(k) > 1e-4) for (let fi = 0; fi < FINGERS.length; fi++) for (let si = 0; si < FLEX.length; si++) {
      const f = FINGERS[fi], seg = FLEX[si][0], amt0 = FLEX[si][1];
      const b = bones[names[fi][si]];
      if (!b) continue;
      // A relaxed hand's cascade: each finger toward the little one a little more closed.
      const amt = amt0 * cascade(f, ask.lead);
      // Round a handle, each joint as far as it closes on it (gripShape).
      let deg = k * amt * 60;
      if (f === 'ring' || f === 'pinky') {
        if (seg === '01') deg += atKnuckle;
        if (seg === '02') deg -= atKnuckle;
      }
      // Each finger bends about its own local X, as the contract hand does (driver-life.js
      // bends them about the figure's right, which is the same axis in a hanging hand).
      b.quaternion.multiply(qa.setFromAxisAngle(X_AXIS, curlAxis * deg * DEG));
      // T-4307: round a handle, the finger as gripShape fitted it, from its own made pose (not over the
      // clip's curl, which closed a fitted finger on into the handle), as far as the grip's share.
      const hb = G?.fingers[f] && held[names[fi][si]];
      if (hb) b.quaternion.slerp(qb.copy(hb.base).multiply(qa.setFromAxisAngle(X_AXIS, curlAxis * G.fingers[f][seg] * DEG)), g);
    }
    // The thick fingers of a small hand and the crowded last two fingers
    // of a large one both need room, including while a clasp opens.
    const free = ask.clasp + ask.loose;
    const spread = free * 0.055 * Math.max(0, 0.17 - L.handLen);
    const broad = free * L.longHand;
    const gather = free * L.gather;
    const turn = (s === 'r' ? -1 : 1) * gather * clamp(0.65 + k, 0, 1) * DEG;
    // The knuckle. Skinned on a hinge, the back of the hand folds in where a finger bends
    // from it, and the knuckle is lost: a real one stands up as the finger bends (the head of
    // the hand bone comes out from under the skin). Lifting the finger's root toward the back
    // of the hand as it bends puts the knuckle back.
    // Let the first metacarpal slide forward as the thumb opens, about
    // two millimetres on an adult. The index moves with it across the hand.
    const ax = local[HAND_BONE[s]], space = ask.loose * 0.002 * L.longHand;
    if (ax.thumbRest) bones[THUMB_ROOT_BONE[s]].position.copy(ax.thumbRest).addScaledVector(ax.along, space).addScaledVector(ax.index, space);
    for (let fi = 0; fi < FINGERS.length; fi++) {
      const f = FINGERS[fi], b = bones[names[fi][0]], rest = local[names[fi][0]]?.rest;
      if (!b || !rest) continue;
      let bend = Math.max(0, k) * FLEX[0][1] * cascade(f, ask.lead) * 60;   // degrees at the knuckle
      if (G?.fingers[f]) bend += (G.fingers[f]['01'] - bend) * g;
      const lift = f === 'ring' || f === 'pinky' ? 1 - cup : 1;
      b.position.copy(rest).addScaledVector(ax.palm, -KNUCKLE * lift * bend / 30);
      // Preserve the basket's narrow gap and yield to a fitted grip.
      let offset = KNUCKLE_SPREAD[f] * spread;
      if (f === 'index') offset += space;
      if (f === 'ring') offset -= 0.00025 * broad;
      if (f === 'pinky') {
        const open = 0.005 + 0.019 * free * clamp((L.handLen - 0.17) / 0.03, 0, 1);
        offset -= open * L.handLen + 0.00135 * broad;
      }
      // Rotate about the palm normal as the fingers close. Taking up
      // the extra room between index and middle keeps the little finger
      // clear of the ring without pulling it off the edge of the palm.
      if (gather) {
        offset += (GATHER[f] - offset) * gather;
        if (ADDUCTION[f]) b.quaternion.premultiply(qa.setFromAxisAngle(ax.palm, ADDUCTION[f] * turn));
      }
      if (offset) b.position.addScaledVector(ax.index, offset * (1 - g));
    }
    layThumb(s, ask.thumb, G ? g : 0);
    ask.curl = ask.thumb = ask.grip = ask.clasp = ask.loose = ask.lead = 0;
  }

  // T-4307: each finger and thumb bone as shown last frame (GRIP_SLEW), and until when a hand is held to it.
  const SLEW_BONES = Object.freeze({ l: [...FINGER_BONES.l.flat(), ...THUMB_BONES.l], r: [...FINGER_BONES.r.flat(), ...THUMB_BONES.r] });
  let slewQ = { l: null, r: null };
  const slewUntil = { l: -Infinity, r: -Infinity };
  /** T-4307: side `s`'s fingers and thumb, on or just off a handle, no faster than GRIP_SLEW.rate. */
  function slewHand(s, dt) {
    const names = SLEW_BONES[s], on = slewQ[s] && time < slewUntil[s] && dt > 0 && dt < 0.25;
    slewQ[s] ??= names.map(() => new THREE.Quaternion());
    const most = GRIP_SLEW.rate * dt;
    for (let i = 0; i < names.length; i++) {
      const b = bones[names[i]];
      if (!b) continue;
      if (on) b.quaternion.copy(qb.copy(slewQ[s][i]).rotateTowards(b.quaternion, most));
      slewQ[s][i].copy(b.quaternion);
    }
  }

  /**
   * Lay side `s`'s thumb in along the side of the index finger, a little round toward the
   * palm, as a hand hanging loose holds it (blend `w`). The clip holds it straight out from
   * the hand, which from the side reads as a thumb stuck out like a hitchhiker's. Each bone
   * is aimed in the hand's own frame (along the hand, toward the palm, toward the index), so
   * the tip comes to lie beside the index's middle joint, not into the palm or the finger.
   */
  function layThumb(s, w, g = 0) {
    if (!(w > 1e-4) || !local[THUMB_ROOT_BONE[s]]) return;
    const h = bones[HAND_BONE[s]], ax = local[HAND_BONE[s]];
    h.updateWorldMatrix(true, false);
    const hq = worldQuat(h, thumbQ);
    const along = thumbV[0].copy(ax.along).applyQuaternion(hq), palm = thumbV[1].copy(ax.palm).applyQuaternion(hq), index = thumbV[2].copy(ax.index).applyQuaternion(hq);
    const ask = handAsk[s], loose = ask.loose * L.longHand;
    const folded = s === hold?.side ? 1 : ask.clasp + ask.loose * (1 - L.longHand);
    for (let j = 0; j < THUMB.length; j++) {
      const seg = THUMB[j][0], rest = THUMB[j][1], d1 = GRIP_THUMB[j][1];
      let d0 = rest;
      if (folded >= 1) d0 = CARRY_THUMB[j][1];
      else if (loose >= 1) d0 = LOOSE_THUMB[j];
      else if (loose || folded) d0 = rest.map((v, m) => v + (CARRY_THUMB[j][1][m] - v) * folded + (LOOSE_THUMB[j][m] - v) * loose);
      // Round a handle, the power grip's thumb (blended by the grip's share `g`).
      const a = g > 0 ? d0[0] + (d1[0] - d0[0]) * g : d0[0], p = g > 0 ? d0[1] + (d1[1] - d0[1]) * g : d0[1], i = g > 0 ? d0[2] + (d1[2] - d0[2]) * g : d0[2];
      const n = THUMB_BONES[s][j];
      if (!local[n]) continue;
      aimAlong(n, thumbV[3].copy(along).multiplyScalar(a).addScaledVector(palm, p).addScaledVector(index, i), w * (seg === '01' ? THUMB_ROOT : 1));
      bones[n].updateMatrixWorld(true);
    }
    if (g > 1e-3) wrapThumb(s, w * g);
  }
  /**
   * T-3553 (the owner, 2026-12-04: "you have fingers and a wrist but no hand"): round a handle the
   * thumb's last two bones turn about the handle's own line until each one's far end lies on it, a
   * thumb thick off its middle (GRIP.thumb), so the thumb closes over the fingers instead of standing
   * off the handle as GRIP_THUMB alone left it (2 to 4 cm off), nor into it. Blend `w`.
   */
  function wrapThumb(s, w) {
    const at = gripNow(s);
    if (!at) return;
    const girth = handHold[s].girth, o = at.pos, a = at.a, want = ((girth > 0 ? girth : GRIP.radius * L.handLen) + GRIP.thumb * L.handLen) * at.scale;
    const n2 = `thumb_02_${s}`, n3 = `thumb_03_${s}`;
    if (!bones[n2] || !bones[n3] || !held[n3]) return;
    const flat = (v) => { const d = v.clone().sub(o); return d.addScaledVector(a, -d.dot(a)); };
    for (const [n, far] of [[n2, () => bones[n3].getWorldPosition(new THREE.Vector3())],
      // The tip, past the last joint as far as that bone's own offset from the one before (gripShape).
      [n3, () => { const b = bones[n3]; return b.localToWorld(b.position.clone().applyQuaternion(held[n3].base.clone().invert()).multiplyScalar(0.85)); }]]) {
      const b = bones[n];
      b.updateWorldMatrix(true, false);
      const J = flat(b.getWorldPosition(new THREE.Vector3())), C = flat(far());
      const r = C.distanceTo(J), dJ = J.length();
      if (!(r > 1e-5) || !(dJ > 1e-5)) continue;
      // Where the far end may lie: the circle `want` round the handle met by the circle `r` round the
      // joint (both in the plane square to the handle); with no meeting, as near the handle as it comes.
      const x = (dJ * dJ + r * r - want * want) / (2 * dJ), h2 = r * r - x * x;
      const u = J.clone().multiplyScalar(-1 / dJ), v = a.clone().cross(u);
      const pick = (sgn) => u.clone().multiplyScalar(x).addScaledVector(v, sgn * Math.sqrt(Math.max(0, h2)));
      const cur = C.clone().sub(J);
      const p1 = pick(1), p2 = pick(-1), to = cur.angleTo(p1) <= cur.angleTo(p2) ? p1 : p2;
      const ang = Math.atan2(a.dot(cur.clone().cross(to)), cur.dot(to));
      const turn = new THREE.Quaternion().setFromAxisAngle(a, ang * w);
      const pq = b.parent.getWorldQuaternion(new THREE.Quaternion()), wq = pq.clone().multiply(b.quaternion);
      b.quaternion.copy(pq.invert().multiply(turn.multiply(wq)));
      b.updateMatrixWorld(true);
    }
  }
  /** Turn bone `n` so its own `local[n].along` points along world `dir` (blend `w`). */
  function aimAlong(n, dir, w) {
    const b = bones[n];
    if (!b || !local[n]) return;
    b.parent.updateWorldMatrix(true, false);
    const parentQ = worldQuat(b.parent, alongQ[0]);
    const worldQ = alongQ[1].copy(parentQ).multiply(b.quaternion);
    const cur = alongV[0].copy(local[n].along).applyQuaternion(worldQ).normalize();
    const target = alongQ[2].setFromUnitVectors(cur, alongV[1].copy(dir).normalize()).multiply(worldQ);
    b.quaternion.slerp(parentQ.invert().multiply(target), w);
  }

  /**
   * T-4307: side `s`'s hand skin for fitting a grip (gripShape), read once a body from every skinned piece
   * on the hand (a glove too; not a carried accessory): `palm`, the hand bone's own vertices in its frame
   * as made; `fingers[f]`, each of that finger's vertices as its skinning terms, [joint (0-2 of that
   * finger's bones; -1 the hand), weight, the vertex in that bone's frame] in turn, so it is posed as the
   * skin is (linear blend) for any bend of the finger. Thinned to a few hundred a part.
   */
  function handSkin(s) {
    const key = `${s}skin+`;
    if (grips[key]) return grips[key];
    const out = { palm: [], fingers: {} }, hand = bones[`hand_${s}`];
    const named = FINGERS.flatMap((f) => ['01', '02', '03'].map((k, j) => [bones[`${f}_${k}_${s}`], f, j]));
    const v = new THREE.Vector3(), vb = new THREE.Vector3();
    body.traverse((o) => {
      const mat = o.material?.name ?? '';
      if (!o.isSkinnedMesh || !o.visible || /^(headwear|hair|eyes|footwear|teeth)/.test(mat) || /^accessory__/.test(mat)) return;
      const sk = o.skeleton, g = o.geometry, pos = g?.attributes?.position, sw = g?.attributes?.skinWeight, si = g?.attributes?.skinIndex;
      const hk = sk?.bones.indexOf(hand) ?? -1;
      if (hk < 0 || !pos || !sw || !si) return;
      const of = new Map();
      for (const [b, f, j] of named) { const k = b ? sk.bones.indexOf(b) : -1; if (k >= 0) of.set(k, [f, j]); }
      for (let i = 0; i < pos.count; i++) {
        let best = 0, bi = -1;
        for (let c = 0; c < 4; c++) { const w = sw.getComponent(i, c); if (w > best) { best = w; bi = si.getComponent(i, c); } }
        if (bi !== hk && !of.has(bi)) continue;
        vb.fromBufferAttribute(pos, i).applyMatrix4(o.bindMatrix);
        if (bi === hk) { out.palm.push(vb.clone().applyMatrix4(sk.boneInverses[hk])); continue; }
        const fj = of.get(bi);
        if (!fj) continue;
        const terms = [];
        for (let c = 0; c < 4; c++) {
          const w = sw.getComponent(i, c);
          if (!(w > 1e-4)) continue;
          const k = si.getComponent(i, c), mine = of.get(k), j = mine && mine[0] === fj[0] ? mine[1] : -1;
          terms.push(j, w, v.copy(vb).applyMatrix4(sk.boneInverses[j < 0 ? hk : k]).clone());
        }
        (out.fingers[fj[0]] ??= []).push(terms);
      }
    });
    const thin = (a, n) => (a.length <= n ? a : a.filter((_, i) => i % Math.ceil(a.length / n) === 0));
    out.palm = thin(out.palm, 900);
    for (const f of Object.keys(out.fingers)) out.fingers[f] = thin(out.fingers[f], 240);
    grips[key] = out;
    return out;
  }

  /**
   * T-3553: side `s`'s power grip, measured once a body (and kept until the next bind): the handle's
   * place in the hand bone's own frame (`at` its middle, `axis`, `palm` its middle's offset off the
   * bone toward the palm), and how far each finger joint bends to close on it (`fingers`, degrees).
   * The palm's skin is read from the body as it was made (every piece on the hand, a glove too), and
   * the fingers by their own bones: each joint bent from straight until its segment, a finger thick,
   * meets the handle, so a long hand and a short one each close round it.
   */
  // T-4307: between two of ROLL.slants (a hand going over from one to the other, regrip), the shape
  // between theirs, so the slant eases as the roll and the swing do.
  function gripShape(s, slant = GRIP.slant, girth = null, wrap = true) {
    const S = ROLL.slants;
    if (!(slant > S[0] + 1e-6 && slant < S[S.length - 1] - 1e-6) || S.some((x) => Math.abs(x - slant) < 1e-6)) return gripShapeAt(s, slant, girth, wrap);
    const key = `${s}~${Math.round(slant / DEG * 10)}${girth > 0 ? `g${Math.round(girth * 1000)}` : ''}${wrap ? '' : 'c'}`;
    if (grips[key]) return grips[key];
    let i = 0;
    while (S[i + 1] < slant) i++;
    const t = (slant - S[i]) / (S[i + 1] - S[i]), a = gripShapeAt(s, S[i], girth, wrap), b = gripShapeAt(s, S[i + 1], girth, wrap);
    const mix = (x, y) => x + (y - x) * t, fingers = {};
    for (const f of Object.keys(a.fingers)) {
      const fa = a.fingers[f], fb = b.fingers[f] ?? fa;
      fingers[f] = { '01': mix(fa['01'], fb['01']), '02': mix(fa['02'], fb['02']), '03': mix(fa['03'], fb['03']) };
    }
    grips[key] = { at: a.at.clone().lerp(b.at, t), axis: a.axis.clone().lerp(b.axis, t).normalize(), palm: mix(a.palm, b.palm), along: mix(a.along, b.along), fingers, miss: mix(a.miss, b.miss) };
    return grips[key];
  }
  function gripShapeAt(s, slant = GRIP.slant, girth = null, wrap = true) {
    const key = `${s}${Math.round(slant / DEG)}${girth > 0 ? `g${Math.round(girth * 1000)}` : ''}${wrap ? '' : 'c'}`;
    if (grips[key]) return grips[key];
    const ax = local[`hand_${s}`], H = L.handLen;
    const along = ax.along.clone(), palm = ax.palm.clone(), across = (s === 'r' ? along.clone().cross(palm) : palm.clone().cross(along)).normalize();
    // Where the handle lies along the hand: under the middle finger's knuckle (from its bone); laid more
    // slantwise, it turns about where it crosses the index finger's line, so it never runs out under
    // that finger and leaves it nothing to close round.
    const knuckle = local[`middle_01_${s}`]?.rest?.dot(ax.along) ?? 0.5 * H;
    const idx = local[`index_01_${s}`]?.rest?.dot(across) ?? 0;
    const A = (wrap ? GRIP.along : GRIP_CARRY.along) * knuckle - idx * (Math.tan(slant) - Math.tan(GRIP.slant));
    const press = wrap ? GRIP_FIT.press : GRIP_CARRY.press;
    // T-4307 (People H21): the hand's own skin, posed as it is skinned (handSkin), not its bones' lines.
    // The handle lies on the palm's skin, pressed into it no more than GRIP_FIT.press; each finger closes
    // until its skin meets the handle, then its middle and last joints on round it as far as they go
    // without the skin passing into it. Read off bones a guessed finger's thickness from the handle, the
    // fingers sank 10 to 16 mm into it and the palm 11 mm (tools/test_tool_grip.mjs).
    const HS = handSkin(s), R0 = GRIP.radius * H, R = girth > 0 ? girth : R0;
    const axis = across.clone().multiplyScalar(Math.cos(slant)).addScaledVector(along, Math.sin(slant)).normalize();
    const base = along.clone().multiplyScalar(A), u = new THREE.Vector3();
    // How far off the hand bone toward the palm the handle's middle lies: past every palm vertex by R.
    let off = -Infinity;
    const Rin = R - (wrap ? GRIP_FIT.pad : GRIP_CARRY.press);
    for (const p of HS.palm) {
      u.copy(p).sub(base);
      u.addScaledVector(axis, -u.dot(axis));
      const b = u.dot(palm), c = u.lengthSq() - Rin * Rin;
      if (b * b >= c) off = Math.max(off, b + Math.sqrt(b * b - c));
    }
    if (!Number.isFinite(off) || off <= 0 || off > 0.4 * H) off = 0.06 * H + Math.min(R, R0) * (1 - GRIP.squeeze);
    const at = base.clone().addScaledVector(palm, off);
    const fingers = {};
    let miss = 0;
    const sgn = local[`curl_${s}`];
    const M = new THREE.Matrix4(), Mi = new THREE.Matrix4(), q = new THREE.Quaternion(), qx = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
    const C = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()], K = new THREE.Vector3();
    // T-4329: the way round the handle, square to it: from its middle toward the palm, and toward the fingers.
    const palmWay = palm.clone().negate(), sideWay = along.clone();
    palmWay.addScaledVector(axis, -palmWay.dot(axis)).normalize();
    sideWay.addScaledVector(axis, -sideWay.dot(axis)).addScaledVector(palmWay, -sideWay.dot(palmWay)).normalize();
    const bones3 = [Infinity, Infinity, Infinity], tipAt = new THREE.Vector3();
    let wrapNow = 0;
    for (const f of FINGERS) {
      const names = ['01', '02', '03'].map((k) => `${f}_${k}_${s}`);
      if (!names.every((n) => bones[n] && held[n])) continue;
      const pos = names.map((n, j) => (j === 0 ? local[n]?.rest ?? bones[n].position : bones[n].position).clone());
      const verts = HS.fingers[f] ?? [];
      const deg = [0, 0, 0];
      // The finger's skin as posed by `deg` (the knuckle stood up as shapeHand stands it), nearest the
      // handle's surface: below zero, into it.
      // T-4325. A new grip tries hundreds of bends, many changing just
      // the last joint. A vertex only depends on the chain as far as its
      // last influencing bone. Keep each part's nearest squared distances
      // until one of those angles changes. Every fingertip belongs to the
      // final part, in original order, so its mean uses the same sums.
      const parts = [[], [], []], previous = [NaN, NaN], saved = [Infinity, Infinity];
      for (const v of verts) {
        let last = 0, jd = -1, wd = -1;
        for (let t = 0; t < v.length; t += 3) {
          last = Math.max(last, v[t]);
          if (v[t + 1] > wd) { wd = v[t + 1]; jd = v[t]; }
        }
        const terms = parts[last];
        terms.push(jd, v.length / 3);
        for (let t = 0; t < v.length; t += 3) {
          const p = v[t + 2];
          terms.push(v[t], v[t + 1], p.x, p.y, p.z);
        }
      }
      let middle = Infinity;
      const gap = () => {
        const start = previous[0] !== deg[0] ? 0 : previous[1] !== deg[1] ? 1 : 2;
        previous[0] = deg[0]; previous[1] = deg[1];
        if (start) M.copy(C[start - 1]); else M.identity();
        let m = start ? saved[start - 1] : Infinity;
        let mid = start === 2 ? middle : Infinity, tip = Infinity;
        tipAt.set(0, 0, 0);
        let nTip = 0;
        for (let j = start; j < 3; j++) {
          q.copy(held[names[j]].base).multiply(qx.setFromAxisAngle(X_AXIS, sgn * deg[j] * DEG));
          const at0 = j === 0 ? K.copy(pos[0]).addScaledVector(palm, -KNUCKLE * deg[0] / 30) : pos[j];
          M.multiply(Mi.compose(at0, q, one));
          C[j].copy(M);
          // Three's applyMatrix4 and addScaledVector, same order. The
          // finger matrices are affine (the homogeneous divisor is 1).
          const terms = parts[j];
          for (let t = 0; t < terms.length;) {
            const jd = terms[t++], n = terms[t++];
            let x = 0, y = 0, z = 0;
            for (let k = 0; k < n; k++) {
              const b = terms[t++], w = terms[t++], a0 = terms[t++], a1 = terms[t++], a2 = terms[t++];
              if (b < 0) { x += w * a0; y += w * a1; z += w * a2; }
              else {
                const e = C[b].elements;
                x += (e[0] * a0 + e[4] * a1 + e[8] * a2 + e[12]) * w;
                y += (e[1] * a0 + e[5] * a1 + e[9] * a2 + e[13]) * w;
                z += (e[2] * a0 + e[6] * a1 + e[10] * a2 + e[14]) * w;
              }
            }
            if (jd === 2) { tipAt.x += x; tipAt.y += y; tipAt.z += z; nTip++; }
            x -= at.x; y -= at.y; z -= at.z;
            const projection = -(x * axis.x + y * axis.y + z * axis.z);
            x += axis.x * projection; y += axis.y * projection; z += axis.z * projection;
            const d = x * x + y * y + z * z;
            m = Math.min(m, d);
            if (jd === 1) mid = Math.min(mid, d);
            if (jd === 2) tip = Math.min(tip, d);
          }
          if (j < 2) saved[j] = m;
          if (j === 1) middle = mid;
        }
        bones3[1] = Math.sqrt(mid) - R;
        bones3[2] = Math.sqrt(tip) - R;
        // T-4329 (H44): how far round the handle the last bone has come, degrees from the palm's side of
        // it toward the fingers' (90: beside it, 180: over its far side, more: back toward the palm).
        if (nTip) {
          tipAt.multiplyScalar(1 / nTip).sub(at);
          let th = Math.atan2(tipAt.dot(sideWay), tipAt.dot(palmWay)) / DEG;
          if (th < -60) th += 360;
          wrapNow = th;
        } else wrapNow = 0;
        return Math.sqrt(m) - R;
      };
      const into = () => gap() < -press;
      // Close joints `js` together from where they are (`set(t)` lays them), a step at a time and then
      // halving, to the last bend before the skin goes into the handle, within `top`.
      const close = (set, top) => {
        let ok = 0, bad = null;
        for (let t = GRIP_FIT.step; t <= top + 1e-6; t += GRIP_FIT.step) { set(t); if (into()) { bad = t; break; } ok = t; }
        if (bad !== null) for (let i = 0; i < 5; i++) { const mid = 0.5 * (ok + bad); set(mid); if (into()) bad = mid; else ok = mid; }
        set(ok);
      };
      if (!verts.length) {
        for (let j = 0; j < 3; j++) deg[j] = Math.min(GRIP.limits[j], GRIP.share[j] * 70);
      } else if (!wrap) {
        // A carried hold (GRIP_CARRY): all three joints together until the finger meets the handle, the
        // middle and last on, then the last to its tip.
        close((t) => { for (let j = 0; j < 3; j++) deg[j] = Math.min(GRIP.limits[j], GRIP.share[j] * t); }, 105);
        const d1 = deg[1], d2 = deg[2];
        close((t) => { deg[1] = Math.min(GRIP.limits[1], d1 + t); deg[2] = Math.min(GRIP.limits[2], d2 + 0.5 * t); }, Math.max(0, GRIP.limits[1] - d1));
        const e2 = deg[2];
        close((t) => { deg[2] = e2 + t; }, Math.max(0, Math.min(GRIP.limits[2], GRIP.tip * deg[1]) - e2));
      } else {
        // T-4329 (H44): the finger wrapped round the handle as far as it goes. Closed all three joints
        // together until it first met the handle (and the last two on), the finger's last bone met the
        // handle's side at about 160 deg round it and the root stood 13 mm off: from the palm side the
        // handle lay across an open hand (Mary sweeping, review run 51998593361, finger/mary-sweep-hand).
        // Now each bend of the three joints (WRAP: a coarse grid, then finer about the best) is tried and
        // the one taken whose last bone comes furthest round the handle, up to `wrap` (past that the tip
        // goes into the palm), with no skin more than `press` into the handle and the last two bones on it.
        const cost = () => {
          if (gap() < -GRIP_FIT.press || wrapNow > GRIP_FIT.wrap) return Infinity;
          return -wrapNow + WRAP.touch * (Math.max(0, bones3[2] - WRAP.near) + Math.max(0, bones3[1] - WRAP.near));
        };
        const lay = (a0, a1, k2) => { deg[0] = clamp(a0, 0, GRIP.limits[0]); deg[1] = clamp(a1, 0, GRIP.limits[1]); deg[2] = Math.min(GRIP.limits[2], GRIP.tip * deg[1], k2 * deg[1]); };
        let best = null, bc = Infinity;
        for (let a0 = 0; a0 <= GRIP.limits[0] + 1e-6; a0 += WRAP.coarse) for (let a1 = 0; a1 <= GRIP.limits[1] + 1e-6; a1 += WRAP.coarse) for (const k2 of WRAP.last) {
          lay(a0, a1, k2);
          const c = cost();
          if (c < bc) { bc = c; best = [deg[0], deg[1], k2]; }
        }
        if (best) {
          for (const d of WRAP.fine) {
            for (let moved = true, n = 0; moved && n < 20; n++) {
              moved = false;
              for (const [i0, i1] of [[d, 0], [-d, 0], [0, d], [0, -d], [d, d], [-d, -d], [d, -d], [-d, d]]) {
                lay(best[0] + i0, best[1] + i1, best[2]);
                const c = cost();
                if (c < bc - 1e-9) { bc = c; best = [deg[0], deg[1], best[2]]; moved = true; }
              }
            }
          }
          lay(best[0], best[1], best[2]);
        } else {
          // Nothing fits (the handle through the finger as it lies): as before, all three together
          // until it meets the handle.
          close((t) => { for (let j = 0; j < 3; j++) deg[j] = Math.min(GRIP.limits[j], GRIP.share[j] * t); }, 105);
        }
      }
      fingers[f] = { '01': deg[0], '02': deg[1], '03': deg[2] };
      // How far the finger, closed as far as it goes, still stands off the handle.
      if (verts.length) miss = Math.max(miss, gap());
    }
    grips[key] = { at, axis, palm: off, along: A, fingers, miss };
    return grips[key];
  }

  /**
   * Where hand `s` grips now, in the world: the point the fist closes on and its axes (`a`
   * out of the thumb side, `f` along the hand from wrist to knuckles, `p` the palm's facing),
   * read off the posed hand bone, so a weapon laid on it goes where the hand went. A hand that took
   * its thing another way round than it was asked (fist's hold: thumb the other way, turned about
   * the handle) gives the frame it was asked for, so the thing lies as asked and the hand round it.
   */
  function gripNow(s) {
    if (!bound || !bones[`hand_${s}`]) return null;
    const h = bones[`hand_${s}`], ax = local[`hand_${s}`];
    h.updateWorldMatrix(true, false);
    const q = h.getWorldQuaternion(new THREE.Quaternion());
    let f = ax.along.clone().applyQuaternion(q).normalize(), p = ax.palm.clone().applyQuaternion(q).normalize();
    const across = s === 'r' ? f.clone().cross(p).normalize() : p.clone().cross(f).normalize();
    // T-3553: the handle's line through the closed hand (gripShape): slanted across the palm.
    const sl = handSlant[s], hh = handHold[s];
    let a = across.multiplyScalar(Math.cos(sl)).addScaledVector(f, Math.sin(sl)).normalize();
    const k = new THREE.Vector3().setFromMatrixColumn(sceneM, 0).length() || 1, G = gripShape(s, sl, hh.girth, hh.wrap);
    const pos = h.getWorldPosition(new THREE.Vector3()).addScaledVector(f, G.along * k).addScaledVector(p, G.palm * k);
    if (hh.flip || hh.roll) {
      if (hh.roll) p.applyAxisAngle(a, -hh.roll);
      if (hh.flip) a.negate();
      f = gripFrameFor(s, a, p, sl).f;
    }
    return { pos, a, f, p, scale: k };
  }
  /**
   * T-3553: the hand's own frame for a grip on a handle running along world `axis` (out of the thumb
   * side) with the palm toward world `palm` (square to it): the fingers' line `f`, slanted so the handle
   * crosses the palm from the heel to the index, and the palm `p`. A unit `f` and `p`.
   */
  function gripFrameFor(s, axis, palm, slant = GRIP.slant) {
    const a = axis.clone().normalize(), p = palm.clone().addScaledVector(a, -palm.dot(a)).normalize();
    const f0 = (s === 'r' ? p.clone().cross(a) : a.clone().cross(p)).normalize();
    // Along the hand, turned toward the handle's thumb end by the slant: then the handle, `a`, lies at
    // the slant from square across the hand.
    const f = f0.multiplyScalar(Math.cos(slant)).addScaledVector(a, Math.sin(slant)).normalize();
    return { f, p };
  }
  /**
   * T-3553: close side `s`'s hand round a handle through world `grip` along world `axis`, the palm toward
   * world `palm`, the elbow toward world `pole`; blended by `w`. The wrist goes where the hand puts the
   * handle's middle there (gripShape). `carry`: the hold a tool is carried in, its own hold on the handle
   * (`grasp.carry`) apart from the work's.
   */
  function fist(s, grip, axis, palm, pole, w, free = false, { girth = null, flip = true, turn = 0, carry = false, pin = false } = {}) {
    if (!(w > 1e-4)) return;
    const k = va.setFromMatrixColumn(sceneM, 0).length() || 1;
    const sh = bones[`upperarm_${s}`].getWorldPosition(new THREE.Vector3());
    const reachAx = grip.clone().sub(sh).normalize();
    const place = (c) => {
      const G = gripShape(s, c.slant, girth, !carry);
      const ax = c.flip ? axis.clone().negate().normalize() : axis.clone().normalize();
      const pr = c.roll ? palm.clone().applyAxisAngle(ax, c.roll) : palm;
      const { f, p } = gripFrameFor(s, ax, pr, c.slant);
      const wrist = grip.clone().addScaledVector(f, -G.along * k).addScaledVector(p, -G.palm * k);
      reach(s, wrist, c.swivel ? pole.clone().applyAxisAngle(reachAx, c.swivel) : pole, w);
      bones[`lowerarm_${s}`].updateMatrixWorld(true);
      orientHand(s, f, p, w);
    };
    // T-3553 (the owner, 2026-12-04, of the maid's hand on the broom: "look at her wrist, its completely
    // twisted", "you have fingers and a wrist but no hand"): a hand round a round handle may turn about
    // it, take it thumb up or thumb down, take it more or less slantwise across the palm (ROLL.slants,
    // Napier's oblique power grip), and the elbow may swing round the reach, so the hand takes the
    // handle where the wrist is least bent and twisted (wristStrain): looked for all round now and
    // then, and a step either way of where it was each frame.
    let c = { flip: false, roll: 0, swivel: 0, slant: GRIP.slant };
    // Further off than the hands are worth it (apply's `grasp`), the hold the hand last had, unsought
    // (as shown: T-4316, a hand part way over to a new hold stays where it is).
    // T-4316: the carried hold and the work's are two holds on two handles, blended as the work eases
    // in and out (gripKeys, `task.hold` then the work), each kept and eased on its own: one shared, the
    // carry's hold (never thumb the other way) threw out the work's each frame of the blend, and the
    // work's hand, its hold sought anew and taken at once, turned 43 deg round the pestle in the frame
    // the work was let go (a wrist 79 mm, tools/test_tool_grip.mjs).
    const Rs = (carry ? grasp.carry : grasp)[s];
    // T-4317 (H32): `pin`: the hold it has is kept, not looked for (a long tool on its way between
    // the carry and the work, the work's hands only part way on it: looked for there, a hold found
    // anew was taken at once and changed from frame to frame, the hand 10 to 17 cm round the
    // handle each time). It is looked for again from this hold once the work has the hands.
    if (free && pin) {
      const h = Rs.show ?? Rs.c ?? c;
      c = { flip: flip && !!h.flip, roll: h.roll ?? 0, slant: h.slant ?? GRIP.slant, swivel: h.swivel ?? 0 };
      Rs.c = Rs.was = c; Rs.t = time; Rs.at = time; Rs.settled = true;
      Rs.show = { ...c, v: Rs.show?.v ?? {} }; Rs.showAt = time;
    }
    else if (free && !looking) {
      c = Rs.show ?? Rs.c ?? c;
      // T-4307: kept as the hold shown, so the hand eases from it once it is looked for again (regrip),
      // not snapped: a man walking up with an axe on his shoulder swung his arm 8 deg in one 120 Hz frame
      // as he came near enough for his hands to be looked at (tools/qa_people_motion_cpu.mjs).
      Rs.show = { flip: c.flip, roll: c.roll, slant: c.slant, swivel: c.swivel, v: Rs.show?.v ?? {} };
      Rs.showAt = time;
    }
    else if (free) {
      const R = Rs, arm = [`upperarm_${s}`, `lowerarm_${s}`, `hand_${s}`].map((n) => bones[n]);
      // The hold the hand ended the last frame in (a long tool's hands are placed more than once a frame,
      // the first time on a rough line: only the frame's last hold is the one shown).
      const first = R.at !== time;
      if (first) { R.at = time; R.was = R.c; }
      if (R.c && !(time - R.t < 0.5)) R.c = R.was = null;
      const keep = arm.map((b) => b.quaternion.clone());
      const cost = (t, was) => {
        place(t);
        // A change from the last hold is paid for as far as the hand turns for it, so the hand changes
        // its hold on the handle only for a clearly easier wrist, never back and forth frame to frame.
        const moved = was ? ((t.flip !== was.flip ? ROLL.flip : 0) + (0.2 * Math.abs(t.roll - was.roll) + 0.25 * Math.abs(t.slant - was.slant) + 0.1 * Math.abs(t.swivel - was.swivel)) / DEG) : 0;
        // `turn`: what a degree of the hand turned about the handle from the palm it was asked for costs
        // (a tool with a face, a blade or a bowl is best held the way it was keyed).
        const v = wristStrain(s) + elbowStrain(s) + (carry ? GRIP_FIT.carry : GRIP_FIT.miss) * gripShape(s, t.slant, girth, !carry).miss / 0.001 + 0.25 * Math.abs(t.swivel) / DEG + 0.3 * (t.slant - GRIP.slant) / DEG + turn * Math.abs(Math.atan2(Math.sin(t.roll), Math.cos(t.roll))) / DEG + moved;
        arm.forEach((b, i) => b.quaternion.copy(keep[i]));
        return v;
      };
      // A thing that may not be taken thumb the other way (`flip` false: a knife, a spoon, a pipe).
      if (!flip && R.c?.flip) R.c = R.was = null;
      const tries = [];
      if (!R.c) { tries.push(...(flip ? GRASPS : GRASPS_ON)); R.found = time; R.settled = false; }
      else {
        tries.push({ ...R.c });
        if (flip) tries.push({ ...R.c, flip: !R.c.flip });
        if (R.was && R.was !== R.c) tries.push({ ...R.was });
        for (const d of [-1, 1]) {
          tries.push({ ...R.c, roll: R.c.roll + d * ROLL.step });
          tries.push({ ...R.c, swivel: clamp(R.c.swivel + d * ROLL.step, -ROLL.swivel, ROLL.swivel) });
          const si = ROLL.slants.indexOf(R.c.slant) + d;
          if (si >= 0 && si < ROLL.slants.length) tries.push({ ...R.c, slant: ROLL.slants[si] });
        }
      }
      let best = Infinity;
      for (const t of tries) { const v = cost(t, R.c ? R.was : null); if (v < best) { best = v; c = t; } }
      // And a share of every hold there is, looked at a few each frame round them all (`per`), taken
      // over the one the hand has for a clearly easier wrist: a poor hold taken once is let go, and
      // the look costs a weak computer no more in one frame than in the next.
      if (R.c && first) {
        let bar = cost(c, null) - ROLL.better;
        for (let i = 0; i < ROLL.per; i++) {
          const t = GRASPS[R.next = (R.next + 1) % GRASPS.length];
          if (t.flip && !flip) continue;
          // T-4329 (H44): a hold the other way round pays for its thumb's turn here too (ROLL.flip): it is
          // taken at once (regrip eases a turn, not a flip), and found by this look at less than that price
          // the maid's upper hand went over on her broom mid-stroke, the wrist 73 mm in a frame.
          const v = cost(t, null) + (t.flip !== c.flip ? ROLL.flip : 0);
          if (v < bar) { bar = v; c = t; R.was = t; }
        }
      }
      if (R.was && c.flip === R.was.flip && c.roll === R.was.roll && c.slant === R.was.slant && c.swivel === R.was.swivel) R.settled = true;
      R.c = c; R.t = time;
      // T-4316: the hand shown part way over to the hold chosen (REGRIP): a change of hold of 10 deg in
      // one 120 Hz frame snapped the maid's hand round her pail's bail (hand_r) every few strides.
      c = regrip(R, c);
    }
    place(c);
    handSlant[s] = c.slant;
    Object.assign(handHold[s], { flip: c.flip, roll: c.roll, girth, wrap: !carry });
    unTwist(s, w);
    fistAsk(s, w);
  }
  /**
   * T-4316: the hold side `R`'s hand is shown in this frame, on its way to the hold `c` chosen (REGRIP):
   * its turn about the handle and the elbow's swing each eased, critically damped, from where the frame
   * began (a tool held by both hands is placed more than once a frame: each placing eases from the same
   * start, so the last is one frame's step); the thumb's way and the slant as chosen.
   */
  function regrip(R, c) {
    if (R.showAt !== time) {
      R.showDt = R.show ? time - R.showAt : NaN;
      R.showAt = time;
      R.base = R.show ? { ...R.show } : null;
    }
    const b = R.base, dt = R.showDt;
    const settling = !R.settled && time - R.found < REGRIP.settle_s && !(b && dt <= REGRIP.gap_s);
    if (!b || settling || b.flip !== c.flip || !(dt >= 0) || dt > REGRIP.gap_s) {
      R.show = { flip: c.flip, roll: c.roll, slant: c.slant, swivel: c.swivel, v: { roll: 0, swivel: 0, slant: 0 } };
      return R.show;
    }
    const w = REGRIP.omega, e = Math.exp(-w * dt), show = { flip: c.flip, roll: 0, slant: c.slant, swivel: 0, v: {} };
    for (const key of ['roll', 'swivel', 'slant']) {
      // The roll the short way round to the hold chosen.
      const d = key === 'roll' ? Math.atan2(Math.sin(c.roll - b.roll), Math.cos(c.roll - b.roll)) : c[key] - b[key];
      const x0 = -d, v0 = b.v[key] ?? 0, k = v0 + w * x0;
      let x = (x0 + k * dt) * e, v = (v0 - w * k * dt) * e;
      // No faster than REGRIP.max.
      const most = REGRIP.max * dt;
      if (Math.abs(x - x0) > most) { x = x0 + Math.sign(x - x0) * most; v = dt > 0 ? (x - x0) / dt : 0; }
      show[key] = b[key] + d + x;
      show.v[key] = Math.abs(x) < 1e-5 * DEG && Math.abs(v) < 1e-4 ? 0 : v;
    }
    R.show = show;
    return show;
  }
  /** T-3553: an elbow raised over the shoulder, or swung in across the body, counts against a grasp
   * (degrees' worth per metre). */
  function elbowStrain(s) {
    const e = bones[`lowerarm_${s}`].getWorldPosition(new THREE.Vector3()), u = bones[`upperarm_${s}`].getWorldPosition(new THREE.Vector3());
    const k = va.setFromMatrixColumn(sceneM, 0).length() || 1, up = toWorldDir(fig.up), side = toWorldDir(fig.left).multiplyScalar(s === 'l' ? 1 : -1);
    const d = e.sub(u);
    return 600 * Math.max(0, d.dot(up) / k + 0.05) + 400 * Math.max(0, -d.dot(side) / k - 0.02);
  }
  /** T-3553: how bent (degrees) side `s`'s hand is on its forearm against how the clip held it at bind,
   * swing and twist apart; the twist counts half, as the forearm takes most of it (unTwist). */
  function wristStrain(s) {
    const { swing, twist } = wristTurn(s);
    return swing + Math.max(0, Math.abs(twist) - 105);
  }
  const twQ = new THREE.Quaternion();
  function wristTurn(s) {
    const h = bones[`hand_${s}`], A = local[`lowerarm_${s}`].along;
    // The turn from the bind's hand to this one, in the forearm's frame, split into a twist about the
    // forearm and the swing left over.
    const q = h.quaternion.clone().multiply(local[`hand_${s}`].q0.clone().invert());
    const d = q.x * A.x + q.y * A.y + q.z * A.z;
    twQ.set(A.x * d, A.y * d, A.z * d, q.w);
    if (twQ.lengthSq() < 1e-12) twQ.identity(); else twQ.normalize();
    const twist = 2 * Math.atan2(Math.hypot(twQ.x, twQ.y, twQ.z) * Math.sign(twQ.x * A.x + twQ.y * A.y + twQ.z * A.z || 1), twQ.w) / DEG;
    const sw = q.clone().multiply(twQ.clone().invert());
    const swing = 2 * Math.acos(Math.min(1, Math.abs(sw.w))) / DEG;
    return { swing, twist: twist > 180 ? twist - 360 : twist < -180 ? twist + 360 : twist, q: twQ.clone() };
  }
  /** T-3553: the wrist does not twist: the forearm turns (pronation, supination) and the hand is left
   * where it was, so the skin at the wrist is not wrung. TWIST.fore of the twist goes to the forearm. */
  function unTwist(s, w = 1) {
    if (!(w > 1e-4)) return;
    const { twist } = wristTurn(s);
    if (!(Math.abs(twist) > 1)) return;
    const A = local[`lowerarm_${s}`].along, a = twist * DEG * TWIST.fore * Math.min(1, w);
    const T = new THREE.Quaternion().setFromAxisAngle(A, a);
    const lo = bones[`lowerarm_${s}`], h = bones[`hand_${s}`];
    lo.quaternion.multiply(T);
    h.quaternion.premultiply(T.invert());
    lo.updateMatrixWorld(true);
  }

  /**
   * T-3553: side `s`'s forearm, wrist, hand and fingertips kept CLOTH.hand outside the skirt's outer
   * surface (`cloth(point, out)`: how far a world point is inside it, metres, and the level way out):
   * where any is in, the wrist is put out that far that way and the arm reaches to it, the hand turned
   * as it was. Out at once, back in slowly (CLOTH.back m/s), so a swing that grazes the bell leaves it
   * outside rather than flicking in and out of it.
   */
  const clothPush = { l: { m: 0, dir: new THREE.Vector3() }, r: { m: 0, dir: new THREE.Vector3() } };
  // T-3553: whether the hands look for their easiest hold on a handle this frame (apply's `grasp`).
  let looking = true;
  const holdState = (next) => ({ c: null, t: -Infinity, at: NaN, was: null, next, found: -Infinity, settled: true, show: null });
  // The work's (and a fight's, a bail's, a long tool's) and, apart, the carried tool's (fist's `carry`).
  const grasp = { l: holdState(0), r: holdState(37), carry: { l: holdState(0), r: holdState(37) } };
  // How slantwise each hand last took a handle across its palm (gripShape, gripFrame).
  const handSlant = { l: GRIP.slant, r: GRIP.slant };
  // T-3553: and this frame, how it took it against how it was asked (thumb the other way, turned about
  // the handle), and the handle's own radius where it is not a tool's usual (gripShape `girth`).
  const handHold = { l: { flip: false, roll: 0, girth: null, wrap: true }, r: { flip: false, roll: 0, girth: null, wrap: true } };
  const clothDir = new THREE.Vector3(), clothWay = new THREE.Vector3();
  // T-3553: hands clasped behind over a skirt lie on it, not in it ("their hands sweep through
  // the dress", the owner, 2026-12-04): how far back (figure metres) the clasp must go for the wrists
  // and the fingers laid across from them to be CLOTH.clear outside the skirt's outer surface (a
  // bustle, a jacket's skirts), found once a frame and taken by both hands together, so they stay
  // clasped rather than each being put out its own way by keepOutOfCloth.
  const probe = new THREE.Vector3();
  function behindOut(cloth) {
    let need = 0;
    for (let pass = 0; pass < 2; pass++) {
      let worst = -Infinity;
      for (const s of SIDES) {
        const t = poseTargets('behind', s);
        t.wrist.z -= need;
        for (const a of [0, 0.5, 0.95]) {
          probe.copy(t.wrist).addScaledVector(t.fingers.clone().normalize(), a * L.handLen);
          const d = cloth(toWorldPos(probe));
          if (d !== null && Number.isFinite(d)) worst = Math.max(worst, d / (va.setFromMatrixColumn(sceneM, 0).length() || 1));
        }
      }
      if (!(worst > -CLOTH.clear)) break;
      need += worst + CLOTH.clear;
    }
    return Math.min(need, CLOTH.max);
  }

  function keepOutOfCloth(s, cloth, dt) {
    const st = clothPush[s], k = va.setFromMatrixColumn(sceneM, 0).length() || 1;
    const h = bones[`hand_${s}`], lo = bones[`lowerarm_${s}`], ax = local[`hand_${s}`];
    h.updateMatrixWorld(true);
    // Normally a distant wrist costs one probe. During a change of clasp
    // it can rise above the waist (null depth) with fingers still in the skirt.
    const changingClasp = skirt && (poseW < 1 || (standingHands > 0 && standingHands < 1));
    if (!changingClasp && !(st.m > 1e-4)) {
      const d0 = cloth(vb.setFromMatrixPosition(h.matrixWorld), null);
      if (d0 === null || d0 < -(L.handLen + 0.04) * k) return;
    }
    const q = h.getWorldQuaternion(new THREE.Quaternion());
    const f = ax.along.clone().applyQuaternion(q), p = ax.palm.clone().applyQuaternion(q);
    const wrist = h.getWorldPosition(new THREE.Vector3()), elbow = lo.getWorldPosition(new THREE.Vector3());
    const up = bones[`upperarm_${s}`].getWorldPosition(new THREE.Vector3());
    const pole = elbow.clone().sub(up);
    // How far in the deepest of the forearm, the wrist, the middle of the palm, and each finger and the
    // thumb as shaped (its last joint and its tip, on past that joint about as far as the bone before
    // it) is, CLOTH.hand included, and the way out of it (into `dir`).
    const inside = (dir) => {
      h.updateMatrixWorld(true);
      // T-4325: the probe points in kept vectors (probeV), the same points in the same order.
      let u = 0;
      const pts = probePts;
      pts.length = 0;
      freshN = 0;
      const w0 = freshAt(h, probeV[u++]), e0 = freshAt(lo, probeV[u++]);
      pts.push(probeV[u++].copy(e0).lerp(w0, 0.6), w0, probeV[u++].copy(w0).addScaledVector(f, 0.45 * L.handLen * k).addScaledVector(p, 0.012 * k));
      const probes = PROBE_BONES[s];
      for (let g = 0; g < probes.length; g++) {
        const b2 = bones[probes[g][0]], b3 = bones[probes[g][1]];
        if (!b2 || !b3) continue;
        const j2 = freshAt(b2, probeV[u++]), j3 = freshAt(b3, probeV[u++]);
        pts.push(j3, probeV[u++].copy(j3).lerp(j2, -0.85));
      }
      // T-4456: the way out is every probe's way out, the deeper the more (by the square of how
      // far in), not the deepest's alone: a hand kept 15 cm out of the 1812 private's coat tails
      // turned its push 14 deg in one frame (his right hand 5.4 deg at 120 Hz) where another
      // probe became the deepest.
      let need = -Infinity;
      clothWay.set(0, 0, 0);
      for (let q = 0; q < pts.length; q++) {
        const pt = pts[q], d = cloth(pt, clothDir);
        if (d === null || !Number.isFinite(d)) continue;
        // The probes are on bones. Allow for the thickness of the palm.
        const depth = d + CLOTH.hand * k;
        if (depth > need) need = depth;
        if (depth > 0) clothWay.addScaledVector(clothDir, depth * depth);
      }
      if (need > 0 && clothWay.lengthSq() > 1e-12) dir.copy(clothWay).normalize();
      return need;
    };
    const need = inside(st.dir);
    st.m = need > st.m ? need : Math.max(0, st.m - CLOTH.back * k * dt);
    if (!(st.m > 1e-4) || st.dir.lengthSq() < 0.5) return;
    // T-4456: the arm is swung out at the shoulder, not straightened, past CLOTH.straight of its
    // length (or past its reach now, where it hangs straighter than that). Near straight the
    // elbow's angle goes as the root of what is left of the reach: a wrist put 4 mm past it took
    // John Glessner's right elbow from about 16 deg bent to straight in one 120 Hz frame at his
    // stop. The wrist still goes out along the push; only its distance from the shoulder is held.
    const most = Math.max(wrist.distanceTo(up), (L[`upper_${s}`] + L[`lower_${s}`] - CLOTH.straight) * k);
    const put = (to) => {
      const far = to.distanceTo(up);
      if (far > most) to.sub(up).multiplyScalar(most / far).add(up);
      reach(s, to, pole, 1);
      bones[`lowerarm_${s}`].updateMatrixWorld(true);
      orientHand(s, f, p, 1);
    };
    const to = wrist.clone().addScaledVector(st.dir, Math.min(st.m, CLOTH.max * k));
    put(to.clone());
    // Once more where the arm, reaching out, is still in (a hand going round behind the bell).
    const again = new THREE.Vector3(), more = inside(again);
    if (more > 1e-3 && again.lengthSq() > 0.5) {
      st.m = Math.min(CLOTH.max * k, st.m + more);
      put(to.addScaledVector(again, more));
    }
  }

  // State, kept across a LOD swap.
  let time = rand() * 50;
  // T-4560. A basket occupies one hand for the whole outing. The other
  // hand rests beside the bell instead of forming half of a clasp.
  const basket = !!(skirt && ownHold);
  let pose = skirt && !basket ? 'clasp' : 'rest', poseW = 1, prevPose = pose, poseHold = between(6, 14);
  let greet = -1, greetCool = 0, nodRequest = 0;
  // T-4322 (H37, round 10): in a conversation (the day engine's setCompany), a visitor coming up is
  // not greeted with a hand to the hat: the one talked to has the greeting (human-days.js CHAT_MEET).
  // `greetAim`: where a greeting given to the visitor is aimed (humans.js turns the eyes there).
  let inCompany = false, greetAim = null;
  // The adults-only jaunts (owner, 2026-11-15): what the right hand holds, the motion under way
  // and how far into it, the fight's share of the arms, and shots gone off and not yet taken.
  const fight = { arm: 'none', act: null, t: 0, w: 0, from: null, last: null, shots: 0 };
  // T-3490: a pose held by a duty (a man in a rank, hands at his sides), and the talking hand.
  let heldPose = null, talking = false, talkW = 0;
  const talkSide = rand() < 0.8 ? 'r' : 'l';
  const swing = { l: 0, r: 0 };
  const gaitArm = { l: 0, r: 0 }; // the gait-driven shoulder swing now, radians, forward +
  const upDir = new THREE.Vector3(), foreDir = new THREE.Vector3(), bend = new THREE.Vector3();
  const wdir = new THREE.Vector3(), handDir = new THREE.Vector3(), palmDir = new THREE.Vector3();
  // A clasp opens over about a step when setting off.
  const releaseSeconds = 0.55;
  const greetSeconds = 1.7, liftSeconds = 0.65;
  let lastState = null, standingHands = 0;
  // T-4858. The legs choose a new leading foot when a stop is interrupted.
  // Give the free arms time to recover the same rhythm as the legs.
  let armPhase = 0, closingStep = false, phaseOffset = 0, recover = 0;

  function choosePose() {
    const r = rand();
    prevPose = pose;
    if (basket) pose = 'rest';
    else if (skirt) pose = pose !== 'clasp' && r < 0.65 ? 'clasp' : r < 0.9 ? 'behind' : 'clasp';
    else pose = pose !== 'rest' && r < 0.45 ? 'rest' : r < 0.72 ? 'hips' : r < 0.95 ? 'behind' : 'rest';
    poseW = pose === prevPose ? 1 : 0; // Holding the same pose does not start another arc.
    poseHold = pose === 'rest' ? between(8, 20) : between(10, 26);
  }

  /** Where each pose puts the wrists, the elbows' pull and the hands, in figure terms. */
  function poseTargets(name, s) {
    const sx = s === 'l' ? 1 : -1; // +X is the figure's left
    if (skirt && name === 'clasp') {
      // T-4367. Stagger the wrists by a palm's depth. Let the fingers fall diagonally
      // across the other hand, well short of the opposite cuff.
      const over = s === 'r', H = L.handLen;
      return { wrist: new THREE.Vector3(sx * H * 0.5, L.waistY - H * (over ? 0.03 : 0.06), L.frontZ + (over ? 0.26 * H : 0)), pole: wrapped ? new THREE.Vector3(sx * SHOULDER_WRAP.out, -1, SHOULDER_WRAP.back) : new THREE.Vector3(sx, -0.3, -0.3),
        fingers: new THREE.Vector3(-sx * (over ? 0.7 : 0.6), -0.68, 0.13), palm: new THREE.Vector3(0, 0.22, -1), curl: over ? 0.5 : 0.48 };
    }
    if (name === 'behind') {
      // T-4379. Reach the small of the back with soft elbows. One hand
      // lies just outside the other, both angled down with the forearm.
      // The skirt raises the clasp and sets it out over the bustle.
      const H = L.handLen, height = skirt ? L.waistY : L.pelvisY;
      const back = skirt ? Math.min(L.backZ - 0.06, L.backCloth - 0.035) : L.backZ - 0.035;
      const depth = skirt ? 0.28 : 0.25 - 0.009 * L.longHand + 0.04 * clamp((0.16 - H) / 0.04, 0, 1);
      return { wrist: new THREE.Vector3(sx * H * (skirt ? 0.5 : 0.4), height - H * 0.1, back - (s === 'r' ? depth * H : 0)),
        pole: BEHIND_POLE(sx), fingers: new THREE.Vector3(-sx, skirt ? -0.85 : -1, skirt ? -0.15 : -0.32),
        palm: new THREE.Vector3(0, 0.15, -1), curl: 0.4 };
    }
    if (name === 'hips') {
      // Lay the fingers along the front of the hip instead of hooking
      // them through the waist. Allow for a smaller hand on a child.
      const pad = clamp(0.6 * L.handLen, 0.095, 0.12);
      return { wrist: new THREE.Vector3(sx * (L.hipHalf + pad), L.pelvisY + 0.07, 0.032), pole: new THREE.Vector3(sx, -0.1, -0.75),
        fingers: new THREE.Vector3(0, -0.67, 0.81), palm: new THREE.Vector3(-sx, 0, 0), curl: 0.19 };
    }
    return null;
  }

  const api = {
    get bound() { return bound; },
    bind,
    get pose() { return pose; },
    /** Change the standing hand pose now (`rest`, `hips` or `behind`). */
    setPose(name) { if (HAND_POSES.includes(name) && (!skirt || SKIRT_POSES.includes(name)) && (skirt || name !== 'clasp') && name !== pose) { prevPose = pose; pose = name; poseW = 0; poseHold = between(10, 26); } return api; },
    /** T-3490: hold one standing pose until released (null): a man in a rank stands with his hands at his sides. */
    hold(name) {
      if (name === null) { heldPose = null; poseHold = between(4, 10); return api; }
      if (!HAND_POSES.includes(name)) return api;
      heldPose = name;
      if (name !== pose) { prevPose = pose; pose = name; poseW = 0; }
      return api;
    },
    get held() { return heldPose; },
    /** T-3490: talking, one hand comes up before him and moves with what he says (no words: L1). */
    setTalk(on) { talking = !!on; return api; },
    get talking() { return talking; },
    /** T-3553: the figure's mouth (human-mouth.js) or null: `mouth.say(level)` is where a voice goes. */
    get mouth() { return mouth ?? body?.userData?.chiMouth ?? null; },
    /** Greet now with the right hand to the hat (or the brow), unless a greeting is under way. */
    // A woman in a dress (T-3423) greets with the nod alone: the touch of the brim or
    // forelock is a man's.
    greet() { if (greeting === 'nod') { nodRequest = 1; return api; } if (greet < 0) { greet = 0; nodRequest = 1; } return api; },
    /** T-4322 (H37): talking with someone now (true) or not; while true no visitor is greeted unasked. */
    setCompany(on) { inCompany = !!on; return api; },
    get company() { return inCompany; },
    /** One-shot: where the greeting just given to the visitor is aimed (a world point), else null. */
    takeGreetAim() { const v = greetAim; greetAim = null; return v; },
    /**
     * T-3814: carry something in one hand (a jaunt stage's goods, stage-props.js GOODS): `spec` is
     * a hold as a dress's `carry` names it (side, wrist_from_shoulder, elbow_pole, fingers, palm,
     * curl; figure frame, metres from the shoulder joint). That arm is held there and does not
     * swing; null gives back the dress's own hold, or none.
     */
    setCarry(spec) {
      const next = spec ? holdOf(spec) : ownHold;
      if (next && next !== ownHold && bound) next.wrist = (next.side === 'r' ? L.shR : L.shL).clone().add(next.offset);
      hold = next;
      return api;
    },
    get carrying() { return hold?.side ?? null; },
    get basket() { return basket && hold === ownHold; },
    /** T-3553: how many times an arm bone's turn was not a number and was put back (mend). */
    get mended() { return mended; },
    /** Adults jaunts: take up `kind` in the right hand (human-fight.js WEAPON_KINDS; 'none' puts it down). */
    wield(kind) { fight.arm = typeof kind === 'string' && kind ? kind : 'none'; return api; },
    /** Adults jaunts: begin a fight motion (strike, stab, aim, fire, lower, struck), or null to let go. */
    act(kind) {
      if (kind && !motions()?.MOTIONS[kind]) return api;
      fight.from = fight.last; fight.act = kind || null; fight.t = 0;
      return api;
    },
    /** One-shot: the shots gone off since last asked (a fire motion's moment), for the flash and smoke. */
    takeShot() { const n = fight.shots; fight.shots = 0; return n; },
    get fight() { return { arm: fight.arm, act: fight.act, t: +fight.t.toFixed(2), w: +fight.w.toFixed(3) }; },
    /**
     * Where hand `s` grips now, in the world: the point the fist closes on and its axes (`a`
     * out of the thumb side, `f` along the hand from wrist to knuckles, `p` the palm's facing),
     * read off the posed hand bone, so a weapon laid on it goes where the hand went.
     */
    gripFrame(s = 'r') { return gripNow(s); },
    /** T-4307: side `s`'s fitted grip now (gripShape) and the hand skin it was fitted to (handSkin), for the checks. */
    gripFit(s = 'r', slant = handSlant[s]) { return bound && bones[`hand_${s}`] ? { shape: gripShape(s, slant, handHold[s].girth, handHold[s].wrap), skin: handSkin(s), slant: handSlant[s], girth: handHold[s].girth } : null; },
    /** T-3553: the long tool's line as the hands were last put on it (null: none), for humans.js to lay the tool on. */
    get taskLine() { return taskLine; },
    /** One-shot: true once after a greeting starts, for the life layer to nod. */
    takeNod() { const n = nodRequest; nodRequest = 0; return n > 0; },
    apply(dt, { state = 'standing', root: r = null, viewer = null, gait = null, sink: down = 0, posed = 0, plant = null, task = null, cloth = null, grasp: seek = true, lap = 0, reply = null } = {}) {
      if (!bound) return;
      looking = seek !== false;
      root = r;
      sink = Number.isFinite(down) && down > 0 ? down : 0;
      // T-3553: a held posture lets the standing hand poses go (the arms hang from the body).
      const still = Number.isFinite(posed) ? Math.min(1, Math.max(0, posed)) : 0;
      dt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;
      time += dt;
      rebase();
      for (const s of SIDES) Object.assign(handHold[s], { flip: false, roll: 0, girth: null });
      body.updateWorldMatrix(true, false);
      body.getWorldQuaternion(sceneQ); sceneM.copy(body.matrixWorld);
      // T-3553: looking things over at work (human-tasks.js `inspect`) stands with the hands held as standing.
      const standing = state === 'standing' || state === 'talking' || (state === 'working' && !!task?.pose);
      const walking = state === 'walking';
      // T-4379. Ease a standing pose out over the first step. Keep both
      // targets if caught halfway between clasps. A newly visible walker
      // starts with no standing weight, even in a skirt.
      if (standing) {
        if (state !== lastState && skirt && !basket && pose === 'rest') { prevPose = 'rest'; pose = 'clasp'; poseW = 0; }
        standingHands = standingHands > 0 ? Math.min(1, standingHands + dt / releaseSeconds) : 1;
      } else {
        standingHands = walking && (pose !== 'rest' || poseW < 1) ? Math.max(0, standingHands - dt / releaseSeconds) : 0;
        if (!standingHands) { pose = 'rest'; poseW = 1; }
      }
      lastState = state;

      // T-3553: a lying figure whose posture laid its arms out (human-life.js POSTURES limbs)
      // keeps them: the arms hanging by the sides were drawn over them (owner, 2026-11-16: the
      // stiff fallen; seen again 2026-11-27).
      const keepLaid = clamp(fin(plant?.yield), 0, 1);
      // T-4560. Let the elbow settle just behind the shoulder, the wrist
      // a little forward. Ease out of this stance before a clasp or hold.
      // These small offsets are reconstructed. The figure's clock already
      // has its own seed and survives a body change or a paused frame.
      const free = !task && !plant && !still && fight.w < 1e-3;
      const rest = free && (!skirt || basket) && state === 'standing'
        ? (pose === 'rest' ? smooth(poseW) : prevPose === 'rest' ? 1 - smooth(poseW) : 0) : 0;
      for (const s of SIDES) {
        if (s === hold?.side || keepLaid >= 0.999) continue;
        const sx = s === 'l' ? 1 : -1;
        const loose = rest * (s === talkSide ? 1 - talkW : 1);
        // The two arms settle at different times. The wrist follows the
        // forearm and the index releases before the other fingers.
        const phase = time * (0.87 + 0.11 * own.elbow / 4) + sx * 1.13;
        const settleArm = loose ? Math.sin(phase) : 0;
        const trail = loose ? Math.sin(phase - 0.45) : 0;
        const open = loose ? Math.sin(phase - 0.74) : 0;
        // Leave just enough room beside the thighs for the curled pads.
        const room = walking && free && !skirt ? 1 : loose;
        const upper = 0.04 + loose * (-0.065 + 0.022 * settleArm);
        const fore = walking ? 0.32 : 0.2 + loose * (0.072 + 0.040 * trail + 0.006 * own.elbow);
        upDir.copy(fig.up).negate().addScaledVector(fig.left, sx * (skirt ? 0.16 : 0.075 + 0.041 * room))
          .addScaledVector(fig.fwd, upper).applyQuaternion(sceneQ);
        aim(`upperarm_${s}`, upDir, 0.85 * (1 - keepLaid));
        bones[`upperarm_${s}`].updateMatrixWorld(true);
        foreDir.copy(fig.up).negate().addScaledVector(fig.left, sx * (skirt ? 0.12 : 0.03 + 0.054 * room))
          .addScaledVector(fig.fwd, fore).applyQuaternion(sceneQ);
        aim(`lowerarm_${s}`, foreDir, 0.85 * (1 - keepLaid));
        bones[`lowerarm_${s}`].updateMatrixWorld(true);
        handDir.set(sx * 0.19 * room, -1, walking ? 0.25 : 0.12 + 0.045 * loose * open).applyQuaternion(sceneQ);
        palmDir.set(-sx, 0, -0.25 + loose * (0.065 + 0.07 * trail)).applyQuaternion(sceneQ);
        orientHand(s, handDir, palmDir, 0.8 * (1 - keepLaid));
        curl(s, 0.34 - loose * (0.012 + 0.026 * open), 1, 0, 'loose', -loose * (0.21 + 0.24 * trail));
        // Preserve the open web of a short hand. A larger thumb can
        // follow the index as the hand gathers.
        thumbIn(s, 0.8 + loose * L.longHand * (0.044 - 0.025 * open));
      }

      // T-4718: seated on a seat in a skirt (`lap`, the seat posture's weight, humans.js), each free hand
      // rests on the top of its thigh, palm down over the skirt's lap, the fingers toward the knee and a
      // little in. Hanging by the sides, seated, they went down into the skirt where it lies on the seat.
      const lapW = skirt && !task && fight.w < 1e-3 ? clamp(fin(lap), 0, 1) * (1 - keepLaid) : 0;
      if (lapW > 1e-3) {
        const k = va.setFromMatrixColumn(sceneM, 0).length() || 1, up = toWorldDir(fig.up);
        for (const s of SIDES) {
          if (s === hold?.side || plant?.[s]?.w > 1e-3) continue;
          const hip = bones[`thigh_${s}`].getWorldPosition(new THREE.Vector3()), knee = bones[`calf_${s}`].getWorldPosition(new THREE.Vector3());
          const along = knee.clone().sub(hip), len = along.length();
          if (!(len > 1e-4)) continue;
          along.divideScalar(len);
          const top = up.clone().addScaledVector(along, -up.dot(along)).normalize();
          const inward = toWorldDir(fig.left).multiplyScalar(s === 'l' ? -1 : 1);
          const wrist = hip.clone().addScaledVector(along, LAP_HANDS.along * len)
            .addScaledVector(top, ((L.thighTop?.[s] ?? 0.08) + LAP_HANDS.lift) * k).addScaledVector(inward, LAP_HANDS.inward * k);
          const fingers = along.clone().addScaledVector(inward, LAP_HANDS.turn).addScaledVector(top, -LAP_HANDS.droop).normalize();
          const pole = toWorldDir(new THREE.Vector3(s === 'l' ? 0.7 : -0.7, -0.35, -0.6));
          reach(s, wrist, pole, lapW);
          bones[`lowerarm_${s}`].updateMatrixWorld(true);
          orientHand(s, fingers, top.clone().negate(), lapW);
          curl(s, LAP_HANDS.curl, lapW);
        }
      }

      // Walking: each arm swings opposite its own side's leg, as far as the stride is long.
      // Read from the feet when there is no gait layer; with one, this fades out as the
      // gait's own swing (below) fades in.
      const gw = gait ? clamp(fin(gait.weight), 0, 1) : 0;
      if (walking) {
        const keep = gait ? 1 - gw : 1;
        const fL = bones.foot_l.getWorldPosition(new THREE.Vector3()), fR = bones.foot_r.getWorldPosition(new THREE.Vector3());
        const d = fL.sub(fR).dot(toWorldDir(fig.fwd)); // + when the left foot leads (last frame's pose)
        for (const s of SIDES) {
          if (s === hold?.side) { swing[s] = 0; continue; }
          const target = clamp((s === 'l' ? -d : d) * 0.6, -0.3, 0.3); // radians of swing, forward +
          swing[s] += (target - swing[s]) * (1 - Math.exp(-14 * dt));
          const amt = swing[s] * keep;
          if (keep === 0) continue;
          const fwdSwing = Math.max(0, amt);
          const up = bones[`upperarm_${s}`];
          up.parent.updateWorldMatrix(true, false);
          const axis = toWorldDir(fig.left).multiplyScalar(-1); // about the figure's right: + swings a hanging arm forward
          const pq = up.parent.getWorldQuaternion(new THREE.Quaternion());
          const wq = pq.clone().multiply(up.quaternion);
          wq.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, amt));
          up.quaternion.copy(pq.invert().multiply(wq));
          up.updateMatrixWorld(true);
          // The elbow bends more as the arm comes forward, and the forearm swings past it.
          const lo = bones[`lowerarm_${s}`];
          const lq = lo.parent.getWorldQuaternion(new THREE.Quaternion());
          const lw = lq.clone().multiply(lo.quaternion).premultiply(new THREE.Quaternion().setFromAxisAngle(axis, fwdSwing * 0.7));
          lo.quaternion.copy(lq.invert().multiply(lw));
          // The walk clip without a gait driver still has a free hand.
          if (free) {
            const sweep = swing[s] / 0.3;
            curl(s, 0.34 + 0.026 * sweep, keep, 0, 'loose', -0.26 * sweep);
            thumbIn(s, 0.8 + L.longHand * (0.03 + 0.022 * sweep), keep);
          }
        }
      } else { swing.l = 0; swing.r = 0; }
      // The gait layer's walk: the swing from its phase (ARM_SWING above), blended by its
      // weight. Each arm is aimed outright in the figure's frame, the upper arm, then the
      // forearm from the elbow, then the hand along it, so the swing does not depend on
      // what the clip did with the arm.
      if (gait && gw > 1e-4) {
        const A = ARM_SWING, cycle = fin(gait.phase), P = gait.profile ?? {};
        if (closingStep && gait.mode === 'walk') {
          // Take the shorter arc through the periodic table, even across heel strike.
          phaseOffset = armPhase - cycle;
          phaseOffset -= Math.round(phaseOffset);
          recover = 1;
        }
        closingStep = gait.mode === 'close';
        const phase = recover > 0 ? cycle + phaseOffset * smooth(recover) : cycle;
        armPhase = phase;
        if (recover > 0) recover = Math.max(0, recover - dt / 0.2);
        const [rom, at] = A.rom[P.female === true || skirt ? 'female' : P.female === false ? 'male' : 'all'];
        // Use the current speed all the way down to a stop. Falling back to
        // the usual walking speed at 0.3 m/s snapped both wrists forward.
        const speed = clamp(fin(gait.speedNow, fin(gait.speed, at)), 0, 2);
        const rr = clamp(fin(gait.run), 0, 1), vRun = fin(gait.speedNow, 3);
        const runT = clamp((vRun - RUN_ARM.at_m_s[0]) / (RUN_ARM.at_m_s[1] - RUN_ARM.at_m_s[0]), 0, 1);
        const runAmp = (RUN_ARM.amp_deg[0] + (RUN_ARM.amp_deg[1] - RUN_ARM.amp_deg[0]) * runT) * (skirt ? RUN_ARM.skirt : 1);
        const runElbow = RUN_ARM.elbow_deg[0] + (RUN_ARM.elbow_deg[1] - RUN_ARM.elbow_deg[0]) * runT;
        // How far this walker swings against the measured mean, by speed (the swing grows
        // about in proportion to it) and age, and half that in a skirt.
        const k = clamp((rom / UPPER_ROM) * (speed / at) * (1 - A.older * clamp(fin(P.old), 0, 1)), 0.2, 1.6) * (skirt ? A.skirt.scale : 1);
        // T-4316: less under a load, and the free arm out against a weight in the other hand (CARRY_ARM).
        const share = clamp(fin(gait.load?.share), 0, 0.4), kLoad = Math.max(CARRY_ARM.minSwing, 1 - CARRY_ARM.swingPerShare * share);
        const outFree = hold && gait.load?.mode === 'hand' ? Math.min(CARRY_ARM.maxOut, CARRY_ARM.outPerShare * share) : 0;
        // Open the upper arm and forearm slightly over the bell so the
        // base of the thumb clears it as the palm passes the hip.
        const clearance = free && !skirt ? 1 - rr : 0;
        const abd = skirt ? 0.22 : 0.075 + 0.033 * clearance, carry = skirt ? 0.18 : 0.03 + 0.015 * clearance;
        const inK = skirt ? A.skirt.inward : A.inward;
        for (const s of SIDES) {
          if (s === hold?.side) { gaitArm[s] = 0; continue; } // T-3481: the carrying arm is held, not swung
          const sx = s === 'l' ? 1 : -1, ks = k * kLoad * own.range * own[s];
          const shoulderW = (c) => (UPPER_MEAN + own.mean + (cycleAt(A.upper, c) - UPPER_MEAN) * ks) * DEG;
          const elbowW = (c) => Math.max(6, ELBOW_MEAN - A.elbowOffset_deg + own.elbow + (cycleAt(A.elbow, c) - ELBOW_MEAN) * ks) * DEG;
          // A run's swing: back as this side's foot lands (c = 0), forward as the other's does.
          const wave = (c) => Math.cos(2 * Math.PI * (c - RUN_ARM.lag));
          const shoulderAt = rr > 0 ? (c) => shoulderW(c) + ((RUN_ARM.mean_deg + own.mean - runAmp * own.range * own[s] * wave(c)) * DEG - shoulderW(c)) * rr : shoulderW;
          const elbowAt = rr > 0 ? (c) => elbowW(c) + ((runElbow + own.elbow - RUN_ARM.elbowSwing_deg * wave(c)) * DEG - elbowW(c)) * rr : elbowW;
          // The tables run from the same side's heel strike: the left at phase 0, the right at 0.5.
          const c = phase + (s === 'l' ? 0 : 0.5);
          const th = shoulderAt(c), elbow = elbowAt(c);
          gaitArm[s] = th;
          // The upper arm: down, swung about the figure's right, a little out from the side
          // (in a skirt, out over the bell), and in toward the front of the thigh as it comes forward.
          upDir.copy(fig.up).multiplyScalar(-Math.cos(th)).addScaledVector(fig.fwd, Math.sin(th))
            .addScaledVector(fig.left, sx * (abd + outFree - (inK + (RUN_ARM.inward - inK) * rr) * Math.max(0, th))).normalize();
          // The elbow bends about the figure's right, square to the upper arm.
          bend.copy(fig.left).negate().addScaledVector(upDir, upDir.dot(fig.left)).normalize();
          foreDir.copy(upDir).applyAxisAngle(bend, elbow).addScaledVector(fig.left, sx * carry).normalize();
          aim(`upperarm_${s}`, wdir.copy(upDir).applyQuaternion(sceneQ), gw);
          bones[`upperarm_${s}`].updateMatrixWorld(true);
          aim(`lowerarm_${s}`, wdir.copy(foreDir).applyQuaternion(sceneQ), gw);
          bones[`lowerarm_${s}`].updateMatrixWorld(true);
          // The hand hangs loose from the wrist and trails: it points where the forearm
          // pointed a moment ago (flexing as the arm comes back, extending as it goes forward).
          const lagged = (shoulderAt(c - A.wristLag) + elbowAt(c - A.wristLag)) - (th + elbow);
          const wrist = clamp(A.wrist_deg * DEG + lagged, -14 * DEG, 18 * DEG);
          handDir.copy(foreDir).applyAxisAngle(bend, wrist)
            .addScaledVector(fig.left, sx * 0.055 * clearance).applyQuaternion(sceneQ);
          // Palm to the thigh, turning back as the arm goes behind (0 at the front, 1 at the back).
          const back = clamp((Math.max(...A.upper) - cycleAt(A.upper, c)) / UPPER_ROM, 0, 1);
          // The palm rolls a little later than the shoulder as the
          // forearm reverses. Keep the measured arm and elbow curves.
          const sweep = -lagged / Math.hypot(lagged, 0.14);
          const release = free ? sweep * (1 - rr) : 0;
          palmDir.copy(fig.left).multiplyScalar(-sx).addScaledVector(fig.fwd, -(0.12 + A.palmBack * back + 0.065 * release)).applyQuaternion(sceneQ);
          orientHand(s, handDir, palmDir, gw);
          // T-4379. The fingers gather as the forearm swings forward and
          // release on the return. Let the index start before the little
          // finger at each reversal. Both follow the stride even on a held frame.
          const closing = A.curl + (RUN_ARM.curl - A.curl) * rr + (0.04 - 0.02 * rr) * sweep;
          curl(s, closing, gw, 0, 'loose', 0.36 * (2 * back - 1) * (1 - rr));
          // The owner, 2026-12-24: runners "hold their fingers out straight ... when people run they put
          // their hands in a gentle fist". The walk's loose, spread hand gives way to the fist as the run
          // comes in: the fingers closed together (no cascade, no spread) and the thumb laid over them.
          if (rr > 1e-3) { handAsk[s].loose *= 1 - rr * Math.min(1, gw); }
          const thumbWalk = 0.8 + 0.1 * clamp((L.handLen - 0.12) / 0.03, 0, 1) + (free ? 0.009 * (1 + release) * L.longHand * (1 - rr) : 0);
          thumbIn(s, thumbWalk + (RUN_ARM.thumb - thumbWalk) * rr, gw);
        }
      } else {
        gaitArm.l = 0; gaitArm.r = 0;
        closingStep = false; recover = 0;
      }

      if (standing) {
        poseHold -= dt;
        if (poseHold <= 0 && greet < 0 && !heldPose && !reply) choosePose();
        poseW = Math.min(1, poseW + dt / 0.9);
        // A visitor coming up in front is greeted, once in a while.
        greetCool = reply ? Math.max(4, greetCool - dt) : greetCool - dt;
        if (!reply && viewer && root && greet < 0 && greetCool <= 0) {
          const v = viewer.clone().sub(root.position).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -root.rotation.y);
          if (greetsVisitor(v.x, v.z, inCompany)) { api.greet(); greetAim = viewer.clone(); greetCool = between(40, 70); }
        }
      }

      // T-4393. Unwind the standing pose before lifting to the brim, then
      // reverse the same path to settle back into the pose. The left hand
      // initially opens with the right, easing to a stop beside the coat
      // instead of dropping the fingers into its skirts.
      if (greet >= 0) greet += dt;
      const lift = greet < 0 ? 0 : Math.min(greet, greetSeconds - greet) / liftSeconds;
      const release = smooth(lift / 0.5), poseShare = 1 - release;
      const answering = reply && (standing || walking) && free && !heldPose && hold?.side !== reply.side &&
        fight.arm === 'none' && !fight.act;
      // Unclasp before reaching from behind a skirt or coat. Leave
      // private grips, planted hands and carried objects with their owner.
      const open = answering ? smooth(reply.open) : 0;
      const hand = answering ? smooth(reply.hand) : 0;
      const backShare = 1 - 0.4 * release * (2 - release);
      const share = smooth(standingHands), wIn = smooth(poseW) * share, wOut = share - wIn;
      const rearClasp = (pose === 'behind' ? wIn : 0) + (prevPose === 'behind' ? wOut : 0);
      // T-3553: the armpit tuck let go as far as the hands are held behind the back.
      if (pitOpen.length) {
        const behindW = backShare * (1 - open) * (1 - still) * rearClasp;
        for (const m of pitOpen) m.morphTargetInfluences[m.morphTargetDictionary[PIT_OPEN_MORPH]] = Math.min(1, Math.max(0, behindW));
      }
      if (share > 0) {
        const out = skirt && cloth && (pose === 'behind' || prevPose === 'behind') ? behindOut(cloth) : 0;
        for (const s of SIDES) {
          if (s === hold?.side) continue;
          for (let pi = 0; pi < 2; pi++) {
            const name = pi ? pose : prevPose, weight = pi ? wIn : wOut;
            const heldShare = s === 'r' ? poseShare : name === 'behind' ? backShare : 1;
            const w0 = weight * heldShare * (1 - open);
            const t = poseTargets(name, s), w = w0 * (1 - still);
            if (!t || !(w > 1e-3)) continue;
            // Open the elbows before crossing the hip. As the reach gains
            // weight, bring each wrist back towards the other. A skirt needs
            // a higher arc so the fingers can pass over the bell.
            const clasp = name === 'clasp', behind = name === 'behind';
            if ((clasp || behind) && w0 < 1) {
              const arc = L.handLen * (1 - w0);
              // Keep the trailing wrist outside the loaded hip as weight
              // shifts onto that leg. The palms still meet at full reach.
              t.wrist.x += (s === 'l' ? 1 : -1) * arc * (skirt ? 2.2 : 2.18);
              if (skirt) t.wrist.y += arc * 1.2;
            }
            if (behind && out > 0) t.wrist.z -= out;
            reach(s, toWorldPos(t.wrist), toWorldDir(t.pole), w);
            bones[`lowerarm_${s}`].updateMatrixWorld(true);
            // Let the palm follow the forearm as it rounds the hip.
            const turn = behind && s === 'r' ? w * poseShare : w;
            orientHand(s, toWorldDir(t.fingers), toWorldDir(t.palm), turn * (clasp ? 0.8 : behind ? 0.87 : 0.9));
            if (clasp || behind) unTwist(s, w);
            curl(s, t.curl, w, 0, clasp ? 'clasp' : 'loose');
          }
        }
      }
      // T-3490: the talking hand. The forearm comes up before the body to the height of the
      // waistcoat's pockets, the palm half up and turned in, and beats with the talk: a slow
      // sway with a quicker small one over it, as a man's hand goes when he tells something.
      talkW += ((talking && standing && !reply ? 1 : 0) - talkW) * (1 - Math.exp(-3.2 * dt));
      const talkShare = talkSide === 'r' ? poseShare : 1;
      if (talkW > 1e-3 && talkShare > 0) {
        const s = talkSide, sx = s === 'l' ? 1 : -1;
        const beat = Math.sin(time * 2.1) * 0.035 + Math.sin(time * 5.3 + 1.1) * 0.018;
        const wrist = new THREE.Vector3(sx * (L.hipHalf + 0.02 + Math.sin(time * 1.3) * 0.02), L.pelvisY + 0.2 + beat,
          0.26 + Math.sin(time * 1.7 + 0.4) * 0.03);
        const w = smooth(talkW) * talkShare;
        reach(s, toWorldPos(wrist), toWorldDir(new THREE.Vector3(sx, -0.7, -0.35)), w);
        bones[`lowerarm_${s}`].updateMatrixWorld(true);
        orientHand(s, toWorldDir(new THREE.Vector3(-sx * 0.25, 0.12 + beat, 1)), toWorldDir(new THREE.Vector3(-sx * 0.55, 0.8, 0)), w * 0.9);
        curl(s, 0.2, w, 0, 'loose');
        unTwist(s, w);
      }
      if (hand > .001) {
        const s = reply.side, sx = s === 'l' ? 1 : -1;
        const arm = L[`upper_${s}`] + L[`lower_${s}`];
        const w = hand * poseShare * (rearClasp > 0 ? smooth((open - .3) / .7) : 1);
        // Shoulder-relative: the arm travels with a shift of weight.
        // Let the wrist follow the forearm and then turn the palm over.
        upDir.set(sx * reply.out, -reply.drop, reply.forward).multiplyScalar(arm);
        wdir.set(sx * .48, -1, -.42).applyQuaternion(sceneQ);
        reach(s, upDir, wdir, w, true);
        const elbow = bones[`lowerarm_${s}`];
        elbow.updateMatrixWorld(true);
        handDir.setFromMatrixPosition(bones[HAND_BONE[s]].matrixWorld).sub(foreDir.setFromMatrixPosition(elbow.matrixWorld)).normalize();
        palmDir.set(-sx * (1 - reply.palm), reply.palm, .06).applyQuaternion(sceneQ);
        orientHand(s, handDir, palmDir, w * .92);
        curl(s, reply.curl, w, 0, 'loose');
        if (reply.offer) thumbIn(s, .54, w);
        unTwist(s, w);
      }
      // The greeting: the right fingertips up to the hat's brim, or the brow bareheaded,
      // held a beat, and down.
      if (greet >= 0) {
        // Leave time to clear the back before lifting. A free hand
        // can rise immediately. Turn the palm in beside the face.
        const delay = 0.25 * rearClasp;
        const w = smooth((lift - delay) / (1 - delay)), turn = smooth((lift - 0.5) / 0.5);
        const pole = toWorldDir(new THREE.Vector3(-0.5, -1, 0.18));
        const hat = hatBrim();
        if (hat) {
          // T-3515: a worn hat is touched at its brim from outside and under it: the
          // fingertips just off the edge, the fingers up and in over toward the crown, the
          // palm toward the head, so no finger goes into the hat.
          const head = bones.head;
          head.updateWorldMatrix(true, false);
          const out = hat.out.clone().applyQuaternion(head.getWorldQuaternion(qa));
          const touch = hat.touch.clone().applyMatrix4(head.matrixWorld).addScaledVector(out, (tip?.r ?? 0.009) + BRIM.gap)
            .addScaledVector(hat.up.clone().applyQuaternion(qa), -BRIM.below);
          const fingers = toWorldDir(fig.up).multiplyScalar(BRIM_HAND.up).addScaledVector(out, -BRIM_HAND.in).normalize();
          const palm = out.clone().negate().addScaledVector(toWorldDir(fig.up), -BRIM_HAND.palmDown);
          palm.addScaledVector(fingers, -palm.dot(fingers)).normalize();
          const across = fingers.clone().cross(palm);
          const wrist = tip
            ? touch.clone().addScaledVector(fingers, -tip.x).addScaledVector(palm, -tip.y).addScaledVector(across, -tip.z)
            : touch.clone().addScaledVector(fingers, -L.handLen * 0.95);
          // Where a brim turns up or a cocked hat's side flares, step the hand out from it.
          wrist.addScaledVector(out, clear(wrist, fingers, palm, across));
          reach('r', wrist, pole, w);
          bones.lowerarm_r.updateMatrixWorld(true);
          orientHand('r', fingers, palm, turn);
          curl('r', BRIM_HAND.curl, w, 0, 'loose');
        } else {
          // Bareheaded, the touch is at the right corner of the brow, beside the eye, so the
          // hand comes up beside the face, never across it: the wrist a hand's length below
          // and outside it, fingers up toward the temple, palm in.
          const fingers = new THREE.Vector3(0.42, 0.85, -0.38).normalize();
          const touch = L.brow.clone().add(new THREE.Vector3(-0.098, 0.01, 0.008));
          const wrist = touch.addScaledVector(fingers, -L.handLen * 0.95);
          reach('r', toWorldPos(wrist), pole, w);
          bones.lowerarm_r.updateMatrixWorld(true);
          orientHand('r', toWorldDir(fingers), toWorldDir(new THREE.Vector3(1, 0.1, -0.3)), turn);
          curl('r', 0.18, w, 0, 'loose');
        }
        unTwist('r', w);
        if (greet >= greetSeconds) greet = -1;
      }
      // T-3481: the carrying arm, held out a little from the skirt with what it carries.
      if (hold) {
        const s = hold.side;
        const mobile = basket && hold === ownHold;
        reach(s, mobile ? hold.offset : toWorldPos(hold.wrist), toWorldDir(hold.pole), 1, mobile);
        bones[`lowerarm_${s}`].updateMatrixWorld(true);
        orientHand(s, toWorldDir(hold.fingers), toWorldDir(hold.palm), 1);
        curl(s, hold.curl);
        thumbIn(s, 0.95);
      }
      // Adults jaunts (owner, 2026-11-15): the weapon in the hand, and the blow, the thrust or the
      // shot it makes (human-fight.js), over everything above; both hands for a long gun.
      {
        const FM = motions();
        const busy = !!FM && (fight.arm !== 'none' || (fight.act && FM.MOTIONS[fight.act]?.empty));
        fight.w += ((busy ? 1 : 0) - fight.w) * (1 - Math.exp(-7 * dt));
        if (fight.act && FM) {
          const before = fight.t;
          fight.t += dt;
          const at = FM.shotTime(fight.act, fight.arm);
          if (at !== null && before < at && fight.t >= at) fight.shots++;
          if (!FM.MOTIONS[fight.act].hold && fight.t >= FM.motionLength(fight.act, fight.arm)) { fight.from = fight.last; fight.act = null; }
        }
        const targets = FM && fight.w > 1e-3 ? FM.fightTargets({ arm: fight.arm, act: fight.act, t: fight.t, from: fight.from }, { r: L.shR, l: L.shL }) : null;
        if (targets) {
          fight.last = targets;
          const w = smooth(fight.w) * (1 - keepLaid), barrel = fight.arm === 'pistol';
          for (const s of SIDES) {
            const k = targets[s];
            if (!k) continue;
            const axis = new THREE.Vector3(...k.axis).normalize();
            const palm = new THREE.Vector3(...k.palm).addScaledVector(axis, -new THREE.Vector3(...k.palm).dot(axis));
            if (palm.lengthSq() < 1e-6) continue;
            palm.normalize();
            // The fingers from the axis and the palm: a = f x p on the right hand, p x f on the left.
            const empty = targets.empty || (s === 'l' ? false : fight.arm === 'none');
            const grip = new THREE.Vector3(...k.at).add(s === 'r' ? L.shR : L.shL);
            // T-3553: a hand on a stock, a haft or a barrel closes round it as on any handle.
            if (!empty && !(barrel && s === 'r')) { fist(s, toWorldPos(grip), toWorldDir(axis), toWorldDir(palm), toWorldDir(new THREE.Vector3(...k.pole)), w); continue; }
            const f = barrel && s === 'r' ? axis.clone() : (s === 'r' ? palm.clone().cross(axis) : axis.clone().cross(palm)).normalize();
            const wrist = grip.clone().addScaledVector(f, -L.handLen * 0.42).addScaledVector(palm, -0.02);
            reach(s, toWorldPos(wrist), toWorldDir(new THREE.Vector3(...k.pole)), w);
            bones[`lowerarm_${s}`].updateMatrixWorld(true);
            orientHand(s, toWorldDir(f), toWorldDir(palm), w);
            curl(s, empty ? 0.35 : 0.88, w); thumbIn(s, empty ? 0.6 : 0.95, w);
          }
        }
      }
      // T-3553 (owner, 2026-11-29: "they should actually do what they need"): the hands on a work
      // tool (human-tasks.js), over the hanging arms: each fist where the motion puts it, the tool's
      // axis out of the thumb side, the palm turned to the handle, the elbow toward its pole; a left
      // hand `fore` is on the handle that far from the right fist. `task.w` eases it in and out.
      // T-3553 (owner, 2026-11-29: "the tools they are using should be photographic match and they
      // should not disappear while using it"): first the hold a tool is carried in (`task.hold`, its
      // own weight `holdW`: on the walk, and as the work eases in and out), then the work's hands.
      taskLine = null;
      if (task?.hold && task.holdW > 1e-3) gripKeys(task.hold, smooth(task.holdW), true);
      if (task && task.w > 1e-3 && (task.r || task.l)) gripKeys(task, smooth(task.w));
      // A long tool (human-tasks.js lineKeyed): its head where the work put it on the ground
      // (`line.headAt`, world, from humans.js), the upper hand on the handle on the line from it to
      // where that hand was asked to be, the lower hand down the same handle where its shoulder
      // reaches it best. Each fist closes round the handle, its thumb toward the head.
      // The tool's measures and its frame come with the line (task-props.js LONG_TOOLS, lineFrame),
      // so this file stays import-free for the tests that load it by data: URL.
      if (task?.line?.headAt && task.line.spec && task.line.frame && task.w > 1e-3) {
        const ln = task.line, spec = ln.spec;
        const w = smooth(task.w), k = va.setFromMatrixColumn(sceneM, 0).length() || 1;
        const topS = ln.top === 'l' ? 'l' : 'r', lowS = topS === 'l' ? 'r' : 'l';
        const want = toWorldPos(new THREE.Vector3(...ln.at).add(topS === 'r' ? L.shR : L.shL));
        const fr = ln.frame(ln.tool, ln.headAt, want, k);
        const len = want.distanceTo(fr.origin) / k;
        const sTop = clamp(len, spec.low + spec.gap[0], spec.end - 0.06);
        // The lower hand: the point of the handle nearest its own shoulder, in the gap allowed.
        const shLow = toWorldPos(lowS === 'r' ? L.shR : L.shL);
        let along = shLow.clone().sub(fr.origin).dot(fr.y) / k;
        // T-3553 (the owner, 2026-12-04, of the hoe: "again this does not look natural"): a task may ask
        // the lower arm hung long (`reach`, a share of the arm), its hand down the handle where the arm
        // all but straight reaches it, as one hoes: at the nearest point the forearm ran along the handle
        // and the hand had to turn square off it.
        const reachK = ln.palms?.reach;
        if (reachK > 0) {
          const want = reachK * (L[`upper_${lowS}`] + L[`lower_${lowS}`]) * k, d0 = shLow.distanceTo(fr.origin.clone().addScaledVector(fr.y, along * k));
          if (want > d0) along -= Math.sqrt(want * want - d0 * d0) / k;
        }
        const sLow = clamp(along, Math.max(spec.low, sTop - spec.gap[1]), sTop - spec.gap[0]);
        const palmOf = (v) => { const p = toWorldDir(new THREE.Vector3(...v)); p.addScaledVector(fr.y, -p.dot(fr.y)); return p.lengthSq() > 1e-6 ? p.normalize() : null; };
        const hands = [[topS, sTop, ln.palms?.top ?? [0, -0.4, -1]], [lowS, sLow, ln.palms?.low ?? [0, 0.4, 1]]].filter(([s]) => s !== hold?.side);
        // The upper elbow hangs down by the side under the hand (the forearm rises into the fist); the
        // lower one goes out from the body.
        const pole = (s) => toWorldDir(s === topS ? new THREE.Vector3(s === 'r' ? -0.45 : 0.45, -1, -0.15) : new THREE.Vector3(s === 'r' ? -0.9 : 0.9, -0.4, -0.2));
        // T-4317 (H32): but the hand that carries the tool upright, thumb to its end, and works it
        // much as it lies there (`ln.thumb`, humans.js: a broom at a man's side, swept before him)
        // keeps its thumb that way. Asked the other way round at the work, the one hand was asked
        // for two opposite holds as the work eased in: it went from the one to the other and back
        // in single frames on the way (the wrist 12 to 16 cm, the tool with it) and lay open
        // across the handle between.
        const thumbTo = (s, y) => (ln.thumb === s ? y.clone() : y.clone().negate());
        const held = (s) => ({ girth: ln.girth ?? null, pin: !!ln.pin, ...(ln.thumb === s ? { flip: false } : null) });
        for (const [s, at, palmV] of hands) {
          const palm = palmOf(palmV);
          if (!palm) continue;
          // Each fist round the handle, its thumb toward the head. (T-4317: on the way to the work
          // the fist that carries the tool goes round out from the body, `ln.round`, humans.js.)
          const to = fr.origin.clone().addScaledVector(fr.y, at * k), round = ln.round?.[s];
          if (round) to.add(toWorldPos(new THREE.Vector3(...round))).sub(toWorldPos(new THREE.Vector3()));
          fist(s, to, thumbTo(s, fr.y), palm, pole(s), w, true, held(s));
        }
        // T-3553 (the owner, 2026-12-04: "the way they hold a broom ... looks wildly unnatural"): where an
        // arm could not reach its place on the handle (the lower hand, held at least `gap` below the
        // upper, or a handle put out from the skirt), the hand was left in the air beside it. The handle
        // is brought round about its head on the ground until both fists are on it.
        const head = ln.headAt.clone();
        // T-4317 (H32): eased in over the second half of the taking up. Brought round all at once at
        // the half, the fists (and the tool in them) went 20 to 50 degrees round in that one frame.
        const lay = smooth(clamp((w - 0.5) * 2, 0, 1));
        // (Each of the six times the lower hand is put to the laid line, by so much that the six
        // together come to `lay`: each put by `lay` itself, the six came to four fifths of it at a
        // quarter and let go between one frame and the third after, the fists 16 cm with it.)
        const layW = lay >= 1 ? 1 : 1 - Math.pow(1 - lay, 1 / 6);
        if (hands.length === 2 && lay > 1e-3) {
          // First the lower hand is brought to the handle as it will be laid (head to the upper fist): to
          // the place on it nearest the one asked (sLow) that its arm reaches.
          const lowPalm = palmOf(hands[1][2]);
          const gt = api.gripFrame(topS)?.pos;
          if (lowPalm && gt) {
            const fr2 = ln.frame(ln.tool, ln.headAt, gt, k), top = gt.clone().sub(fr2.origin).dot(fr2.y) / k;
            const up = bones[`upperarm_${lowS}`].getWorldPosition(new THREE.Vector3()), arm = (L[`upper_${lowS}`] + L[`lower_${lowS}`]) * k * 0.985;
            const G = gripShape(lowS, GRIP.slant, ln.girth ?? null), { f, p } = gripFrameFor(lowS, thumbTo(lowS, fr2.y), lowPalm);
            const wristAt = (sv) => fr2.origin.clone().addScaledVector(fr2.y, sv * k).addScaledVector(f, -G.along * k).addScaledVector(p, -G.palm * k);
            const lo = spec.low, hi = Math.max(lo, top - spec.gap[0]);
            let best = null, bestCost = Infinity;
            for (let i = 0; i <= 24; i++) {
              const sv = lo + (hi - lo) * i / 24, over = Math.max(0, wristAt(sv).distanceTo(up) - arm);
              const cost = over * 10 + Math.abs(sv - sLow);
              if (cost < bestCost) { bestCost = cost; best = sv; }
            }
            if (best !== null) fist(lowS, fr2.origin.clone().addScaledVector(fr2.y, best * k), thumbTo(lowS, fr2.y), lowPalm, pole(lowS), layW, true, held(lowS));
          }
          // Where its arm falls short (the handle out to the far side of the body), the handle comes round
          // to it about its head on the ground: the upper hand onto the line from the head through the
          // lower fist, and the lower onto the line through the upper, a few times over.
          const topPalm = palmOf(hands[0][2]);
          for (let pass = 0; pass < 5 && lowPalm && topPalm; pass++) {
            const g1 = api.gripFrame(topS)?.pos, g2 = api.gripFrame(lowS)?.pos;
            if (!g1 || !g2) break;
            const fT = ln.frame(ln.tool, ln.headAt, g1, k), d2 = g2.clone().sub(fT.origin), a2 = d2.dot(fT.y);
            if (d2.clone().addScaledVector(fT.y, -a2).length() < 0.002 * k) break;
            const fL = ln.frame(ln.tool, ln.headAt, g2, k), a1 = g1.clone().sub(fL.origin).dot(fL.y);
            fist(topS, fL.origin.clone().addScaledVector(fL.y, a1), thumbTo(topS, fL.y), topPalm, pole(topS), 0.6 * layW, true, held(topS));
            const g3 = api.gripFrame(topS).pos, fN = ln.frame(ln.tool, ln.headAt, g3, k);
            // Never closer to the upper fist than a hand's breadth (the two fists side by side).
            const aLow = Math.min(g2.clone().sub(fN.origin).dot(fN.y), g3.clone().sub(fN.origin).dot(fN.y) - HAND_APART * k);
            fist(lowS, fN.origin.clone().addScaledVector(fN.y, aLow), thumbTo(lowS, fN.y), lowPalm, pole(lowS), layW, true, held(lowS));
          }
        }
        taskLine = { tool: ln.tool, head, top: topS, low: lowS, sTop, sLow };
      }
      // A thing held in both hands or set down (a box off its pile, the pail): `task.world`, each
      // hand's grip in the world, as humans.js reads it off the thing.
      if (task?.world && (task.worldW ?? 0) > 1e-3) {
        const w = smooth(task.worldW);
        for (const s of SIDES) {
          const g = task.world[s];
          if (!g || s === hold?.side) continue;
          const palm = g.palm.clone().normalize(), a = g.axis.clone().normalize();
          palm.addScaledVector(a, -palm.dot(a)).normalize();
          // T-3553: a bail (the pail's) closed round as any handle is; the sides of a box are held flat.
          if (g.bail) { fist(s, g.pos, a, palm, g.pole ?? toWorldDir(new THREE.Vector3(s === 'r' ? -0.9 : 0.9, -0.5, -0.1)), w, true); continue; }
          const k = va.setFromMatrixColumn(sceneM, 0).length() || 1;
          const f = (s === 'r' ? palm.clone().cross(a) : a.clone().cross(palm)).normalize();
          const wrist = g.pos.clone().addScaledVector(f, -L.handLen * 0.42 * k).addScaledVector(palm, -0.02 * k);
          reach(s, wrist, g.pole ?? toWorldDir(new THREE.Vector3(s === 'r' ? -0.9 : 0.9, -0.5, -0.1)), w);
          bones[`lowerarm_${s}`].updateMatrixWorld(true);
          orientHand(s, f, palm, w);
          curl(s, g.open ? 0.35 : 0.7, w); thumbIn(s, 0.8, w);
        }
      }
      // T-3553: hands on the ground (human-motions.js: pushing up off it, or lying on the
      // forearms), over everything above: the wrist where it is put, the elbow toward its pole,
      // the palm flat and the fingers ahead.
      for (const s of SIDES) {
        const p = plant?.[s];
        if (!p || !(p.w > 1e-3)) continue;
        reach(s, p.pos, p.pole, p.w);
        bones[`lowerarm_${s}`].updateMatrixWorld(true);
        orientHand(s, p.fingers, new THREE.Vector3(0, -1, 0), p.w);
        curl(s, 0.12, p.w);
      }
      // A hand that the skirt is putting out (as it goes round the hips to the back, say) goes
      // there loosely closed, not as a flat open palm held out from the body.
      // Only tighten the curl. Keep its thumb placement and finger spacing.
      if (typeof cloth === 'function') for (const s of SIDES) {
        const m = clothPush[s].m, ask = handAsk[s];
        if (m > 0.01 && ask.grip <= 0.05) ask.curl += Math.max(0, 0.42 - ask.curl) * Math.min(1, m / 0.05);
      }
      for (const s of SIDES) { shapeHand(s); slewHand(s, dt); }
      // T-3553 (the owner, 2026-12-04: "their arms and hands sweep through their clothing ... the way
      // they move their arm they sweep across a dress through the dress"): a hand hanging, swinging, held
      // at the waist or talking is kept out of the skirt it hangs over (`cloth`, human-skirt.js depth),
      // the fingers and thumb as shaped. Not a hand on a tool, a weapon, a load or the ground: what it
      // holds is kept out by its own (humans.js keepToolOut and the rest), and the hand goes with it.
      if (typeof cloth === 'function') {
        const busy = { l: 0, r: 0 };
        const take = (s, w) => { if (s === 'l' || s === 'r') busy[s] = Math.max(busy[s], w); };
        if (hold) take(hold.side, 1);
        if (keepLaid > 0) { take('l', keepLaid); take('r', keepLaid); }
        if (task) {
          const tw = task.w ?? 0;
          if (task.line && tw > 1e-3) { take('l', tw); take('r', tw); }
          for (const s of SIDES) {
            if (task[s] && tw > 1e-3) take(s, tw);
            if (task.l?.fore !== undefined && tw > 1e-3) take('l', tw);
            if (task.hold?.[s] && (task.holdW ?? 0) > 1e-3) take(s, task.holdW);
            if (task.world?.[s] && (task.worldW ?? 0) > 1e-3) take(s, task.worldW);
          }
        }
        if (fight.w > 1e-3) { take('l', fight.w); take('r', fight.w); }
        for (const s of SIDES) if (plant?.[s]?.w > 1e-3) take(s, plant[s].w);
        for (const s of SIDES) if (busy[s] < 0.5) keepOutOfCloth(s, cloth, dt); else clothPush[s].m = 0;
      } else { clothPush.l.m = 0; clothPush.r.m = 0; }
      if (greet >= 0 && brim?.touch) fingertip();
      settle();
      // Only the *final* free palm carries a gift, after cloth and holds
      // have had their say. Binding to the bone keeps its roll and scale.
      if (reply?.offer && hand > .55 && standing && greet < 0 && open > .6) {
        const name = HAND_BONE[reply.side];
        reply.offer.place(THREE, bones[name], local[name], L.handLen, handSkin(reply.side).palm, reply.phase);
      }
      // T-3553: the mouth, where this level's figure has one: it carries on from the last
      // level's, and is told of the greeting, the talk and where the visitor stands.
      const made = body.userData?.chiMouth ?? null;
      if (made !== mouth) { made?.follow?.(mouth); mouth = made; }
      mouth?.apply?.(dt, { greeting: greet >= 0, talk: reply ? (reply.speaking ? 1 : 0) : talkW, viewer, root });
    },
    /** A visible generated work tool asks for two world-space hand holds AFTER
     * the ordinary arm pass. Only a loaded working actor's controller calls this.
     * Return the measured grip; the tool follows the hand, never an invented emitter. */
    poseWorkHands({ rightGrip, leftWrist, fingers, palm } = {}) {
      const valid = v => v && [v.x, v.y, v.z].every(Number.isFinite);
      if (!bound || hold || ![rightGrip, leftWrist, fingers, palm].every(valid)) return null;
      const f = fingers.clone().normalize(), p = palm.clone().normalize();
      if (f.lengthSq() < .9 || p.lengthSq() < .9 || Math.abs(f.dot(p)) > .1) return null;
      body.updateWorldMatrix(true, false);
      body.getWorldQuaternion(sceneQ); sceneM.copy(body.matrixWorld);
      const offset = f.clone().multiplyScalar(L.handLen * .4).addScaledVector(p, .015);
      reach('r', rightGrip.clone().sub(offset), toWorldDir(new THREE.Vector3(-1, -.3, -.4)), 1);
      bones.lowerarm_r.updateMatrixWorld(true);
      orientHand('r', f, p, 1); curl('r', .75); thumbIn('r', .9);
      reach('l', leftWrist, toWorldDir(new THREE.Vector3(1, -.3, -.4)), 1);
      bones.lowerarm_l.updateMatrixWorld(true);
      orientHand('l', f, toWorldDir(new THREE.Vector3(0, -1, 0)), 1);
      curl('l', .12); thumbIn('l', .7);
      for (const side of SIDES) shapeHand(side);
      // Keep the next ordinary pass additive: do not bank this pose as its base.
      settle(); body.updateMatrixWorld(true);
      return { rightGrip: bones.hand_r.getWorldPosition(new THREE.Vector3()).add(offset),
        leftWrist: bones.hand_l.getWorldPosition(new THREE.Vector3()) };
    },
    snapshot() {
      return { pose, blend: +poseW.toFixed(3), greeting: greet >= 0, carrying: hold?.side ?? null, held: heldPose, talking, talk_w: +talkW.toFixed(3), swing_l_deg: +(swing.l / DEG).toFixed(2), swing_r_deg: +(swing.r / DEG).toFixed(2),
        gait_l_deg: +(gaitArm.l / DEG).toFixed(2), gait_r_deg: +(gaitArm.r / DEG).toFixed(2) };
    },
  };
  if (scene && !bind(scene)) return null;
  return api;
}
