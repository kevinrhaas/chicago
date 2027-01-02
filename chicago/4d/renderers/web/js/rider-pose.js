// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * rider-pose.js — a portable human seated in a saddle (T-3560).
 *
 * No figure carries a riding clip, so the rider is posed each frame from the figure's own
 * standing pose by two-bone reaching on the contract skeleton (the 56 bones every portable
 * human shares): the pelvis set on the saddle's seat, each leg reaching from the hip to its
 * stirrup iron with the knee forward and out round the horse's barrel, the heel down and the
 * toe a little out; each arm reaching from the shoulder to its rein hand with the elbow at the
 * side; the back a little forward of upright, more at the trot. Everything is rewritten from
 * the stored standing pose every frame, so nothing accumulates (three's mixer does not rewrite
 * a bone whose track never changes; driver-life.js and cab-passenger.js have the same rule).
 *
 * Targets are in the WORLD frame; the figure's root may hang anywhere (riding.js hangs it on
 * the horse's trunk bone, so the rider rises and falls with the horse's back).
 */
import * as THREE from 'three';
import { createReinGrip } from './rein-grip.js';
import { IRON } from './saddlery.js';

const NEED = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r',
  'foot_l', 'foot_r', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r'];

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
const _q = new THREE.Quaternion(), _p = new THREE.Quaternion();
const wp = (bone, out = new THREE.Vector3()) => bone.getWorldPosition(out);

/** Turn `bone` in the world so that the direction `from` becomes `to` (both world vectors). */
function turnToward(bone, from, to) {
  // T-3553: nor a direction that is not a number (NaN fails every comparison): a limb so turned is drawn nowhere.
  if (!(from.lengthSq() >= 1e-12) || !(to.lengthSq() >= 1e-12)) return;
  _q.setFromUnitVectors(from.clone().normalize(), to.clone().normalize());
  bone.parent.getWorldQuaternion(_p);
  const local = _p.clone().invert().multiply(_q).multiply(_p);
  bone.quaternion.premultiply(local);
  bone.updateMatrixWorld(true);
}

/**
 * Two links a -> b -> c reaching c to `target`, the middle joint bent toward `pole` (a world
 * direction). Returns how far short the reach fell (0 when it got there).
 */
export function reach(a, b, c, target, pole) {
  const pa = wp(a, _a), pb = wp(b, _b).clone(), pc = wp(c, _c).clone();
  const l1 = pa.distanceTo(pb), l2 = pb.distanceTo(pc);
  const to = target.clone().sub(pa), far = to.length();
  const d = THREE.MathUtils.clamp(far, Math.abs(l1 - l2) + 1e-4, l1 + l2 - 1e-4);
  const dir = to.normalize();
  const cosA = THREE.MathUtils.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
  const perp = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir)));
  if (perp.lengthSq() < 1e-10) perp.set(0, 1, 0).sub(dir.clone().multiplyScalar(dir.y));
  perp.normalize();
  const joint = pa.clone().addScaledVector(dir, cosA * l1).addScaledVector(perp, sinA * l1);
  turnToward(a, pb.clone().sub(pa), joint.clone().sub(pa));
  const nb = wp(b, _b).clone(), nc = wp(c, _c).clone();
  turnToward(b, nc.clone().sub(nb), target.clone().sub(nb));
  return Math.max(0, far - (l1 + l2));
}

/**
 * Bind to a figure (`scene` holds its bones, `root` is its root) standing in its first pose.
 * Returns null on a rig that is not the contract skeleton.
 */
