// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * rider-mount.js — T-4737. Up into the saddle, and down again.
 *
 * A rider was simply there in the saddle, or gone from it. Here the way up is a short run of key
 * poses, as human-motions.js has for getting up off the ground, in the horse's own frame (+x its
 * near, left, side; +z ahead; y up, metres), on the fitted saddle and this body's own legs:
 *
 *   astride   he stands at the near side by the saddle, facing it; takes up both reins in his left
 *             hand and lays it on the mane before the saddle; puts his left foot in the iron, the
 *             right hand on the cantle; rises off the right foot till he stands in the iron, leaning
 *             over the saddle; brings the right leg over the croup, the right hand gone to the
 *             pommel; comes down into the seat, finds the off iron and takes a rein in each hand;
 *   aside     she does the same up to standing in the iron, turns to the front as she sits down
 *             sideways, and lifts the right knee over the fixed head.
 *
 * Getting down is the same road the other way. The horse stands still for both (riding.js).
 *
 * A key names where the seat bones are and which way the hips face (`yaw`, radians from ahead, + to
 * the near side), how far the whole body is tipped (`pitch` forward, `roll` to its own left), the
 * spine's further `lean`, each foot by where its SOLE bears under the ball (with the way the foot
 * points and its own pitch), each wrist, and which way knees point. Between keys every number goes
 * by a monotone cubic (no stop at each key, no swing past one; a planted foot or hand stays
 * planted). The last key is the pose riding.js would have him in this frame, so the seat is taken
 * up with no jump. The near iron hangs as it falls until the foot is in it, then goes with the foot.
 *
 * Reconstructed from how a horse is mounted from the near side (foot in the stirrup, up, over),
 * not from a record of anyone's way of doing it (liberty L-rider-mount-4737).
 */
import * as THREE from 'three';
import { letGo } from './rein-grip.js';
import { TOE_OUT, TOE_UP } from './rider-pose.js';

const DEG = Math.PI / 180;
const clamp01 = v => (v <= 0 ? 0 : v >= 1 ? 1 : v);
const ease = t => { t = clamp01(t); return t * t * (3 - 2 * t); };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Seconds up and down. */
export const MOUNT_S = Object.freeze({ on: 4.0, off: 3.5 });
/** Where he stands to mount, from the horse's middle: to the near side and ahead of the seat (metres). */
export const MOUNT_STAND = Object.freeze({ out: 0.72, ahead: -0.13 });

// The numbers a key is made of, in one flat row: seat 3, yaw, pitch, roll, lean, look, nod,
// then each foot (ankle 3, toe 3), each knee's pole 3, each thigh's roll, each wrist 3.
const ROW = { seat: 0, yaw: 3, pitch: 4, roll: 5, lean: 6, look: 7, nod: 8, foot_l: 9, toe_l: 12, foot_r: 15, toe_r: 18, pole_l: 21, pole_r: 24, thigh_l: 27, thigh_r: 28, hand_l: 29, hand_r: 32 };
const N = 35;

/**
 * Each number of `rows` (at times `at`, rising) at `t`: a monotone cubic through them (Fritsch and
 * Carlson), at rest at both ends and wherever a number holds from one key to the next.
 */
export function between(at, rows, t, out) {
  let i = 0;
  while (i < at.length - 2 && t >= at[i + 1]) i++;
  const h = at[i + 1] - at[i], u = clamp01((t - at[i]) / h), u2 = u * u, u3 = u2 * u;
  const a = 2 * u3 - 3 * u2 + 1, b = u3 - 2 * u2 + u, c = -2 * u3 + 3 * u2, d = u3 - u2;
  const slope = (k, n) => {
    if (k <= 0 || k >= at.length - 1) return 0;
    const h0 = at[k] - at[k - 1], h1 = at[k + 1] - at[k], s0 = (rows[k][n] - rows[k - 1][n]) / h0, s1 = (rows[k + 1][n] - rows[k][n]) / h1;
    if (!(s0 * s1 > 0)) return 0;
    const w0 = 2 * h1 + h0, w1 = h1 + 2 * h0;
    return (w0 + w1) / (w0 / s0 + w1 / s1);
  };
  for (let n = 0; n < out.length; n++) out[n] = a * rows[i][n] + b * h * slope(i, n) + c * rows[i + 1][n] + d * h * slope(i + 1, n);
  return out;
}

const SIDE = { l: 1, r: -1 }, Y = new THREE.Vector3(0, 1, 0);
const span = (t, a, b) => ease((t - a) / (b - a));

