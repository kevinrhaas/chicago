// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * rein-grip.js — a rider's hands closed on the reins (T-4307, People H21).
 *
 * Before this, rider-pose.js reached each wrist to its rein place and left the hand as the
 * standing clip had it: the fingers open, the palm wherever the forearm's swing turned it, and
 * the rein drawn to the middle finger's knuckle bone (inside the hand). The 16 December review
 * measured all 15 finger joints unchanged in 3,008 rider hand samples.
 *
 * Here each hand gets a grip socket and is closed on it, after the arm's reach:
 *   - the socket: where the rein crosses the palm, under the knuckles (`along` of the way from
 *     the wrist to the middle finger's knuckle), the rein's own radius off the palm's skin. The
 *     palm's thickness there and each finger's and the thumb's thickness are read once from the
 *     figure's own skin at bind (a glove's where one is worn), never per frame;
 *   - the fingers close on the rein, each joint its share of the bend within what a finger
 *     bends (degrees at the knuckle, the middle joint and the last), until the finger's middle
 *     and last bones meet the rein, solved once at bind in the hand's own frame (the hand is
 *     rigid, so the solve holds in every pose);
 *   - the thumb comes over the top of the fist and presses the rein onto the side of the index
 *     finger's middle bone, where the rein comes out of the hand (thumb opposition), solved once
 *     at bind within its joints' range;
 *   - the wrist turns the hand to the rider's hold: thumb on top and a little forward, the palm
 *     toward the other hand, the knuckles toward the bit. Part of the turn goes to the forearm
 *     (pronation and supination), the rest to the wrist, and the wrist is held within its
 *     range of flexion, extension, radial and ulnar deviation and twist (relative to the
 *     standing clip's relaxed hand), so a hand can fall short of the asked hold but never bends
 *     past a joint;
 *   - the rein's way through the hand: from the socket along the channel the fingers close
 *     round, out beside the index finger, between it and the thumb, and on to the bit
 *     (`path`, for saddlery.js), so it is drawn through the fist, not through a finger.
 *
 * `hold` (0..1) closes the hand and turns the wrist together, so a pickup and a release are
 * a blend, not a snap; at 0 every bone is exactly as rider-pose.js left it.
 *
 * Letting go (T-4307 round 2; the 21 December progress note: "release on getting down (still
 * dropped at once)"): before a rider gets down the hands open on the reins and the reins slide
 * out of them onto the horse's neck (`letGo`, REIN_LET_GO), so neither the fingers nor the
 * leather jump. `drop` (0..1) is how far a rein has gone from the hand toward the neck
 * (saddlery.js lays it between the two ways); while a rein is on its way the hand's socket and
 * path stay defined (in the hand's own frame, so the rein leaves an open palm, not the fist).
 *
 * Numbers: the power grip of Napier (1956) as human-actions.js uses it (finger limits 80/105/75
 * degrees); wrist ranges after the AAOS normal values (flexion 70-80, extension 60-70, radial
 * deviation 20, ulnar 30). The hold itself (thumbs on top, the line elbow-hand-bit) is the usual
 * riding instruction. Reconstructed as numbers; liberty L-human-actions-3415.
 */
import * as THREE from 'three';

const DEG = Math.PI / 180;
const FINGERS = Object.freeze(['index', 'middle', 'ring', 'pinky']);
export const REIN_GRIP = Object.freeze({
  // The rein's radius (saddlery.js draws the rein as a 5.5 mm tube).
  rein: 0.0055,
  // Where the rein crosses the palm: this share of the way from the wrist to the middle knuckle,
  // and its slant across the palm, lower toward the little finger (Napier's oblique power grip,
  // human-actions.js GRIP.slant).
  along: 0.9, slant: 16 * DEG,
  // How far across the knuckle line (either way from it) and along (either way) the palm's
  // skin is read for its thickness at the socket (metres, hand frame).
  palmWindow: Object.freeze({ along: 0.014, across: 0.022 }),
  // Each finger's bend at full closure, at the knuckle, the middle joint and the last (degrees):
  // within Napier's limits as human-actions.js GRIP has them (80, 105, 75).
  bend: Object.freeze([78, 100, 62]),
  // The thumb's joints may turn at most this far from the standing clip's (degrees).
  thumbLimit: Object.freeze([55, 55, 75]),
  // The asked hold: the thumb (the radial side) tilted forward of straight up, the knuckles
  // down toward the bit and in toward the other hand (radians and shares).
  tilt: 22 * DEG, down: 0.3, inward: 0.12,
  // Wrist ranges from the relaxed hand: flexion, extension, radial and ulnar deviation, twist
  // left at the wrist (radians); `fore`, the share of the twist the forearm takes, and the most
  // it takes (radians).
  wrist: Object.freeze({ flex: 70 * DEG, ext: 60 * DEG, radial: 20 * DEG, ulnar: 30 * DEG, twist: 30 * DEG }),
  fore: 0.75, foreMax: 85 * DEG,
});

/**
 * T-4307: the let-go before getting down. Over `s` seconds the hands open (the first `open` of
 * it, from fully closed to the clip's own hand); once they are all but open each rein comes off
 * its hand (`lift`, from `lift[0]` of it to `lift[1]`): first up off the palm (`off[0]` metres
 * along its normal, clear of the relaxed fingers), then on toward the bit to `off[1]` metres
 * past the open hand's fingertips, as the horse's head draws a loose rein out of an open hand,
 * over the fingers, never through them; and from `slide[0]` it goes on to the neck, which lies
 * below and outside the hand, in front of the fingers. So the leather never runs out through a
 * closed fist or across the open fingers. Chosen by eye against a rider dropping the reins on
 * the neck before dismounting; liberty L-human-actions-3415.
 */
export const REIN_LET_GO = Object.freeze({ s: 0.9, open: 0.45, lift: Object.freeze([0.33, 0.6]), slide: Object.freeze([0.58, 1]), off: Object.freeze([0.03, 0.015]) });
const ease = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const span = (k, [a, b]) => ease((k - a) / (b - a));
/**
 * How far through the let-go (`u`, 0..1): the hands' `hold` left (1 closed .. 0 open), the
 * reins' `lift` off the palms (0..1) and their `drop` (0 in hand .. 1 on the neck).
 */
export function letGo(u) {
  const L = REIN_LET_GO, k = Math.min(1, Math.max(0, Number.isFinite(u) ? u : 0));
  return { hold: 1 - ease(k / L.open), lift: span(k, L.lift), drop: span(k, L.slide) };
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), _m = new THREE.Matrix4(), _n = new THREE.Matrix4();
const X = new THREE.Vector3(1, 0, 0);

/** The hand's own axes (hand frame): along to the middle knuckle, across to the index, the palm's normal. */
function handAxes(bones, s) {
  const hand = bones[`hand_${s}`];
  hand.updateMatrixWorld(true);
  const inv = hand.matrixWorld.clone().invert();
  const at = n => bones[n].getWorldPosition(new THREE.Vector3()).applyMatrix4(inv);
  const knuckle = at(`middle_01_${s}`), index1 = at(`index_01_${s}`), pinky1 = at(`pinky_01_${s}`);
  const along = knuckle.clone().normalize();
  const across = pinky1.clone().sub(index1);
  // human-actions.js (T-3456): palm = along x across on the right hand, across x along on the left.
  const palm = s === 'r' ? along.clone().cross(across) : across.clone().cross(along);
  palm.addScaledVector(along, -palm.dot(along)).normalize();
  const index = index1.clone().sub(pinky1);
  index.addScaledVector(along, -index.dot(along)).addScaledVector(palm, -index.dot(palm)).normalize();
  return { along, palm, index, knuckleLen: knuckle.length(), knuckle, index1, inv };
}

/**
 * Read the hand's skin at bind: the palm's surface over the socket (hand frame, along the palm
 * normal) and each finger's and the thumb's half thickness. Vertices are taken in their own
 * bone's frame, which is the same in every pose. Returns null when no skin is found.
 */
function readSkin(meshes, bones, s, ax) {
  const W = REIN_GRIP.palmWindow, aim = REIN_GRIP.along * ax.knuckleLen, aimAcross = ax.knuckle.dot(ax.index);
  const DIGITS = [...FINGERS, 'thumb'];
  let palmTop = -Infinity, palmSeen = 0;
  const radii = DIGITS.map(() => []);
  const p = new THREE.Vector3(), q = new THREE.Vector3();
  for (const mesh of meshes) {
    const g = mesh.geometry, pos = g?.attributes?.position, si = g?.attributes?.skinIndex, sw = g?.attributes?.skinWeight;
    if (!pos || !si || !sw || !mesh.skeleton) continue;
    if (/^(eyes|hair|headwear|teeth)/.test(mesh.material?.name ?? '')) continue;
    const names = mesh.skeleton.bones.map(b => b.name), handIx = names.indexOf(`hand_${s}`);
    if (handIx < 0) continue;
    // Per bone: which digit's middle bone it is (1 + its place in DIGITS), and that bone's line
    // to its child in its own frame.
    const role = new Int8Array(names.length), line = [];
    DIGITS.forEach((f, d) => {
      const j = names.indexOf(`${f}_02_${s}`), c = names.indexOf(`${f}_03_${s}`);
      if (j < 0 || c < 0) return;
      const seg = new THREE.Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[c].clone().invert()).applyMatrix4(mesh.skeleton.boneInverses[j]);
      if (seg.lengthSq() > 1e-8) { role[j] = d + 1; line[j] = seg; }
    });
    // The plain arrays where they are plain (the GLBs' normalized Uint8/16 weights), else three's reads.
    const flat = !si.isInterleavedBufferAttribute && !sw.isInterleavedBufferAttribute && si.itemSize === 4 && sw.itemSize === 4;
    const I = si.array, Wt = sw.array, scale = sw.normalized ? (Wt instanceof Uint8Array ? 1 / 255 : Wt instanceof Uint16Array ? 1 / 65535 : 1) : 1;
    const toHand = mesh.skeleton.boneInverses[handIx];
    for (let i = 0, n = pos.count; i < n; i++) {
      let handW = 0, best = -1, bestW = 0;
      for (let k = 0; k < 4; k++) {
        const j = flat ? I[i * 4 + k] : si.getComponent(i, k), w = flat ? Wt[i * 4 + k] * scale : sw.getComponent(i, k);
        if (j === handIx) handW += w;
        if (w > bestW) { bestW = w; best = j; }
      }
      if (handW >= 0.5) {
        q.fromBufferAttribute(pos, i).applyMatrix4(mesh.bindMatrix).applyMatrix4(toHand);
        if (Math.abs(q.dot(ax.along) - aim) <= W.along && Math.abs(q.dot(ax.index) - aimAcross) <= W.across) {
          const h = q.dot(ax.palm); if (h > palmTop) palmTop = h; palmSeen++;
        }
        continue;
      }
      if (best < 0 || !role[best] || bestW < 0.6) continue;
      // A finger's (or the thumb's) middle bone: its skin's distance from the bone's line.
      const seg = line[best], len2 = seg.lengthSq();
      q.fromBufferAttribute(pos, i).applyMatrix4(mesh.bindMatrix).applyMatrix4(mesh.skeleton.boneInverses[best]);
      const t = q.dot(seg) / len2;
      if (t < 0.2 || t > 0.8) continue;
      radii[role[best] - 1].push(p.copy(q).addScaledVector(seg, -t).length());
    }
  }
  if (!palmSeen) return null;
  const median = a => { if (!a.length) return null; const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; };
  const half = {};
  DIGITS.forEach((f, d) => { half[f] = median(radii[d]); });
  const fallback = median(Object.values(half).filter(Number.isFinite)) ?? 0.0075;
  for (const f of Object.keys(half)) if (!Number.isFinite(half[f])) half[f] = fallback;
  return { palmTop, palmSeen, half };
}

/** Distance in the plane square to `axis` from point `c` to the segment a-b. */
function planeDistance(a, b, c, axis) {
  const A = _a.copy(a).sub(c), B = _b.copy(b).sub(c);
  A.addScaledVector(axis, -A.dot(axis)); B.addScaledVector(axis, -B.dot(axis));
  const d = _c.copy(B).sub(A), L = d.lengthSq();
  const t = L > 1e-12 ? THREE.MathUtils.clamp(-A.dot(d) / L, 0, 1) : 0;
  return A.addScaledVector(d, t).length();
}

/** Signed swing angles of quaternion `q` about the hand's `index` (flexion) and `palm` (deviation) axes. */
function swingTwist(q, axis) {
  // q = swing * twist, twist about `axis`.
  const r = _a.set(q.x, q.y, q.z), p = axis.clone().multiplyScalar(r.dot(axis));
  const twist = new THREE.Quaternion(p.x, p.y, p.z, q.w);
  if (twist.lengthSq() < 1e-12) twist.identity(); else twist.normalize();
  const swing = q.clone().multiply(twist.clone().invert());
  return { swing, twist };
}
// The signed angle (-pi..pi) of a twist quaternion about `axis` (the short way round).
const angleAbout = (q, axis) => { const k = q.w < 0 ? -1 : 1, s = k * _b.set(q.x, q.y, q.z).dot(axis); return 2 * Math.atan2(s, k * q.w); };

/**
 * Bind both hands of a posed figure (`bones` by name, as rider-pose.js keeps them; `meshes` its
 * skinned meshes), in the pose rider-pose.js restores every frame. Returns null on a rig
 * without the contract hand (every finger's three bones and the thumb's three).
 */
export function createReinGrip(bones, meshes) {
  const need = s => [`hand_${s}`, `lowerarm_${s}`, ...[...FINGERS, 'thumb'].flatMap(f => ['01', '02', '03'].map(k => `${f}_${k}_${s}`))];
  if (!['l', 'r'].every(s => need(s).every(n => bones[n]))) return null;
  const hands = {};
  for (const s of ['l', 'r']) {
    const ax = handAxes(bones, s), skin = readSkin(meshes, bones, s, ax);
    if (!skin) return null;
    const R = REIN_GRIP.rein;
    const socket = ax.along.clone().multiplyScalar(REIN_GRIP.along * ax.knuckleLen)
      .addScaledVector(ax.index, ax.knuckle.dot(ax.index))
      .addScaledVector(ax.palm, skin.palmTop + R);
    // The channel the fingers close round: through the socket, slanting down toward the little finger.
    const channel = ax.index.clone().addScaledVector(ax.along, Math.tan(REIN_GRIP.slant)).normalize();
    const channelAt = across => socket.clone().addScaledVector(channel, (across - socket.dot(ax.index)) / channel.dot(ax.index));
    const hand = bones[`hand_${s}`];
    // Each finger's own flexion sign about its local X (as human-actions.js reads the index's).
    const base = new Map(need(s).slice(2).map(n => [n, bones[n].quaternion.clone()]));
    const restore = () => { for (const [n, q] of base) bones[n].quaternion.copy(q); hand.updateMatrixWorld(true); };
    // Read off matrixWorld as the last hand.updateMatrixWorld(true) left it (no climb to the root).
    const local = n => new THREE.Vector3().setFromMatrixPosition(bones[n].matrixWorld).applyMatrix4(ax.inv);
    // A digit's tip: past its last bone, along that bone's own line (so the last joint's bend
    // moves it), 0.85 of the middle bone's length.
    const ownAlong = {};
    for (const f of [...FINGERS, 'thumb']) {
      const b3 = bones[`${f}_03_${s}`];
      ownAlong[f] = b3.position.clone().normalize().applyQuaternion(b3.quaternion.clone().invert());
    }
    const tipOf = (b2, b3) => {
      const p2 = local(b2), p3 = local(b3), f = b3.split('_')[0];
      const dir = ownAlong[f].clone().transformDirection(bones[b3].matrixWorld).transformDirection(ax.inv);
      return p3.addScaledVector(dir, p3.distanceTo(p2) * 0.85);
    };
    const setCurl = (f, sign, k) => {
      ['01', '02', '03'].forEach((seg, i) => {
        bones[`${f}_${seg}_${s}`].quaternion.copy(base.get(`${f}_${seg}_${s}`)).multiply(_q.setFromAxisAngle(X, sign * k * REIN_GRIP.bend[i] * DEG));
      });
      bones[`${f}_01_${s}`].updateMatrixWorld(true);    // the hand's own matrix is already current
    };
    const fingers = {};
    for (const f of FINGERS) {
      // Which way about local X closes this finger toward the palm.
      setCurl(f, 1, 0.25); const tPlus = tipOf(`${f}_02_${s}`, `${f}_03_${s}`).dot(ax.palm);
      setCurl(f, -1, 0.25); const tMinus = tipOf(`${f}_02_${s}`, `${f}_03_${s}`).dot(ax.palm);
      const sign = tPlus >= tMinus ? 1 : -1, contact = R + skin.half[f];
      // The least closing at which the finger's middle or last bone meets the rein where it
      // crosses this finger; a finger too short to reach it (a small hand's little finger)
      // closes until its tip lies on the palm, and no further.
      const at = channelAt(local(`${f}_01_${s}`).dot(ax.index)), over = REIN_GRIP.along * ax.knuckleLen + 0.01;
      const gap = k => {
        setCurl(f, sign, k);
        const p2 = local(`${f}_02_${s}`), p3 = local(`${f}_03_${s}`), tip = tipOf(`${f}_02_${s}`, `${f}_03_${s}`);
        const rein = Math.min(planeDistance(p2, p3, at, ax.index), planeDistance(p3, tip, at, ax.index)) - contact;
        const palm = tip.dot(ax.along) < over ? tip.dot(ax.palm) - (skin.palmTop + skin.half[f]) : Infinity;
        return Math.min(rein, palm);
      };
      let lo = 0, hi = 1;
      if (gap(1) > 0) lo = hi;
      else for (let it = 0; it < 14; it++) { const mid = (lo + hi) / 2; if (gap(mid) > 0) lo = mid; else hi = mid; }
      fingers[f] = { sign, k: hi, contact, met: gap(1) <= 0 };
      setCurl(f, sign, 0);
    }
    // Close the fingers to find where the rein comes out beside the index, and the thumb's place.
    for (const f of FINGERS) setCurl(f, fingers[f].sign, fingers[f].k);
    const i2 = local(`index_02_${s}`), i3 = local(`index_03_${s}`), indexMid = i2.clone().add(i3).multiplyScalar(0.5);
    const outAcross = Math.max(ax.index1.dot(ax.index), indexMid.dot(ax.index)) + skin.half.index + R;
    // Out of the channel beside the index finger, then over the index's middle bone, under the thumb.
    const channelOut = channelAt(outAcross + 0.001);
    const exit = indexMid.clone().addScaledVector(ax.index, outAcross - indexMid.dot(ax.index) + 0.001);
    const thumbAim = exit.clone().addScaledVector(ax.index, R + skin.half.thumb);
    // The thumb, joint by joint (CCD) toward its place, each joint within its range of the clip's.
    const tb = ['01', '02', '03'].map(k => bones[`thumb_${k}_${s}`]);
    const thumbTip = () => tipOf(`thumb_02_${s}`, `thumb_03_${s}`);
    for (let it = 0; it < 12; it++) {
      for (let j = 2; j >= 0; j--) {
        const pivot = local(`thumb_${['01', '02', '03'][j]}_${s}`), tip = thumbTip();
        const from = tip.sub(pivot), to = thumbAim.clone().sub(pivot);
        if (from.lengthSq() < 1e-10 || to.lengthSq() < 1e-10) continue;
        // Turn in the hand's frame, carried into the joint's parent frame.
        const turn = _q.setFromUnitVectors(from.normalize(), to.normalize());
        const parentInHand = _r.setFromRotationMatrix(_m.copy(ax.inv).multiply(tb[j].parent.matrixWorld)).normalize();
        const inParent = parentInHand.clone().invert().multiply(turn).multiply(parentInHand);
        const b = tb[j], q0 = base.get(b.name);
        b.quaternion.premultiply(inParent);
        // Within range of the clip's own.
        const off = q0.clone().invert().multiply(b.quaternion), ang = 2 * Math.acos(Math.min(1, Math.abs(off.w)));
        const lim = REIN_GRIP.thumbLimit[j] * DEG;
        if (ang > lim) b.quaternion.copy(q0).multiply(new THREE.Quaternion().slerp(off, lim / ang));
        hand.updateMatrixWorld(true);
      }
    }
    const thumb = tb.map(b => base.get(b.name).clone().invert().multiply(b.quaternion));
    const thumbMiss = thumbTip().distanceTo(thumbAim);
    restore();
    // Rest relationships for the wrist: the relaxed hand in its forearm.
    // T-4307: past the open hand's fingertips (and the thumb's), toward the bit (hand frame,
    // along): where a rein let go leaves the hand, as the horse's head draws it out.
    const front = Math.max(...[...FINGERS, 'thumb'].map(f => tipOf(`${f}_02_${s}`, `${f}_03_${s}`).dot(ax.along) + skin.half[f])) + R + REIN_LET_GO.off[1];
    hands[s] = { ax, skin, socket, channelOut, exit, thumbAim, fingers, thumb, thumbMiss, front,
      hand0: hand.quaternion.clone(), fore0: bones[`lowerarm_${s}`].quaternion.clone() };
  }
  const id = new THREE.Quaternion();
  const solved = { l: null, r: null };
  let lifted = 0;

  return {
    hands,
    /**
     * Close both hands by `hold` (0..1) on their reins, after the arms have reached. `forward`
     * and `up` are the rider's world axes (the horse's); `left` the horse's near side.
     * Returns { l, r } each { fore, wrist: {flex, dev, twist}, short } in radians: how far the
     * forearm turned, the wrist's bend from its relaxed pose, and how far (radians) the asked
     * hold was cut by the wrist's range.
     */
    apply({ forward, up, hold = 1, transfer = 0, drop = 0, lift = 0 }) {
      const left = new THREE.Vector3().crossVectors(up, forward).normalize();
      const out = {};
      // T-4307: a rein on its way out of the hand (lifted off the palm, or not yet on the neck)
      // keeps the hand's socket and path.
      const leaving = (lift > 0 || drop > 0) && drop < 1;
      lifted = leaving ? THREE.MathUtils.clamp(lift, 0, 1) : 0;
      for (const s of ['l', 'r']) {
        const w = THREE.MathUtils.clamp(s === 'r' ? hold * (1 - transfer) : hold, 0, 1);
        const H = hands[s], hand = bones[`hand_${s}`], fore = bones[`lowerarm_${s}`];
        if (w <= 0) { out[s] = { fore: 0, wrist: { flex: 0, dev: 0, twist: 0 }, short: 0 }; solved[s] = leaving && !(s === 'r' && transfer >= 1) ? 0 : null; continue; }
        const medial = left.clone().multiplyScalar(s === 'l' ? -1 : 1);
        const index = up.clone().multiplyScalar(Math.cos(REIN_GRIP.tilt)).addScaledVector(forward, Math.sin(REIN_GRIP.tilt)).normalize();
        const along = forward.clone().addScaledVector(up, -REIN_GRIP.down).addScaledVector(medial, REIN_GRIP.inward);
        along.addScaledVector(index, -along.dot(index)).normalize();
        // The world turn that lays the hand's (along, index) on the asked (along, index).
        _m.makeBasis(H.ax.along, H.ax.index, new THREE.Vector3().crossVectors(H.ax.along, H.ax.index));
        _n.makeBasis(along, index, new THREE.Vector3().crossVectors(along, index));
        const want = new THREE.Quaternion().setFromRotationMatrix(_n.multiply(_m.transpose()));
        // First the forearm's share of the twist about its own line (pronation / supination).
        hand.updateMatrixWorld(true);
        const now = hand.getWorldQuaternion(new THREE.Quaternion());
        const handPos = hand.getWorldPosition(new THREE.Vector3()), axis = handPos.clone().sub(fore.getWorldPosition(new THREE.Vector3())).normalize();
        const delta = want.clone().multiply(now.clone().invert());
        const { twist } = swingTwist(delta, axis);
        let foreTurn = angleAbout(twist, axis);
        foreTurn = THREE.MathUtils.clamp(foreTurn * REIN_GRIP.fore, -REIN_GRIP.foreMax, REIN_GRIP.foreMax) * w;
        fore.parent.getWorldQuaternion(_r);
        fore.quaternion.premultiply(_r.clone().invert().multiply(_q.setFromAxisAngle(axis, foreTurn)).multiply(_r));
        fore.updateMatrixWorld(true);
        // Then the wrist, from the relaxed hand, within its range.
        hand.parent.getWorldQuaternion(_r);
        const wantLocal = _r.clone().invert().multiply(want);
        const rel = H.hand0.clone().invert().multiply(wantLocal);       // in the hand's own frame
        const st = swingTwist(rel, H.ax.along);
        const W = REIN_GRIP.wrist;
        const tw = THREE.MathUtils.clamp(angleAbout(st.twist, H.ax.along), -W.twist, W.twist);
        // The swing as flexion (about the index axis) and deviation (about the palm's normal).
        const sw = st.swing.w < 0 ? st.swing.clone().set(-st.swing.x, -st.swing.y, -st.swing.z, -st.swing.w) : st.swing;
        const sv = new THREE.Vector3(sw.x, sw.y, sw.z), sang = 2 * Math.atan2(sv.length(), sw.w);
        const sax = sv.lengthSq() > 1e-14 ? sv.normalize() : H.ax.index.clone();
        let flex = sang * sax.dot(H.ax.index), dev = sang * sax.dot(H.ax.palm);
        // Which sign of each is toward the palm (flexion) and toward the thumb (radial).
        const towardPalm = H.ax.along.clone().applyAxisAngle(H.ax.index, 0.1).dot(H.ax.palm) > 0 ? 1 : -1;
        const towardThumb = H.ax.along.clone().applyAxisAngle(H.ax.palm, 0.1).dot(H.ax.index) > 0 ? 1 : -1;
        const fLim = flex * towardPalm >= 0 ? W.flex : W.ext, dLim = dev * towardThumb >= 0 ? W.radial : W.ulnar;
        const e = Math.hypot(flex / fLim, dev / dLim), cut = e > 1 ? 1 / e : 1;
        const short = Math.hypot(flex * (1 - cut), dev * (1 - cut)) + Math.abs(angleAbout(st.twist, H.ax.along) - tw);
        flex *= cut; dev *= cut;
        const swing = new THREE.Quaternion().setFromAxisAngle(H.ax.index, flex).multiply(new THREE.Quaternion().setFromAxisAngle(H.ax.palm, dev));
        const target = H.hand0.clone().multiply(swing).multiply(new THREE.Quaternion().setFromAxisAngle(H.ax.along, tw));
        hand.quaternion.copy(H.hand0).slerp(target, w);
        // The fingers and the thumb, on top of the clip's own (rider-pose.js restored them).
        for (const f of FINGERS) {
          const F = H.fingers[f];
          ['01', '02', '03'].forEach((seg, i) => bones[`${f}_${seg}_${s}`].quaternion.multiply(_q.setFromAxisAngle(X, F.sign * F.k * w * REIN_GRIP.bend[i] * DEG)));
        }
        ['01', '02', '03'].forEach((k, j) => bones[`thumb_${k}_${s}`].quaternion.multiply(id.clone().slerp(H.thumb[j], w)));
        hand.updateMatrixWorld(true);
        solved[s] = w;
        out[s] = { fore: foreTurn, wrist: { flex: flex * w, dev: dev * w, twist: tw * w }, short: short * w };
      }
      return out;
    },
    /** The socket (where the rein lies in the palm) of hand `s`, world; null while not held. */
    socket(s, target = new THREE.Vector3()) {
      return solved[s] == null ? null : bones[`hand_${s}`].localToWorld(target.copy(hands[s].socket));
    },
    /**
     * The rein's way out of hand `s` toward the bit, world: [over the index, out of the channel,
     * the socket]; let go (T-4307), that far off the hand (REIN_LET_GO.off).
     */
    path(s) {
      if (solved[s] == null) return null;
      // Up off the palm over the first half of the lift, then on toward the bit, past the fingertips.
      const H = hands[s], hand = bones[`hand_${s}`];
      const out = REIN_LET_GO.off[0] * Math.min(1, 2 * lifted), k = Math.max(0, 2 * lifted - 1);
      return [H.exit, H.channelOut, H.socket].map(p => hand.localToWorld(p.clone().addScaledVector(H.ax.palm, out)
        .addScaledVector(H.ax.along, k * Math.max(0, H.front - p.dot(H.ax.along)))));
    },
    /** The world palm normal, thumb (radial) and knuckle directions of hand `s` as now posed. */
    frame(s) {
      const H = hands[s], q = bones[`hand_${s}`].getWorldQuaternion(new THREE.Quaternion());
      return { palm: H.ax.palm.clone().applyQuaternion(q), index: H.ax.index.clone().applyQuaternion(q), along: H.ax.along.clone().applyQuaternion(q) };
    },
  };
}
