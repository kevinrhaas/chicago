// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * human-gait.js — people on foot walk like people (T-3472).
 *
 * Every figure's `walk` clip is the same baked study (tools/human_grounded_gait.py): a
 * mechanical flat-foot shuffle at 0.6 m/s with 0.36 m steps, the knees straight through
 * the whole stance, the sole lifted and set down flat with no heel strike or push-off,
 * and the pelvis carried level with a 5 mm bob. Kevin, 2026-11-07, following Frances
 * Glessner across her court: "their walking is not very natural". It is half the speed
 * and half the step of anyone in a period street film, and it is a pose fixture, not a
 * walk (its own extras say so).
 *
 * This layer replaces the clip's pelvis and legs while a figure walks, every frame, on
 * any body on the contract skeleton, from the shape of a real gait cycle:
 *
 *   - SPEED AND STRIDE for the person: a comfortable pace for their sex and age (men
 *     about 1.35 m/s, women 1.25, slower past 55) and a stride that scales with their
 *     height; a woman in a floor-length skirt takes a shorter step at a quicker cadence.
 *     humans.js walks the figure at `gait.speed`, so the steps and the ground agree.
 *   - THE PHASE IS DISTANCE, NOT TIME: it advances by the ground the figure covered over
 *     its stride, so a figure that slows to turn, or stops, takes shorter steps in time
 *     and its feet never slide.
 *   - THE STANCE FOOT IS PLANTED IN THE WORLD: at heel strike it is set down where the
 *     swing put it and held there, rolling over the heel (the foot comes down toes-up and
 *     slaps flat), flat through mid-stance, then the heel rises and the foot rolls over
 *     the ball with the toes left flat on the ground until toe-off. Turning, the planted
 *     foot stays put and the leg twists over it.
 *   - THE SWING FOLLOWS THE MEASURED JOINT CURVES: hip and knee flexion through swing
 *     (the knee folds to about 60 degrees just after toe-off and straightens before the
 *     heel lands) carry the foot forward relative to the hip; a smooth correction makes
 *     it leave exactly where the stance ended and land exactly where the next step goes,
 *     a little inside the hips (feet land close to one line) and toed out a few degrees.
 *   - THE PELVIS rides the legs: its height is whatever lets the leading stance knee bend
 *     as the curves say (about 15-20 degrees on loading, nearly straight at mid-stance),
 *     so it is lowest in double support and highest over the planted foot, a few cm of
 *     bob that comes out of the legs rather than a sine; it shifts a couple of cm over the
 *     stance foot, turns a few degrees with the leading leg and dips on the swing side.
 *   - STARTING AND STOPPING: a figure that sets off swings its first foot from where it
 *     stood; one that stops takes a closing step, setting each foot down under its hip,
 *     before the clip's standing pose takes over again.
 *
 * What it leaves: the upper body to the clip and to human-life.js (trunk, head) and
 * human-actions.js (arms), which read `phase`, `weight` and the pelvis motion from this
 * object; the skirt to human-skirt.js. No assets, textures or draw calls: about forty
 * quaternion multiplies a walking figure a frame, only inside the animation range.
 *
 * Grades: the joint curves and events are the means of a public gait dataset (Fukuchi et
 * al. 2018, young adults at 1.24 m/s), the speeds and steps by sex and age those of Oberg,
 * Karsznia & Oberg 1993 and Bohannon & Andrews 2011, the pelvis's motion the same dataset's;
 * data/humans/gait/ holds the tables, their sources and period films to judge by. How a
 * given person of 1812, 1835 or 1904 walked is not recorded: the gait is reconstructed
 * motion within those bounds (liberty L-human-gait-3472). Deterministic: the only
 * per-person variation is seeded from the person id.
 */
import * as THREE from 'three';

const DEG = Math.PI / 180;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const mod1 = (x) => ((x % 1) + 1) % 1;

/**
 * Normal adult walking at a comfortable speed, every 5 % of the cycle from the reference
 * foot's heel strike (21 values, the last = the first). Degrees: hip + flexion (thigh vs
 * pelvis), knee + flexion, ankle + dorsiflexion. Rounded means of the young adults walking at
 * 1.24 m/s in the public gait dataset of Fukuchi, Fukuchi & Duarte 2018 (PeerJ 6:e4640;
 * data/humans/gait/normative_gait.json); the layer uses the knee in stance, all three in swing.
 */
export const GAIT_CURVES = Object.freeze({
  hip: Object.freeze([30, 29, 28, 24, 18, 13, 7, 3, -1, -4, -7, -8, -4, 4, 14, 22, 28, 31, 32, 30, 30]),
  knee: Object.freeze([0, 6, 13, 14, 11, 8, 6, 4, 3, 4, 8, 15, 29, 47, 59, 61, 54, 39, 19, 2, 0]),
  ankle: Object.freeze([1, -4, -2, 2, 5, 7, 8, 10, 12, 13, 12, 6, -6, -13, -7, 0, 5, 6, 4, 1, 1]),
});

/** Events of the cycle (fractions) and the foot's roll. */
export const GAIT = Object.freeze({
  stance: 0.617,         // toe-off; the other foot strikes at 0.5 and leaves at 0.117
  footFlat: 0.13,        // the heel rocker ends: the forefoot is down
  heelOff: 0.40,         // the heel rises (the foot's angle passes -3 deg)
  strikeDeg: 22,         // the foot's angle to the ground at heel strike, toes up
  toeOffDeg: -50,        // and at toe-off, heel up (rolled over the ball, toes flat)
  pelvisTiltDeg: 7,      // the thigh's angle to the vertical is hip flexion less the pelvis's tilt
  toeOutDeg: 8,          // each foot turned out from the line of travel
  clearToesDeg: 30,      // T-3520: how far a swinging foot may lift its toes to clear the ground before the knee folds more
});

/**
 * Running (T-3553; the owner, 2026-11-16: "improve humans to make sure they can run accurately
 * ... there may be different speeds"). The same layer runs a figure once it is moving faster
 * than a walk: people change from a walk to a run at about 2 m/s, so the gait takes the run
 * from `toRun` and gives it back below `toWalk` (a little lower, so a figure at the edge does
 * not flicker between them), easing over about a step.
 *
 * The run differs from the walk in the ways the measurements show: each foot is down for only
 * about a third of the cycle (36 % at 2.5 m/s, 33 % at 3.5, 31 % at 4.5), so between the steps
 * both feet are off the ground and the body is in the air; the stance knee bends to about 43
 * degrees as the body comes over the foot and straightens to push off; the swing knee folds to
 * 93-114 degrees and the thigh comes forward to 43-60; the steps are long (a stride of 1.06,
 * 1.38 and 1.69 of the runner's height at the three speeds) at 159-181 steps a minute; and the
 * pelvis rises and falls by 9-10 cm a stride. RUN_CURVES are the means of the public running
 * dataset of Fukuchi, Fukuchi & Duarte 2017 (PeerJ 5:e3298; treadmill running at 2.5, 3.5 and
 * 4.5 m/s; data/humans/gait/normative_running.json, made by
 * docs/RESEARCH/human-running-3553/extract_rbds.py), and RUN its events and steps.
 *
 * Between the measured speeds every number is interpolated by speed, and past 4.5 m/s (a sprint,
 * a flight for one's life) it carries on along the trend of the last two up to `maxM_s`; that
 * extrapolation, the pelvis's forward tilt, the foot's angles at contact and toe-off, the
 * narrower step and the stiffer, smaller sway of the hips in a run are reconstructed (liberty
 * L-human-gait-3472). A figure in a floor-length skirt runs with the shorter step her walk has.
 */
export const RUN_CURVES = Object.freeze({
  speeds: Object.freeze([2.5, 3.5, 4.5]),
  hip: Object.freeze([
    Object.freeze([32.9, 31.7, 31.7, 29.4, 23.5, 15.5, 7.1, 0.4, -2.9, -2.8, 0.1, 4.1, 10.0, 19.5, 30.1, 38.4, 42.9, 43.1, 39.7, 35.6, 32.9]),
    Object.freeze([38.0, 35.9, 36.0, 32.4, 23.7, 12.7, 1.9, -4.9, -6.5, -4.7, -1.5, 3.1, 11.6, 24.7, 38.0, 47.3, 51.8, 52.1, 48.4, 42.6, 38.0]),
    Object.freeze([42.2, 39.0, 38.5, 33.3, 22.4, 9.1, -3.2, -9.7, -9.7, -7.1, -3.7, 1.7, 12.5, 28.4, 43.7, 53.7, 58.7, 59.8, 55.8, 48.4, 42.2]),
  ]),
  knee: Object.freeze([
    Object.freeze([10.7, 20.7, 35.5, 42.6, 41.3, 34.5, 25.2, 17.3, 15.8, 23.7, 39.9, 58.7, 76.0, 88.4, 92.6, 86.9, 72.9, 52.4, 29.7, 13.1, 10.7]),
    Object.freeze([11.2, 21.6, 37.3, 43.8, 40.8, 32.1, 21.0, 13.9, 17.8, 32.6, 52.7, 73.4, 91.9, 104.0, 105.9, 97.1, 80.3, 57.9, 33.3, 14.7, 11.2]),
    Object.freeze([13.0, 22.6, 38.2, 44.5, 40.4, 30.3, 17.7, 12.3, 22.0, 40.8, 62.4, 83.8, 102.7, 114.2, 114.4, 103.7, 85.9, 63.4, 38.0, 17.9, 13.0]),
  ]),
  ankle: Object.freeze([
    Object.freeze([2.8, 2.1, 10.2, 18.2, 22.4, 20.6, 11.3, -2.6, -14.0, -18.6, -17.9, -15.5, -12.1, -6.9, -2.4, 0.6, 2.1, 2.8, 3.5, 3.7, 2.8]),
    Object.freeze([4.0, 1.4, 9.2, 18.7, 23.4, 19.3, 4.8, -13.0, -21.4, -20.2, -18.6, -17.4, -13.1, -7.7, -3.6, -0.8, 0.7, 2.5, 4.5, 5.1, 4.0]),
    Object.freeze([1.9, -1.0, 7.3, 18.0, 22.5, 15.1, -4.5, -21.8, -24.4, -22.5, -22.5, -20.4, -15.2, -10.0, -6.1, -3.3, -1.5, 1.0, 3.3, 3.6, 1.9]),
  ]),
});
export const RUN = Object.freeze({
  toRun: 2.05, toWalk: 1.85, blendS: 0.25,      // m/s; the change takes about a step
  minM_s: 2.0, maxM_s: 6.0,                     // the run's numbers are carried this far past the measured 2.5-4.5
  stance: Object.freeze([0.36, 0.33, 0.31]),    // toe-off, of the cycle (vertical ground force)
  strideOverHeight: Object.freeze([1.058, 1.378, 1.686]),
  pelvisRangeM: Object.freeze([0.102, 0.099, 0.086]), // the pelvis's rise and fall over a stride
  footFlat: 0.05, heelOffOfStance: 0.45,        // reconstructed: the foot is flat almost at once, the heel up from mid-stance
  strikeDeg: 8, toeOffDeg: -30, pelvisTiltDeg: 12,
  stepWidth: 0.5, lateral: 0.5, sway: 0.8,      // shares of the walk's (a run is narrower and its hips steadier)
  dropM: 0.2,                                   // how far below standing the pelvis may go (a deep stance knee)
});

/** A run's number at `v` m/s from a row per measured speed: straight between them, and on their trend past them. */
export function runAt(rows, v) {
  const S = RUN_CURVES.speeds, x = clamp(v, RUN.minM_s, RUN.maxM_s);
  const i = x <= S[1] ? 0 : 1, t = (x - S[i]) / (S[i + 1] - S[i]);
  return rows[i] + (rows[i + 1] - rows[i]) * t;
}
/** The run's cycle table for `joint` at `v` m/s (21 values), into `out`. */
export function runTable(joint, v, out = new Array(21)) {
  const rows = RUN_CURVES[joint], S = RUN_CURVES.speeds, x = clamp(v, RUN.minM_s, RUN.maxM_s);
  const i = x <= S[1] ? 0 : 1, t = (x - S[i]) / (S[i + 1] - S[i]);
  for (let k = 0; k < 21; k++) out[k] = rows[i][k] + (rows[i + 1][k] - rows[i][k]) * t;
  return out;
}
/** The stride of a walk at `v` m/s for a person whose comfortable walk is `P` (README: stride/height = 0.385 + 0.327 v). */
export function walkStride(P, v) {
  const at = (u) => 0.385 + 0.327 * clamp(u, 0.3, 2.4);
  return P.stride * at(v) / at(P.speed);
}
/** The stride of a run at `v` m/s for that person: the measured stride for their height, as short again as their walk is for theirs. */
export function runStride(P, v) {
  return runAt(RUN.strideOverHeight, v) * P.height * P.strideNorm;
}

/**
 * A person's walk: comfortable speed (m/s, ground), stride (m, two steps), step width and
 * the pelvis's motion. Bounded by the published adult means: men 1.3-1.45 m/s with a
 * stride of about 0.8-0.85 of their height, women 1.2-1.35 m/s and 0.75-0.8, both slower
 * and shorter past 55 (Murray 1964, 1970; Oberg et al. 1993). A floor-length skirt over a
 * corset shortens a woman's step and stiffens her hips (reconstructed: no measured study).
 */
export function gaitProfile({ sex = 'male', age = 35, height = 1.72, skirt = false, seed = 0.5 } = {}) {
  const female = sex === 'female' || skirt;
  const old = clamp((age - 50) / 25, 0, 1); // 0 to 50, 1 by 75
  const jitter = (seed - 0.5) * 0.08;       // two people never walk exactly alike
  let speed = (female ? 1.25 : 1.35) * (1 - 0.12 * old) * (skirt ? 0.92 : 1) * (1 + jitter * 0.6);
  const ratio = (female ? 0.78 : 0.83) * (1 - 0.08 * old) * (skirt ? 0.95 : 1) * (1 + jitter * 0.4);
  let stride = ratio * height;
  // T-3520: a child walks as a child, not as a small adult (the owner, 2026-11-08, of the
  // 1812 children: "a very odd walk that does not make sense at all"). CHILD_GAIT's speed
  // and cadence by age, the stride theirs for their own height; from seven on toward the
  // adult's by fifteen.
  if (age < 15) {
    const c = childGait(age, height);
    const t = clamp((age - 7) / 8, 0, 1);
    speed = (c.speed + (speed - c.speed) * t) * (1 + jitter * 0.6);
    stride = c.stride + (stride - c.stride) * t;
  }
  return {
    speed, stride, cadence: (2 * speed) / stride, height,
    // How long this person's step is against the population's for their height and pace (1 for a
    // young man; a woman's, a skirt's and an old person's step shorter): a run keeps it.
    strideNorm: clamp(stride / (height * (0.385 + 0.327 * speed)), 0.7, 1.15),
    stepWidth: female ? 0.083 : 0.095,
    pelvisYawDeg: 5.5 * (skirt ? 0.7 : 1) * (1 - 0.3 * old),
    pelvisRollDeg: 4.5 * (skirt ? 0.7 : 1) * (1 - 0.3 * old),
    lateral: female ? 0.022 : 0.02,
    female, old,
  };
}

/**
 * Children's walking by age (T-3520): the means Sutherland, Olshen, Cooper & Woo 1980 ("The
 * development of mature gait", J Bone Joint Surg Am 62:336) give at one year (velocity
 * 0.64 m/s, cadence 176 steps a minute) and at seven (1.14 m/s, 143), straight between them
 * by age; the stature they are scaled from is a child of that age's usual height (0.76 m
 * at one, 1.22 m at seven). A child shorter or taller than that takes a step in proportion.
 */
export const CHILD_GAIT = Object.freeze({
  ages: Object.freeze([1, 7]), speed: Object.freeze([0.64, 1.14]), cadence: Object.freeze([176, 143]),
  height: Object.freeze([0.76, 1.22]),
});
export function childGait(age, height) {
  const t = clamp((age - CHILD_GAIT.ages[0]) / (CHILD_GAIT.ages[1] - CHILD_GAIT.ages[0]), 0, 1);
  const at = (k) => CHILD_GAIT[k][0] + (CHILD_GAIT[k][1] - CHILD_GAIT[k][0]) * t;
  const usual = at('height'), speed0 = at('speed'), cadence = at('cadence') / 60;
  const scale = clamp(height / usual, 0.8, 1.25);
  const stride = (2 * speed0 / cadence) * scale;
  return { speed: stride * cadence / 2, stride };
}

