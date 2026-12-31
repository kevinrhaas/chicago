// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-3557: a person riding INSIDE the brougham's cab (Mr. Glessner, from his own 1904 record
 * and figure), seated beside the visitor.
 *
 * No portable figure carries a passenger's clip. The coachmen's seated clip
 * (`sit_drive_look_v2`, on the anonymous working driver's export) is played on his own
 * body: both are the contract skeleton (the same 56 bones), and the clip is a vehicle-local
 * articulated pose for the box seat. The cab's seat is lower over its floor than the box's
 * over its footboard (brougham-v20-near.glb: cushion top 1.086 m, 0.363 m over the floor,
 * the roof lining about 0.95 m over it, enough for a man sitting upright since the cab was
 * lowered for T-3553). So the clip is moved onto the cab's seat (`root_local_m`), back
 * against the squab, and bent there, each bend a world rotation about the vehicle's lateral
 * axis measured once on the clip's first pose and applied as a local delta: thighs raised
 * for the low seat, shins brought back to the floor, the back left upright. Then each hand
 * is laid on its own thigh (`lap`: the arm turned to reach it, the hand palm down, fingers
 * toward the knee), each frame, so it stays there as he breathes. The hat is off indoors. tools/test_glessner_ride.mjs measures
 * the bent figure against the cab's own surfaces (roof, floor, walls).
 *
 * Bones whose clip tracks never change are not rewritten by three's mixer, so each frame the
 * bent bones are first put back to the clip's pose (`restore()`, before the mixer runs), then
 * bent again (`apply()`, after it): never a bend on the bend written the frame before, nor on
 * what a life layer added after it (driver-life.js has the same trap).
 */
import * as THREE from 'three';
import { cloneChained } from './confidence.js';

const AXES = Object.freeze({ x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) });
const DEG = Math.PI / 180;

/** The default bends (degrees about the vehicle's lateral axis unless a third entry names 'y' or 'z'; + tips a forward-pointing limb down). */
export const CAB_SEAT_POSE = Object.freeze({
  bends: Object.freeze([
    // Kevin, 2026-11-17: "I can't believe that it would be normal for a rider to have to
    // crouch while riding". With the cab lowered he sits upright: no bend at the spine or neck.
    ['thigh_l', -44], ['thigh_r', -44],
    ['calf_l', 30], ['calf_r', 30],
    ['upperarm_l', 5], ['upperarm_r', 5],
  ]),
  hide: '(headwear|hat)',
  // Kevin, 2026-11-17: "he also sits oddly with his arms under him". The coachman's clip holds
  // the reins forward, so bent to the low seat his hands hung down by his shins. Each hand is
  // laid on its own thigh instead (`lap`): the wrist over the thigh `along` the way from hip
  // to knee, `lift` above the thigh bone (the thigh's top and the wrist's own half-thickness)
  // and `inset` toward his middle, the elbow falling back and out (`pole`).
  lap: Object.freeze({ along: .72, lift: .085, inset: .02, turn_in: .15, pole: Object.freeze([1, -.6, -.4]) }),
});

const V = () => new THREE.Vector3();
/**
 * One arm's wrist onto `target` (world), by turning the upper arm and then the forearm in the
 * plane the elbow's `pole` (world direction) chooses. Lengths are the bones' own.
 */
export function reach(upper, lower, hand, target, pole) {
  upper.updateWorldMatrix(true, true);
  const S = upper.getWorldPosition(V()), E = lower.getWorldPosition(V()), H = hand.getWorldPosition(V());
  const a = S.distanceTo(E), b = E.distanceTo(H);
  const toT = target.clone().sub(S), d = Math.min(Math.max(toT.length(), Math.abs(a - b) + 1e-4), a + b - 1e-4);
  const u = toT.normalize(), v = pole.clone().addScaledVector(u, -pole.dot(u));
  if (v.lengthSq() < 1e-10) return;
  v.normalize();
  const cos = Math.min(1, Math.max(-1, (a * a + d * d - b * b) / (2 * a * d)));
  const E2 = S.clone().addScaledVector(u, a * cos).addScaledVector(v, a * Math.sqrt(1 - cos * cos));
  const H2 = S.clone().addScaledVector(u, d);
  turn(upper, E.clone().sub(S).normalize(), E2.clone().sub(S).normalize());
  upper.updateWorldMatrix(false, true);
  const E1 = lower.getWorldPosition(V());
  turn(lower, hand.getWorldPosition(V()).sub(E1).normalize(), H2.sub(E1).normalize());
  lower.updateWorldMatrix(false, true);
}
/**
 * Lay a hand flat: its fingers (wrist to the middle knuckle) along `along`, the knuckles' line
 * (little finger to forefinger) toward `inward`, so the palm faces down onto the thigh.
 */
