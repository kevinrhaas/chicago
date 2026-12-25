// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * human-face-articulation.js — lips, one-sided brows and mouth, and the lids' skin (T-4300, H14).
 *
 * human-expression.js gives a near face six symmetric fields (T-3902). They move both lips
 * together, both brows together and both cheeks together, and leave the skin round the eyes to
 * the blink. This module adds five more fields, with the same bounded, compact support in the
 * face's own metric frame:
 *
 *   chiExprUpperLip   the upper lip alone, up (+) from its inner edge to below the nose
 *   chiExprLowerLip   the lower lip alone, down (+) from its inner edge to above the chin
 *   chiExprBrowSide   the body's left brow up and its right brow down (signed: one brow higher)
 *   chiExprMouthSide  the body's left lip corner and cheek up, the right down (signed: a one-sided smile)
 *   chiExprAperture   the lids' skin: (+) the lower lid's skin up and the upper fold down, a squint;
 *                     (-) the reverse, eyes widened. Both bands stop short of the lid margins, so a
 *                     blink still meets exactly where it did.
 *
 * Which lip a vertex belongs to is read from its own skinning: the jaw carries the lower lip
 * (0.58 to 0.85 of it at the inner edge on hm08 bodies) and none of the upper. Vertices more
 * than LIPS.depth_m behind the lips' inner edge (the mouth's inside and the teeth) never move,
 * and the drawn teeth take no field at all: the bones alone carry them.
 *
 * Only Full admits these fields, and only from budget no other head is using (human-expression.js
 * tries them first and falls back to the six fields, then to the jaw, blink and pictured smile).
 * Expression and speech are separate controls: an expression's lips ease with its transition,
 * while speak() sets lip shapes frame by frame over it (the jaw stays with human-mouth.js say()).
 * Neutral returns every field to exactly zero. Reconstructed motion: liberty L-human-expressions-3902.
 */
export const ARTICULATION_TARGETS = Object.freeze(['chiExprUpperLip', 'chiExprLowerLip', 'chiExprBrowSide', 'chiExprMouthSide', 'chiExprAperture']);
/** Each field's largest movement at weight 1 on an adult face (scale 1), metres. */
export const ARTICULATION_LIMITS = Object.freeze({ upper_lip_m: .0022, lower_lip_m: .0026, brow_side_m: .0024, mouth_side_m: .0022, aperture_m: .0012 });
/** depth_m: how far behind the lips' inner edge the lip fields reach; lower_jaw: jaw weights that count as the lower lip. */
export const LIPS = Object.freeze({ depth_m: .002, lower_jaw: Object.freeze([.12, .5]) });
export const UPPER_LIP = 0, LOWER_LIP = 1, BROW_SIDE = 2, MOUTH_SIDE = 3, APERTURE = 4;
const M = ARTICULATION_TARGETS.length;

/**
 * Per expression: the five weights at intensity 1, and how far a face's asymmetry tilts the
 * brows and mouth. `lean` multiplies the person's own lean (seeded): concentration knits one
 * brow lower than the other. An explicit `asymmetry` (-1..1) in set() replaces lean entirely.
 */
const POSES = Object.freeze({
  smile: { w: [.2, .12, 0, 0, .55], brow: .1, mouth: .35, lean: 1 },
  laugh: { w: [.4, .45, 0, 0, .85], brow: .1, mouth: .3, lean: 1 },
  surprise: { w: [.12, .3, 0, 0, -.85], brow: .35, mouth: .1, lean: 1 },
  mad: { w: [.45, 0, 0, 0, .45], brow: .3, mouth: .4, lean: 1 },
  scared: { w: [.2, .55, 0, 0, -.6], brow: .3, mouth: .15, lean: 1 },
  sad: { w: [0, .25, 0, 0, .1], brow: .3, mouth: .2, lean: 1 },
  concentration: { w: [0, 0, 0, 0, .4], brow: .6, mouth: .25, lean: 1.8 },
  indifferent: { w: [0, 0, 0, 0, 0], brow: 0, mouth: 0, lean: 0 },
  neutral: { w: [0, 0, 0, 0, 0], brow: 0, mouth: 0, lean: 0 },
});

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const unit = x => Number.isFinite(x) ? clamp(x, -1, 1) : 0;
const level = x => Number.isFinite(x) ? clamp(x, 0, 1) : 0;