export function createRiderPose(scene, root) {
  const bones = {};
  scene.traverse(o => { if (o.isBone && NEED.includes(o.name)) bones[o.name] = o; });
  if (!NEED.every(n => bones[n])) return null;
  scene.traverse(o => { if (o.isBone && !bones[o.name]) bones[o.name] = o; });
  root.updateMatrixWorld(true);
  const base = new Map(Object.values(bones).map(b => [b, b.quaternion.clone()]));
  const basePos = root.position.clone();
  // The figure's own frame: forward from heel to toe, up from pelvis to head, left = up x forward.
  const rootQ = root.getWorldQuaternion(new THREE.Quaternion()), rootInvQ = rootQ.clone().invert();
  const local = v => v.clone().applyQuaternion(rootInvQ);
  const toe = bones.ball_l ?? null;
  const fwdLocal = local(toe ? wp(toe).sub(wp(bones.foot_l)) : new THREE.Vector3(0, 0, 1)).setY(0).normalize();
  const upLocal = new THREE.Vector3(0, 1, 0);
  const leftLocal = new THREE.Vector3().crossVectors(upLocal, fwdLocal).normalize();
  const legLength = wp(bones.thigh_l).distanceTo(wp(bones.calf_l)) + wp(bones.calf_l).distanceTo(wp(bones.foot_l));
  const pelvisHeight = local(wp(bones.pelvis).sub(root.getWorldPosition(new THREE.Vector3()))).y;
  // T-4311: how far the sole is under the ball of the foot, standing (the ball joint over the
  // ground the figure stands on): where a foot in an iron bears on its tread (saddleTargets rootFrame).
  const soleBelowBall = bones.ball_l && bones.ball_r
    ? (['l', 'r'].map(s => local(wp(bones[`ball_${s}`]).sub(root.getWorldPosition(new THREE.Vector3()))).y).reduce((a, b) => a + b) / 2) : NaN;
  // T-4307 (People H21): the hands closed on the reins (rein-grip.js), bound in the standing
  // pose (restored, before any reach) the first time a pose asks for `reins`; null for a rig
  // without the contract hand. It reads only the hands' own frames, so the bind is the same
  // whatever the arms do.
  let grip;
  const gripOf = () => {
    if (grip === undefined) {
      const meshes = []; scene.traverse(o => { if (o.isSkinnedMesh) meshes.push(o); });
      grip = createReinGrip(bones, meshes);
    }
    return grip;
  };
  // T-4311: each foot's vertices about the ball of the foot (the shoe's, or the skin's when
  // bare), found once from the bind pose, and the sole under the ball: where a foot in an iron
  // bears on its tread.
  let soles;
  const solesOf = () => {
    if (soles) return soles;
    soles = { l: [], r: [], under: { l: null, r: null } };
    const cand = { l: [], r: [] }, shod = { l: false, r: false }, p = new THREE.Vector3(), ballAt = { l: null, r: null };
    scene.traverse(m => {
      if (!m.isSkinnedMesh || !m.skeleton) return;
      const name = (Array.isArray(m.material) ? m.material[0] : m.material)?.name ?? '';
      const shoe = /^footwear/.test(name);
      if (!shoe && name.split('__')[0] !== 'skin') return;
      const names = m.skeleton.bones.map(b => b?.name ?? ''), si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight, P = m.geometry.attributes.position;
      if (!si || !sw) return;
      const ball = {};
      for (const s of ['l', 'r']) {
        const k = names.indexOf(`ball_${s}`);
        ball[s] = k < 0 ? null : new THREE.Vector3().setFromMatrixPosition(m.skeleton.boneInverses[k].clone().invert());
        if (k >= 0 && !ballAt[s]) ballAt[s] = { inv: m.skeleton.boneInverses[k], at: ball[s] };
      }
      for (let i = 0; i < P.count; i++) {
        let bj = 0, bw = -1;
        for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; bj = si.getComponent(i, k); } }
        const f = /^(foot|ball)_([lr])$/.exec(names[bj] ?? '');
        if (!f || !ball[f[2]]) continue;
        p.fromBufferAttribute(P, i).applyMatrix4(m.bindMatrix);
        if (Math.hypot(p.x - ball[f[2]].x, p.z - ball[f[2]].z) > .09) continue;
        cand[f[2]].push({ m, i, y: p.y, shoe }); if (shoe) shod[f[2]] = true;
      }
    });
    for (const s of ['l', 'r']) {
      const c = shod[s] ? cand[s].filter(x => x.shoe) : cand[s], low = Math.min(...c.map(x => x.y));
      soles[s] = c.map(x => [x.m, x.i]);
      // The sole under the ball, standing, in the ball's own frame: it rides the ball as posed.
      if (ballAt[s] && Number.isFinite(low)) soles.under[s] = new THREE.Vector3(ballAt[s].at.x, low, ballAt[s].at.z).applyMatrix4(ballAt[s].inv);
    }
    return soles;
  };
  // T-4735, T-4737: the standing foot in the figure's own frame (forward +z, left +x): its ankle to
  // the ball, and the ankle to the sole under the ball, so a foot can be asked for by where its sole bears.
  const own = v => { const l = local(v); return new THREE.Vector3(l.dot(leftLocal), l.y, l.dot(fwdLocal)); };
  const rootAt = root.getWorldPosition(new THREE.Vector3()), rest = { at: {} };
  for (const n of ['pelvis', 'foot_l', 'foot_r', 'hand_l', 'hand_r', 'ball_l', 'ball_r', 'head']) if (bones[n]) rest.at[n] = own(wp(bones[n]).sub(rootAt));
  for (const s of ['l', 'r']) {
    const a = rest.at[`foot_${s}`], b = rest.at[`ball_${s}`] ?? a.clone().add(new THREE.Vector3(0, -.04, .14));
    rest[s] = { toe: b.clone().sub(a), sole: new THREE.Vector3(b.x, 0, b.z).sub(a) };
  }
  const pose = {
    bones, legLength, pelvisHeight, soleBelowBall, rest,
    /** T-4735: how far foot `s` is pitched toe up of flat as now posed (radians), and the way it points round `frame`'s up (0 ahead, + to its +x). */
    footTurn(s, frame) {
      const ball = bones[`ball_${s}`];
      if (!ball) return { pitch: 0, yaw: 0 };
      const d = wp(ball).sub(wp(bones[`foot_${s}`])).applyQuaternion(frame.getWorldQuaternion(new THREE.Quaternion()).invert());
      const flat = rest[s].toe;
      return { pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)) - Math.atan2(flat.y, Math.hypot(flat.x, flat.z)), yaw: Math.atan2(d.x, d.z) };
    },
    /**
     * T-4311: where foot `s` ('l', 'r') bears on a tread under the ball of its foot, as now posed:
     * the point in `frame`'s local space (the horse root) at the sole under the ball (where it
     * was standing, carried with the ball), raised or lowered to the lowest of the sole over a
     * tread `IRON.tread_w_m` across and `IRON.tread_d_m` deep there; null without a ball joint.
     */
    soleOn(s, frame) {
      const S = solesOf(), list = S[s], ball = bones[`ball_${s}`];
      if (!S.under[s] || !ball) return null;
      frame.updateWorldMatrix(true, false); ball.updateWorldMatrix(true, false);
      const inv = new THREE.Matrix4().copy(frame.matrixWorld).invert();
      const B = S.under[s].clone().applyMatrix4(ball.matrixWorld).applyMatrix4(inv), p = new THREE.Vector3();
      // The forefoot's sole about the ball, as posed: the tread centred across its width, its top
      // at the lowest of the sole over it and SOLE_CLEAR_M round its edges (the arch's feet).
      const pts = [];
      for (const [m, i] of list) {
        m.getVertexPosition(i, p).applyMatrix4(m.matrixWorld).applyMatrix4(inv);
        if (Math.hypot(p.x - B.x, p.z - B.z) <= SOLE_REACH_M) pts.push(p.clone());
      }
      if (!pts.length) return B;
      let x0 = Infinity, x1 = -Infinity;
      for (const q of pts) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); }
      const xc = (x0 + x1) / 2, ha = IRON.tread_w_m / 2 + SOLE_CLEAR_M, hb = IRON.tread_d_m / 2 + SOLE_CLEAR_M;
      let low = Infinity;
      for (const q of pts) if (Math.abs(q.x - xc) <= ha && Math.abs(q.z - B.z) <= hb) low = Math.min(low, q.y);
      return Number.isFinite(low) ? new THREE.Vector3(xc, low, B.z) : B;
    },
    /** T-4737: the sole under the ball of foot `s` as now posed, in `frame`'s space (it rides the ball; no single vertex moves it). */
    soleAt(s, frame, out = new THREE.Vector3()) {
      const S = solesOf(), ball = bones[`ball_${s}`];
      if (!S.under[s] || !ball) return null;
      return frame.worldToLocal(ball.localToWorld(out.copy(S.under[s])));
    },
    /** T-4737: bind the rein grip now (in the standing pose every frame starts from), not at the first rein held. */
    bindGrip() { if (grip !== undefined) return; for (const [b, k] of base) b.quaternion.copy(k); root.updateMatrixWorld(true); gripOf(); },
    /** T-4737: turn hand `s`, where the arm put it, so that its fingers lie along `along` and its palm faces `toward` (world), by `w` (0..1); each finger joint then bent `curl` radians round what it holds. */
    palm(s, along, toward, w = 1, curl = 0) {
      const ax = grip?.hands?.[s]?.ax, hand = bones[`hand_${s}`];
      if (!ax || !(w > 0)) return;
      const a = along.clone().normalize(), n = toward.clone().addScaledVector(a, -toward.dot(a)).normalize();
      const want = new THREE.Matrix4().makeBasis(a, n, new THREE.Vector3().crossVectors(a, n))
        .multiply(new THREE.Matrix4().makeBasis(ax.along, ax.palm, new THREE.Vector3().crossVectors(ax.along, ax.palm)).transpose());
      hand.parent.getWorldQuaternion(_p);
      hand.quaternion.slerp(_p.invert().multiply(_q.setFromRotationMatrix(want)), w);
      hand.updateMatrixWorld(true);
      if (!curl) return;
      const axis = a.cross(n);
      for (const f of ['index', 'middle', 'ring', 'pinky']) for (const k of ['01', '02', '03']) {
        const b = bones[`${f}_${k}_${s}`];
        if (!b) continue;
        b.parent.getWorldQuaternion(_p);
        b.quaternion.premultiply(_p.clone().invert().multiply(_q.setFromAxisAngle(axis, curl * w)).multiply(_p));
        b.updateMatrixWorld(true);
      }
    },
    /** The bound rein grip (rein-grip.js), once a pose has asked for `reins`; else null. */
    get grip() { return grip ?? null; },
    /** What the last pose's rein grip did per hand (rein-grip.js apply), or null. */
    gripState: null,
    /** T-4307: how far the last pose's reins had gone from the hands to the neck (0..1). */
    reinDrop: 0,
    /** The figure's forward, up and left (+x of a horse's near side) in its root's local frame. */
    axes: { forward: fwdLocal, up: upLocal, left: leftLocal },
    /**
     * Pose for this frame. `seat` = where the pelvis sits (world); `feet` / `hands` = { l, r }
     * world targets for the ankles and the palms; `forward` / `up` = the horse's world axes;
     * `lean` = radians forward of upright; `look` = radians the head turns (left +); `sway` =
     * radians the back rolls toward the left with the horse's stride; `nod` = radians the head
     * drops (riding.js riderLife); `knee` = which way the knees bend ({ forward, out, up }: up
     * -0.1 unless said; board-climb.js lifts them for a seat and a step). `legs` (T-3644, a side
     * saddle) = { l, r }, each leg's own knee pole { forward, out, up } in the horse's axes (out
     * toward the near side, whichever leg), its thigh `roll` and its toe's way `toe` = [forward,
     * out, up]; without it both legs mirror `knee` and `thighRoll` astride. `reins` (T-4307, 0..1):
     * how far the hands are closed on the reins and turned to the rider's hold after the arms
     * reach (rein-grip.js); 0, the default, leaves the hands as the arms' reach left them.
     * `lift`, `drop` (T-4307, 0..1): how far the reins have come up off the palms and gone from
     * the hands to the neck as the rider lets them go (rein-grip.js letGo); the tack lays each
     * rein that far (rootFrame `drop`).
     */
    apply({ seat, feet, hands, forward, up, lean = .08, look = 0, sway = 0, nod = 0, knee = { forward: .6, out: 1.2 }, thighRoll = 0, legs = null, reins = 0, transfer = 0, drop = 0, lift = 0 }) {
      for (const [b, q] of base) b.quaternion.copy(q);
      root.position.copy(basePos);
      root.updateMatrixWorld(true);
      if (reins > 0) gripOf();
      // The seat: move the root so the pelvis is on it.
      const off = seat.clone().sub(wp(bones.pelvis));
      const parentInv = root.parent ? root.parent.matrixWorld.clone().invert() : new THREE.Matrix4();
      const rootWorld = root.getWorldPosition(new THREE.Vector3()).add(off);
      root.position.copy(rootWorld.applyMatrix4(parentInv));
      root.updateMatrixWorld(true);
      const side = new THREE.Vector3().crossVectors(up, forward).normalize(); // the horse's left
      // The back a little forward; the neck and head keep the eyes level.
      const tip = (bone, a) => {
        bone.parent.getWorldQuaternion(_p);
        _q.setFromAxisAngle(side, a);
        bone.quaternion.premultiply(_p.clone().invert().multiply(_q).multiply(_p));
        bone.updateMatrixWorld(true);
      };
      tip(bones.spine_01, lean * .5); tip(bones.spine_02, lean * .5);
      tip(bones.neck_01, -lean * .5); tip(bones.head, -lean * .5 + nod);
      if (sway) {
        // The back rolls with the stride from the waist up; the neck takes most of it back.
        const roll = (bone, a) => { bone.parent.getWorldQuaternion(_p); _q.setFromAxisAngle(forward, a); bone.quaternion.premultiply(_p.clone().invert().multiply(_q).multiply(_p)); bone.updateMatrixWorld(true); };
        roll(bones.spine_01, sway * .5); roll(bones.spine_02, sway * .5); roll(bones.neck_01, -sway * .7);
      }
      if (look) { bones.head.parent.getWorldQuaternion(_p); _q.setFromAxisAngle(up, look); bones.head.quaternion.premultiply(_p.clone().invert().multiply(_q).multiply(_p)); bones.head.updateMatrixWorld(true); }
      const short = {};
      for (const [s, sign] of [['l', 1], ['r', -1]]) {
        // Knee forward and out, round the barrel; then the heel down, toe a little out. On a side
        // saddle each leg has its own: both knees to the near side.
        const leg = legs?.[s];
        const pole = leg ? forward.clone().multiplyScalar(leg.forward).addScaledVector(side, leg.out).addScaledVector(up, leg.up ?? 0)
          : forward.clone().multiplyScalar(knee.forward).addScaledVector(side, sign * knee.out).addScaledVector(up, knee.up ?? -.1);
        const roll = leg ? leg.roll ?? 0 : thighRoll;
        short[`leg_${s}`] = reach(bones[`thigh_${s}`], bones[`calf_${s}`], bones[`foot_${s}`], feet[s], pole);
        // T-3644: the thigh rolled in about its own line, its flat laid to the saddle (a rider is
        // taught to turn the thigh in from the hip): a wide-hipped figure's inner thigh otherwise
        // stands in the barrel. The knee stays where it is; the shin is laid back on the iron.
        if (roll) {
          const th = bones[`thigh_${s}`], ca = bones[`calf_${s}`], ft = bones[`foot_${s}`];
          const axis = wp(ca).sub(wp(th)).normalize();
          th.parent.getWorldQuaternion(_p);
          _q.setFromAxisAngle(axis, sign * roll);
          th.quaternion.premultiply(_p.clone().invert().multiply(_q).multiply(_p));
          th.updateMatrixWorld(true);
          const knee = wp(ca).clone();
          turnToward(ca, wp(ft).clone().sub(knee), feet[s].clone().sub(knee));
        }
        const foot = bones[`foot_${s}`], ball = bones[`ball_${s}`];
        if (ball) {
          const toe = leg?.toe;
          const want = toe ? forward.clone().multiplyScalar(toe[0]).addScaledVector(side, toe[1]).addScaledVector(up, toe[2]).normalize()
            : forward.clone().addScaledVector(side, sign * TOE_OUT).addScaledVector(up, TOE_UP).normalize();
          turnToward(foot, wp(ball).sub(wp(foot)), want);
        }
        // Elbow back at the side and a little out; the hand to the rein.
        const elbow = forward.clone().multiplyScalar(-1).addScaledVector(up, -.6).addScaledVector(side, sign * .35);
        short[`arm_${s}`] = reach(bones[`upperarm_${s}`], bones[`lowerarm_${s}`], bones[`hand_${s}`], hands[s], elbow);
      }
      // T-4307: the hands on the reins (the wrists stay where the arms put them).
      pose.gripState = grip ? grip.apply({ forward, up, hold: reins, transfer, drop, lift }) : null;
      pose.reinDrop = grip ? drop : 0;
      return short;
    },
    /** Back to the figure's own standing pose. */
    release() { for (const [b, q] of base) b.quaternion.copy(q); root.position.copy(basePos); root.updateMatrixWorld(true); pose.gripState = null; pose.reinDrop = 0; },
  };
  return pose;
}