export function layHand(hand, middle, index, pinky, along, inward) {
  hand.updateWorldMatrix(true, true);
  const basis = (f, s) => { f = f.clone().normalize(); s = s.clone().addScaledVector(f, -s.dot(f)).normalize();
    return new THREE.Matrix4().makeBasis(f, s, f.clone().cross(s)); };
  const from = basis(middle.getWorldPosition(V()).sub(hand.getWorldPosition(V())), index.getWorldPosition(V()).sub(pinky.getWorldPosition(V())));
  const to = basis(along, inward);
  const r = new THREE.Quaternion().setFromRotationMatrix(to.multiply(from.transpose()));
  const w = hand.getWorldQuaternion(new THREE.Quaternion());
  hand.quaternion.multiply(w.clone().invert().multiply(r).multiply(w));
  hand.updateWorldMatrix(false, true);
}
/** Turn `bone` so its world direction `from` points along `to`. */
function turn(bone, from, to) {
  const w = bone.getWorldQuaternion(new THREE.Quaternion());
  const r = new THREE.Quaternion().setFromUnitVectors(from, to);
  bone.quaternion.multiply(w.clone().invert().multiply(r).multiply(w));
}

/**
 * Bend a seated body (`scene`, its clip already applied at its first pose) per `pose`.
 * `frame` is the object whose axes are the vehicle's (the figure's root). Returns
 * { restore(), apply(), bones, hidden } — restore() before each mixer update, apply() after it
 * and before any life layer.
 */
export function seatInCab(scene, { bends = CAB_SEAT_POSE.bends, hide = CAB_SEAT_POSE.hide, lap = CAB_SEAT_POSE.lap } = {}, frame = scene) {
  const bones = new Map();
  scene.traverse(o => { if (o.isBone) bones.set(o.name, o); });
  frame.updateMatrixWorld(true);
  const frameInv = frame.getWorldQuaternion(new THREE.Quaternion()).invert();
  const deltas = [];
  for (const [name, deg, axis = 'x'] of bends) {
    const bone = bones.get(name);
    if (!bone) throw Error(`cab passenger: the contract skeleton has no ${name}`);
    frame.updateMatrixWorld(true);
    const bw = frameInv.clone().multiply(bone.getWorldQuaternion(new THREE.Quaternion()));
    if (!AXES[axis]) throw Error(`cab passenger: no axis ${axis}`);
    const r = new THREE.Quaternion().setFromAxisAngle(AXES[axis], deg * DEG);
    const d = bw.clone().invert().multiply(r).multiply(bw);
    bone.quaternion.multiply(d);
    deltas.push({ bone, d, base: null });
  }
  // Undo, so apply() owns every write from here on.
  for (let i = deltas.length - 1; i >= 0; i--) deltas[i].bone.quaternion.multiply(deltas[i].d.clone().invert());
  frame.updateMatrixWorld(true);
  const hidden = [];
  if (hide) {
    const re = new RegExp(hide, 'i');
    scene.traverse(o => { if (o.isMesh && re.test(o.name) && o.visible) { o.visible = false; hidden.push(o); } });
  }
  const need = n => { const b = bones.get(n); if (!b) throw Error(`cab passenger: the contract skeleton has no ${n}`); return b; };
  const arms = lap ? ['l', 'r'].map(s => ({ s, upper: need(`upperarm_${s}`), lower: need(`lowerarm_${s}`), hand: need(`hand_${s}`),
    thigh: need(`thigh_${s}`), calf: need(`calf_${s}`),
    middle: need(`middle_01_${s}`), index: need(`index_01_${s}`), pinky: need(`pinky_01_${s}`), base: [null, null, null] })) : [];
  const fq = new THREE.Quaternion(), mid = V(), side = V();
  return {
    bones: [...deltas.map(x => x.bone.name), ...arms.flatMap(a => [a.upper.name, a.lower.name, a.hand.name])], hidden,
    /** Before the mixer: each bent bone back to the clip's own pose of it. */
    restore() {
      for (let i = arms.length - 1; i >= 0; i--) { const a = arms[i]; if (a.base[0]) { a.upper.quaternion.copy(a.base[0]); a.lower.quaternion.copy(a.base[1]); a.hand.quaternion.copy(a.base[2]); } }
      for (const x of deltas) if (x.base) x.bone.quaternion.copy(x.base);
    },
    /** After the mixer: the clip's pose (kept for restore), bent. */
    apply() {
      for (const x of deltas) {
        x.base = (x.base ?? new THREE.Quaternion()).copy(x.bone.quaternion);
        x.bone.quaternion.multiply(x.d);
      }
      if (!arms.length) return;
      // The hands onto the thighs, where the bends have just put them.
      frame.updateMatrixWorld(true);
      frame.getWorldQuaternion(fq);
      const up = AXES.y.clone().applyQuaternion(fq), right = AXES.x.clone().applyQuaternion(fq);
      const [l, r] = arms.map(a => a.thigh.getWorldPosition(V()));
      mid.copy(l).add(r).multiplyScalar(.5);
      for (const a of arms) {
        a.base[0] = (a.base[0] ?? new THREE.Quaternion()).copy(a.upper.quaternion);
        a.base[1] = (a.base[1] ?? new THREE.Quaternion()).copy(a.lower.quaternion);
        a.base[2] = (a.base[2] ?? new THREE.Quaternion()).copy(a.hand.quaternion);
        const hip = a.thigh.getWorldPosition(V()), knee = a.calf.getWorldPosition(V());
        const target = hip.clone().lerp(knee, lap.along).addScaledVector(up, lap.lift);
        side.copy(hip).sub(mid).projectOnPlane(up).normalize();
        target.addScaledVector(side, -lap.inset);
        const out = side.dot(right) >= 0 ? 1 : -1;
        const pole = new THREE.Vector3(lap.pole[0] * out, lap.pole[1], lap.pole[2]).applyQuaternion(fq);
        reach(a.upper, a.lower, a.hand, target, pole);
        // The fingers down the thigh toward the knee, turned a little in, the palm on it.
        const thighDir = knee.clone().sub(hip).normalize();
        layHand(a.hand, a.middle, a.index, a.pinky, thighDir.addScaledVector(side, -lap.turn_in).normalize(), side.clone().negate());
      }
    },
  };
}