/** A person's own lean, -0.25..-0.1 or 0.1..0.25: the same person, the same side. */
export function personalLean(random) {
  const r = random();
  return (r < .5 ? -1 : 1) * (.1 + .15 * ((r * 2) % 1));
}

/**
 * Write expression `name`'s five weights at `strength` into out[at..at+4]. `asymmetry` is the
 * command's own (-1..1), or null for the person's `lean`. An unknown name writes zeros and returns false.
 */
export function articulationPose(name, strength, asymmetry, lean, out, at = 0) {
  if (!Object.hasOwn(POSES, name)) { for (let j = 0; j < M; j++) out[at + j] = 0; return false; }
  const pose = POSES[name];
  const tilt = asymmetry === null || asymmetry === undefined ? clamp(lean * pose.lean, -1, 1) : unit(asymmetry);
  for (let j = 0; j < M; j++) out[at + j] = pose.w[j] * strength;
  out[at + BROW_SIDE] += tilt * pose.brow * strength;
  out[at + MOUTH_SIDE] += tilt * pose.mouth * strength;
  return true;
}

/** Which channels lead with the eyes (upper face) in a staggered transition. */
export const UPPER_FACE = Object.freeze([BROW_SIDE, APERTURE]);

/**
 * The lips' inner edge as the lip fields need it, in the face frame `f` (human-expression.js
 * landmarks): the curve z = a + b (x - mouthX)^2 the edge makes seen from above, by least squares.
 * `rim` is a list of [x, y, z] points of that edge in the same frame.
 */
export function mouthCurve(rim, mouthX) {
  let s1 = 0, s2 = 0, t0 = 0, t1 = 0;
  for (const p of rim) { const q = (p[0] - mouthX) ** 2; s1 += q; s2 += q * q; t0 += p[2]; t1 += q * p[2]; }
  const n = rim.length, det = n * s2 - s1 * s1, b = det > 1e-18 ? (n * t1 - s1 * t0) / det : 0;
  return { mouthZ: (t0 - b * s1) / n, mouthBend: b };
}

/** Each vertex's share in the lower lip (0..1), from its weight on the `jaw` bone; null where the mesh has no jaw. */
export function lowerShares(mesh) {
  const g = mesh.geometry, si = g?.attributes?.skinIndex, sw = g?.attributes?.skinWeight;
  const jaw = mesh.skeleton?.bones?.findIndex(b => b.name === 'jaw') ?? -1;
  if (!si || !sw || jaw < 0) return null;
  const out = new Float32Array(si.count), [a, b] = LIPS.lower_jaw;
  for (let i = 0; i < si.count; i++) {
    let w = 0;
    if (si.getX(i) === jaw) w += sw.getX(i);
    if (si.getY(i) === jaw) w += sw.getY(i);
    if (si.getZ(i) === jaw) w += sw.getZ(i);
    if (si.getW(i) === jaw) w += sw.getW(i);
    out[i] = smooth(a, b, w);
  }
  return out;
}

/**
 * Field `which` (0..4) at a point (x, y, z) of the face frame `f`, metres, into `out` (a
 * Vector3 in the same frame). `lower` is the vertex's share in the lower lip (lowerShares), or
 * null, when the mouth's line decides. The support of every field lies inside the six
 * symmetric fields' own (human-expression.js field): nothing behind the face, past its sides,
 * below the chin or above the forehead moves.
 */