/**
 * T-4735: a rider's foot in the iron, as the way from his ankle to the ball of his foot (ahead 1):
 * a little out, and the heel about ten degrees under the toe. (The ankle joint stands 4 cm over
 * the ball in a flat foot; at the .12 this was, the heel hung 23 degrees down and the shoe lay
 * across the tread rather than on it.)
 */
export const TOE_OUT = .25, TOE_UP = -.09;
/** T-4311: how far about the ball the forefoot's sole is read for the plane a tread meets (rider-pose soleOn). */
const SOLE_REACH_M = 0.08, SOLE_CLEAR_M = 0.01;
/** T-4311: the tread's top over the fit's iron point (`iron`) as it was drawn before irons hung from the foot. */
const FIT_TREAD_M = 0.047;
/**
 * Where a rider's seat, irons and hands are on a fitted saddle (saddlery.js `fitTack`), as the
 * horse's trunk now rides. `fit` = saddle_horses.json `fit` (metres in the horse root's frame,
 * +z ahead, +x the near side). `world(root)` gives `apply`'s targets; `rootFrame(root, pose)`
 * gives the tack's `update` its irons and the solved hands, so the reins end in the hands.
 */
export function saddleTargets(tack, fit, { lean = fit.lean_walk_rad ?? .08, rise = 0, give = 0 } = {}) {
  const seat = tack.seat().add(new THREE.Vector3(0, fit.seat_above_m, fit.seat_back_m));
  const iron = side => tack.stirrupBar(side).add(new THREE.Vector3(side * fit.iron_out_m, -fit.leather_m, fit.iron_back_m));
  const ankle = side => iron(side).add(new THREE.Vector3(side * fit.ankle_out_m, fit.ankle_above_iron_m, -fit.ankle_behind_iron_m));
  // T-3644: on a side saddle (fit.seat 'side') the left foot is in the one, near, iron and the
  // right leg is over the fixed head, its foot hanging down the near shoulder `off_foot_m` from
  // the seat (moving with it).
  const sideSeat = fit.seat === 'side';
  // `rise`: the seat lifted out of the saddle (a rising trot); `give`: the hands carried forward
  // with the horse's head as it nods (riding.js riderLife). Both 0 is the fitted seat.
  const hand = side => seat.clone().add(new THREE.Vector3(side * fit.hands_apart_m / 2, fit.hands_above_m + rise * .5, fit.hands_ahead_m + give));
  const W = (root, v) => root.localToWorld(v.clone());
  return {
    seat, iron, hand, lean,
    world(root) {
      root.updateMatrixWorld(true);
      const q = root.getWorldQuaternion(new THREE.Quaternion());
      const up = seat.clone().add(new THREE.Vector3(0, rise, 0));
      const right = sideSeat ? up.clone().add(new THREE.Vector3(...fit.off_foot_m)) : ankle(-1);
      return { seat: W(root, up), feet: { l: W(root, ankle(1)), r: W(root, right) }, hands: { l: W(root, hand(1)), r: W(root, hand(-1)) },
        forward: new THREE.Vector3(0, 0, 1).applyQuaternion(q), up: new THREE.Vector3(0, 1, 0).applyQuaternion(q), lean };
    },
    rootFrame(root, pose, transfer = 0) {
      const grip = s => pose.bones[`middle_01_${s}`] ?? pose.bones[`hand_${s}`];
      const local = b => root.worldToLocal(b.getWorldPosition(new THREE.Vector3()));
      // T-4307: a hand closed on its rein holds it at its socket, the rein's way out of the fist
      // beside the index finger and under the thumb (rein-grip.js path; saddlery.js `grips`).
      const way = s => pose.grip?.path(s)?.map(p => root.worldToLocal(p)) ?? null;
      const l = way('l'), r = way('r');
      const left = l?.[2] ?? local(grip('l'));
      const right = r?.[2] ?? local(grip('r'));
      // The tack follows the entire path through the palm when a grip is bound.
      if (transfer && l && r) r.forEach((p, i) => p.lerp(l[i], transfer));
      else if (transfer) right.lerp(left, transfer);
      // T-4311 (Kevin, 2026-12-26, "riders should not sink into saddles"; the sole stood 2 to 6 cm
      // through the tread): each iron is hung where the foot in it bears, its tread's top under the
      // ball of the foot at the lowest of the sole over it (pose.soleOn; else soleBelowBall under the
      // ball), not where the fit aims the ankle from; the leather takes up the difference. Without a
      // ball joint, the tread where the fit put it.
      // The foot is held to its ankle's place over the iron (`ankle`), so where it bears is found
      // once for the body and this fit and kept as an offset from the iron's place: the iron rides
      // with the foot and does not jump as single vertices of the sole come over its edges.
      const tread = (side, s) => {
        const at = iron(side), kept = pose.treadOffsets?.fit === fit ? pose.treadOffsets : (pose.treadOffsets = { fit });
        if (!(s in kept)) { const on = pose.soleOn?.(s, root); kept[s] = on ? on.sub(at) : null; }
        if (kept[s]) return at.add(kept[s]);
        const ball = pose.bones?.[`ball_${s}`];
        return ball && Number.isFinite(pose.soleBelowBall) ? local(ball).add(new THREE.Vector3(0, -pose.soleBelowBall, 0))
          : iron(side).add(new THREE.Vector3(0, FIT_TREAD_M, 0));
      };
      // T-4307: letting go, the reins on their way from the hands to the neck (saddlery.js).
      // T-4735: a broad wooden tread lies along the sole (saddlery.js turns it with `turns`).
      const turns = pose.footTurn ? { 1: pose.footTurn('l', root), [-1]: pose.footTurn('r', root) } : null;
      return { feet: { 1: tread(1, 'l'), [-1]: tread(-1, 'r') }, turns, hands: { 1: left, [-1]: right },
        grips: { 1: l, [-1]: transfer === 1 ? l : r }, drop: pose.reinDrop ?? 0 };
    },
  };
}