/**
 * The seat a passenger sits on, from the clip's: the box seat the clip was made for
 * (`clip_seat_local_m`, the driver's seat node) is moved onto the cab's (`seat_local_m`),
 * less the cushion's give (`sink_m`). Returns the figure root's place in the vehicle.
 */
export function passengerRoot({ seat_local_m, clip_seat_local_m, sink_m = 0 }) {
  if (![seat_local_m, clip_seat_local_m].every(p => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite))) {
    throw Error('cab passenger: finite cab and clip seats required');
  }
  return [0, 1, 2].map(k => seat_local_m[k] - clip_seat_local_m[k] - (k === 1 ? sink_m : 0));
}

// ---- T-4311 (People H26): the passenger on the cushion, not in it -----------------------------
//
// Kevin, 2026-12-26: "Yes riders should not sink into saddles". Bent to the cab's low seat and set
// down into its cushion's give (`sink_m`, so his head clears the roof lining), Mr. Glessner's
// underside and the skirts of his frock coat went through the cushion into the closed seat box,
// up to 17.4 cm under its top (tools/test_glessner_ride.mjs). A seated body's flesh and the cloth
// under it spread on the cushion. So a point of the passenger over the cushion (`cushion`, the
// vehicle row's `cab_cushion`: its top, and its extent across and fore and aft in the vehicle's
// frame), under its top and no deeper than `depth_m`, goes straight up to CUSHION_MARGIN_M over
// it, through a smooth maximum CUSHION_BLEND_M wide; nothing else of him moves (his seat, hands
// and feet keep their places). `cushionPoint` is the rule on the CPU; `pressOnCushion` puts it in
// the vertex shader of his own copies of his materials. Reconstructed: how far a cushion gave
// under a given passenger is not recorded (liberty L-glessner-ride-3557).
export const CUSHION_MARGIN_M = 0.004, CUSHION_BLEND_M = 0.01;
/** The press on the CPU: `q` a point in the vehicle's frame; moved in place. Returns whether it moved. */
export function cushionPoint(q, cushion) {
  const [x0, x1] = cushion.x_m, [z0, z1] = cushion.z_m, top = cushion.top_m;
  if (!(q.x > x0 && q.x < x1 && q.z > z0 && q.z < z1 && q.y > top - cushion.depth_m)) return false;
  const m = top + CUSHION_MARGIN_M, k = CUSHION_BLEND_M, h = Math.min(1, Math.max(0, .5 + .5 * (q.y - m) / k));
  const y = m * (1 - h) + q.y * h + k * h * (1 - h);
  if (!(y - q.y > 1e-7)) return false;
  q.y = y;
  return true;
}
const GLSL_CUSHION_HEAD = /* glsl */`
uniform mat4 cushionIn;
uniform mat4 cushionOut;
uniform vec4 cushionA; // top, its depth, x0, x1
uniform vec2 cushionB; // z0, z1
`;
const GLSL_CUSHION = /* glsl */`
{
  vec3 cq = (cushionIn * vec4(transformed, 1.0)).xyz;
  if (cq.x > cushionA.z && cq.x < cushionA.w && cq.z > cushionB.x && cq.z < cushionB.y && cq.y > cushionA.x - cushionA.y) {
    float m = cushionA.x + ${CUSHION_MARGIN_M.toFixed(4)}, k = ${CUSHION_BLEND_M.toFixed(4)};
    float h = clamp(0.5 + 0.5 * (cq.y - m) / k, 0.0, 1.0);
    float y = mix(m, cq.y, h) + k * h * (1.0 - h);
    if (y - cq.y > 1e-7) { cq.y = y; transformed = (cushionOut * vec4(cq, 1.0)).xyz; }
  }
}
`;
/**
 * Press a passenger onto the cab's cushion on the GPU. `meshes`: their skinned meshes; `frame()`:
 * the vehicle (whose local frame `cushion` is in); `root`: their figure, so that any other mesh
 * of it in a material that was copied (their drawn teeth share the skin's, human-skin.js
 * drawnTeethMesh) wears the same copy. Returns { update(), dispose() }: call update()
 * each frame after the figure is posed (its meshes' and the vehicle's matrices current).
 *
 * T-4311 (round 11): each copy is made by confidence.js cloneChained, its program the material's
 * as it stands when copied. On 27 December Mr. Glessner had no skin on Kevin's MacBook: the copy
 * called the original material's hook when compiled, his teeth still wore that original, the
 * assembly confidence-patched both (town-transport.js createDrivenAssembly), and the copy's
 * program declared `_confidence` and `vConfidence` twice (tools/test_cab_passenger_skin.mjs).
 */
