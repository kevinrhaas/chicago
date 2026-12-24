// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * human-shape-1893.js — the 1893 fair's women in the shapes of 1893: sleeves full at the shoulder,
 * the bell skirt (T-4430).
 *
 * Kevin, 2026-12-19, one of T-4415's leftovers: "1893 sleeves and skirts as their own bodies". The
 * fair's women walk on the portable bodies of 1904 (fair-throng-1893.js, human-wear-1893.js gives
 * them 1893 cloth and hats), and those bodies are cut to 1904: a close sleeve, and the trumpet
 * skirt fitted to the knee and flaring below it. The fashion plates and the Official Views of 1893
 * show the sleeve already full at the head and fitted from the elbow (the great leg-of-mutton
 * sleeve of 1895 is still to come), and the bell skirt: smooth over the hips, widening steadily
 * from the hip to a broad hem, fuller behind (docs/RESEARCH/worlds-fairs/1893/FAIR-PEOPLE.md,
 * "how the women are dressed").
 *
 * Here the cloth itself is reshaped in the body's own frame at bind, as human-hem.js cuts a hem:
 *  - a sleeve (the jacket's, the shirtwaist's): each point on the upper arm is set out from the
 *    arm's own line (shoulder to elbow joint) by PUFF, most a quarter of the way down, nothing at
 *    the elbow or on the body, so the puff moves with the arm as the sleeve always did;
 *  - a skirt: each point below the hips is set out from the body's upright line by BELL, rising
 *    from the hips to its most about the knee and kept to the hem, more behind than in front.
 * Points only move outward, over the body's own skin, so nothing of the body comes through. Runs
 * in human-hem.js hemSkirts for an 1893 scene, so the near figure, the cloth worker and the crowd's
 * middle bodies (built from the dressed cloth) share the shapes. The amounts are reconstructed
 * (liberty L-1893-fair-dress).
 */
import * as THREE from 'three';
import { sceneYear } from './human-regulars.js';
import { kit } from './human-drape.js';

/** The sleeve's fullness: the most the upper sleeve is let out (a share of its own radius), where
 *  along the upper arm it is fullest (0 shoulder, 1 elbow) and where it is fitted again. */
export const PUFF = Object.freeze({ most: 0.50, at: 0.29, from: -0.20, to: 0.85 });
// The plainer 1835 bodice gathers lower, nearer the elbow.
const PLAIN = Object.freeze({ most: 0.48, at: 0.46, from: -0.12, to: 1.00 });
/** The bell: the most a skirt is let out (a share of its distance from the body's line) and how
 *  much more behind. */
export const BELL = Object.freeze({ most: 0.16, behind: 1.35 });
const SLEEVES = /(^|_)(lady_jacket_body|errand_shirtwaist|child_frock_bodice|child_frock_top)$/;
const SKIRTS = /(^|_)(gored_skirt|walking_skirt|child_frock_skirt)$/;
const pieceOf = (o) => String(o.name ?? '').replace(/_lod\d*$/, '');

function bindJoint(sk, name) {
  const i = sk.bones.findIndex((b) => b?.name === name);
  return i < 0 ? null : new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[i].clone().invert());
}
/** The bones' indices whose names match `re` (the upper arms and their twist bones). */
function bonesOf(sk, re) {
  const out = new Set();
  sk.bones.forEach((b, i) => { if (re.test(b?.name ?? '')) out.add(i); });
  return out;
}
const smooth = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** How much the sleeve is let out at `t` along the upper arm (0 at both ends of the puff). */
export function puffAt(t, cut = PUFF) {
  if (!(t > cut.from && t < cut.to)) return 0;
  const up = smooth((t - cut.from) / (cut.at - cut.from)), down = 1 - smooth((t - cut.at) / (cut.to - cut.at));
  return cut.most * (t <= cut.at ? up : down);
}
/** How much the skirt is let out at `s` of the way from the hips (0) to the hem (1). */
export function bellAt(s) {
  if (!(s > 0)) return 0;
  return BELL.most * smooth(Math.min(1, s / 0.55));
}