/**
 * Bind the move to a rider (`pose`, rider-pose.js) on a standing horse's fitted saddle (`tack`,
 * saddlery.js), `aside` on a side saddle. `root` is the horse's root (every place is in its
 * frame) and `actorRoot` the figure's, hung on it. Returns:
 *   seated(args)        what `place` needs of the riding pose: pose.apply's own arguments
 *   place(t, args)      pose the figure at `t` (0 standing beside the horse .. 1 seated), `args` the
 *                       riding pose of this frame (pose.apply's arguments, in the world); returns
 *                       what the tack draws: { transfer, hold, drop, lift, near, off }
 *   tackFrame(t, frame) the riding frame's irons and reins (rider-pose.js rootFrame) as they are at `t`
 *   stand               where the figure stands at 0: { x, z, yaw }
 */
export function createMountMove({ pose, tack, root, actorRoot, aside = false }) {
  const env = tack.envelope, S = tack.spec.saddle, rest = pose.rest;
  const q = new THREE.Quaternion(), qr = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), v = V(), w = V();
  const times = [], rows = [], out = new Float64Array(N);
  const put = (r, k, p) => { r[ROW[k]] = p.x; r[ROW[k] + 1] = p.y; r[ROW[k] + 2] = p.z; };
  const get = (r, k, p = V()) => p.set(r[ROW[k]], r[ROW[k] + 1], r[ROW[k] + 2]);
  const sh = rest.at.pelvis.y;                       // the standing pelvis over the ground
  // A foot asked for by where its sole bears: the ankle over it and the way to the ball.
  const foot = (r, s, [sole, yaw, pitch = 0]) => {
    q.setFromEuler(e.set(-pitch, yaw, 0));
    put(r, `foot_${s}`, v.copy(rest[s].sole).applyQuaternion(q).negate().add(sole));
    put(r, `toe_${s}`, v.copy(rest[s].toe).applyQuaternion(q).normalize());
  };
  // A limb as it hangs from hips at `seat` facing `yaw`.
  const hang = (n, seat, yaw) => rest.at[n].clone().sub(rest.at.pelvis).applyAxisAngle(Y, yaw).add(seat);
  const key = (t, { seat, yaw = 0, pitch = 0, roll = 0, lean = 0, look = 0, nod = 0, l, r: off, kl = [1, .25, .1], kr = kl, hl, hr }) => {
    const r = new Float64Array(N);
    times.push(t); rows.push(r);
    put(r, 'seat', seat); r[ROW.yaw] = yaw; r[ROW.pitch] = pitch; r[ROW.roll] = roll; r[ROW.lean] = lean; r[ROW.look] = look; r[ROW.nod] = nod;
    if (l) foot(r, 'l', l); if (off) foot(r, 'r', off);
    // a knee's way, ahead, out and up of the body as it faces
    for (const [s, k] of [['l', kl], ['r', kr]]) put(r, `pole_${s}`, v.set(SIDE[s] * k[1], k[2], k[0]).applyAxisAngle(Y, yaw).normalize());
    put(r, 'hand_l', hl ?? hang('hand_l', seat, yaw)); put(r, 'hand_r', hr ?? hang('hand_r', seat, yaw));
    return r;
  };
  /** From `t` on, number `k` (3 of them) of key `r` is the riding pose's own this frame. */
  const own = [];
  const live = (r, ...ks) => own.push([r, ks.map(k => [ROW[k], /^(yaw|pitch|roll|lean|look|nod|thigh_.)$/.test(k) ? 1 : 3])]);
  const ALL = Object.keys(ROW);

  // The holds: the mane just before the saddle, the cantle and the pommel, each wrist back from its palm.
  const zc = S.cantle_z_m, zp = S.pommel_z_m, seat0 = tack.seat(), zs = seat0.z;
  const mane = env.at(zp + .05, 16, .03).add(V(.08, .06, -.04));
  const cantle = env.at(zc + .02, 16, S.cantle_rise_m + S.thickness_m).add(V(.065, .055, .0));
  const head = aside && tack.heads?.length ? tack.heads[3].p : null;
  const pommel = head ? head.clone().add(V(.06, .06, -.07)) : env.at(zp - .03, -12, S.pommel_rise_m + S.thickness_m).add(V(.02, .06, -.08));
  // The near iron where the foot takes it: hung, drawn out to him clear of the horse's side.
  const iron = tack.hanging(1).add(V(.085, .02, 0));
  const Y0 = -78 * DEG, IY = -95 * DEG, FY = Y0 + 6 * DEG;
  const stand = V(MOUNT_STAND.out, sh, zs + MOUNT_STAND.ahead);
  const sole = (s, dx = 0, dz = 0) => { const p = hang(`ball_${s}`, stand, Y0); return V(p.x + dx, 0, p.z + dz); };
  const gl = sole('l'), gr = sole('r', -.02, -.04);
  const from = (p, x, y, z) => p.clone().add(V(x, y, z));
  // Standing in the iron: the leg all but straight over it, the hips by the saddle.
  const up = V(.385, Math.min(iron.y + sh - .015, seat0.y + .3), zs + .09);
  const croup = S.axis_y_m + Math.max(env.radius(-.45, 0), env.radius(-.6, 0));

  key(0, { seat: stand, yaw: Y0, l: [gl, FY], r: [gr, FY] });
  const small = Math.max(0, .94 - sh), close = from(stand, -.05 - small * 1.1, -.01, small * .6);
  // The left knee: before him as he stands; up, as the foot comes to the iron (the leg folded along
  // the horse); then ahead along the horse as he rises and it straightens under him. Never into the horse.
  const off = aside ? -.06 : .05 - small * .3; // (under her habit no one sees how far the leg is folded)
  key(.12, { seat: close, yaw: Y0, lean: .2 + small * 1.6, nod: .12, l: [gl, FY], r: [gr, FY], hl: mane, hr: hang('hand_r', stand, Y0).add(V(-.05, .25, -.2)) });
  key(.25, { seat: from(close, off, .03, -.06), yaw: Y0, pitch: -.06, lean: aside ? .2 : .4 + small * 1.6, nod: .2, l: [from(iron, .1, -.1, -.02), IY, 0], r: [gr, FY, -20 * DEG], kl: [.1, .5, .8], kr: [1, .2, .1], hl: mane, hr: from(cantle, .05, .05, 0) });
  key(.31, { seat: from(close, off, .07, -.06), yaw: Y0, pitch: aside ? .02 : -.06, lean: aside ? .2 : .42 + small * 1.4, nod: .15, l: [iron, IY, 4 * DEG], r: [gr, FY, -48 * DEG], kl: [-.15, .5, .8], kr: [1, .2, .1], hl: mane, hr: cantle });
  // Off the right foot, and up.
  key(.395, { seat: V(.56, (stand.y + up.y) / 2, up.z - .1), yaw: Y0 + 2 * DEG, pitch: .0, lean: .36, l: [iron, IY + 10 * DEG, 2 * DEG], r: [V(.64, .3, zs - .15), FY, -45 * DEG], kl: [-.1, .7, .7], kr: [1, .2, .1], hl: mane, hr: cantle });
  key(.475, { seat: up, yaw: Y0 + 6 * DEG, pitch: .24, lean: .42, l: [iron, IY + 30 * DEG, 0], r: [V(.55, iron.y + .015, zs - .12), FY, -30 * DEG], kl: [0, 1, .1], kr: [.3, 1, 0], hl: mane, hr: cantle });
  if (!aside) {
    // The right leg back and over the croup, the right hand gone from the cantle to the pommel.
    key(.56, { seat: from(up, -.05, .01, -.0), yaw: -60 * DEG, pitch: .3, roll: .28, lean: .32, l: [iron, -50 * DEG, -3 * DEG], r: [V(.40, croup - .22, zs - .68), -70 * DEG, -50 * DEG], kl: [1, .3, .1], kr: [.6, .9, .2], hl: mane, hr: from(pommel, .1, .07, -.08) });
    key(.645, { seat: V(.17, up.y + .0, zs + .05), yaw: -34 * DEG, pitch: .34, roll: .24, lean: .4, l: [iron, -35 * DEG, 0], r: [V(-.05, croup + .17, zs - .66), -40 * DEG, -45 * DEG], kl: [1, .4, .1], kr: [.4, 1, .1], hl: mane, hr: pommel });
    const over = key(.73, { seat: V(.095, seat0.y + .12, zs + .01), yaw: -10 * DEG, pitch: .16, roll: .1, lean: .22, l: [iron, -18 * DEG, 0], r: [V(-.47, 1.18, zs - .33), -12 * DEG, -25 * DEG], kl: [.7, 1.2, 0], kr: [.6, 1.1, 0], hl: mane, hr: pommel });
    // Into the seat; the right foot feels for the off iron.
    const sat = key(.82, { seat: seat0, lean: .1, r: [from(tack.hanging(-1), -.07, .07, -.05), -12 * DEG, -6 * DEG], hl: mane, hr: pommel });
    live(sat, 'seat', 'foot_l', 'toe_l', 'pole_l', 'pole_r', 'thigh_l', 'thigh_r');
    const set = key(.9, { seat: seat0, lean: .08, hl: from(mane, 0, .06, -.06), hr: from(pommel, 0, .05, -.03) });
    live(set, 'seat', 'lean', 'foot_l', 'toe_l', 'foot_r', 'toe_r', 'pole_l', 'pole_r', 'thigh_l', 'thigh_r');
    void over;
  } else {
    const eased = from(mane, 0, .07, -.12);
    // Round to the front on the iron, and down sideways into the seat.
    key(.56, { seat: V(.3, up.y + .01, zs + .03), yaw: -28 * DEG, pitch: .1, lean: .15, l: [iron, -25 * DEG, 0], r: [V(.56, iron.y + .05, zs + .12), -15 * DEG, -25 * DEG], kl: [1, .3, .1], kr: [1, .1, .1], hl: mane, hr: pommel });
    key(.66, { seat: V(.18, seat0.y + .1, zs - .01), yaw: 30 * DEG, pitch: .04, lean: .1, l: [iron, 5 * DEG, 0], r: [V(.7, iron.y + .1, zs + .36), 30 * DEG, -20 * DEG], kl: [.7, 1, .1], kr: [.6, -.9, .3], hl: eased, hr: pommel });
    // The right knee up and over the fixed head.
    const sat = key(.76, { seat: seat0, yaw: 32 * DEG, pitch: -.05, lean: .1, r: [V(.58, seat0.y - .28, zs + .5), 30 * DEG, -25 * DEG], kr: [1, .1, .9], hl: eased, hr: from(pommel, -.02, .03, -.03) });
    live(sat, 'seat', 'foot_l', 'toe_l', 'pole_l', 'thigh_l');
    const over = key(.87, { seat: seat0, yaw: 8 * DEG, lean: .08, r: [V(.47, seat0.y - .2, zs + .42), 30 * DEG, -35 * DEG], hl: from(mane, 0, .04, -.03), hr: from(pommel, 0, .05, -.03) });
    live(over, 'seat', 'foot_l', 'toe_l', 'pole_l', 'pole_r', 'thigh_l', 'thigh_r');
  }
  live(key(1, { seat: seat0 }), ...ALL);

  const inv = new THREE.Matrix4(), rq = new THREE.Quaternion(), now = new Float64Array(N);
  /** The riding pose of this frame as a row, in the horse's frame. */
  function seated(a) {
    root.updateWorldMatrix(true, false);
    inv.copy(root.matrixWorld).invert(); root.getWorldQuaternion(rq).invert();
    now.fill(0);
    put(now, 'seat', v.copy(a.seat).applyMatrix4(inv));
    now[ROW.lean] = a.lean ?? 0; now[ROW.look] = a.look ?? 0; now[ROW.nod] = a.nod ?? 0;
    for (const s of ['l', 'r']) {
      put(now, `foot_${s}`, v.copy(a.feet[s]).applyMatrix4(inv));
      put(now, `hand_${s}`, v.copy(a.hands[s]).applyMatrix4(inv));
      const L = a.legs?.[s], k = a.knee, T = L?.toe ?? [1, SIDE[s] * TOE_OUT, TOE_UP];
      put(now, `toe_${s}`, v.set(T[1], T[2], T[0]).normalize());
      if (L) put(now, `pole_${s}`, v.set(L.out, L.up ?? 0, L.forward).normalize());
      else put(now, `pole_${s}`, v.set(SIDE[s] * k.out, k.up ?? -.1, k.forward).normalize());
      now[ROW[`thigh_${s}`]] = L ? L.roll ?? 0 : a.thighRoll ?? 0;
    }
    return now;
  }
  const args = { seat: V(), feet: { l: V(), r: V() }, hands: { l: V(), r: V() }, forward: V(), up: V(), legs: { l: { toe: [0, 0, 0] }, r: { toe: [0, 0, 0] } } };
  const hold = { transfer: 1, reins: 0, drop: 1, lift: 0 }, cloth = { over: 0, beside: 1, yaw: 0 };
  return {
    aside, stand: { x: stand.x, z: stand.z, yaw: Y0 }, keys: { times, iron, mane, cantle, pommel },
    /** How far a skirt is laid on its sheet at `t` (rider-drape.js). */
    laid: t => span(t, .06, .17),
    /** And how far over the saddle's heads (as her knees come to them), on a body facing `yaw` as last placed. */
    cloth(t) { cloth.over = span(t, .52, .72); cloth.beside = 1 - span(t, .6, .85); cloth.yaw = out[ROW.yaw]; return cloth; },
    place(t, a) {
      t = clamp01(t);
      const r1 = seated(a);
      for (const [r, ks] of own) for (const [i, n] of ks) for (let k = 0; k < n; k++) r[i + k] = r1[i + k];
      between(times, rows, t, out);
      const yaw = out[ROW.yaw];
      actorRoot.quaternion.setFromEuler(e.set(out[ROW.pitch], yaw, -out[ROW.roll]));
      root.getWorldQuaternion(rq);
      const W = (k, p) => p.set(out[ROW[k]], out[ROW[k] + 1], out[ROW[k] + 2]).applyMatrix4(root.matrixWorld);
      W('seat', args.seat); W('foot_l', args.feet.l); W('foot_r', args.feet.r); W('hand_l', args.hands.l); W('hand_r', args.hands.r);
      args.forward.set(Math.sin(yaw), 0, Math.cos(yaw)); args.up.copy(Y);
      // knees and toes in the rider's own axes, as pose.apply takes them
      for (const s of ['l', 'r']) {
        const L = args.legs[s], left = w.crossVectors(args.up, args.forward);
        get(out, `pole_${s}`, v); L.forward = v.dot(args.forward); L.out = v.dot(left); L.up = v.y; L.roll = out[ROW[`thigh_${s}`]];
        get(out, `toe_${s}`, v).normalize(); L.toe[0] = v.dot(args.forward); L.toe[1] = v.dot(left); L.toe[2] = v.y;
      }
      args.forward.applyQuaternion(rq); args.up.applyQuaternion(rq);
      args.lean = out[ROW.lean]; args.look = out[ROW.look] + (a.look ?? 0) * (1 - span(t, .12, .2)); // standing by the horse he looks about him
      args.nod = out[ROW.nod]; args.sway = (a.sway ?? 0) * span(t, .9, 1);
      // The reins: up off the neck into the left hand as it goes to the mane, one to each hand at the end.
      const taken = letGo(1 - clamp01((t - .03) / .13));
      hold.reins = taken.hold; hold.drop = taken.drop; hold.lift = taken.lift; hold.transfer = 1 - span(t, .9, .985);
      Object.assign(args, hold);
      pose.bindGrip();
      const short = pose.apply(args);
      // The right palm laid on the leather it holds: the cantle, then the pommel (or the fixed head).
      const toMane = span(t, .03, .1) * (1 - hold.reins);
      // (and the left on its way to the mane, flat, till it closes on the reins)
      if (toMane > 0) pose.palm('l', v.set(-.9, .25, .1).applyQuaternion(rq), w.set(-.2, -.9, 0).applyQuaternion(rq), toMane);
      const onCantle = span(t, .18, .25) * (1 - span(t, .47, .52)), onPommel = span(t, aside ? .5 : .58, aside ? .56 : .64) * (1 - span(t, .84, .9));
      if (onCantle > 0) pose.palm('r', v.set(-.95, -.12, -.2).applyQuaternion(rq), w.set(-.25, -.95, 0).applyQuaternion(rq), onCantle, .35);
      if (onPommel > 0) pose.palm('r', v.set(-.1, -.28, .95).applyQuaternion(rq), w.set(.1, -.9, -.45).applyQuaternion(rq), onPommel, .35);
      return { ...hold, short };
    },
    /** The tack's frame: each iron hung till its foot is in it, then under that foot; the reins where the hands are. */
    tackFrame(t, frame) {
      const near = span(t, .245, .305), off = span(t, .84, .9), settleL = span(t, .74, .82), settleR = span(t, .88, .94);
      for (const [side, s, settle] of [[1, 'l', settleL], [-1, 'r', settleR]]) {
        const at = pose.soleAt(s, root);
        if (at) frame.feet[side].lerp(at, 1 - settle);
      }
      const yaw = { 1: pose.footTurn('l', root).yaw * (1 - settleL), [-1]: pose.footTurn('r', root).yaw * (1 - settleR) };
      frame.hung = { 1: 1 - near, [-1]: 1 - off }; frame.ironYaw = yaw;
      return frame;
    },
  };
}