export function pressOnCushion({ meshes, frame, cushion, root = null }) {
  if (!cushion || !Array.isArray(cushion.x_m) || !Array.isArray(cushion.z_m)) return null;
  const A = new THREE.Vector4(cushion.top_m, cushion.depth_m, cushion.x_m[0], cushion.x_m[1]), B = new THREE.Vector2(cushion.z_m[0], cushion.z_m[1]);
  const items = [], copies = new Map();
  const press = (uIn, uOut) => function cushionPress(shader) {
    Object.assign(shader.uniforms, { cushionIn: uIn, cushionOut: uOut, cushionA: { value: A }, cushionB: { value: B } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${GLSL_CUSHION_HEAD}`)
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>\n${GLSL_CUSHION}`);
  };
  for (const mesh of meshes) {
    if (!mesh?.isSkinnedMesh) continue;
    const uIn = { value: new THREE.Matrix4() }, uOut = { value: new THREE.Matrix4() };
    const was = mesh.material;
    const list = (Array.isArray(was) ? was : [was]).map((m) => {
      const c = cloneChained(m, press(uIn, uOut), 'cab-cushion');
      if (!copies.has(m)) copies.set(m, c);
      return c;
    });
    mesh.material = Array.isArray(was) ? list : list[0];
    items.push({ mesh, was, list, uIn, uOut });
  }
  // The figure's other skinned meshes in a copied material (one-material meshes only) wear its
  // copy, moved by the matrices of the mesh it was first copied for (teeth stand on the skin's
  // place and skeleton, human-skin.js drawnTeethMesh).
  const sharers = [];
  root?.traverse((o) => {
    if (!o.isSkinnedMesh || Array.isArray(o.material) || items.some((it) => it.mesh === o)) return;
    const copy = copies.get(o.material);
    if (!copy) return;
    sharers.push({ mesh: o, was: o.material, copy });
    o.material = copy;
  });
  if (!items.length) return null;
  const inv = new THREE.Matrix4();
  return {
    update() {
      const f = frame();
      if (!f) return;
      inv.copy(f.matrixWorld).invert();
      for (const it of items) { it.uIn.value.multiplyMatrices(inv, it.mesh.matrixWorld); it.uOut.value.copy(it.uIn.value).invert(); }
    },
    dispose() {
      for (const sh of sharers) if (sh.mesh.material === sh.copy) sh.mesh.material = sh.was;
      for (const it of items) {
        if (it.mesh.material === (Array.isArray(it.was) ? it.list : it.list[0])) it.mesh.material = it.was;
        for (const c of it.list) c.dispose();
      }
    },
  };
}