function sleeve(mesh, cut = PUFF) {
  const sk = mesh.skeleton, geo = mesh.geometry;
  const pos = geo.attributes.position, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
  if (!pos || !si || !sw) return 0;
  const v = new THREE.Vector3(), axis = new THREE.Vector3(), r = new THREE.Vector3();
  const Binv = mesh.bindMatrix.clone().invert();
  let moved = 0;
  for (const side of ['l', 'r']) {
    const S = bindJoint(sk, `upperarm_${side}`), E = bindJoint(sk, `lowerarm_${side}`);
    if (!S || !E) continue;
    const arm = bonesOf(sk, new RegExp(`^upperarm(_twist_\\d+)?_${side}$`));
    axis.copy(E).sub(S);
    const L2 = axis.lengthSq(), length = Math.sqrt(L2);
    if (!(L2 > 1e-6)) continue;
    for (let i = 0; i < pos.count; i++) {
      let w = 0;
      for (let k = 0; k < 4; k++) if (arm.has(si.getComponent(i, k))) w += sw.getComponent(i, k);
      // the upper arm's own cloth, eased off where it is shared with the shoulder and chest
      const share = smooth((w - 0.25) / 0.5);
      if (!(share > 0)) continue;
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.bindMatrix);
      const t = r.copy(v).sub(S).dot(axis) / L2;
      const k = puffAt(t, cut) * share;
      if (!(k > 0)) continue;
      r.addScaledVector(axis, -t);
      // Keep outliers near the armpit from turning into sharp shoulder corners.
      // Scale the allowance with arm length and ease it over the existing radius.
      const radius = r.length() / length;
      const allowance = k * (1 - 0.68 * smooth((radius - 0.25) / 0.19));
      v.addScaledVector(r, allowance).applyMatrix4(Binv);
      pos.setXYZ(i, v.x, v.y, v.z);
      moved++;
    }
  }
  return moved;
}

function skirt(mesh, fr) {
  const geo = mesh.geometry, pos = geo.attributes.position;
  const v = new THREE.Vector3(), h = new THREE.Vector3();
  const Binv = mesh.bindMatrix.clone().invert();
  const Y = new Float64Array(pos.count);
  let low = 0;
  for (let i = 0; i < pos.count; i++) {
    Y[i] = v.fromBufferAttribute(pos, i).applyMatrix4(mesh.bindMatrix).sub(fr.O).dot(fr.U);
    if (Y[i] < low) low = Y[i];
  }
  if (!(low < -0.1)) return 0;
  let moved = 0;
  for (let i = 0; i < pos.count; i++) {
    const s = Y[i] / low, k0 = bellAt(s);
    if (!(k0 > 0)) continue;
    v.fromBufferAttribute(pos, i).applyMatrix4(mesh.bindMatrix);
    h.copy(v).sub(fr.O).addScaledVector(fr.U, -Y[i]);
    // Blend the extra fullness across the side seams. A step at z = 0
    // left a two-centimetre ledge at the wide hem when a panel turned.
    const rear = -h.dot(fr.F) / Math.max(1e-6, h.length());
    const back = 1 + (BELL.behind - 1) * smooth(.5 + rear);
    v.addScaledVector(h, k0 * back).applyMatrix4(Binv);
    pos.setXYZ(i, v.x, v.y, v.z);
    moved++;
  }
  return moved;
}

/** The body's upright frame at bind (human-frockcoat.js frameOf's, kept here to stand alone). */
function frameOf(sk) {
  const hl = bindJoint(sk, 'thigh_l'), hr = bindJoint(sk, 'thigh_r'), al = bindJoint(sk, 'foot_l'), ar = bindJoint(sk, 'foot_r');
  if (!hl || !hr || !al || !ar) return null;
  const O = hl.clone().add(hr).multiplyScalar(0.5), U = O.clone().sub(al.clone().add(ar).multiplyScalar(0.5)).normalize();
  const L = hl.clone().sub(hr); L.addScaledVector(U, -L.dot(U)).normalize();
  const F = new THREE.Vector3().crossVectors(L, U).normalize();
  return { O, U, L, F, scale: (hl.distanceTo(al) + hr.distanceTo(ar)) / 1.7 };
}

/**
 * Reshape the sleeves and skirts under `root` to 1893. Returns { piece: points moved } or null.
 * Once a geometry (userData.shape1893), so cloth dressed twice is not let out twice.
 */