/**
 * T-4316 (People H31): a person's own timing, and what they carry and the slope underfoot,
 * change the walk. All bounded; the shapes are reported in the papers named, the sizes
 * reconstructed (liberty L-human-gait-3472) except where a figure is given.
 *   - WEIGHT: a load (`share`, its mass over the body's) shortens the stride at the same pace,
 *     so the cadence rises (Martin & Nelson 1986, Ergonomics 29:1191: stride length down and
 *     stride rate up as the load grows, a few per cent at 36 kg); a person chooses a little
 *     slower pace under it, more with the weight in one hand (`hand`); the base widens.
 *   - SLOPE (`grade`, rise over run along the way): steps shorten up and down a slope and
 *     the pace falls uphill and on a steep descent (Kawamura, Tokuhiro & Takechi 1991, J Biomech
 *     24:1077, on 3-9 deg slopes).
 *   - STEP WIDTH: people walk on bases of their own (between-person spread about a quarter of
 *     the mean, Owings & Grabiner 2004), drawn once from the id (`width`).
 *   - STEP: a step of each person's own (`step`, drawn once from the id, +/- 4 % at the same pace,
 *     so the cadence moves the other way): gaitProfile's own draw moves an adult's cadence under
 *     1 %, where healthy adults spread over several steps a minute (Oberg et al. 1993), and people
 *     of one sex and age who set off on one beat stayed in step (5 of 39 neighbour pairs in a crowd
 *     of 40 that set off together; 2 with it, tools/test_human_bearing.mjs). Wider than 4 % a girl
 *     of eight's knee comes out of push-off faster than test_human_gait.mjs allows a frame at 120 Hz.
 *     Grown people only, for now: moved by it, a boy of eight going down Kimball's stoop brushes a
 *     nosing with his swinging shoe for a frame up to 69 mm deep at some steps (46 mm on dev at
 *     others, the gate allows 50; tools/test_human_ground_trace.mjs passes it at one pinned step).
 *     Children walk at their age's cadence for their height (CHILD_GAIT), which their heights spread.
 */
export const CARRIED = Object.freeze({
  stridePerShare: 0.08, speedPerShare: 0.15, handSpeed: 1.5, widthPerShare: 0.3, maxShare: 0.4, ease_s: 0.6,
  slope: Object.freeze({ stridePerGrade: 0.5, upSpeedPerGrade: 0.8, downFree: 0.05, downSpeedPerGrade: 0.5, maxGrade: 0.3, minStride: 0.85, minSpeed: 0.75, ease_s: 0.5,
    // The slope read off the ground walked (not the root's rise, which a stair smooths into a
    // ramp): its height every `read_m` of the way, over the last `span_m`; ground that rises more
    // than `riser` (rise over run) between two reads is a stair or a kerb, level for the step.
    read_m: 0.1, span_m: 1.0, minReads: 5, riser: 0.5 }),
  width: Object.freeze([0.8, 1.2]),
  step: Object.freeze([0.96, 1.04]),
});
/** How the walk changes for a load (`share` of body mass, `mode` as human-life.js MODE) and a `grade`. */
export function carriedWalk({ share = 0, mode = null, grade = 0 } = {}, out = {}) {
  const C = CARRIED, S = C.slope;
  const m = clamp(Number.isFinite(share) ? share : 0, 0, C.maxShare);
  const g = clamp(Number.isFinite(grade) ? grade : 0, -S.maxGrade, S.maxGrade);
  const slopeSpeed = g > 0 ? 1 - S.upSpeedPerGrade * g : 1 - S.downSpeedPerGrade * Math.max(0, -g - S.downFree);
  out.stride = (1 - C.stridePerShare * m) * Math.max(S.minStride, 1 - S.stridePerGrade * Math.abs(g));
  out.speed = (1 - C.speedPerShare * m * (mode === 'hand' ? C.handSpeed : 1)) * Math.max(S.minSpeed, slopeSpeed);
  out.width = 1 + C.widthPerShare * m;
  return out;
}

/** A periodic Catmull-Rom through a 21-point table at cycle fraction `c`. */
export function curveAt(table, c) {
  const x = mod1(c) * 20, i = Math.floor(x), t = x - i;
  const p = (k) => table[((k % 20) + 20) % 20];
  const p0 = p(i - 1), p1 = p(i), p2 = p(i + 1), p3 = p(i + 2);
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
}