export function articulationField(which, x, y, z, f, lower, out) {
  const s = f.scale, ax = Math.abs(x), side = Math.sign(x), forward = smooth(-.035 * s, -.015 * s, z);
  out.set(0, 0, 0);
  if (!forward || ax > .075 * s || y < f.mouthY - .035 * s || y > .075 * s) return out;
  const bx = ax / s, by = y / s, L = ARTICULATION_LIMITS;
  const mx = x - f.mouthX, my = y - f.mouthY, half = f.mouthHalf;
  if (which === UPPER_LIP || which === LOWER_LIP) {
    // The lips' own surface: in front of their inner edge's curve, less than depth_m behind it.
    const depth = z - (f.mouthZ + f.mouthBend * mx * mx), front = smooth(-LIPS.depth_m * s, -.0005 * s, depth);
    if (!front) return out;
    const share = lower ?? smooth(.0005 * s, -.0005 * s, my);
    const across = Math.exp(-((mx / (half * .92)) ** 4));
    if (which === UPPER_LIP) {
      const lip = (1 - share) * across * Math.exp(-(((my - .003 * s) / (.0075 * s)) ** 2)) * front;
      out.set(0, L.upper_lip_m * s * lip, .00035 * s * lip);
    } else {
      const lip = share * across * Math.exp(-(((my + .004 * s) / (.0075 * s)) ** 2)) * front;
      out.set(0, -L.lower_lip_m * s * lip, .00035 * s * lip);
    }
  } else if (which === BROW_SIDE) {
    // The symmetric fields' brow band, whole across, starting higher above the upper lid's
    // margin: one brow up, the other down, and the lids' blink contact where it was.
    const brow = smooth(.0065, .012, by) * (1 - smooth(.045, .068, by)) * Math.exp(-(((bx - .029) / .024) ** 4) - ((by - .018) / .022) ** 2);
    out.y = side * L.brow_side_m * s * brow;
  } else if (which === MOUTH_SIDE) {
    const corner = Math.exp(-(((Math.abs(mx) - half) / (half * .42)) ** 2) - (my / (half * .36)) ** 2);
    // The cheek's share stops below the lower lid, so a one-sided smile leaves the blink's contact alone.
    const cheek = Math.exp(-(((bx - .036) / .02) ** 2) - ((by + .028) / .018) ** 2) * smooth(.014, .028, bx) * (1 - smooth(-.011, -.0075, by));
    out.y = Math.sign(mx || x) * L.mouth_side_m * s * (corner + .45 * cheek);
  } else if (which === APERTURE) {
    // Below the lower lid's margin (which ends near -6 mm) and above the upper lid's fold
    // (its margin ends near +4.5 mm): the bands are zero at both margins.
    const across = Math.exp(-(((bx - .031) / .016) ** 4));
    const below = across * Math.exp(-(((by + .0115) / .0035) ** 2)) * (1 - smooth(-.0085, -.0068, by));
    const above = across * Math.exp(-(((by - .0095) / .0035) ** 2)) * smooth(.0058, .0076, by);
    out.set(0, L.aperture_m * s * (below - .6 * above), .0003 * s * below);
  }
  return out.multiplyScalar(forward);
}

/**
 * Speech's lip shapes, set frame by frame: upper (0..1) raises the upper lip, lower (0..1)
 * drops the lower, round (0..1) narrows the mouth, spread (0..1) widens it. They add to the
 * expression's own lips and take no transition. null (or nothing) returns the lips to the expression.
 */
export function createSpeechLips() {
  const lips = { upper: 0, lower: 0, round: 0, spread: 0, active: false };
  return {
    set(next) {
      if (!next || typeof next !== 'object') { lips.upper = lips.lower = lips.round = lips.spread = 0; lips.active = false; return false; }
      lips.upper = level(next.upper); lips.lower = level(next.lower); lips.round = level(next.round); lips.spread = level(next.spread);
      lips.active = lips.upper > 0 || lips.lower > 0 || lips.round > 0 || lips.spread > 0;
      return true;
    },
    get active() { return lips.active; },
    get state() { return { upper: lips.upper, lower: lips.lower, round: lips.round, spread: lips.spread }; },
    /** The five articulated weights now (expression channels at `at` plus speech), into `out`; returns the width channel's speech change. */
    compose(current, at, out) {
      for (let j = 0; j < M; j++) out[j] = current[at + j];
      out[UPPER_LIP] = clamp(out[UPPER_LIP] + lips.upper, -1, 1);
      out[LOWER_LIP] = clamp(out[LOWER_LIP] + lips.lower, -1, 1);
      return .5 * lips.spread - .8 * lips.round;
    },
  };
}