export function shape1893(root) {
  if (!root?.traverse) return null;
  const report = {};
  const meshes = [];
  root.traverse((o) => { if (o.isSkinnedMesh && o.skeleton && o.geometry?.attributes?.position && !o.geometry.userData.shape1893) meshes.push(o); });
  for (const mesh of meshes) {
    const piece = pieceOf(mesh);
    let moved = 0;
    if (SLEEVES.test(piece)) moved = sleeve(mesh);
    else if (SKIRTS.test(piece)) { const fr = frameOf(mesh.skeleton); if (fr) moved = skirt(mesh, fr); }
    else continue;
    mesh.geometry.userData.shape1893 = true;
    if (!moved) continue;
    mesh.geometry.attributes.position.needsUpdate = true;
    mesh.geometry.computeBoundingBox(); mesh.geometry.computeBoundingSphere();
    report[piece.replace(/^.*?_(lady_|errand_|child_|gored_|walking_)/, '$1')] = moved;
  }
  return Object.keys(report).length ? report : null;
}

/**
 * The 1871 basque and skirt share the same sweep, so their waist seam stays
 * together. Fit a rounded pad behind the hips and carry its folds down the
 * back, spreading toward the floor. The front falls more nearly straight.
 * Reconstructed from the profiles of met_ci_1872_afternoon_dress and
 * met_ci_1870_1875_walking_dress (L-wardrobe-1871). Distances are metres
 * per 0.85 m of leg. The apron dresses and the later gored skirts keep their cut.
 */
function bustle(mesh, fr) {
  const { O, U, L, F, scale } = fr;
  const pos = mesh.geometry.attributes.position, v = new THREE.Vector3();
  const inv = mesh.bindMatrix.clone().invert();
  const basque = /_lady_jacket_basque$/.test(pieceOf(mesh));
  let moved = 0;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(mesh.bindMatrix).sub(O);
    const x = v.dot(L) / scale, y = v.dot(U) / scale, z = v.dot(F) / scale;
    // At the fastening the basque and skirt share a ring. Roll the
    // jacket edge out over the band to keep the two layers separate.
    if (basque && y > .095) {
      const roll = .006 * scale * smooth((y - .095) / .055) / Math.max(.06, Math.hypot(x, z));
      v.addScaledVector(L, x * roll).addScaledVector(F, z * roll);
    }
    const waist = smooth((0.158 - y) / 0.205);
    if (waist === 0) continue;
    const back = smooth((-z + 0.018) / 0.16);
    const flare = smooth((0.12 - y) / 0.79);
    const drop = smooth((-0.055 - y) / 0.46);
    const fold = Math.cos(12 * Math.atan2(x, -z)) * 0.014 * drop;
    // Let the outer jacket edge clear the broad panel spanning the skirt's
    // hip and thigh, including where the coarse levels interpolate that panel.
    const sweep = (basque ? 0.173 : 0.161) - 0.052 * drop + 0.115 * flare + fold;
    v.addScaledVector(F, -scale * waist * back * sweep);
    v.addScaledVector(L, scale * x * waist * (0.085 + 0.31 * flare));
    v.add(O).applyMatrix4(inv);
    pos.setXYZ(i, v.x, v.y, v.z);
    moved++;
  }
  return moved;
}

/** Earlier shapes are applied once to the corresponding year’s shared parse.
 * The 1893 pass remains in hemSkirts alongside that year's hat change. */
export function shapePeriod(root, { sceneId } = {}) {
  const year = sceneYear(sceneId);
  if (year !== 1835 && year !== 1871) return null;
  const report = {};
  root.traverse((mesh) => {
    if (!mesh.isSkinnedMesh || !mesh.skeleton || !mesh.geometry?.attributes.position || mesh.geometry.userData.periodCut) return;
    const piece = pieceOf(mesh);
    let moved = 0;
    if (year === 1835 && /_plain_closed_bodice$/.test(piece)) moved = sleeve(mesh, PLAIN);
    if (year === 1871 && /_(lady_jacket_basque|gored_skirt)$/.test(piece)) {
      const fr = frameOf(mesh.skeleton);
      if (fr) moved = bustle(mesh, fr);
    }
    if (!moved) return;
    if (year === 1871) {
      const w = kit.weldMeshes([mesh]);
      kit.writeBack(w, kit.graphNormals(w.P, w.tris, w.G));
    }
    mesh.geometry.userData.periodCut = year;
    mesh.geometry.attributes.position.needsUpdate = true;
    mesh.geometry.computeBoundingBox();
    mesh.geometry.computeBoundingSphere();
    report[piece] = moved;
  });
  return Object.keys(report).length ? report : null;
}