const BONES = ['pelvis', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r', 'ball_l', 'ball_r'];
/**
 * T-3553: a stander pushed aside steps after the push: once it has saved up `from_m` (m) of push
 * its feet are planted where they were and it takes closing steps under itself (and again when
 * a foot is left `again_m` behind), up on the gait over `ease_s`; a move further than `jump_m` in
 * one frame is someone put somewhere else, not pushed.
 */
export const SHUFFLE = Object.freeze({ from_m: 0.05, jump_m: 0.4, again_m: 0.15, settle_m: 0.03, ease_s: 0.1 });
/**
 * T-4315 (People H30, the owner's audit 2026-12-15: "plant feet independently on real ground").
 * Each foot stands on the ground under it: a planted heel and ball on what the figure's own
 * ground query reads there (a tread, a kerb's top, the bank's slope), a landing on the ground
 * where it lands, a swinging toe clear of the ground it passes over. The hips come down as far
 * as a stance foot stands below the body's ground (the road's foot under a body already easing up
 * a plank walk's edge); within these limits of the body's ground (downM a grown leg's,
 * downOfHip of a child's hip height; upOfLeg of the leg) a foot is set on what it stands on, and
 * ground further off than foreignM past them (a wall's top, a floor through a door) is not its.
 * An even slope up to tiltMaxDeg lies under the sole; a steeper change is an edge, and the foot
 * stands flat on its higher side. Across the shoe (read sideM either side of its middle) it rolls
 * with the ground up to rollMaxDeg, is held there and lifted clear up to edgeDeg, and past that
 * stands flat on the higher side. landM: a swinging foot's landing is read again once it has
 * moved this far over the ground; aheadM: how far past its toe a swinging foot looks for a riser;
 * shortM: the most a landing is shortened to keep its toe (and toeM past its toe joint, the shoe's
 * tip) behind a riser.
 */
export const GROUND = Object.freeze({ downM: 0.3, downOfHip: 0.33, upOfLeg: 0.35, foreignM: 0.35, tiltMaxDeg: 16, rollMaxDeg: 20, edgeDeg: 40, sideM: 0.04, landM: 0.03, aheadM: 0.05, shortM: 0.12, toeM: 0.03 });
const SIDES = ['l', 'r'];
const OFFSET = { l: 0, r: 0.5 };
/**
 * T-4313 (People H28): the end of a swing. The landing the swing aims for is held in the
 * body's frame, so the foot used to arrive at the body's own pace: at 1.3-1.4 m/s it skimmed
 * 120-210 mm through the last 8 mm above the ground and then stopped dead in one frame (the
 * H04 replay's potawatomi_man_1812, right heel, 45 mm a 30 Hz frame at 1.4-1.7 mm up). From
 * `latch` of the swing on, the foot closes on where that landing will be in the world (the
 * body still has (1 - c) of a stride to cover), so its ground speed comes down to the plant's
 * by contact; `glide` keeps the heel above the ground by that share of its distance from the
 * spot (`cap` at most: the swing's clearance), so it comes down onto it rather than along it;
 * and the plant is made on that spot (the body-frame landing where the cycle turns, c = 1,
 * whichever frame the heel strikes in: T-4314), not wherever the body has carried the foot to. At the
 * other end, a foot leaving the ground starts from rest where it left (`release` of the swing
 * to gather pace), so the toe lifts off its spot instead of being drawn along it. The contact
 * point, the stride and the cadence are unchanged. tools/qa_human_landing.mjs.
 */
export const LANDING = Object.freeze({ latch: 0.7, glide: 0.35, cap: 0.012, glideIn: 0.25, release: 0.2,
  hold: 0.85, settle: 0.95, cornerGlide: 0.42, turnDegS: [100, 140], skewDeg: [1, 4], cornerS: 2 });
/*
 * T-4313 (H28, corners). The spot a swing closes on is forecast afresh each frame in the body's
 * frame, so it went wherever the body went: at a 90 degree corner (H29's walk: the body turning
 * about 220 degrees a second, and walking a little sideways while its heading catches up with
 * its way) the heel slid up to 20 mm a frame through the last 8 mm above the ground, 30-60 mm in
 * all, the shoe turning with the body as it came down. From `hold` of the swing on, the spot is
 * kept in the world and moved on only by what the forecast itself does (the body's walk along its
 * own heading, the stride and the sway), and the shoe keeps its heading in the world: the body's
 * turn and its sideways walk no longer carry them; from `settle` on it stays put. Walking
 * straight, the body goes along its own heading, and the spot is where the forecast puts it, as
 * before. `glide` (0.35, a descent of about 19 degrees) is a hair over the 1/3 the landing metric
 * counts as a skim: a short, slow stride (a maid gathering pace out of the corner) came down on
 * that floor and skimmed 12 mm; in a corner it is `cornerGlide` (0.42, about 23 degrees), the heel
 * coming down onto its spot over the last 29 mm of its way (under `cap`), with the knee no quicker
 * than before (the toddler's worst 120 Hz step, test_human_gait.mjs, 6.4 degrees against 7).
 * All of this is a corner's, weighed in by `cornerW` (0 to 1): the body turning faster than
 * `turnDegS` (degrees a second, from none to all of it), or walking askew of its heading by more
 * than `skewDeg` (degrees: at H29's corner the way turns first and the heading catches it up, so
 * this leads the turn), kept on for the steps out of the corner (fading over `cornerS` seconds,
 * while the walk gathers pace). Held on a straight walk, the settled spot stopped following the
 * forecast's last re-reads of the ground (a toe kept short of a stair's riser, the tread's
 * height): a boy going up Kimball's stoop came down 81 mm into a tread
 * (tools/test_human_ground_trace.mjs). A straight walk, a stair and a steady curve (the motion
 * comparison's 90 degree a second circle) land exactly as they did before H28's corners.
 */
/** T-4314: the most a leg's eased last stretch raises a heel about its ball (radians), and how
 * far that may move the ankle against the ease it takes: ballLift. */
const BALL_LIFT_MAX = 0.12, BALL_LIFT_AMP = 1.5;
/** T-4315 (H30): a planted foot further than this off the body's ground (m) is on another tread
 *  or a kerb's foot: out of the leg's reach, it lifts off its spot (solveLeg). */
const GROUND_LOW_M = 0.03;
const UP = Object.freeze(new THREE.Vector3(0, 1, 0));

function seedOf(id) {
  let h = 2166136261;
  for (const ch of `gait:${id}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return ((h >>> 0) % 10007) / 10007;
}
// T-4316 (H31): a person's own stream for the base (a hash of its own, so no other draw moves): a
// 32-bit key from the id, and a value in [-1, 1] from it.
function keyOf(text) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}
function unitHash(key, k) {
  let x = Math.imul((k | 0) ^ key, 0x9e3779b1);
  x ^= x >>> 15; x = Math.imul(x, 0x85ebca77); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae3d); x ^= x >>> 16;
  return (x >>> 0) / 2147483647.5 - 1;
}

/**
 * The walk of one figure. `profile` is gaitProfile's input ({ sex, age, height, skirt });
 * `height` is the person's own in metres (else the body's, as drawn). Returns null when
 * `scene` is not a body on the contract skeleton. It outlives a LOD swap: `bind(scene)`
 * attaches it to the new body and the walk goes on where it was. `ownStep: false` keeps the
 * population's step (CARRIED.step) for a walk baked once and shared by many people.
 */
export function createHumanGait({ id = 'human', scene = null, profile = {}, ownStep: personal = true } = {}) {
  const seed = seedOf(id);
  // T-4316 (H31): this person's own base (CARRIED.width) and step (CARRIED.step), what they carry
  // and the slope under them now (eased), and the walk's factors for those.
  const W = CARRIED.width, ST = CARRIED.step;
  const own = { width: W[0] + (W[1] - W[0]) * (unitHash(keyOf(`gait-width:${id}`), 0) + 1) / 2,
    // (`ownStep: false`: a walk baked once for every body of a kind, crowd-body.js's, keeps the
    // population's step; each far walker's own pace plays it back. A child under fifteen keeps the
    // step of their age and height (CHILD_GAIT), as CARRIED.step says why.)
    step: personal && !(profile.age < 15) ? ST[0] + (ST[1] - ST[0]) * (unitHash(keyOf(`gait-step:${id}`), 0) + 1) / 2 : 1 };
  const ownStep = (Q) => ({ ...Q, stride: Q.stride * own.step, cadence: Q.cadence / own.step,
    strideNorm: clamp(Q.strideNorm * own.step, 0.7, 1.15) });
  let P = ownStep(gaitProfile({ ...profile, seed }));
  const carriedNow = { share: 0, mode: null, grade: 0 };
  const carriedK = carriedWalk(carriedNow);
  function carryNow(load, grade, dt) {
    const share = load && Number.isFinite(load.share) ? clamp(load.share, 0, CARRIED.maxShare) : 0;
    carriedNow.share += (share - carriedNow.share) * (1 - Math.exp(-dt / CARRIED.ease_s));
    if (share > 0) carriedNow.mode = load.mode ?? null; else if (carriedNow.share < 1e-3) carriedNow.mode = null;
    const S = CARRIED.slope;
    if (grade != null) carriedNow.grade += (clamp(grade, -S.maxGrade, S.maxGrade) - carriedNow.grade) * (1 - Math.exp(-dt / S.ease_s));
    else if (mode !== 'walk') carriedNow.grade *= Math.exp(-dt / S.ease_s);
    carriedWalk(carriedNow, carriedK);
  }
  // T-4316 (H31): the ground's height along the way walked (CARRIED.slope.read_m apart), for the
  // slope: `s` the distance walked at each read, `h` the ground there (`fn`, read only when one is
  // due). Undefined between reads, null while too short, 0 over a stair or a kerb.
  const slopeReads = { s: [], h: [], walked: 0 };
  function slopeRead(ds, fn, x, z) {
    const S = CARRIED.slope, R = slopeReads;
    R.walked += ds;
    if (R.s.length && R.walked - R.s[R.s.length - 1] < S.read_m) return undefined;
    const h = fn(x, z);
    if (!Number.isFinite(h)) { R.s.length = 0; R.h.length = 0; return null; }
    R.s.push(R.walked); R.h.push(h);
    while (R.s.length > 2 && R.walked - R.s[1] >= S.span_m) { R.s.shift(); R.h.shift(); }
    const n = R.s.length;
    if (n < S.minReads) return null;
    for (let k = 1; k < n; k++) if (Math.abs(R.h[k] - R.h[k - 1]) > S.riser * Math.max(S.read_m, R.s[k] - R.s[k - 1])) return 0; // a stair, not a slope
    return (R.h[n - 1] - R.h[0]) / Math.max(1e-6, R.s[n - 1] - R.s[0]);
  }
  function slopeReset() { slopeReads.s.length = 0; slopeReads.h.length = 0; slopeReads.walked = 0; }
  let bones = {}, bound = false, body = null, held = {};
  const rest = {};                 // the bind pose in the body's own frame: { p, q } per bone
  const leg = { l: {}, r: {} };
  const right = new THREE.Vector3(-1, 0, 0), fwd = new THREE.Vector3(0, 0, 1);
  let unit = 1;                    // world metres per body unit (a person's height scales the body)

  /**
   * The bind pose in the body's frame, from the skin's inverse bind matrices (the clip has
   * moved the bones). Those live in the skin's own space, which for a quantised level is a
   * scale and an offset away from metres: the skeleton's root bone, which no walking or
   * standing clip moves, gives that map (as human-variation.js reads it).
   */
  let bindToBody = new THREE.Matrix4();
  function restPose(found, next) {
    let skel = null;
    next.traverse((o) => { if (!skel && o.isSkinnedMesh && o.skeleton?.bones?.includes(found.foot_l)) skel = o.skeleton; });
    if (!skel) return null;
    next.updateMatrixWorld(true);
    const inv = next.matrixWorld.clone().invert();
    bindToBody = inv.multiply(skel.bones[0].matrixWorld).multiply(skel.boneInverses[0]);
    const res = {}, m = new THREE.Matrix4(), sc = new THREE.Vector3();
    for (const n of BONES) {
      const i = skel.bones.indexOf(found[n]);
      if (i < 0) return null;
      const p = new THREE.Vector3(), q = new THREE.Quaternion();
      m.copy(skel.boneInverses[i]).invert().premultiply(bindToBody).decompose(p, q, sc);
      res[n] = { p, q };
    }
    return res;
  }

  // T-4367. A fresh walker used to scan the full skin twice, most of it
  // nowhere near either shoe. Read each influence once, keeping both sums
  // (a vertex can straddle the two sides) and the same bind-space bounds.
  function measureFeet(next) {
    const bounds = () => ({ minZ: Infinity, maxZ: -Infinity, minY: Infinity });
    const left = bounds(), right = bounds(), v = new THREE.Vector3();
    function take(b, ankle) {
      if (Math.abs(v.x - ankle.x) > 0.09) return;
      b.minZ = Math.min(b.minZ, v.z); b.maxZ = Math.max(b.maxZ, v.z); b.minY = Math.min(b.minY, v.y);
    }
    next.traverse((o) => {
      if (!o.isSkinnedMesh || !o.geometry?.attributes?.skinWeight) return;
      const { position: pos, skinIndex: si, skinWeight: sw } = o.geometry.attributes;
      const index = (name) => o.skeleton.bones.findIndex((b) => b.name === name);
      const lf = index('foot_l'), lb = index('ball_l'), rf = index('foot_r'), rb = index('ball_r');
      if (lf < 0 && lb < 0 && rf < 0 && rb < 0) return;
      for (let i = 0; i < pos.count; i++) {
        let l = 0, r = 0;
        for (let k = 0; k < 4; k++) {
          const j = si.getComponent(i, k);
          if (j === lf || j === lb) l += sw.getComponent(i, k);
          else if (j === rf || j === rb) r += sw.getComponent(i, k);
        }
        if (l < 0.6 && r < 0.6) continue;
        v.fromBufferAttribute(pos, i).applyMatrix4(o.bindMatrix).applyMatrix4(bindToBody);
        if (l >= 0.6) take(left, rest.foot_l.p);
        if (r >= 0.6) take(right, rest.foot_r.p);
      }
    });
    return { l: left, r: right };
  }

  function footShape({ minZ, maxZ, minY }, A, B) {
    const ok = Number.isFinite(minZ) && maxZ - minZ > 0.15 * Math.min(1, rest.pelvis.p.y / 0.95) && maxZ - minZ < 0.36 && minY < A.y;
    const sole = ok ? Math.max(0, minY) : 0;
    return {
      sole, length: ok ? maxZ - minZ : null,
      // T-4393. Pivot at the back edge so the pitched heel stays above ground.
      heel: new THREE.Vector3(A.x, sole, ok ? minZ : A.z - 0.06),
      ball: new THREE.Vector3(B.x, sole, B.z),
      toe: new THREE.Vector3(B.x, sole, ok ? maxZ - 0.01 : B.z + 0.07),
    };
  }

  function bind(next) {
    const found = {};
    next.traverse((o) => { if (o.isBone && BONES.includes(o.name)) found[o.name] = o; });
    if (!BONES.every((n) => found[n])) { bound = false; return false; }
    const r = restPose(found, next);
    if (!r) { bound = false; return false; }
    Object.assign(rest, r);
    const across = rest.thigh_r.p.clone().sub(rest.thigh_l.p).projectOnPlane(UP);
    if (!(across.lengthSq() > 1e-6)) { bound = false; return false; }
    right.copy(across.normalize());
    fwd.copy(UP).cross(right).normalize();
    const feetBounds = measureFeet(next);
    for (const s of SIDES) {
      const H = rest[`thigh_${s}`].p, K = rest[`calf_${s}`].p, A = rest[`foot_${s}`].p, B = rest[`ball_${s}`].p;
      const L = leg[s];
      L.side = s === 'l' ? 1 : -1;                 // +1 left: the figure's left is -right
      L.l1 = H.distanceTo(K); L.l2 = K.distanceTo(A);
      L.hipOff = H.clone().sub(rest.pelvis.p);
      L.thighBasis = restBasis(K.clone().sub(H).normalize());
      L.calfBasis = restBasis(A.clone().sub(K).normalize());
      L.shape = footShape(feetBounds[s], A, B);
      L.ankle = A.clone();
      L.ankleUp = A.y - L.shape.sole;
      L.hipHeight = H.y - L.shape.sole;
      // From the ankle to each pivot, flat, in the rest frame.
      L.toHeel = L.shape.heel.clone().sub(A);
      // The forefoot rocker turns about the toe joint itself (the toes stay flat under it).
      L.toBall = B.clone().sub(A);
      L.toToe = L.shape.toe.clone().sub(A);
    }
    held = {};
    for (const n of BONES) held[n] = { base: found[n].quaternion.clone(), out: new THREE.Quaternion(NaN, NaN, NaN, NaN) };
    held.__pos = { base: found.pelvis.position.clone(), out: new THREE.Vector3(NaN, NaN, NaN) };
    bones = found;
    body = next;
    next.updateMatrixWorld(true);
    unit = next.getWorldScale(new THREE.Vector3()).y || 1;
    // Stature from the hip joint's height (about 0.53 of it in adults), not the drawn box,
    // which a hat and its plumes would stretch.
    // T-3520: a child's hips sit lower in their height (about 0.44 of it at two, 0.51 by twelve),
    // and a small child is well under 0.8 m: read as an adult of 1.7 m, a toddler was given a
    // man's 1.3 m stride on legs 0.4 m long and walked on its knees.
    const young = Number.isFinite(profile.age) && profile.age < 15;
    const hipRatio = young ? 0.44 + 0.07 * clamp((profile.age - 2) / 10, 0, 1) : 0.53;
    const drawn = ((rest.thigh_l.p.y + rest.thigh_r.p.y) / 2 - leg.l.shape.sole) / hipRatio * unit;
    const least = young ? 0.5 : 0.8;
    const metres = Number.isFinite(profile.height) && profile.height > least ? profile.height : drawn > least ? drawn
      : young ? CHILD_GAIT.height[0] + (CHILD_GAIT.height[1] - CHILD_GAIT.height[0]) * clamp((profile.age - 1) / 6, 0, 1.6) : 1.7;
    P = ownStep(gaitProfile({ ...profile, height: metres, seed }));
    bound = true;
    return true;
  }

  // The clip's values are the base each frame; what this layer wrote last frame is not
  // (three's mixer writes a track only when its value changes).
  const rebase = () => {
    for (const n of BONES) {
      const h = held[n], q = bones[n].quaternion;
      if (q.equals(h.out)) q.copy(h.base); else h.base.copy(q);
    }
    const h = held.__pos, p = bones.pelvis.position;
    if (p.equals(h.out)) p.copy(h.base); else h.base.copy(p);
  };
  const settle = () => {
    for (const n of BONES) held[n].out.copy(bones[n].quaternion);
    held.__pos.out.copy(bones.pelvis.position);
  };

  // ---- state that survives a LOD swap ----
  let mode = 'idle';          // idle | walk | close
  let phase = 0.78, weight = 0, walked = 0, resume = null;
  let pelvisY = null, pelvisYV = 0, closeT = 0;
  // T-3520: where the body stood last frame (world), to tell the ground the walk covered from
  // a nudge (people kept apart, kept out of a wall) that moved the root as well.
  const lastAt = new THREE.Vector3(), nudge = new THREE.Vector3(), ahead = new THREE.Vector3();
  let hasLast = false;
  let closing = [];           // the closing steps still to take: side names
  // T-4314 (People H29): the foot that last came down (a stride's heel strike or a closing
  // step), so a walk set off again leads with the other one; and, set off again partway through
  // its closing steps, the pose it left them in, eased out of over RESTART_S.
  let lastDown = null, restart = 0;
  const RESTART_S = 0.15;
  // The restart spans frames and can outlive the bound model. Keep its
  // local pose with the gait, separate from the per-model mixer cache.
  const restartPose = {};
  // T-3553: a stander's push saved up (world, m), and whether the closing steps are a shuffle after one.
  const drift = new THREE.Vector3(), shove = new THREE.Vector3();
  let shuffling = false;
  const now = { yaw: 0, roll: 0, bob: 0, lateral: 0 };
  // T-3553: how fast the figure is going now (m/s, eased), its share of a run (0 walking, 1
  // running), the cycle's events and joint tables for that, and the stride it takes.
  let vNow = 0, run = 0, strideNow = P.stride;
  // T-4313: the share of the cycle's advance that is ground walked (not stepping round on the spot), eased.
  let groundShare = 1;
  // T-4314: the share of this frame's advance that was turning on the spot (not eased).
  let turnNow = 0;
  // T-4313 (corners): how far this frame's walk went along the body's own heading (world metres).
  let walkedOn = 0;
  // T-4313 (corners): how fast the body turns (rad/s, eased), its heading last frame, and how far
  // this is a corner (cornerW: 0 walking straight or on a steady curve, 1 at a street corner).
  let yawRate = 0, lastYaw = NaN, cornerW = 0;
  const holdA = new THREE.Vector3(), holdB = new THREE.Vector3();
  // T-4315 (H30): at a heel strike, how far (of a cycle) the body has walked past the cycle's turn.
  let strikeOver = 0;
  const ev = { stance: GAIT.stance, footFlat: GAIT.footFlat, heelOff: GAIT.heelOff, strikeDeg: GAIT.strikeDeg, toeOffDeg: GAIT.toeOffDeg, tilt: GAIT.pelvisTiltDeg };
  const tb = { hip: [...GAIT_CURVES.hip], knee: [...GAIT_CURVES.knee], ankle: [...GAIT_CURVES.ankle] };
  const runTb = { hip: new Array(21), knee: new Array(21), ankle: new Array(21) };
  let flight = null;          // in a run's flight: { y0, s } the pelvis's height at toe-off and the foot that left
  /** The cycle for a figure going `v` m/s with run share `r`: events, joint tables and stride. */
  function regime(v, r) {
    const st = runAt(RUN.stance, v);
    ev.stance = GAIT.stance + (st - GAIT.stance) * r;
    ev.footFlat = GAIT.footFlat + (RUN.footFlat - GAIT.footFlat) * r;
    ev.heelOff = GAIT.heelOff + (st * RUN.heelOffOfStance - GAIT.heelOff) * r;
    // Early walkers land with a flatter foot. Estimate the transition from a
    // flat landing to the adult rocker over CHILD_GAIT's age range.
    const [first, mature] = CHILD_GAIT.ages;
    const strike = GAIT.strikeDeg * clamp(((profile.age ?? mature) - first) / (mature - first), 0, 1);
    ev.strikeDeg = strike + (RUN.strikeDeg - strike) * r;
    ev.toeOffDeg = GAIT.toeOffDeg + (RUN.toeOffDeg - GAIT.toeOffDeg) * r;
    ev.tilt = GAIT.pelvisTiltDeg + (RUN.pelvisTiltDeg - GAIT.pelvisTiltDeg) * r;
    for (const j of ['hip', 'knee', 'ankle']) {
      const w = GAIT_CURVES[j], o = tb[j];
      if (r <= 0) { for (let k = 0; k < 21; k++) o[k] = w[k]; continue; }
      const q = runTable(j, v, runTb[j]);
      for (let k = 0; k < 21; k++) o[k] = w[k] + (q[k] - w[k]) * r;
    }
    const sw = walkStride(P, Math.min(v, 2.4)), sr = runStride(P, v);
    // T-4316 (H31): shorter under a load and on a slope.
    strideNow = Math.max(0.2, (sw + (sr - sw) * r) * carriedK.stride);
  }
  // T-4315 (H30): `heelG`/`ballG` are the world points under a planted heel and ball, at the
  // ground's height there (NaN when no ground was read); `landSp` the support the swing lands on.
  const foot = () => ({ stance: true, fromRest: false, plant: new THREE.Vector3(), facing: new THREE.Vector3(), yaw: 0, e0: new THREE.Vector3(), pitch0: 0, yaw0: 0, toe0: 0, u0: 0, lastC: 0, step: null, st: null, land: null,
    heelG: new THREE.Vector3(NaN, NaN, NaN), ballG: new THREE.Vector3(NaN, NaN, NaN), rightG: new THREE.Vector3(NaN, NaN, NaN),
    leftG: new THREE.Vector3(NaN, NaN, NaN), landSp: { h: 0, b: 0, tilt: 0, roll: 0 }, landAt: new THREE.Vector3(NaN, NaN, NaN),
    landShift: new THREE.Vector3(), left: new THREE.Vector3(),
    // T-4314 (with H28): where the closing swing last aimed to land, in the world, and whether it did.
    aim: new THREE.Vector3(), aimed: false,
    // T-4313 (corners): past LANDING.hold, the spot (world), last frame's forecast of it (body frame)
    // and the body's heading when the hold began (world).
    holding: false, settled: false, hold: new THREE.Vector3(), holdFresh: new THREE.Vector3(), holdFwd: new THREE.Vector3(),
    holdW: 0,
    // T-4314: where the ankle was drawn last frame (body frame) and how fast it was going, so a
    // swing cut short by a stop carries on into its closing step rather than stopping dead.
    was: new THREE.Vector3(NaN, NaN, NaN), vel: new THREE.Vector3(NaN, NaN, NaN) });
  const ground4 = (f) => [f.heelG, f.ballG, f.rightG, f.leftG];
  const feet = { l: foot(), r: foot() };

  // Scratch.
  const sceneM = new THREE.Matrix4(), sceneInv = new THREE.Matrix4(), sceneQ = new THREE.Quaternion(), sceneQInv = new THREE.Quaternion();
  const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), qh = new THREE.Quaternion(), qr = new THREE.Quaternion();
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), vh = new THREE.Vector3(), vh2 = new THREE.Vector3();
  const aimB = new THREE.Vector3();   // T-4314: a swing's last aim, in this frame's body
  const ballAt = new THREE.Vector3(), ballA = new THREE.Vector3(), qb = new THREE.Quaternion();   // T-4314: ballLift
  let ballReach = 0;
  const mA = new THREE.Matrix4(), mB = new THREE.Matrix4();
  const bend = new THREE.Vector3(), kneeAt = new THREE.Vector3(), reach = new THREE.Vector3();
  const along = new THREE.Vector3(), axis = new THREE.Vector3(), cross = new THREE.Vector3();
  const out = Object.fromEntries(BONES.map((n) => [n, new THREE.Quaternion()]));
  const pelvisPos = new THREE.Vector3();
  const poses = { l: { A: new THREE.Vector3() }, r: { A: new THREE.Vector3() } };
  const land = new THREE.Vector3(), endFk = new THREE.Vector3(), fk = new THREE.Vector3();

  /** The foot's turn: `yaw` about up after `pitch` (toes up +) about the body's right. */
  // T-4315 (H30): and `roll` about its own length (+ = its right edge down), on ground that falls across it.
  const qroll = new THREE.Quaternion(), qs = new THREE.Quaternion(), qt = new THREE.Quaternion();
  const footTurn = (target, pitch, yaw, roll = 0) => {
    target.setFromAxisAngle(UP, yaw).multiply(qr.setFromAxisAngle(right, pitch));
    return roll ? target.multiply(qroll.setFromAxisAngle(fwd, roll)) : target;
  };

  /**
   * The rolled foot's ankle, from its flat-foot ankle `A` and the pivot the roll is about.
   * T-4315 (H30): `sp` ({ h, b, tilt }, body frame) is the ground under the heel and the ball:
   * the pivot stands at its own ground and the sole lies along the slope (`tilt`, toes up +).
   */
  function rolled(s, A, pitch, yaw, target, sp = null) {
    const L = leg[s];
    const o = pitch >= 0 ? L.toHeel : L.toBall;   // the heel rocker, then the forefoot rocker
    footTurn(q1, pitch + (sp ? sp.tilt : 0), yaw, sp ? sp.roll : 0);
    q2.setFromAxisAngle(UP, yaw);
    // pivot = A + yaw(o); ankle = pivot + turn(-o)
    target.copy(o).applyQuaternion(q2).add(A).add(v3.copy(o).negate().applyQuaternion(q1));
    if (sp) target.y += pitch >= 0 ? sp.h : sp.b;
    return target;
  }
  /** The inverse: the flat-foot ankle whose roll by `pitch` (on `sp`) puts the ankle at `A`. */
  function unrolled(s, A, pitch, yaw, target, sp = null) {
    const L = leg[s];
    const o = pitch >= 0 ? L.toHeel : L.toBall;
    footTurn(q1, pitch + (sp ? sp.tilt : 0), yaw, sp ? sp.roll : 0);
    q2.setFromAxisAngle(UP, yaw);
    target.copy(A).sub(v3.copy(o).applyQuaternion(q2)).sub(v1.copy(o).negate().applyQuaternion(q1));
    if (sp) target.y -= pitch >= 0 ? sp.h : sp.b;
    return target;
  }

  // ---- T-4315 (H30): each foot on its own ground ----
  // The owner's ground query (world x, z -> world y), for this apply only; null keeps the
  // feet on the body's own ground (the figure's root), as before.
  let groundFn = null;
  const vg = new THREE.Vector3(), vg2 = new THREE.Vector3();
  const spScratch = { h: 0, b: 0, tilt: 0, roll: 0 }, spStand = { h: 0, b: 0, tilt: 0, roll: 0 }, spDeep = { h: 0, b: 0, tilt: 0, roll: 0 };
  /** How far below and above the body's own ground a foot is set (body units): the hips drop at
   *  most this far (the pelvis's clamp below), a step up is a stair's, and ground further off
   *  than FOREIGN_M past either is not this foot's (a wall's top, a floor through a door). */
  const groundDown = () => Math.min(GROUND.downM / unit, GROUND.downOfHip * rest.pelvis.p.y);
  const groundUp = (s) => GROUND.upOfLeg * (leg[s].l1 + leg[s].l2);
  // T-4315 (H30): `whole` (where a foot lands and stands): the ground it stands on at its own
  // height, so long as it is this foot's (not past the foreign margin). Held to the limits about
  // the body, a foot landing two treads up a stoop ahead of a body still easing up to it was set
  // into its tread (18 mm), and a foot left two treads above a body going down sank into its own
  // as the body went on down (40-55 mm). `kept`: a planted foot's ground, read (and found its)
  // when it was planted, however far the body has gone since; one the leg cannot then reach
  // lifts off it (solveLeg).
  let whole = false, kept = false;
  function groundReach(s, d) {
    if (!Number.isFinite(d)) return 0;
    if (kept) return d;
    const lo = groundDown(), hi = groundUp(s), far = GROUND.foreignM / unit;
    if (d < -lo - far || d > hi + far) return 0;
    return whole ? d : clamp(d, -lo, hi);
  }
  /** The body-frame height of the world point (x, y, z): the ground read under a foot. */
  const localY = (x, y, z) => vg.set(x, y, z).applyMatrix4(sceneInv).y;
  /** The ground (world y) under the body-frame point `p`, or NaN. */
  function groundUnder(p) {
    vg.copy(p).applyMatrix4(sceneM);
    const y = groundFn(vg.x, vg.z);
    return Number.isFinite(y) ? y : NaN;
  }
  /** Heel and ball heights to one support: an even slope up to GROUND.tiltMaxDeg lies along it;
   *  more is an edge (a tread's nosing, a kerb), and the foot stands flat on the higher side. */
  function shapeSupport(s, dh, db, dr, dl, out) {
    const L = leg[s];
    const span = Math.max(1e-3, Math.hypot(L.toBall.x - L.toHeel.x, L.toBall.z - L.toHeel.z));
    const h = groundReach(s, dh), b = groundReach(s, db);
    if (Math.abs(b - h) <= span * Math.tan(GROUND.tiltMaxDeg * DEG)) { out.h = h; out.b = b; out.tilt = Math.atan2(b - h, span); }
    else { out.h = out.b = Math.max(h, b); out.tilt = 0; }
    // Across the foot: rolled to an even fall, as far as the ankle turns; steeper, rolled that far
    // and lifted clear on its high side; an edge along it (a kerb under half the shoe): flat on top.
    const w = GROUND.sideM / unit, fall = Number.isFinite(dr) && Number.isFinite(dl) ? dl - dr : 0;
    const t = Math.abs(fall) / (2 * w), tMax = Math.tan(GROUND.rollMaxDeg * DEG);
    let lift = 0;
    if (t <= tMax) out.roll = Math.atan(fall / (2 * w));
    else if (t <= Math.tan(GROUND.edgeDeg * DEG)) { out.roll = Math.sign(fall) * GROUND.rollMaxDeg * DEG; lift = (t - tMax) * w; }
    else {
      // A diagonal nosing can cross both pairs of samples. The heel or
      // ball may already rest on the upper tread. Count its rise once.
      out.roll = 0;
      lift = Math.max(0, groundReach(s, Math.max(dr, dl)) - Math.max(out.h, out.b));
    }
    out.h += lift; out.b += lift;
    return out;
  }
  /** The body-frame ground heights under a flat foot at `A`, turned `yaw`: heel, ball, then the
   *  mid-foot's right and left edges (GROUND.sideM out). NaN where unread. */
  const under4 = [0, 0, 0, 0];
  function readUnder(s, A, yaw) {
    const L = leg[s];
    q2.setFromAxisAngle(UP, yaw);
    for (let k = 0; k < 4; k++) {
      if (k < 2) vg2.copy(k ? L.toBall : L.toHeel);
      else vg2.copy(L.toHeel).add(L.toBall).multiplyScalar(0.5).addScaledVector(right, (k === 2 ? 1 : -1) * GROUND.sideM / unit);
      vg2.applyQuaternion(q2).add(A);
      const y = groundUnder(vg2);
      under4[k] = Number.isFinite(y) ? localY(vg.x, y, vg.z) : NaN;
    }
    if (!Number.isFinite(under4[0])) under4[0] = under4[1];
    if (!Number.isFinite(under4[1])) under4[1] = under4[0];
    return under4;
  }
  /**
   * A foot set down on a tread with a riser just ahead of its toe (a stoop's riser under the shoe's
   * tip) lands that much shorter, the toe behind the riser, as a foot finds its tread (its heel off
   * the tread's back if need be); where the ball would come off, a little longer, the ball over the
   * riser's nosing and the heel off the back (the support, `sp`, read again there). `out`: the shift (body frame), zero
   * where no riser is under the shoe or neither fits within GROUND.shortM.
   */
  const vfit = new THREE.Vector3();
  function toeShort(s, A, yaw, sp, out) {
    out.set(0, 0, 0);
    const L = leg[s], rise = 0.02 / unit, gap = GROUND.toeM / unit, most = GROUND.shortM / unit;
    const tip = L.toToe.z - L.toBall.z + gap, heel = L.toHeel.z - L.toBall.z;
    const top = Math.max(sp.h, sp.b);
    const above = (d) => {
      q2.setFromAxisAngle(UP, yaw);
      vg2.copy(L.toBall).addScaledVector(fwd, d).applyQuaternion(q2).add(A);
      const y = groundUnder(vg2);
      return Number.isFinite(y) ? groundReach(s, localY(vg.x, y, vg.z)) - top : 0;
    };
    // T-4315 (H30): going down, a shoe across a tread's nosing (its heel on the tread above, its
    // ball out over the one below) stood flat on the higher side, the forefoot in the air and the
    // heel through the nosing as the body came down (43 mm, a child's foot on Kimball's stoop). It
    // lands wholly on one tread: on, its heel past the nosing; or back, its ball behind it (the
    // toes over the edge, as on a stair), whichever is the shorter move within GROUND.shortM.
    const rear = heel - gap;
    if (above(rear) > -rise && above(0) < -rise && !(above(rear) > rise)) {
      let lo = rear, hi = 0;
      for (let k = 0; k < 7; k++) { const m = (lo + hi) / 2; if (above(m) < -rise) hi = m; else lo = m; }
      const on = hi - rear + 0.005 / unit, back = gap - lo;
      const dir = vfit.set(0, 0, 0).add(fwd).applyQuaternion(q2.setFromAxisAngle(UP, yaw));
      const backOk = back <= most && !(above(rear - back) > rise);
      if (on <= most && (!backOk || on <= back)) out.copy(dir).multiplyScalar(on);
      else if (backOk) out.copy(dir).multiplyScalar(-back);
      else return out;
      supportAt(s, vfit.copy(A).add(out), yaw, sp);
      return out;
    }
    // T-4315 (H30): going down, the heel on the tread but its back in the riser it has just come
    // over (a maid's heel 146 mm into Kimball's stoop as it struck): on, just clear of it.
    if (above(rear) > rise && !(above(heel) > rise)) {
      let lo = rear, hi = heel;
      for (let k = 0; k < 7; k++) { const m = (lo + hi) / 2; if (above(m) > rise) lo = m; else hi = m; }
      const on = hi - rear + 0.005 / unit;
      if (on > most || above(tip + on) > rise) return out;
      out.set(0, 0, 0).add(fwd).applyQuaternion(q2.setFromAxisAngle(UP, yaw)).multiplyScalar(on);
      supportAt(s, vfit.copy(A).add(out), yaw, sp);
      return out;
    }
    if (!(tip > 0) || !(above(tip) > rise) || above(heel) > rise) return out;
    // The riser: the first rise along the shoe, heel to tip.
    let lo = above(0) > rise ? heel : 0, hi = lo === heel ? 0 : tip;
    for (let k = 0; k < 7; k++) { const m = (lo + hi) / 2; if (above(m) > rise) hi = m; else lo = m; }
    const dir = vfit.set(0, 0, 0).add(fwd).applyQuaternion(q2.setFromAxisAngle(UP, yaw));
    // Shorter: the tip behind it, the ball still on this tread (the heel may hang off its back, as
    // on a stair).
    const back = tip - lo;
    if (back <= most && !(above(-back) < -rise)) return out.copy(dir).multiplyScalar(-back);
    // Longer: the ball onto the tread above, a toe's margin past its nosing.
    const on = lo + gap;
    if (on > 0 && on <= most) {
      out.copy(dir).multiplyScalar(on);
      supportAt(s, vfit.copy(A).add(out), yaw, sp);
    }
    return out;
  }
  /** The support under a flat foot whose ankle is at `A` (body frame), turned `yaw`; null without ground. */
  function supportAt(s, A, yaw, out) {
    if (!groundFn) return null;
    const [dh, db, dr, dl] = readUnder(s, A, yaw);
    return shapeSupport(s, dh, db, dr, dl, out);
  }
  /** A planted foot's support now, from the ground read when it was planted (it does not move). */
  function plantedSupport(s, out) {
    const f = feet[s];
    if (!groundFn || !Number.isFinite(f.heelG.y)) return null;
    kept = true;
    shapeSupport(s, localY(f.heelG.x, f.heelG.y, f.heelG.z), localY(f.ballG.x, f.ballG.y, f.ballG.z),
      localY(f.rightG.x, f.rightG.y, f.rightG.z), localY(f.leftG.x, f.leftG.y, f.leftG.z), out);
    kept = false;
    return out;
  }

  /** The swing's curves at cycle `c`: the ankle relative to its hip, and the foot's pitch. */
  function swingFK(s, c, target) {
    const L = leg[s];
    const a = (curveAt(tb.hip, c) - ev.tilt) * DEG;
    const k = curveAt(tb.knee, c) * DEG;
    target.set(0, 0, 0)
      .addScaledVector(fwd, L.l1 * Math.sin(a) + L.l2 * Math.sin(a - k))
      .addScaledVector(UP, -(L.l1 * Math.cos(a) + L.l2 * Math.cos(a - k)));
    return (a - k) + curveAt(tb.ankle, c) * DEG;
  }

  /**
   * Where the ankle is at heel strike, relative to the pelvis then (body frame): as far
   * ahead of the hip as the curves put it (thigh forward, knee nearly straight), in
   * proportion to how long this person's stride is for their leg, close to the line of
   * travel. The rest of the stance's ground passes behind the hip.
   */
  function landing(s, target, sp = null) {
    const L = leg[s], stride = strideNow / unit;
    swingFK(s, 0, v2);
    // A walk's step against the measured walkers' for this leg; a run's against the measured
    // runners' at this speed for this height (the curves are theirs).
    const walkK = clamp(stride / (1.566 * L.hipHeight), 0.8, 1.2);
    const runK = clamp(strideNow / Math.max(0.5, runAt(RUN.strideOverHeight, vNow) * P.height), 0.8, 1.2);
    const ahead = v2.dot(fwd) * (walkK + (runK - walkK) * run);
    v1.set(0, 0, 0)
      .addScaledVector(right, -L.side * (P.stepWidth * own.width * carriedK.width * (1 + (RUN.stepWidth - 1) * run) / unit) / 2)
      .addScaledVector(fwd, ahead);
    v1.y = L.shape.sole + L.ankleUp - rest.pelvis.p.y;
    // T-4315 (H30): set down on the ground where it lands (`sp`: read by swingPose this frame).
    rolled(s, v1, ev.strikeDeg * DEG, L.side * GAIT.toeOutDeg * DEG, target, sp);
    // The roll about the heel draws the ankle back: put it where the curves have it.
    return target.addScaledVector(fwd, ahead + L.hipOff.dot(fwd) - target.dot(fwd));
  }

  /** The hip joint now (body frame), from the pelvis's place and turn. */
  const hipNow = (s, target) => target.copy(leg[s].hipOff)
    .applyQuaternion(qh.setFromAxisAngle(UP, now.yaw).multiply(q2.setFromAxisAngle(fwd, now.roll))).add(pelvisPos);

  const groundAnkle = (s) => leg[s].shape.sole + leg[s].ankleUp;

  // T-4393. Blended foot and toe weights put the sole contact patch
  // 3.5 mm past the ball pivot. Release its support as the toes lift.
  const soleRise = bend => 0.0035 * Math.sin(bend);

  /** A planted foot at cycle `c`: heel rocker, flat, then up over the ball. */
  function stancePose(s, c, pose) {
    const f = feet[s];
    let pitch = 0;
    if (c < ev.footFlat) pitch = ev.strikeDeg * DEG * (1 - smooth(c / ev.footFlat));
    else if (c > ev.heelOff) {
      // T-4393. Start the heel rise earlier in the roll to reduce angular
      // speed at release, keeping the same contact times and toe-off angle.
      const t = clamp((c - ev.heelOff) / (ev.stance - ev.heelOff), 0, 1);
      pitch = ev.toeOffDeg * DEG * t * t * (1 + 0.7 * (1 - run) * (1 - t));
    }
    // T-3904: the shoe's heading is planted in the world too. Holding only the ankle
    // while retaining a body-relative yaw turned the sole with every change of heading.
    v1.copy(f.facing).applyQuaternion(sceneQInv);
    const yaw = Math.atan2(v1.x, v1.z);
    // Planted in the world across the ground; its height rides the figure's (steps, slopes).
    v2.copy(f.plant).applyMatrix4(sceneInv);
    v2.y = groundAnkle(s);
    // T-4315 (H30): on the ground under this foot, not the body's: a tread, a kerb, a slope.
    const sp = plantedSupport(s, spStand);
    rolled(s, v2, pitch, yaw, pose.A, sp);
    pose.pitch = pitch + (sp ? sp.tilt : 0); pose.yaw = yaw; pose.toe = pitch < 0 ? -pitch : 0; pose.roll = sp ? sp.roll : 0;
    pose.onBall = pitch < 0 ? 1 : 0;   // T-4314: heel up, the ball and toes on the ground
    pose.low = sp ? -Math.min(sp.h, sp.b) : 0;   // T-4315: how far below the body's ground it stands (- above)
    pose.A.y += soleRise(pose.toe);
    return pose;
  }

  /**
   * Plant a foot whose ankle is at `A` (body frame) rolled by `pitch` (its rocker's, without the
   * ground's tilt), turned `yaw`, standing on `sp` (the support it was posed on, or null: flat on
   * the body's ground). T-4315 (H30): the ground under its heel and ball is read once, here.
   */
  const plantShift = new THREE.Vector3();
  function plantAt(s, A, pitch, yaw, sp = null) {
    const f = feet[s];
    unrolled(s, A, pitch, yaw, v2, sp);
    // Rolled flat about its heel the foot reaches further than the swing's landing: a toe then
    // into a riser sets the foot down off it (a centimetre or two, unseen; a toe in stone is not).
    if (sp && groundFn && toeShort(s, v2, yaw, sp, plantShift).lengthSq() > 0) v2.add(plantShift);
    f.plant.copy(v2).applyMatrix4(sceneM);
    f.facing.set(Math.sin(yaw), 0, Math.cos(yaw)).applyQuaternion(sceneQ);
    f.yaw = yaw;
    for (const g of ground4(f)) g.set(NaN, NaN, NaN);
    if (!groundFn) return;
    v2.y = groundAnkle(s);
    const d = readUnder(s, v2, yaw), L = leg[s];
    // T-4315: this foot's ground (a wall's top is not), at its own height, and kept.
    whole = true;
    for (let k = 0; k < 4; k++) if (Number.isFinite(d[k])) d[k] = groundReach(s, d[k]);
    whole = false;
    q2.setFromAxisAngle(UP, yaw);
    // Kept as world points, so a deck under way carries them and a nudge moves them.
    ground4(f).forEach((g, k) => {
      if (k < 2) vg2.copy(k ? L.toBall : L.toHeel);
      else vg2.copy(L.toHeel).add(L.toBall).multiplyScalar(0.5).addScaledVector(right, (k === 2 ? 1 : -1) * GROUND.sideM / unit);
      vg2.applyQuaternion(q2).add(v2).setY(Number.isFinite(d[k]) ? d[k] : NaN);
      if (Number.isFinite(vg2.y)) g.copy(vg2.applyMatrix4(sceneM));
    });
    // One end unread: both on the other's height. Neither: flat on the body's ground.
    if (!Number.isFinite(f.heelG.y)) f.heelG.copy(f.ballG);
    if (!Number.isFinite(f.ballG.y)) f.ballG.copy(f.heelG);
  }

  /** Begin a swing at cycle `c` from the body-frame ankle `A` (rolled `pitch`, turned `yaw`). */
  function beginSwing(s, A, pitch, yaw, c, toe = pitch < 0 ? -pitch : 0) {
    const f = feet[s];
    f.stance = false; f.aimed = false; f.holding = false; f.settled = false;
    // T-3553: the swing keeps the toe-off it began at, so a walk turning to a run (or back)
    // under way never jumps a foot in the air back to where it left the ground.
    f.st = Math.min(c, ev.stance);
    f.u0 = clamp((c - f.st) / (1 - f.st), 0, 0.95);
    const fkPitch = swingFK(s, c, fk);
    f.e0.copy(A).sub(hipNow(s, vh)).sub(fk);
    f.pitch0 = pitch - fkPitch;
    f.yaw0 = yaw;
    f.toe0 = toe;
    f.left.copy(A).applyMatrix4(sceneM);   // T-4313: where it left the ground, in the world
  }

  /**
   * T-4313 (corners): the forecast landing `vh2` (body frame), held in the world (LANDING.hold): moved
   * on by the walk along the body's heading and by the forecast's own change, then put back in
   * `vh2`; and the shoe's heading turned back by what the body has turned since the hold began.
   * Both as far as this is a corner (`cornerW`); not at all walking straight.
   */
  function holdLanding(f, pose, u) {
    const w = cornerW;
    if (f.settled) { /* kept still */ }
    else if (!f.holding) {
      if (!(w > 0)) return;   // walking straight: the forecast, as before
      f.holding = true;
      f.hold.copy(vh2).applyMatrix4(sceneM);
      f.holdFwd.copy(fwd).applyQuaternion(sceneQ).setY(0);
    } else {
      holdA.copy(fwd).applyQuaternion(sceneQ).setY(0);
      if (holdA.lengthSq() > 1e-12) f.hold.addScaledVector(holdA.normalize(), walkedOn);
      f.hold.add(holdA.copy(vh2).applyMatrix4(sceneM)).sub(holdB.copy(f.holdFresh).applyMatrix4(sceneM));
    }
    f.holdFresh.copy(vh2);
    if (u >= LANDING.settle) f.settled = true;
    holdA.copy(f.hold).applyMatrix4(sceneInv);
    if (!(Math.hypot(holdA.x - vh2.x, holdA.z - vh2.z) < 0.25 * strideNow / unit)) { f.holding = false; f.settled = false; return; }
    // As far as this is a corner (`cornerW`); the rest of the way, the forecast.
    f.holdW = w;
    vh2.x += (holdA.x - vh2.x) * w; vh2.z += (holdA.z - vh2.z) * w;
    holdA.copy(f.holdFwd).applyQuaternion(sceneQInv);
    const turned = Math.atan2(holdA.x, holdA.z) - Math.atan2(fwd.x, fwd.z);
    if (Math.abs(turned) > 1e-9) pose.yaw += (turned - 2 * Math.PI * Math.round(turned / (2 * Math.PI))) * w;
  }

  /** A foot in the air at cycle `c`: the curves, corrected to leave and land where it must. */
  function swingPose(s, c, pose) {
    const f = feet[s], L = leg[s], A = pose.A;
    pose.onBall = 0;
    const st0 = f.st ?? ev.stance, u = clamp((c - st0) / (1 - st0), 0, 1);
    const m = smooth((u - f.u0) / Math.max(1e-3, 1 - f.u0));
    // T-4393. Ease the knee and ankle out of push-off together, catching
    // up by 40% of swing. Keep a partial first step on its sampled curve.
    const walk = f.u0 === 0 ? 1 - run : 0;
    const fkPitch = swingFK(s, c - 0.18 * walk * (c - st0) * (1 - smooth(u / 0.4)), A);
    const H = hipNow(s, vh);
    // T-4315 (H30): the ground where this foot will land, read under its flat landing place.
    let lsp = null;
    if (groundFn) {
      // Read again once the landing has moved GROUND.landM over the ground (every frame or two).
      // T-4315 (H30): read where the foot will lie flat on the ground: rolled down about its heel
      // from the strike (where plantAt reads it and its toe meets a riser), and as far along as
      // the body still has to walk before the cycle turns (1 - c of a stride, as the latch aims
      // it) or, at the strike, back by the c it walked past it (`strikeOver`: where it is
      // planted). Read at the strike's ankle where the body stood that frame, the landing on
      // Kimball's stoop was shortened 4-5 cm too little or found its riser a frame's walk off:
      // the toe went into the riser above as the heel came down (74 mm) or stood in it (133 mm).
      const ahead = (1 - c - strikeOver) * strideNow / unit * (1 - run) * groundShare;
      landing(s, land).add(v1.set(pelvisPos.x, rest.pelvis.p.y, pelvisPos.z)).addScaledVector(fwd, ahead);
      unrolled(s, land, ev.strikeDeg * DEG, L.side * GAIT.toeOutDeg * DEG, land).setY(groundAnkle(s));
      vg2.copy(land).applyMatrix4(sceneM);
      // The landing goes on with the body to the last, so over the last quarter of the swing it is
      // read every frame (where the toe meets a riser is a centimetre's matter).
      if (u > 0.75 || !(Math.hypot(vg2.x - f.landAt.x, vg2.z - f.landAt.z) < GROUND.landM)) {
        f.landAt.copy(vg2);
        whole = true;
        supportAt(s, land, L.side * GAIT.toeOutDeg * DEG, f.landSp);
        toeShort(s, land, L.side * GAIT.toeOutDeg * DEG, f.landSp, f.landShift);
        whole = false;
      }
      lsp = f.landSp;
    } else { f.landSp.h = 0; f.landSp.b = 0; f.landSp.tilt = 0; f.landSp.roll = 0; f.landShift.set(0, 0, 0); }
    landing(s, land, lsp).add(v1.set(pelvisPos.x, rest.pelvis.p.y, pelvisPos.z)).add(f.landShift);
    (f.land ??= new THREE.Vector3()).copy(land);
    const endPitch = swingFK(s, 1, endFk);
    // e1 = land - H - FK(1): at c = 1 the ankle is at the landing. T-3553: running, the body is in
    // the air when the foot comes down, so the swing is measured from the hip as it will be at
    // the contact (as high as the leg, bent as the curves have it then, reaches the landing):
    // the foot rides down with the body and meets the ground just as it does.
    vh2.copy(H);
    if (run > 0) {
      const d0 = Math.sqrt(L.l1 * L.l1 + L.l2 * L.l2 + 2 * L.l1 * L.l2 * Math.cos(curveAt(tb.knee, 0) * DEG));
      const dx = land.x - H.x, dz = land.z - H.z;
      const atContact = land.y + Math.sqrt(Math.max(0, d0 * d0 - dx * dx - dz * dz));
      // T-4379. The pelvis here is still at rest height. Keeping its full
      // offset until impact dropped the ankle 6 cm in a single running
      // frame. Ease it away on the descent so FK ends at the actual plant.
      vh2.y += (atContact - H.y) * run * (1 - smooth((u - 0.72) / 0.28));
    }
    A.add(H).addScaledVector(f.e0, 1 - m).add(v1.copy(land).sub(vh2).sub(endFk).multiplyScalar(m));
    A.y -= soleRise(f.toe0) * smooth((u - f.u0) / 0.12) * (1 - m);
    let pitch = fkPitch + f.pitch0 * (1 - m) + (ev.strikeDeg * DEG + f.landSp.tilt - endPitch) * m;
    const yawEnd = L.side * GAIT.toeOutDeg * DEG;
    pose.yaw = f.yaw0 + (yawEnd - f.yaw0) * smooth(u * 1.5);
    pose.toe = f.toe0 * (1 - smooth(u / 0.3));
    // The walking shoe rolls back to level from toe-off. Avoid a second
    // dip when the knee flexes fastest, especially on short legs.
    const release = ev.toeOffDeg * DEG * (1 - smooth(u / 0.6));
    pitch += Math.max(0, release - pitch) * walk;
    pose.pitch = pitch;
    // T-4313 (H28). Release: the foot leaves its place in the world at the ground's speed (none)
    // and gathers pace over the first `release` of the swing, rather than starting off at once.
    const tr = (u - f.u0) / LANDING.release;
    if (tr < 1 && run < 1) {
      vh2.copy(f.left).applyMatrix4(sceneInv);
      const p = (tr <= 0 ? 0 : tr * (2 - tr)) + (1 - (tr <= 0 ? 0 : tr * (2 - tr))) * run;
      A.x = vh2.x + (A.x - vh2.x) * p;
      A.z = vh2.z + (A.z - vh2.z) * p;
      // T-4314: still held on its ball where it left the ground (heel up, toes flat), let go
      // with the hold.
      pose.onBall = 1 - p;
    }
    // T-4316 (H31). A first step from standing lifts a foot that is under the hip, not behind it,
    // so the swing's lift folds the knee further than a walking swing ever does (a toddler's to
    // 75 deg, which reads as kneeling). It is lifted no higher than the cycle's own deepest swing
    // knee lets it; where its first step falls in the cycle (a person's own step moves it) no
    // longer decides how far the knee folds.
    if (f.u0 > 0 && run < 1) {
      let kMax = 0;
      for (let i = 0; i < 21; i++) if (tb.knee[i] > kMax) kMax = tb.knee[i];
      const dMin = Math.sqrt(L.l1 * L.l1 + L.l2 * L.l2 + 2 * L.l1 * L.l2 * Math.cos(kMax * DEG));
      const dx = A.x - H.x, dz = A.z - H.z, across = dx * dx + dz * dz, dy = A.y - H.y;
      if (dy < 0 && across + dy * dy < dMin * dMin && across < dMin * dMin) {
        A.y += (H.y - Math.sqrt(dMin * dMin - across) - A.y) * (1 - run);
      }
    }
    // T-4313 (H28). Terminal swing: the foot's ground speed comes down to the plant's.
    const tl = (u - LANDING.latch) / (1 - LANDING.latch);
    const k = (1 - run) * groundShare;
    f.aimed = false;
    if (tl > 0 && k > 0) {
      // The landing as it will lie in the world, in this frame: `land` as it will be when the
      // cycle turns (c = 1), the ground still to walk (1 - c of a stride) ahead of where it is now.
      // T-4314 (with H29): not as it will be in whichever frame the heel strikes, `over` of a cycle
      // past c = 1: that put each plant a frame's walk further on by chance (up to 4% of a stride at
      // 30 Hz), and its forecast of `over` failed where the cycle ends in a turn on the spot.
      vh2.copy(land).addScaledVector(fwd, (1 - c) * strideNow / unit * k);
      // T-4313 (corners): held in the world past LANDING.hold (above), let go if the body is a
      // quarter stride off it (as the pivot's guard at the strike).
      if (u >= LANDING.hold) holdLanding(f, pose, u);
      f.aim.copy(vh2).applyMatrix4(sceneM); f.aimed = true;
      const q = 1 - (tl > 1 ? 1 : tl * tl);   // the remaining way, closed with no jerk at the latch
      A.x += (vh2.x + (A.x - vh2.x) * q - A.x) * k;
      A.z += (vh2.z + (A.z - vh2.z) * q - A.z) * k;
      // Down onto the spot, not along the ground: the heel's height at this pitch.
      const r = Math.hypot(A.x - vh2.x, A.z - vh2.z);
      const heel = L.toHeel.y * Math.cos(pitch) + L.toHeel.z * Math.sin(pitch);
      const glide = LANDING.glide + (LANDING.cornerGlide - LANDING.glide) * cornerW;   // T-4313 (corners)
      const g = L.shape.sole + Math.min(glide * r, LANDING.cap) - heel;
      if (A.y < g) A.y += (g - A.y) * smooth(tl / LANDING.glideIn) * k;
    }
    // Never through the ground: the heel, the ball's sole and the toe tip (bent up by
    // what is left of the push-off) stay above it, eased in after toe-off and out before
    // the heel strikes so the clearance never jumps.
    const descend = 0.74 + 0.08 * run;
    const ease = smooth(u / 0.15) * (1 - smooth((u - descend) / (0.96 - descend)));
    if (ease > 0) {
      // T-3520, T-4379. First lift the toes, then the ankle. Invert the
      // height after pitch, y cos(p) + z sin(p), for the ball and bent
      // toe tip. Searching in 3 degree steps made the foot jerk mid-air.
      const toeY = L.toToe.y - L.toBall.y, toeZ = L.toToe.z - L.toBall.z;
      const sinT = Math.sin(pose.toe), cosT = Math.cos(pose.toe);
      const tipY = L.toBall.y + toeY * cosT + toeZ * sinT;
      const tipZ = L.toBall.z + toeZ * cosT - toeY * sinT;
      // T-4315 (H30): clear of the ground under the heel, the ball and the toe as they pass, and
      // of a riser just ahead of the toe (eased like the rest); under the shoe itself the sole
      // never goes through it, eased or not (a stair's nosing under the heel going down).
      let under = 0, underShoe = -Infinity;
      if (groundFn) {
        q2.setFromAxisAngle(UP, pose.yaw);
        under = -Infinity;
        // T-4315 (H30): and the back of the heel, a toe's margin behind the heel joint (going down
        // a stair, the heel cut through the nosing it was leaving, 70-100 mm for a frame); and, read
        // under the shoe as it is turned, its toes (bent by what is left of the push-off): a foot
        // leaving a tread going down reached its toes, read flat, out over the tread below, while
        // they were still over the one it left (32 mm through it).
        // Leaving its tread the shoe is still over it, at its own height however far the body has
        // gone on down (`whole`): held to the limits about the body, a boy's heel cut 53 mm into
        // the nosing it was leaving, two treads above him.
        whole = u < 0.5;
        for (let k = 0; k < 6; k++) {
          if (k < 3) vg2.copy(k === 0 ? L.toHeel : k === 1 ? L.toBall : L.toToe).applyQuaternion(q2);
          else if (k === 3) vg2.copy(L.toToe).addScaledVector(fwd, GROUND.aheadM / unit).applyQuaternion(q2);
          else if (k === 4) vg2.copy(L.toHeel).addScaledVector(fwd, -GROUND.toeM / unit).applyQuaternion(q2);
          else {
            vg2.copy(L.toToe).sub(L.toBall).applyQuaternion(footTurn(qt, pose.pitch + pose.toe, pose.yaw));
            vg2.add(vg.copy(L.toBall).applyQuaternion(footTurn(qs, pose.pitch, pose.yaw)));
          }
          vg2.add(A);
          const y = groundUnder(vg2);
          if (!Number.isFinite(y)) continue;
          const r = groundReach(s, localY(vg.x, y, vg.z));
          under = Math.max(under, r);
          if (k !== 3) underShoe = Math.max(underShoe, r);
        }
        whole = false;
        if (!Number.isFinite(under)) under = 0;
      }
      const clear = L.shape.sole + 0.012 + under;
      const minPitch = (y, z) => {
        const r = Math.max(1e-6, Math.sqrt(y * y + z * z));
        return Math.atan2(-y, z) + Math.asin(clamp((clear - A.y) / r, -1, 1));
      };
      const floorAt = (p, c = clear) => {
        const sn = Math.sin(p), cs = Math.cos(p);
        return c - Math.min(L.toHeel.y * cs + L.toHeel.z * sn, tipY * cs + tipZ * sn, -L.ankleUp * cs + L.toBall.z * sn);
      };
      let floor = floorAt(pitch);
      if (A.y < floor && pitch < 0) {
        const needed = Math.max(minPitch(tipY, tipZ), minPitch(-L.ankleUp, L.toBall.z));
        const lift = clamp(needed, pitch, Math.min(0, pitch + GAIT.clearToesDeg * DEG));
        pose.pitch += (lift - pitch) * ease;
        floor = floorAt(lift);
      }
      if (A.y < floor) A.y += (floor - A.y) * ease;
      if (Number.isFinite(underShoe)) A.y = Math.max(A.y, floorAt(pose.pitch, L.shape.sole + underShoe));
    }
    return pose;
  }

  // ---- T-4315 (H30): a stander's feet on the ground under them ----
  // Standing (the idle clip, the gait at rest), both feet were drawn on the level of the body's
  // own ground: on the 1812 river bank (20%) the uphill toe stood 20-70 mm in the bank and the
  // downhill heel off it. Each foot is now set on what its own ground query reads under it, as a
  // planted foot is (heel and ball along the slope, rolled across it, flat on a kerb's higher
  // side), the hips down as far as the lower foot stands below the body's ground, and the legs
  // reach it from the hips as the clip and the life layer left them (`stand`, after the life
  // layer: its weight shifts carry the hips over the feet as drawn), so the sway goes on. On level
  // ground it does nothing; the ground is read again only once the figure has moved or turned.
  // `unstand` (before the layers under it unwind) gives back what it wrote.
  let standW = 0, standKey = null, standOk = false, standUneven = false, standWrote = false, standAge = 0;
  /** flatM: a support nearer the body's ground than this is level; easeS: in and out; read again
   *  once moved moveM or turned turnDeg, or after againS (the clip may have moved a foot). */
  const STAND = Object.freeze({ flatM: 0.002, easeS: 0.25, moveM: 0.01, turnDeg: 1, againS: 1 });
  const STAND_BONES = ['thigh_l', 'calf_l', 'foot_l', 'ball_l', 'thigh_r', 'calf_r', 'foot_r', 'ball_r'];
  const stood = Object.fromEntries(STAND_BONES.map((n) => [n, { base: new THREE.Quaternion(), out: new THREE.Quaternion() }]));
  const stoodPos = { base: new THREE.Vector3(), out: new THREE.Vector3() };
  const stand = { l: { sp: { h: 0, b: 0, tilt: 0, roll: 0 }, yaw: 0 }, r: { sp: { h: 0, b: 0, tilt: 0, roll: 0 }, yaw: 0 } };
  const qP = new THREE.Quaternion(), qF = new THREE.Quaternion(), qC = new THREE.Quaternion(), qT = new THREE.Quaternion(), qY = new THREE.Quaternion();
  const vA = new THREE.Vector3(), vH = new THREE.Vector3(), vT = new THREE.Vector3(), vO = new THREE.Vector3();
  const standLocal = (child, parent, target) => target.copy(parent).invert().multiply(child);
  /** Read the ground under each standing foot (body frame, as it is drawn); true if it is not level. */
  function standRead() {
    let uneven = false;
    const lim = STAND.flatM / unit;
    for (const s of SIDES) {
      const st = stand[s];
      vA.setFromMatrixPosition(bones[`foot_${s}`].matrixWorld).applyMatrix4(sceneInv);
      qF.copy(sceneQInv).multiply(bones[`foot_${s}`].getWorldQuaternion(qT)).multiply(qC.copy(rest[`foot_${s}`].q).invert());
      vO.set(0, 0, 1).applyQuaternion(qF);
      st.yaw = Math.atan2(vO.x, vO.z);
      vA.y = groundAnkle(s);
      const [dh, db, dr, dl] = readUnder(s, vA, st.yaw);
      shapeSupport(s, dh, db, dr, dl, st.sp);
      if (Math.abs(st.sp.h) > lim || Math.abs(st.sp.b) > lim || Math.abs(Math.tan(st.sp.roll)) * GROUND.sideM / unit > lim) uneven = true;
    }
    return uneven;
  }
  function standPose(dt, ground) {
    standWrote = false;
    groundFn = typeof ground === 'function' ? ground : null;
    if (!bound || !standOk || !groundFn) { standKey = null; standUneven = false; }
    standW = clamp(standW + (standUneven ? 1 : -1) * dt / STAND.easeS, 0, 1);
    if (!standOk || !groundFn) { standW = 0; return; }
    // (The body's frame is apply's, this frame: the layers between move no root.)
    const e = sceneM.elements, yaw = Math.atan2(e[8], e[10]), k = standKey;
    standAge += dt;
    const moved = !k || standAge > STAND.againS || Math.hypot(e[12] - k.x, e[14] - k.z) > STAND.moveM || Math.abs(e[13] - k.y) > STAND.moveM
      || Math.abs(Math.atan2(Math.sin(yaw - k.yaw), Math.cos(yaw - k.yaw))) > STAND.turnDeg * DEG;
    if (!moved && !(standW > 0)) return;   // level ground, not moved: nothing to do
    bones.pelvis.updateWorldMatrix(true, false);
    for (const s of SIDES) for (const n of ['thigh', 'calf', 'foot', 'ball']) bones[`${n}_${s}`].updateWorldMatrix(false, false);
    if (moved) {
      standAge = 0;
      if (k) { k.x = e[12]; k.y = e[13]; k.z = e[14]; k.yaw = yaw; } else standKey = { x: e[12], y: e[13], z: e[14], yaw };
      standUneven = standRead();
      if (standUneven && standW === 0) standW = Math.min(1, dt / STAND.easeS);
    }
    if (!(standW > 0)) return;
    // The hips down as far as the lower foot stands below the body's ground (no further than a walk's).
    let deep = 0;
    for (const s of SIDES) deep = Math.max(deep, -Math.min(stand[s].sp.h, stand[s].sp.b));
    deep = Math.min(deep, groundDown());
    qP.copy(sceneQInv).multiply(bones.pelvis.getWorldQuaternion(qT));
    for (const n of STAND_BONES) stood[n].base.copy(bones[n].quaternion);
    stoodPos.base.copy(bones.pelvis.position);
    for (const s of SIDES) {
      const st = stand[s];
      vH.setFromMatrixPosition(bones[`thigh_${s}`].matrixWorld).applyMatrix4(sceneInv);
      vH.y -= deep;
      vA.setFromMatrixPosition(bones[`foot_${s}`].matrixWorld).applyMatrix4(sceneInv);
      // The ankle as the flat foot is set on its support (about its heel, along the slope).
      vO.copy(vA).setY(groundAnkle(s));
      rolled(s, vO, 0, st.yaw, vT, st.sp);
      vT.sub(vO).add(vA);
      poses[s].stance = false; poses[s].low = 0;
      solveLeg(s, vH, vT, st.yaw, out[`thigh_${s}`], out[`calf_${s}`]);
      // The foot and its toes turned onto the slope, in its own heading, from how they are drawn.
      footTurn(qT, st.sp.tilt, st.yaw, st.sp.roll).multiply(qY.setFromAxisAngle(UP, -st.yaw));
      out[`foot_${s}`].copy(qT).multiply(qF.copy(sceneQInv).multiply(bones[`foot_${s}`].getWorldQuaternion(qC)));
      out[`ball_${s}`].copy(qT).multiply(qF.copy(sceneQInv).multiply(bones[`ball_${s}`].getWorldQuaternion(qC)));
      bones[`thigh_${s}`].quaternion.slerp(standLocal(out[`thigh_${s}`], qP, qC), standW);
      bones[`calf_${s}`].quaternion.slerp(standLocal(out[`calf_${s}`], out[`thigh_${s}`], qC), standW);
      bones[`foot_${s}`].quaternion.slerp(standLocal(out[`foot_${s}`], out[`calf_${s}`], qC), standW);
      bones[`ball_${s}`].quaternion.slerp(standLocal(out[`ball_${s}`], out[`foot_${s}`], qC), standW);
    }
    if (deep > 0) {
      mA.copy(bones.pelvis.parent.matrixWorld).invert().multiply(sceneM);
      vO.setFromMatrixPosition(bones.pelvis.matrixWorld).applyMatrix4(sceneInv);
      vA.copy(vO).applyMatrix4(mA);
      vO.y -= deep * standW;
      bones.pelvis.position.add(vO.applyMatrix4(mA).sub(vA));
    }
    for (const n of STAND_BONES) stood[n].out.copy(bones[n].quaternion);
    stoodPos.out.copy(bones.pelvis.position);
    standWrote = true;
  }
  /** Give back what standPose wrote, where nothing has written over it since. */
  function unstand() {
    if (!standWrote || !bound) return;
    standWrote = false;
    for (const n of STAND_BONES) if (bones[n].quaternion.equals(stood[n].out)) bones[n].quaternion.copy(stood[n].base);
    if (bones.pelvis.position.equals(stoodPos.out)) bones.pelvis.position.copy(stoodPos.base);
  }

  /** A closing step: the foot lifts and is set down under its own hip. */
  function stepPose(s, pose) {
    const st = feet[s].step, t = clamp(st.t / st.T, 0, 1), m = smooth(t);
    pose.onBall = 0;
    pose.A.lerpVectors(st.from, st.to, m);
    // T-4314: a foot still swinging when the stop came leaves at the speed it had (a Hermite
    // start, along the step only and never past its end), not from a standstill.
    if (st.v0) pose.A.addScaledVector(st.v0, st.T * (t * t * t - 2 * t * t + t));
    // T-3520: lifted in proportion to the leg (6 cm on a grown leg; on a toddler's it
    // folded the knee to 75 degrees).
    pose.A.y += Math.sin(Math.PI * t) * 0.06 * clamp(leg[s].hipHeight * unit / 0.9, 0.4, 1);
    pose.pitch = st.pitch * (1 - m) - Math.sin(Math.PI * t) * 6 * DEG;
    pose.yaw = st.yaw0 * (1 - m) + st.yaw1 * m;
    pose.toe = st.toe * (1 - smooth(t / 0.4));
    return pose;
  }

  // A walker changing representation already crossed the ground behind
  // this frame. Reconstruct the plant from that heel strike, or begin the
  // current swing from its toe-off. The raw clip may have both feet together.
  function joinStride() {
    for (const s of SIDES) {
      const f = feet[s], c = mod1(phase - OFFSET[s]);
      f.lastC = c; f.step = null; f.stance = true; f.fromRest = false;
      const ankle = landing(s, land).add(rest.pelvis.p)
        .addScaledVector(fwd, -Math.min(c, ev.stance) * strideNow / unit);
      plantAt(s, ankle, ev.strikeDeg * DEG, leg[s].side * GAIT.toeOutDeg * DEG);
      if (c >= ev.stance) {
        const toe = stancePose(s, ev.stance - 1e-4, poses[s]);
        beginSwing(s, toe.A, toe.pitch, toe.yaw, ev.stance, toe.toe);
      }
    }
    closing = [];
  }

  function startWalking() {
    // Feet planted where they stand; the leading foot in late swing, the other at mid-stance,
    // so the first step is the leader's, from beside the other. (Called once the pelvis is
    // placed for the frame: the swing is measured from the hip.) T-4314: a foot still in the
    // air (a closing step cut short) leaves from where it is, as it is turned.
    body.updateMatrixWorld(true);
    for (const s of SIDES) {
      const f = feet[s], airborne = !!f.step;
      const A = bones[`foot_${s}`].getWorldPosition(new THREE.Vector3()).applyMatrix4(sceneInv);
      const c = mod1(phase - OFFSET[s]);
      f.lastC = c; f.step = null; f.fromRest = c < ev.stance;
      if (c < ev.stance) { f.stance = true; A.y = groundAnkle(s); plantAt(s, A, 0, f.yaw); }
      else beginSwing(s, A, airborne ? poses[s].pitch ?? 0 : 0, airborne ? poses[s].yaw ?? f.yaw : f.yaw, c);
    }
    closing = [];
  }
  /** T-4314: the foot a walk sets off with: one in the air, else not the one that came down last. */
  function leadSide() {
    if (mode === 'close') for (const s of SIDES) if (feet[s].step) return s;
    return lastDown === 'l' ? 'r' : 'l';
  }

  /** Stopping: the foot in the air (else the one further from its stand) steps under its hip, then the other. */
  function beginClose() {
    // Hand the closing spring the actual, supported height. Its free
    // target may be centimetres higher late in the stride.
    if (mode === 'walk') pelvisY = pelvisPos.y;
    mode = 'close';
    closeT = 0;
    const gap = (s) => {
      if (!feet[s].stance) return 9;
      v1.copy(feet[s].plant).applyMatrix4(sceneInv);
      return Math.hypot(v1.x - leg[s].ankle.x, v1.z - leg[s].ankle.z);
    };
    closing = SIDES.slice().sort((a, b) => gap(b) - gap(a)).filter((s) => gap(s) > 0.05);
    // T-4314: the foot that has just come down does not step again before the other: the other
    // closes first (however little it has to go), then it.
    if (closing[0] && closing[0] === lastDown && feet[lastDown].stance) {
      const other = lastDown === 'l' ? 'r' : 'l';
      closing = [other, lastDown];
    }
    nextStep();
  }
  /** The closing step's last look (the body has gone on under it): its toe off a riser. */
  function closeToe(s, step) {
    const sp = supportAt(s, step.to, 0, spScratch);
    if (!sp || !(toeShort(s, step.to, 0, sp, plantShift).lengthSq() > 0)) return;
    step.to.add(plantShift);
    step.to.y = groundAnkle(s) + Math.max(sp.h, sp.b);
  }
  function nextStep() {
    const s = closing.shift();
    if (!s) return;
    const f = feet[s], pose = poses[s];
    if (f.stance) stancePose(s, Math.min(f.lastC, ev.stance - 1e-3), pose);
    // An airborne foot is already posed at the last rendered height.
    const to = leg[s].ankle.clone(); to.y = groundAnkle(s);
    // T-4315 (H30): set down on the ground under its hip, not the body's.
    const sp = supportAt(s, to, 0, spScratch);
    // Not with its toe into a riser (T-4315): a little back, or the ball up onto the next tread.
    if (sp && toeShort(s, to, 0, sp, plantShift).lengthSq() > 0) to.add(plantShift);
    if (sp) to.y += Math.max(sp.h, sp.b);
    const from = pose.A.clone();
    const T = clamp(0.28 + from.distanceTo(to) * 0.5, 0.3, 0.55);
    // T-4314: an airborne foot's speed toward where it is going (at most what keeps the step
    // from overshooting: three times its length over its time).
    let v0 = null;
    if (!f.stance && Number.isFinite(f.vel.x)) {
      const dir = v1.copy(to).sub(from), len = dir.length();
      const along = len > 1e-6 ? f.vel.dot(dir) / len : 0;
      if (along > 0) v0 = dir.multiplyScalar(Math.min(along, 3 * len / T) / Math.max(len, 1e-6)).clone();
    }
    f.step = { t: 0, T, from, to, v0, pitch: pose.pitch, toe: pose.toe, yaw0: pose.yaw, yaw1: 0 };
    f.stance = false;
  }

  const api = {
    get bound() { return bound; },
    bind,
    /** 0..1: 0 = the left heel strikes, 0.5 = the right. */
    get phase() { return phase; },
    // A crowd walker already in stride can arrive on either foot. Consume
    // this only on entry, never when changing clothes or restarting later.
    resumeAt(value) { if (mode === 'idle' && Number.isFinite(value)) resume = mod1(value); },
    /** How much of the pose the gait writes now, 0..1. */
    get weight() { return weight; },
    /** The person's comfortable pace now (m/s): their own, slower under a load and on a slope (T-4316). */
    get speed() { return P.speed * carriedK.speed; },
    get stride() { return P.stride; },
    /** T-3553: the stride taken now (m): longer the faster, a run's longest. */
    get strideNow() { return strideNow; },
    /** T-3553: how fast the figure is going now (m/s, eased over a few frames). */
    get speedNow() { return vNow; },
    /** T-3553: its share of a run now, 0 walking to 1 running (eased over about a step). */
    get run() { return run; },
    /** Steps a second at `speed` (T-4316: a load or a slope shortens the step, CARRIED). */
    get cadence() { const v = P.speed * carriedK.speed; return (2 * v) / (walkStride(P, v) * carriedK.stride); },
    /** T-4316: what is carried ({ share, mode }) and the slope along the way (`grade`), eased; the base's factor. */
    get load() { return carriedNow; },
    get grade() { return carriedNow.grade; },
    get stepWidth() { return P.stepWidth * own.width * carriedK.width; },
    get profile() { return P; },
    get mode() { return mode; },
    /** T-4317: still on the move: walking, or a closing step (a foot in the air) not yet set down. */
    get stepping() { return mode === 'walk' || (mode === 'close' && (closing.length > 0 || SIDES.some((s) => feet[s].step))); },
    /** The pelvis now, for the trunk and arms: yaw (+ = turned left), roll (+ = top right),
     *  bob (m). Not faded by `weight`: the readers blend by it themselves. */
    get pelvisYaw() { return now.yaw; },
    get pelvisRoll() { return now.roll; },
    get bob() { return now.bob * unit; },
    /** How fast to move the figure, as a share of `speed`: it gathers pace over the first step. */
    get pace() { return mode === 'walk' ? clamp(0.5 + walked / (0.6 * P.stride), 0.5, 1) : 1; },
    /** Change who is walking (the person's record arrived). */
    setProfile(next) { Object.assign(profile, next); if (bound) bind(body); return api; },
    /**
     * One frame, after the mixer and before the life and arm layers. `moved` is the ground
     * distance (world metres) the figure's root covered since the last frame. `carried` (a
     * Matrix4, or null) is how the ground it stands on moved since the last apply, world to world:
     * a hull's deck under way (fleet-helm.js). What the gait keeps in the world (the planted feet,
     * where the body was) goes with that ground, so being carried is neither a push nor a walk.
     */
    apply(dt, { state = 'standing', moved = 0, turned = 0, carried = null, ground = null, way = null, posed = false, load = null } = {}) {
      if (!bound) return;
      // T-4315 (H30): `ground` (world x, z -> world y): each foot is set on the ground under it.
      groundFn = typeof ground === 'function' ? ground : null;
      const dtRaw = Number.isFinite(dt) && dt > 0 ? dt : 0;
      dt = Math.min(dtRaw, 0.1);
      rebase();
      body.updateWorldMatrix(true, false);
      sceneM.copy(body.matrixWorld);
      sceneInv.copy(sceneM).invert();
      body.getWorldQuaternion(sceneQ);
      sceneQInv.copy(sceneQ).invert();
      // T-4313 (corners): how fast the body is turning (eased over 0.05 s).
      {
        v3.copy(fwd).applyQuaternion(sceneQ);
        const yawNow = Math.atan2(v3.x, v3.z);
        let dy = yawNow - lastYaw;
        dy -= 2 * Math.PI * Math.round(dy / (2 * Math.PI));
        if (!(dtRaw > 0)) { /* no time: no rate */ }
        else if (Math.abs(dy) < 0.5) yawRate += (Math.abs(dy) / dtRaw - yawRate) * (1 - Math.exp(-dtRaw / 0.05));
        else yawRate = 0;   // a first frame, or put somewhere else: not a turn
        lastYaw = yawNow;
      }
      // Kevin, 2026-12-09, aboard a schooner under way: "these guys all still jump up and down
      // when the boat is moving". Her hands stood on her deck, but the gait read the deck's way
      // (5 cm a frame at 3 m/s) as a shove: it planted their feet on the river behind them and
      // stepped after the body without end, the hips pulled down to reach. The deck's motion is
      // the frame they stand in, so the feet and the last stand ride it.
      if (carried?.isMatrix4 && hasLast) {
        lastAt.applyMatrix4(carried);
        for (const s of SIDES) {
          const f = feet[s];
          f.plant.applyMatrix4(carried);
          for (const g of ground4(f)) g.applyMatrix4(carried);
          f.aim.applyMatrix4(carried);
          f.hold.applyMatrix4(carried);
          f.holdFwd.transformDirection(carried).setY(0);
          f.facing.transformDirection(carried).setY(0);
          if (f.facing.lengthSq() > 1e-12) f.facing.normalize();
        }
      }
      // T-3520: a nudge carries the planted feet with it. A foot left where it was planted
      // while the root is pushed aside pulled the hips down to reach it: a toddler shoved
      // 0.6 m in a step folded to its knees (a grown leg only bent).
      nudge.setFromMatrixPosition(sceneM);
      // T-3553 (the owner, 2026-12-04: "an awkward motion compared to a real human"): a figure
      // standing (the idle clip's feet) that is pushed aside (human-spacing.js keeping people
      // apart, out of a wall or a stair) slid over the ground at up to 0.9 m/s with its feet still.
      // Its push is saved up (`drift`) and, past SHUFFLE.from_m (a few centimetres, carried as the
      // clip's own sway), its feet are planted and it steps after its body, a closing step each
      // (a shuffle aside), as people do.
      // T-4317 (H32): a held pose (humans.js posture frame: bent to the work, getting up from it) tips and
      // moves the figure about its own feet; that is not a push. Read as one, a figure that left its work
      // to talk took a shuffle step as it came up, and went on stepping at every stroke once back at it.
      const pushed = hasLast && !posed && mode === 'idle' && (state === 'standing' || state === 'talking') && !(moved > 1e-4);
      if (pushed) {
        shove.copy(nudge).sub(lastAt).setY(0);
        if (shove.lengthSq() > SHUFFLE.jump_m * SHUFFLE.jump_m) drift.set(0, 0, 0);   // put somewhere else: not a push
        else drift.add(shove);
      } else if (mode === 'idle') drift.set(0, 0, 0);
      if (pushed && drift.lengthSq() > SHUFFLE.from_m * SHUFFLE.from_m) {
        for (const s of SIDES) {
          const f = feet[s];
          v1.copy(leg[s].ankle); v1.y = groundAnkle(s);
          plantAt(s, v1, 0, leg[s].side * GAIT.toeOutDeg * DEG);
          f.stance = true; f.step = null; f.lastC = GAIT.footFlat + 0.02;
        }
        drift.set(0, 0, 0);
        shuffling = true; weight = 0; pelvisY = null;
        regime(0, 0);
        beginClose();
      }
      walkedOn = 0;
      let skew = 0;
      if (hasLast && mode !== 'idle' && !shuffling) {
        // T-4314: the walk's own way when the caller says it (humans.js `way`, world). Read as
        // the body's facing, a figure turning into a corner, its body ahead of its way, had the
        // sideways part of every step taken for a push and its planted foot carried with it
        // (10-40 cm a stance at a corner): a skate. Only what was not walked is a push.
        if (way?.isVector3) ahead.copy(way).setY(0);
        else {
          ahead.set(0, 0, 0).add(fwd).applyQuaternion(sceneQ).setY(0);
          if (ahead.lengthSq() > 1e-9) ahead.normalize();
          ahead.multiplyScalar(Math.max(0, Number.isFinite(moved) ? moved : 0));
        }
        // T-4313 (corners): the part of the walk along the body's own heading, and how far askew of it.
        v3.copy(fwd).applyQuaternion(sceneQ).setY(0);
        walkedOn = v3.lengthSq() > 1e-12 ? ahead.dot(v3.normalize()) : 0;
        { const al = ahead.length(); skew = al > 1e-9 ? Math.acos(clamp(walkedOn / al, -1, 1)) : 0; }
        const d = v3.copy(nudge).sub(lastAt).setY(0).sub(ahead);
        // (A closing step's targets are in the body's frame and move with it already.)
        // T-4314: a swing's aim (in the world) goes with them; put somewhere else, it is let go.
        if (d.lengthSq() > 1e-10 && d.lengthSq() < 4) {
          for (const s of SIDES) {
            if (feet[s].stance) {
              feet[s].plant.add(d);
              for (const g of ground4(feet[s])) g.add(d);
            } else { feet[s].aim.add(d); feet[s].hold.add(d); }
          }
        } else if (d.lengthSq() >= 4) for (const s of SIDES) { feet[s].aimed = false; feet[s].holding = false; feet[s].settled = false; }
      }
      // T-4313 (corners): how far this is a corner: the body turning fast, or walking askew of its
      // heading (H29: the way turns first and the heading catches it up), remembered for a while
      // after (LANDING.cornerS: the steps out of a corner, gathering pace).
      {
        const [t0, t1] = LANDING.turnDegS, [k0, k1] = LANDING.skewDeg;
        cornerW = Math.max(smooth((yawRate / DEG - t0) / (t1 - t0)), smooth((skew / DEG - k0) / (k1 - k0)),
          cornerW * Math.exp(-dtRaw / LANDING.cornerS));
      }
      const shoved = hasLast && !posed && !(moved > 1e-4) && v3.copy(nudge).sub(lastAt).setY(0).lengthSq() > 1e-8;
      const rise = hasLast ? nudge.y - lastAt.y : 0; // T-4316: for the slope (below)
      lastAt.copy(nudge); hasLast = true;
      const walking = state === 'walking';
      let fresh = false;
      const joining = walking && mode === 'idle' && resume != null;
      // T-3553: the speed now, from the ground covered (eased: a frame's jitter is not a pace),
      // and from it whether this is a walk or a run (with a little hysteresis between them).
      const dsNow = Math.max(0, Number.isFinite(moved) ? moved : 0);
      if (joining) {
        vNow = dtRaw > 0 ? Math.min(dsNow / dtRaw, 12) : P.speed;
        weight = 1;
        run = vNow > RUN.toRun ? 1 : 0;
      } else if (dtRaw > 0) vNow += (Math.min(dsNow / dtRaw, 12) - vNow) * (1 - Math.exp(-dtRaw / 0.15));
      if (!walking) vNow *= Math.exp(-dt / 0.2);
      // T-4316 (H31): what is carried (human-life.js `load`: its share of the body's mass) and the
      // slope along the way (a step up a kerb or a stair is not one). With the ground to read, its
      // height along the way walked (slopeRead: the root's own rise smooths a stoop's treads into
      // a ramp, and a few per cent off the step there moves where a swinging heel meets a nosing);
      // without, the rise over the ground walked.
      let grade = null;
      if (!walking || dsNow <= 1e-3) { if (!walking) slopeReset(); }
      else if (groundFn) { const g = slopeRead(dsNow, groundFn, nudge.x, nudge.z); grade = g === undefined ? carriedNow.grade : g; }
      else if (Math.abs(rise) <= 0.6 * dsNow) grade = rise / dsNow;
      carryNow(load, grade, dt);
      const runTo = walking && (vNow > RUN.toRun || (run > 0.5 && vNow > RUN.toWalk)) ? 1 : 0;
      run += clamp(runTo - run, -dt / RUN.blendS, dt / RUN.blendS);
      if (walking && mode !== 'walk') {
        // T-4314: a walk set off again (from a stand, or partway through stopping) leads with the
        // foot that did not come down last: the same foot twice running was a double step.
        const lead = resume == null ? leadSide() : 'l';
        if (resume == null && mode === 'close' && weight > 0 && Number.isFinite(held.__pos.out.x)) {
          restart = 1;
          for (const n of BONES) (restartPose[n] ??= new THREE.Quaternion()).copy(held[n].out);
          (restartPose.position ??= new THREE.Vector3()).copy(held.__pos.out);
        }
        mode = 'walk'; phase = resume ?? mod1(0.78 + OFFSET[lead]); walked = resume == null ? 0 : P.stride;
        resume = null; fresh = true; shuffling = false;
      }
      else if (!walking && mode === 'walk') beginClose();
      if (mode === 'idle') {
        weight = 0; run = 0; flight = null; for (const s of SIDES) feet[s].was.set(NaN, NaN, NaN);
        standOk = !posed && !walking;
        settle(); return;
      }
      standOk = false;
      regime(Math.max(vNow, run > 0 ? RUN.minM_s : 0), run);

      if (mode === 'walk') {
        weight = Math.min(1, weight + dt / 0.2);
        const ds = dsNow;
        walked += ds;
        // T-3553: turning on the spot, the feet step round (`turned`: their ground, not the body's).
        const byGround = ds / strideNow, byTurn = turned > 0 ? turned / Math.max(strideNow, 0.6 * P.stride) : 0;
        phase = mod1(phase + byGround + byTurn);
        turnNow = byGround + byTurn > 1e-9 ? byTurn / (byGround + byTurn) : 0;
        if (byGround + byTurn > 1e-9) groundShare += (byGround / (byGround + byTurn) - groundShare) * (1 - Math.exp(-dt / 0.1));
      } else {
        closeT += dt;
        if (shuffling) {
          // Up on the planted feet while it steps or is still being moved; a foot the push has
          // left behind steps again (and, once it stands still, one a few centimetres off its
          // place steps into it, rather than sliding there as the clip takes it back).
          if (closing.length || SIDES.some((s) => feet[s].step) || shoved) weight = Math.min(1, weight + dt / SHUFFLE.ease_s);
          if (!closing.length && SIDES.every((s) => !feet[s].step)) {
            const behind = SIDES.filter((s) => feet[s].stance && v1.copy(feet[s].plant).applyMatrix4(sceneInv)
              && Math.hypot(v1.x - leg[s].ankle.x, v1.z - leg[s].ankle.z) * unit > (shoved ? SHUFFLE.again_m : SHUFFLE.settle_m));
            if (behind.length) { closing = behind; closeT = 0; nextStep(); }
          }
        }
      }

      // ---- the pelvis: turned with the leading leg, dipped on the swing side, over the stance foot ----
      const w = (mode === 'walk' ? 1 : 1 - smooth(closeT / 0.6)) * (1 + (RUN.sway - 1) * run);
      const ph = 2 * Math.PI * phase;
      now.yaw = -P.pelvisYawDeg * DEG * Math.cos(ph) * w;                     // left heel strike: left hip forward
      now.roll = P.pelvisRollDeg * DEG * Math.sin(ph + 2 * Math.PI * 0.07) * w; // left stance: the right side dips
      now.lateral = (P.lateral * (1 + (RUN.lateral - 1) * run) / unit) * Math.sin(ph + 2 * Math.PI * 0.0) * w;  // toward the left foot in its stance
      pelvisPos.copy(rest.pelvis.p).addScaledVector(right, -now.lateral);
      if (joining) joinStride();
      else if (fresh) startWalking();

      // ---- the feet ----
      for (const s of SIDES) {
        const f = feet[s], pose = poses[s];
        if (mode === 'close') {
          if (f.step) {
            f.step.t += dt;
            stepPose(s, pose);
            pose.stance = false;
            if (f.step.t >= f.step.T) { closeToe(s, f.step); plantAt(s, f.step.to, 0, 0); f.stance = true; f.lastC = GAIT.footFlat + 0.02; f.step = null; lastDown = s; nextStep(); }
          } else if (f.stance) { stancePose(s, f.lastC, pose); pose.stance = true; pose.c = f.lastC; }
          else { swingPose(s, f.lastC, pose); pose.stance = false; }
          continue;
        }
        const c = mod1(phase - OFFSET[s]);
        // (Or a stance whose end the run's shorter one has already passed: it lifts now.)
        if (f.stance && c >= ev.stance && (f.lastC < ev.stance || (c >= f.lastC && c < 0.97))) {
          stancePose(s, ev.stance - 1e-4, pose);
          // Carry the fraction of swing already completed since toe-off
          // between frames. The first step from rest has no preceding stride.
          beginSwing(s, pose.A, pose.pitch, pose.yaw, f.fromRest ? c : ev.stance, pose.toe);
          f.fromRest = false;
        } else if (!f.stance && c < f.lastC) {
          const aimed = f.aimed;
          // T-4313 (corners): a landing settled in the world before this frame is where the foot
          // comes down; one still moving on took this frame's whole walk, past c = 1 too (below).
          const settled = f.settled;
          if (aimed) aimB.copy(f.aim).applyMatrix4(sceneInv);
          strikeOver = c;
          swingPose(s, 1 - 1e-4, pose);          // heel strike: set down where the swing put it
          strikeOver = 0;
          // T-4313 (H28): planted where the swing put it, the spot it closed on; the body has walked
          // c of a stride since the cycle turned.
          const k = (1 - run) * groundShare;
          // (Settled as far as it was held, `holdW`: the rest of the way it is the forecast, shifted.)
          const shift = settled && f.holding ? 1 - f.holdW : 1;
          if (shift > 0) pose.A.addScaledVector(fwd, -c * strideNow / unit * k * shift);
          // T-4314 (with H28): a cycle finished by turning on the spot (a pivot: at 30 Hz 7 deg a
          // frame) swung the landing round with the body in the frame it struck, and the foot
          // snapped 3-4 cm. As far as this frame's advance was turning (`turnNow`), the foot comes
          // down where the swing last aimed it in the world. Walking (no turn on the spot) is as it was.
          const t = turnNow;
          // (T-4313: a landing held in the world, LANDING.hold, is kept there already.)
          if (aimed && t > 0 && !f.holding) {
            vh2.copy(f.land).addScaledVector(fwd, -c * strideNow / unit * k);
            if (Math.hypot(aimB.x - vh2.x, aimB.z - vh2.z) < 0.25 * strideNow / unit) {
              pose.A.x += (aimB.x - vh2.x) * k * t; pose.A.z += (aimB.z - vh2.z) * k * t;
            }
          }
          f.stance = true; lastDown = s;
          plantAt(s, pose.A, pose.pitch - f.landSp.tilt, pose.yaw, groundFn ? f.landSp : null);
        }
        f.lastC = c;
        pose.c = c;
        pose.stance = f.stance;
        if (f.stance) stancePose(s, c, pose); else swingPose(s, c, pose);
      }

      // T-4314: each ankle's speed in the body's frame (for a closing step that cuts a swing short).
      for (const s of SIDES) {
        const f = feet[s], A = poses[s].A;
        if (dt > 0 && Number.isFinite(f.was.x)) f.vel.copy(A).sub(f.was).divideScalar(dt);
        f.was.copy(A);
      }

      // ---- the pelvis height: as low as each supporting knee bends by the curves ----
      // (lowest in double support, highest over the planted foot: the bob is the legs')
      let hard = Infinity, limit = Infinity, sum = 0, any = false;
      const k = 0.005;
      const ys = [];
      for (const s of SIDES) {
        const p = poses[s], L = leg[s];
        let knee = null;
        if (mode === 'close') knee = p.stance ? 3 : null;
        else if (p.stance) knee = p.c <= 0.5 ? curveAt(GAIT_CURVES.knee, p.c) : 1;
        else if (p.c > 0.94) knee = 5 + (1 - p.c) * 40;
        // T-4379. Near extension, a few millimetres of excess reach
        // snap the knee straight. Ease the hip down towards the next
        // landing before contact, then free the trailing leg as weight
        // transfers. The reserve scales with the leg, including children.
        const H = hipNow(s, vh);
        if (mode === 'walk' && (p.stance || p.c > 0.72)) {
          const length = L.l1 + L.l2;
          const A = p.stance ? p.A : feet[s].land;
          const dx = A.x - H.x, dz = A.z - H.z;
          // Borrow the duration of a walk's double support for release.
          const release = Math.max(0, p.c - ev.stance + (GAIT.stance - 0.5));
          const slack = p.stance ? 8 * release * release : 2.4 * (1 - p.c) ** 2;
          const y = A.y + Math.sqrt(Math.max(0, length * length - dx * dx - dz * dz)) - (H.y - pelvisPos.y);
          limit = Math.min(limit, y + length * (slack - 0.001 * (1 + run)));
        }
        if (knee === null) continue;
        // A foot about to land, or one pushing off behind, eases the hips down; neither pins them.
        const soft = !p.stance || (mode !== 'close' && p.c > 0.5);
        const d = Math.sqrt(L.l1 * L.l1 + L.l2 * L.l2 + 2 * L.l1 * L.l2 * Math.cos(knee * DEG));
        const dx = p.A.x - H.x, dz = p.A.z - H.z;
        const y = p.A.y + Math.sqrt(Math.max(0, d * d - dx * dx - dz * dz)) - (H.y - pelvisPos.y);
        ys.push(y);
        if (!soft) hard = Math.min(hard, y);
        any = true;
      }
      const lo = Math.min(...ys);
      for (const y of ys) sum += Math.exp(-(y - lo) / k);
      let target = any ? lo - k * Math.log(sum) : rest.pelvis.p.y;
      // T-3553: running, the one foot down holds the hips exactly as high as its knee's measured
      // bend lets them be (lowest as the body passes over it), and between the steps, with both
      // feet off the ground, the body flies: from where it left the ground to where the next
      // foot will meet it, on the arc a body thrown that long follows.
      if (run > 0 && mode === 'walk') {
        const reachY = (s, A, knee) => {
          const L = leg[s], d = Math.sqrt(L.l1 * L.l1 + L.l2 * L.l2 + 2 * L.l1 * L.l2 * Math.cos(knee * DEG));
          const H = hipNow(s, vh), dx = A.x - H.x, dz = A.z - H.z;
          return A.y + Math.sqrt(Math.max(0, d * d - dx * dx - dz * dz)) - (H.y - pelvisPos.y);
        };
        let down = Infinity;
        for (const s of SIDES) if (poses[s].stance) down = Math.min(down, reachY(s, poses[s].A, curveAt(tb.knee, poses[s].c)));
        let runY = target;
        if (Number.isFinite(down)) { runY = down; hard = Math.min(hard, down); flight = { y0: down }; }
        else if (flight) {
          // The foot that left last is the one nearest its toe-off; the other lands next.
          const after = (s) => mod1(poses[s].c - ev.stance);
          const off = after('l') < after('r') ? 'l' : 'r', next = off === 'l' ? 'r' : 'l';
          const span = Math.max(1e-3, 0.5 - ev.stance);
          const u = clamp(after(off) / span, 0, 1);
          const y1 = feet[next].land ? reachY(next, feet[next].land, curveAt(tb.knee, 0)) : flight.y0;
          const tau = span * strideNow / Math.max(vNow, 0.5);
          runY = flight.y0 + (y1 - flight.y0) * u + 4 * (9.81 * tau * tau / 8 / unit) * u * (1 - u);
        }
        target += (runY - target) * run;
      } else flight = null;
      // Never lower than a grown leg's 12 cm, in proportion to this leg (T-3520); a run's deep
      // stance knee a little lower.
      const dropW = Math.min(0.12 / unit, 0.13 * rest.pelvis.p.y), dropR = Math.min(RUN.dropM / unit, 0.22 * rest.pelvis.p.y);
      // T-4315 (H30): and lower by as far as a stance foot stands below the body's own ground (the
      // road's foot under a body already easing up onto a plank walk), so that foot reaches it.
      let deep = 0;
      if (groundFn) for (const s of SIDES) {
        const sp = poses[s].stance ? plantedSupport(s, spDeep) : null;
        if (sp) deep = Math.max(deep, -Math.min(sp.h, sp.b));
      }
      deep = Math.min(deep, groundDown());   // (as far as the hips drop: a foot left further down lifts off it)
      target = clamp(target, rest.pelvis.p.y - (dropW + (dropR - dropW) * run) - deep, rest.pelvis.p.y + 0.004);
      if (mode === 'close') target += (rest.pelvis.p.y - target) * smooth((closeT - 0.2) / 0.8);
      if (pelvisY === null || !Number.isFinite(pelvisY)) { pelvisY = target; pelvisYV = 0; }
      const om = 28 + 52 * run, x = pelvisY - target, e = Math.exp(-om * dt), tmp = (pelvisYV + om * x) * dt;
      pelvisYV = (pelvisYV - om * tmp) * e;
      pelvisY = target + (x + tmp) * e;
      if (Number.isFinite(hard)) pelvisY = Math.min(pelvisY, hard + 0.003);
      // Round the upper bound over about 8 mm on an adult. Apply it
      // after the spring so the correction cannot accumulate by frame.
      let height = pelvisY;
      if (Number.isFinite(limit)) {
        const span = Math.max(1e-6, 0.009 * rest.pelvis.p.y);
        const a = Math.max(0, span - Math.abs(limit - pelvisY));
        height = Math.min(limit, pelvisY) - a * a / (4 * span);
      }
      pelvisPos.y = height;
      now.bob = height - rest.pelvis.p.y;

      // ---- pose the bones (body frame), then write each as its parent's local ----
      out.pelvis.setFromAxisAngle(UP, now.yaw).multiply(q1.setFromAxisAngle(fwd, now.roll)).multiply(rest.pelvis.q);
      for (const s of SIDES) {
        const p = poses[s];
        const H = hipNow(s, vh);
        // T-4314: a leg in its last stretch on a foot still on its ball eases the stretch by
        // the heel rising about the ball (toes kept flat), not by the foot leaving the ground.
        const lift = ballLift(s, H, p);
        solveLeg(s, H, lift > 0 ? ballA : p.A, (p.yaw + now.yaw) / 2, out[`thigh_${s}`], out[`calf_${s}`], lift > 0 ? ballReach : null);
        footTurn(out[`foot_${s}`], p.pitch - lift, p.yaw, p.roll).multiply(rest[`foot_${s}`].q);
        footTurn(out[`ball_${s}`], p.pitch + p.toe, p.yaw, p.roll).multiply(rest[`ball_${s}`].q);
      }
      if (mode === 'close' && !closing.length && SIDES.every((s) => !feet[s].step) && closeT > 0.2 && !(shuffling && shoved)) {
        weight = Math.max(0, weight - dt / 0.35);
        if (weight <= 0) { mode = 'idle'; pelvisY = null; shuffling = false; settle(); return; }
      }

      const parentFig = q2.copy(sceneQInv).multiply(bones.pelvis.parent.getWorldQuaternion(q1));
      const local = (child, parent) => qh.copy(parent).invert().multiply(child);
      bones.pelvis.quaternion.slerp(local(out.pelvis, parentFig), weight);
      for (const s of SIDES) {
        bones[`thigh_${s}`].quaternion.slerp(local(out[`thigh_${s}`], out.pelvis), weight);
        bones[`calf_${s}`].quaternion.slerp(local(out[`calf_${s}`], out[`thigh_${s}`]), weight);
        bones[`foot_${s}`].quaternion.slerp(local(out[`foot_${s}`], out[`calf_${s}`]), weight);
        bones[`ball_${s}`].quaternion.slerp(local(out[`ball_${s}`], out[`foot_${s}`]), weight);
      }
      bones.pelvis.parent.updateWorldMatrix(true, false);
      mA.copy(bones.pelvis.parent.matrixWorld).invert().multiply(sceneM);
      bones.pelvis.position.lerp(v1.copy(pelvisPos).applyMatrix4(mA), weight);
      if (restart > 0) {
        const k = smooth(restart);
        for (const n of BONES) bones[n].quaternion.slerp(restartPose[n], k);
        bones.pelvis.position.lerp(restartPose.position, k);
        restart = Math.max(0, restart - dt / RESTART_S);
      }
      settle();
    },
    /**
     * T-4315 (H30): after the life layer, a stander's feet set on the ground under them (`ground`:
     * world x, z -> world y, as apply takes it); nothing on level ground, walking or posed.
     */
    stand(dt, ground = null) { standPose(Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0, ground); },
    /** T-4315: before the layers under it unwind, what `stand` wrote is given back. */
    unstand,
    snapshot() {
      return { mode, phase: +phase.toFixed(4), weight: +weight.toFixed(3), speed: +P.speed.toFixed(3), stride: +P.stride.toFixed(3),
        speed_now: +vNow.toFixed(3), run: +run.toFixed(3), stride_now: +strideNow.toFixed(3),
        cadence_steps_min: +(api.cadence * 60).toFixed(1), load_share: +carriedNow.share.toFixed(3), grade: +carriedNow.grade.toFixed(3),
        step_width_m: +api.stepWidth.toFixed(4), bob_m: +(now.bob * unit).toFixed(4),
        yaw_deg: +(now.yaw / DEG).toFixed(2), roll_deg: +(now.roll / DEG).toFixed(2), stance: { l: feet.l.stance, r: feet.r.stance } };
    },
  };

  /** How far the leg's last stretch is eased at reach `dist` (cycle `phase`). */
  function stretchEase(s, dist, phase) {
    // On unloading and in swing, ease the final 2% of leg extension.
    // Fade this out before impact. Loaded shoes keep the exact target.
    const L = leg[s], length = L.l1 + L.l2, span = 0.02 * length;
    if (!(mode === 'walk' && phase > ev.stance - 0.1 && dist > length - span)) return 0;
    const a = dist - (length - span);
    const free = smooth(1 + (phase - ev.stance) / 0.1) * (1 - smooth((phase - 0.95) / 0.05));
    return free * a * a / (4 * span);
  }

  /**
   * T-4314. A foot on its ball (heel up: late stance, or a swing still held where it left the
   * ground, `onBall` its share) whose leg reaches into its eased last stretch: the ankle is
   * brought in by that ease by raising the heel about the ball (the toes stay flat), rather than
   * along the leg, which lifted the ball and toes off their spot (2.3 mm on child_boy_1812's
   * trailing foot once each plant was made at the cycle's turn). The knee bends as before
   * (`ballReach`: the eased reach); any of the ease the heel does not take (`onBall` < 1, or
   * past `BALL_LIFT_MAX`) is taken along the leg as before. Sets `ballA` and `ballReach`;
   * returns the extra heel rise (radians), 0 if none.
   */
  function ballLift(s, H, p) {
    const w = (p.onBall ?? 0) * clamp(-p.pitch / (5 * DEG), 0, 1);
    if (!(w > 0)) return 0;
    const L = leg[s], length = L.l1 + L.l2;
    const d0 = clamp(H.distanceTo(p.A), Math.abs(L.l1 - L.l2) + 1e-4, length - 1e-5);
    const ease = stretchEase(s, d0, p.c);
    if (!(ease > 1e-7)) return 0;
    const want = d0 - w * ease;
    ballReach = d0 - ease;
    // The ball, which stays: the ankle is the ball less the foot turned to its pitch.
    footTurn(qb, p.pitch, p.yaw, p.roll);
    ballAt.copy(L.toBall).applyQuaternion(qb).add(p.A);
    const at = (dq) => ballA.copy(L.toBall).negate().applyQuaternion(footTurn(qb, p.pitch - dq, p.yaw, p.roll)).add(ballAt);
    // Where the turn about the ball would carry the ankle across the leg more than along it, the
    // heel takes only what moves the ankle no further than the ease would have (BALL_LIFT_AMP).
    let lo = 0, hi = Math.min(BALL_LIFT_MAX, BALL_LIFT_AMP * w * ease / Math.max(1e-6, L.toBall.length()));
    if (H.distanceTo(at(hi)) <= want) {
      for (let i = 0; i < 20; i++) {
        const mid = (lo + hi) / 2;
        if (H.distanceTo(at(mid)) > want) lo = mid; else hi = mid;
      }
    }
    at(hi);
    return hi;
  }

  /** Two-bone IK, body frame: hip `H`, ankle `T`, the knee forward over a foot turned `yaw`. */
  function solveLeg(s, H, T, yaw, thighQ, calfQ, eased = null) {
    const L = leg[s];
    const d = v1.copy(T).sub(H);
    const length = L.l1 + L.l2, phase = poses[s].c;
    // T-4315 (H30): a planted foot off the body's ground (`low`: the trailing foot two treads
    // down a stoop while the body rises onto the next, or two treads up while it goes down; a
    // kerb's foot) that the leg cannot reach leaves its spot upward, as a toe lifts off a tread,
    // not drawn along the leg towards the hip: that carried the toe into the riser in front of
    // it going up (137 mm on Kimball's stoop) and down through the nosing it stood behind going
    // down (57 mm). Its place across the ground is kept. (On level ground the leg is as it was.)
    const p = poses[s], most = length - 1e-5;
    if (p.stance && Math.abs(p.low) > GROUND_LOW_M / unit && d.lengthSq() > most * most) {
      const across = d.x * d.x + d.z * d.z;
      if (across < most * most && d.y < 0) d.y = -Math.sqrt(most * most - across);
    }
    let dist = clamp(d.length(), Math.abs(L.l1 - L.l2) + 1e-4, most);
    // (A foot on its ball has its eased reach worked out already, towards its new ankle: ballLift.)
    if (eased !== null) dist = clamp(eased, Math.abs(L.l1 - L.l2) + 1e-4, length - 1e-5);
    else dist -= stretchEase(s, dist, phase);
    d.normalize();
    const pole = v2.copy(fwd).applyAxisAngle(UP, yaw);
    const n = v3.copy(d).cross(pole);
    if (n.lengthSq() < 1e-8) n.copy(right).applyAxisAngle(UP, yaw);
    n.normalize();                                 // the knee's hinge: the leg's right
    const cosA = clamp((L.l1 * L.l1 + dist * dist - L.l2 * L.l2) / (2 * L.l1 * dist), -1, 1);
    bend.crossVectors(n, d).normalize();
    kneeAt.copy(H).addScaledVector(d, L.l1 * cosA).addScaledVector(bend, L.l1 * Math.sqrt(1 - cosA * cosA));
    reach.copy(H).addScaledVector(d, dist);
    align(thighQ, L.thighBasis, along.subVectors(kneeAt, H), n).multiply(rest[`thigh_${s}`].q);
    align(calfQ, L.calfBasis, along.subVectors(reach, kneeAt), n).multiply(rest[`calf_${s}`].q);
  }
  // Only the posed basis changes each step. Rebuild the rest half on a
  // body swap and keep the working vectors local to this walker's gait.
  function restBasis(from) {
    const f = from.normalize(), r = right.clone().addScaledVector(f, -right.dot(f)).normalize();
    return new THREE.Matrix4().makeBasis(f, r, f.clone().cross(r)).transpose();
  }
  function align(q, basis, to, hinge) {
    const t = to.normalize();
    axis.copy(hinge).addScaledVector(t, -hinge.dot(t)).normalize();
    mB.makeBasis(t, axis, cross.crossVectors(t, axis));
    return q.setFromRotationMatrix(mB.multiply(basis));
  }

  if (scene && !bind(scene)) return null;
  return api;
}
