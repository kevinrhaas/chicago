// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * human-ease.js — a working man's and a boy's clothes hang from the body, not cling to it (T-3553).
 *
 * The owner, 2026-12-04: "a lot of peoples clothing ... they seem to be wearing a single color
 * skin fitting clothing". The town's everyday bodies were exported with their trousers and boys'
 * jackets laid on the skin like hose: every calf and ankle and the small of every back showed
 * through. The clothes of the 1830s-1900s were cut straight: trousers fell from the knee to the
 * instep in one line (the Met's trousers of c.1833 and its frock-coat suit of 1890-95, Mount's
 * working men of 1835-41), and a lad's or labourer's sack jacket hung from the chest and shoulder
 * blades with no waist (the street of Leslie's 1871 Wells Street engraving). Here, once per
 * loaded body, before any figure is cloned from it (as human-tailor-1835.js), at every level:
 *
 *   trousers (EASE.trousers): below the knee each leg's section is held out at least to the
 *     knee's own section at that bearing, drawn in to HEM_SHARE of it at the hem, so the leg
 *     falls straight over the calf and ankle; the knee blends into a full thigh, with the
 *     two legs easing into a single seat below the waistband;
 *   jackets (EASE.jacket): below the chest, most before and behind (SIDE_SHARE of it at the
 *     sides, where the arms hang), the jacket is held out toward the chest's own section, so it
 *     hangs straight down from the breast and the shoulder blades instead of following the waist,
 *     its hem a little flared (HEM_FLARE_M); its buttons go with the cloth under them. Sleeves (cloth weighted to the arm) are not touched.
 *
 * Cloth stands off by at most MAX_M except at the dropped fork of full work trousers
 * (WORK_RISE_M). Topology, UVs, skin weights,
 * materials and draw calls are unchanged (no memory beyond the moved positions). The lifted cloth
 * is then settled, layered and culled by the cloth passes after it (human-drape.js), as any
 * garment is. Reconstructed tailoring (liberty L-separate-garments-3553).
 */
import * as THREE from 'three';
import { patternCut } from './human-pattern.js';

/** The bodies eased, by asset id: their trousers and their (boys') jackets, by piece name. */
export const EASE = Object.freeze({
  teen_boy_1904: Object.freeze({ trousers: 'child_trousers', jacket: 'child_jacket', buttons: 'child_jacket_buttons' }),
  child_boy_1904: Object.freeze({ trousers: 'child_trousers', jacket: 'child_jacket', buttons: 'child_jacket_buttons' }),
  billings_august_1904_stable_helper: Object.freeze({ trousers: 'work_trousers', fullness: 1 }),
  bardwell_otis_1835: Object.freeze({ trousers: 'trousers_0', fullness: 1 }),
  mahoney_patrick_1835: Object.freeze({ trousers: 'full_trousers', fullness: 1 }),
  anonymous_working_driver_1904: Object.freeze({ trousers: 'trousers_0', fullness: 1 }),
  settler_1812: Object.freeze({ trousers: 'loose_trousers', fullness: 1 }),
  engage_1812: Object.freeze({ trousers: 'deerskin_trousers', fullness: 0.55 }),
  child_boy_1812: Object.freeze({ trousers: 'skeleton_trousers' }),
  glessner_john_j_1904: Object.freeze({ trousers: 'straight_trousers' }),
});
/** The hem's section, as a share of the knee's: a straight leg narrows a little to the instep. */
export const HEM_SHARE = 0.95;
/** Ease over the thigh and knee, metres. */
export const THIGH_M = 0.016;
const KNEE_M = 0.011;
/** A jacket's front and back are held out to this share of the chest's section. */
export const CHEST_SHARE = 1;
/** The sides (where the arms hang) take this share of the front's ease; the hem flares this much. */
export const SIDE_SHARE = 0.46, HEM_FLARE_M = 0.014;
/** Never more than this far out from where the export laid the cloth. */
export const MAX_M = 0.035;
/** T-4545. Cloth through the fork hangs lower than the seat, especially on full linen trousers. */
export const WORK_RISE_M = 0.068;
/** A button takes the cloth's move within this reach of it. */
export const CARRY_M = 0.05;
const ARM = /^(clavicle|upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)/;
const BINS = 36;
const smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const pieceOf = (o, assetId) => {
  let n = o.name ?? '';
  if (assetId && n.startsWith(`${assetId}_`)) n = n.slice(assetId.length + 1);
  return n.replace(/_lod\d*$/, '');
};
const binOf = (a) => ((Math.round((a / (2 * Math.PI)) * BINS) % BINS) + BINS) % BINS;

/** A mesh's bind points, welded (a UV seam's copies move as one), and its triangles. */
function survey(mesh) {
  const geo = mesh.geometry, pos = geo.attributes.position, n = pos.count, idx = geo.index, B = mesh.bindMatrix;
  const P = new Array(n), groupOf = new Int32Array(n), first = [], keys = new Map();
  for (let i = 0; i < n; i++) {
    const p = P[i] = new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(B);
    const k = `${Math.round(p.x * 2e4)},${Math.round(p.y * 2e4)},${Math.round(p.z * 2e4)}`;
    let g = keys.get(k);
    if (g === undefined) { g = first.length; keys.set(k, g); first.push(i); }
    groupOf[i] = g;
  }
  const tris = [], count = idx ? idx.count / 3 : n / 3;
  for (let t = 0; t < count; t++) tris.push(idx ? [idx.getX(t * 3), idx.getX(t * 3 + 1), idx.getX(t * 3 + 2)] : [t * 3, t * 3 + 1, t * 3 + 2]);
  return { P, groupOf, first, tris, n };
}
function bonePos(mesh, name) {
  const sk = mesh.skeleton, i = sk.bones.findIndex((b) => b?.name === name);
  return i < 0 ? null : new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[i].clone().invert());
}
/** How much of a vertex's weight is on the arm. */
function armWeight(mesh, i) {
  const si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight;
  if (!si || !sw) return 0;
  let arm = 0, all = 0;
  for (let c = 0; c < si.itemSize; c++) {
    const w = sw.getComponent(i, c), b = mesh.skeleton.bones[si.getComponent(i, c)];
    all += w; if (b && ARM.test(b.name)) arm += w;
  }
  return all > 0 ? arm / all : 0;
}

/** Write moved welded points back, and their normals from their faces (human-tailor-1835.js's). */
function commit(mesh, S, Q, moved) {
  const geo = mesh.geometry, pos = geo.attributes.position, Binv = mesh.bindMatrix.clone().invert(), v = new THREE.Vector3();
  for (let i = 0; i < S.n; i++) { const g = S.groupOf[i]; if (moved[g]) { v.copy(Q[g]).applyMatrix4(Binv); pos.setXYZ(i, v.x, v.y, v.z); } }
  pos.needsUpdate = true;
  const nrm = geo.attributes.normal;
  if (nrm) {
    const sum = Array.from({ length: Q.length }, () => new THREE.Vector3()), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
    for (const tr of S.tris) {
      const q = tr.map((i) => S.groupOf[i]);
      if (!q.some((g) => moved[g])) continue;
      const fn = e1.subVectors(Q[q[1]], Q[q[0]]).cross(e2.subVectors(Q[q[2]], Q[q[0]]));
      for (const g of q) if (moved[g]) sum[g].add(fn);
    }
    const nm = new THREE.Matrix3().getNormalMatrix(Binv), old = new THREE.Vector3();
    let agree = 0;
    for (let i = 0; i < S.n; i++) { const g = S.groupOf[i]; if (moved[g]) agree += Math.sign(sum[g].dot(old.fromBufferAttribute(nrm, i).transformDirection(mesh.bindMatrix))); }
    const sign = agree < 0 ? -1 : 1;
    for (let i = 0; i < S.n; i++) {
      const g = S.groupOf[i]; if (!moved[g] || sum[g].lengthSq() < 1e-20) continue;
      v.copy(sum[g]).multiplyScalar(sign).applyMatrix3(nm).normalize(); nrm.setXYZ(i, v.x, v.y, v.z);
    }
    nrm.needsUpdate = true;
  }
  geo.computeBoundingBox(); geo.computeBoundingSphere();
}

/** The legs and pelvis at bind: per side hip H, knee K, ankle A; pelvis O, up U, left L, forward F. */
function frameOf(mesh) {
  const legs = {};
  for (const s of ['l', 'r']) {
    const H = bonePos(mesh, `thigh_${s}`), K = bonePos(mesh, `calf_${s}`), A = bonePos(mesh, `foot_${s}`);
    if (!H || !K || !A) return null;
    legs[s] = { H, K, A };
  }
  const O = legs.l.H.clone().add(legs.r.H).multiplyScalar(0.5);
  const U = O.clone().sub(legs.l.A.clone().add(legs.r.A).multiplyScalar(0.5)).normalize();
  const L = legs.l.H.clone().sub(legs.r.H); L.addScaledVector(U, -L.dot(U)).normalize();
  const F = new THREE.Vector3().crossVectors(L, U).normalize();
  return { legs, O, U, L, F };
}

/** Blend each trouser leg into one seat, keeping the waistband and inside seams sewn. */
function easeTrousers(mesh, Q, frame, fullness = 0) {
  const { legs, O, U, L, F } = frame, moved = new Uint8Array(Q.length);
  // The frock coat skirts already hang over this pair down to the knee.
  const covered = /_straight_trousers_lod/.test(mesh.name);
  const shift = new THREE.Vector3(), radial = new THREE.Vector3();
  for (const s of ['l', 'r']) {
    const { H, K, A } = legs[s], sign = s === 'l' ? 1 : -1;
    const axis = K.clone().sub(A).normalize(), hK = K.clone().sub(A).dot(axis);
    const thigh = H.clone().sub(K), length = thigh.length(), up = thigh.normalize();
    const u0 = F.clone().addScaledVector(axis, -F.dot(axis)).normalize(), w0 = new THREE.Vector3().crossVectors(axis, u0);
    const mine = [];
    for (let g = 0; g < Q.length; g++) {
      const x = radial.subVectors(Q[g], O).dot(L);
      if (sign > 0 ? x >= 0 : x < 0) mine.push(g);
    }
    // The knee's section, by bearing: the cloth's outermost there.
    const knee = new Float32Array(BINS);
    const below = (p) => { const d = p.clone().sub(A), h = d.dot(axis); d.addScaledVector(axis, -h); return { h, r: d.length(), a: Math.atan2(d.dot(w0), d.dot(u0)), d }; };
    for (const g of mine) {
      const q = below(Q[g]);
      if (q.h < hK - 0.03 || q.h > hK + 0.02) continue;
      const b = binOf(q.a); knee[b] = Math.max(knee[b], q.r);
    }
    const kneeAt = (a) => { const b = binOf(a); let m = 0; for (let db = -1; db <= 1; db++) m = Math.max(m, knee[(b + db + BINS) % BINS]); return m; };
    // Short trousers have no calf. Keep their bound edge at its original width.
    const straight = knee.some((r) => r > 0);
    const bend = straight && !covered ? KNEE_M : 0;
    const cuff = straight ? 0 : 0.10;
    for (const g of mine) {
      const q = below(Q[g]);
      if (q.h < hK) {
        if (!straight || q.h <= 0 || q.r < 1e-4) continue;
        const t = smooth((hK - q.h) / (0.16 * hK)), share = HEM_SHARE + (1 - HEM_SHARE) * q.h / hK;
        // Blend the shin into the same allowance as the thigh at the knee.
        const outside = sign * q.d.dot(L) / q.r;
        const outer = smooth((0.75 + outside) / 0.9);
        const fold = (q.h - 0.17 * hK) / hK + 0.045 * Math.sin(q.a);
        const extra = outer * (0.009 + 0.008 * Math.exp(-160 * fold * fold) + 0.003 * Math.cos(4 * q.a));
        const shin = Math.max(0, kneeAt(q.a) * share - q.r) + extra;
        const atKnee = bend * smooth((0.4 + outside) / 0.6);
        // Even the widest knee section must leave a gap at the inside seam.
        const gap = Math.abs(radial.subVectors(Q[g], O).dot(L));
        const give = Math.min(MAX_M, shin * t + atKnee * (1 - t)) * smooth((gap - 0.01) / 0.02);
        if (give > 2e-4) { Q[g].addScaledVector(q.d.normalize(), give); moved[g] = 1; }
        continue;
      }
      const d = radial.subVectors(Q[g], K), h = d.dot(up), t = h / length;
      if (t >= 1.1 || (!straight && t <= cuff)) continue;
      d.addScaledVector(up, -h);
      const r = d.length();
      if (r < 1e-4) continue;
      const outer = smooth((0.4 + sign * d.dot(L) / r) / 0.6);
      const ridge = 1 + 0.18 * Math.cos(4 * Math.atan2(d.dot(L), d.dot(F)));
      // Preserve the fitted line under the formal coat. Everywhere else the
      // thigh stays full up to the fork, then the back hangs across both hips.
      const seat = smooth((t - 0.46) / 0.31);
      const give = covered ? THIGH_M * ridge * Math.sin(Math.PI * Math.min(1, Math.max(0, t / 0.75)))
        : (bend + (THIGH_M * ridge - bend) * smooth((t - cuff) / 0.32)) * (1 - seat);
      shift.copy(d).multiplyScalar(outer * give / r);
      if (!covered && (seat || fullness)) {
        radial.subVectors(Q[g], O);
        const height = radial.dot(U);
        radial.addScaledVector(U, -height).addScaledVector(F, -0.025);
        // More cloth behind, falling clear of the seat crease, less at
        // the fly. Fade out below the first belts and waistcoat hems.
        const back = smooth(-radial.dot(F) / 0.10);
        const hang = fullness ? smooth((height + 0.37) / 0.25) : seat;
        const fall = hang * smooth((0.04 - height) / 0.16);
        const breadth = smooth(radial.length() / 0.10);
        // Let the fork hang below the body, and carry the back straight
        // down over the hollow below the seat instead of rounding it.
        const x = Math.abs(radial.dot(L));
        const middle = 1 - smooth(x / (0.13 + 0.045 * fullness));
        const front = smooth(radial.dot(F) / 0.075);
        shift.addScaledVector(radial.normalize(), fall * breadth * 0.012);
        shift.addScaledVector(F, -0.022 * fall * back);
        shift.addScaledVector(U, -(0.024 + 0.025 * fullness) * fall * middle);
        if (fullness) {
          // T-4545. Two soft pleats run from the waist towards the knees.
          // Keep the fly flat. The back hangs almost straight to mid-thigh.
          const panel = fullness * smooth((0.04 - height) / 0.09) * smooth((height + 0.40) / 0.27);
          const crease = (x - 0.090 + 0.095 * height) / 0.030;
          const pleat = Math.exp(-crease * crease);
          const depth = smooth((-height - 0.03) / 0.105);
          shift.addScaledVector(F, panel * (front * (0.008 + 0.015 * middle * depth + 0.022 * pleat) - 0.011 * back * depth));
        }
        shift.clampLength(0, fullness ? WORK_RISE_M : MAX_M);
      }
      if (shift.lengthSq() <= 4e-8) continue;
      Q[g].add(shift); moved[g] = 1;
    }
  }
  return moved;
}

/** A jacket: front and back held out toward the chest below it, so it hangs straight. */
function easeJacket(mesh, S, Q, frame) {
  const moved = new Uint8Array(Q.length);
  const chest = bonePos(mesh, 'spine_03'), low = bonePos(mesh, 'spine_01');
  if (!chest || !low) return moved;
  const { U, L, F } = frame;
  const hc = chest.dot(U) - 0.02, hl = low.dot(U);
  // The torso's line: through the lower spine and the chest, in the body's middle plane.
  const centreAt = (h) => low.clone().lerp(chest, (h - hl) / (chest.dot(U) - hl || 1));
  const polar = (p) => { const h = p.dot(U), d = p.clone().sub(centreAt(h)); d.addScaledVector(U, -d.dot(U)); return { h, r: d.length(), a: Math.atan2(d.dot(L), d.dot(F)), d }; };
  const torso = [];
  for (let g = 0; g < Q.length; g++) if (armWeight(mesh, S.first[g]) < 0.25) torso.push(g);
  const ring = new Float32Array(BINS);
  for (const g of torso) { const q = polar(Q[g]); if (Math.abs(q.h - hc) < 0.03) { const b = binOf(q.a); ring[b] = Math.max(ring[b], q.r); } }
  if (!ring.some((r) => r > 0)) return moved;
  const ringAt = (a) => { const b = binOf(a); let m = 0; for (let db = -1; db <= 1; db++) m = Math.max(m, ring[(b + db + BINS) % BINS]); return m; };
  let hem = Infinity;
  for (const g of torso) hem = Math.min(hem, Q[g].dot(U));
  for (const g of torso) {
    const q = polar(Q[g]);
    if (q.h >= hc || q.r < 1e-4) continue;
    // Most before and behind: at the sides, where the arms hang, a little (SIDE_SHARE).
    const facing = SIDE_SHARE + (1 - SIDE_SHARE) * Math.abs(Math.cos(q.a)) ** 2, t = smooth((hc - q.h) / 0.08) * facing;
    const flare = HEM_FLARE_M * facing * smooth((hem + 0.06 - q.h) / 0.06);
    // Keep some air at the waist even where the exported chest was narrow.
    const waist = 0.010 * t * smooth((q.h - hem) / 0.06);
    const want = q.r + Math.min(MAX_M, Math.max(0, ringAt(q.a) * CHEST_SHARE - q.r) * t + flare + waist);
    if (want > q.r + 2e-4) { Q[g].addScaledVector(q.d.normalize(), want - q.r); moved[g] = 1; }
  }
  return moved;
}

/** Pieces sewn on a garment (buttons) go with the cloth nearest under them. */
function carry(piece, S0, Q, from) {
  const S = survey(piece), Qp = S.first.map((i) => S.P[i].clone()), moved = new Uint8Array(Qp.length);
  // The cloth's own move about each point, near points counting most (a far level's few points
  // stand centimetres apart, the nearest of them perhaps one that did not move).
  const shift = new THREE.Vector3(), d = new THREE.Vector3();
  for (let g = 0; g < Qp.length; g++) {
    shift.set(0, 0, 0); let wsum = 0;
    for (let k = 0; k < from.length; k++) {
      const r = from[k].distanceTo(Qp[g]);
      if (r > CARRY_M) continue;
      const w = 1 / (r + 0.005);
      shift.addScaledVector(d.subVectors(Q[k], from[k]), w); wsum += w;
    }
    if (!wsum || shift.lengthSq() < 1e-10 * wsum * wsum) continue;
    Qp[g].addScaledVector(shift, 1 / wsum); moved[g] = 1;
  }
  if (moved.some(Boolean)) commit(piece, S, Qp, moved);
}

/** Ease the body at `root` where its asset is one of EASE's. Returns a report; once per parse. */
export function easeCloth(root) {
  if (!root) return null;
  if (root.userData.chicagoEase) return root.userData.chicagoEase;
  let assetId = root.userData?.chicago4d_human?.asset_id ?? null;
  if (!assetId || !EASE[assetId]) {
    assetId = null;
    root.traverse((o) => { if (!assetId && o.isSkinnedMesh) assetId = Object.keys(EASE).find((id) => (o.name ?? '').startsWith(`${id}_`)) ?? null; });
  }
  const spec = EASE[assetId], report = [];
  root.userData.chicagoEase = report;
  if (!spec) return report;
  const meshes = [];
  root.traverse((o) => { if (o.isSkinnedMesh && o.skeleton && o.geometry?.attributes?.position) meshes.push(o); });
  for (const mesh of meshes) {
    const piece = pieceOf(mesh, assetId);
    if (patternCut(mesh)) continue;   // cut full in the export
    const kind = piece === spec.trousers ? 'trousers' : piece === spec.jacket ? 'jacket' : null;
    if (!kind) continue;
    const frame = frameOf(mesh);
    if (!frame) continue;
    const S = survey(mesh), Q0 = S.first.map((i) => S.P[i].clone()), Q = Q0.map((p) => p.clone());
    const moved = kind === 'trousers' ? easeTrousers(mesh, Q, frame, spec.fullness) : easeJacket(mesh, S, Q, frame);
    if (!moved.some(Boolean)) continue;
    commit(mesh, S, Q, moved);
    let far = 0, n = 0;
    for (let g = 0; g < Q.length; g++) if (moved[g]) { n++; far = Math.max(far, Q[g].distanceTo(Q0[g])); }
    report.push({ mesh: mesh.name, kind, points: n, max_m: far });
    if (kind === 'jacket' && spec.buttons) {
      const lod = mesh.name.match(/_lod\d+$/)?.[0] ?? '';
      const buttons = meshes.find((m) => pieceOf(m, assetId) === spec.buttons && (m.name.match(/_lod\d+$/)?.[0] ?? '') === lod);
      if (buttons) carry(buttons, S, Q, Q0);
    }
  }
  return report;
}

// Loose linen falls in lengthwise folds. It bunches diagonally at the
// elbow and narrows again before reaching the cuff. Fit in the bind frame
// so the folds follow the existing arm weights during a reach.
const LOOSE = /_(?:shirt_0|shirt_full_sleeves|work_shirt|shirt_calico|errand_shirtwaist|short_gown_body|plain_closed_bodice|gown_bodice)_lod\d+$/;
// T-4553. A work sleeve has two different tensions. The back spans the
// elbow while the front folds into the bend. Both panels fall towards a
// fixed wristband. In the arms-out bind pose a hanging sleeve's fall
// runs along the arm from shoulder to hand.
function fitWorkSleeve(point, radial, axis, length, t, a, elbow, weight, full) {
  const front = 0.5 + 0.5 * Math.cos(a);
  const forearm = smooth((t - elbow + 0.07) / 0.28);
  const wrist = smooth((t - 0.70) / 0.16);
  // Follow a straight grain between shoulder, elbow and wrist. Some
  // exports have almost no ease, others already have a very full sleeve.
  const width = 0.122 + (full ? 0.012 : 0) - 0.017 * forearm - 0.012 * wrist;
  const grain = 4 * a + 1.4 * t + 0.4 * Math.sin(3 * a);
  const fold = 0.008 * Math.sin(grain) + 0.005 * Math.cos(6 * a - t);
  const bend = t - elbow + 0.055 * Math.sin(a);
  const compression = Math.exp(-62 * bend * bend);
  const seam = smooth((0.98 + Math.sin(a)) / 0.32);
  const elbowFold = compression * seam * (0.012 * (1 - front) - 0.019 * front * Math.cos(48 * bend));
  const gather = Math.exp(-200 * (t - 0.804) ** 2) * (0.014 + 0.011 * Math.cos(6 * a + 0.7));
  const target = length * (width + fold + elbowFold + gather);
  // Keep the room for skin and motion of the original narrower pattern.
  const radius = radial.length();
  const room = 0.027 - (full ? 0.013 : 0.008) * forearm;
  const give = Math.max(full ? -0.018 + 0.006 * forearm : 0.002, Math.min(room, (target - radius) * 0.83));
  point.addScaledVector(radial.normalize(), weight * give);
  const fall = 0.018 + 0.004 * forearm + 0.007 * compression * (1 - front);
  point.addScaledVector(axis, length * weight * fall);
}

function looseSleeves(mesh, S, Q, moved, fr, work) {
  const start = work ? 0.09 : 0.18;
  const full = work && !/_shirt_0_lod/.test(mesh.name);
  // At the coarsest cut one triangle can span both sides of the elbow
  // break. Soften the fold before it can turn that thin face inside out.
  const detail = /_lod3$/.test(mesh.name) ? 0.8 : 1;
  const dir = new THREE.Vector3(), radial = new THREE.Vector3();
  for (const side of ['l', 'r']) {
    const upper = bonePos(mesh, 'upperarm_' + side), elbow = bonePos(mesh, 'lowerarm_' + side);
    const hand = bonePos(mesh, 'hand_' + side);
    if (!upper || !elbow || !hand) continue;
    const axis = hand.clone().sub(upper).normalize();
    const length = upper.distanceTo(hand);
    const along = dir.subVectors(elbow, upper).dot(axis);
    if (along <= 0 || length <= along) continue;
    for (let g = 0; g < Q.length; g++) {
      const h = dir.subVectors(Q[g], upper).dot(axis), t = h / length;
      if (t <= start || t >= 0.88) continue;
      const share = smooth((armWeight(mesh, S.first[g]) - 0.45) / 0.45);
      if (!share) continue;
      if (h < along) dir.lerpVectors(upper, elbow, h / along);
      else dir.lerpVectors(elbow, hand, (h - along) / (length - along));
      radial.subVectors(Q[g], dir);
      radial.addScaledVector(axis, -radial.dot(axis));
      if (radial.lengthSq() > 0.019 || radial.lengthSq() < 1e-7) continue;
      const a = Math.atan2(radial.dot(fr.U), radial.dot(fr.F));
      if (work) {
        const weight = share * smooth((t - start) / 0.13) * smooth((0.88 - t) / 0.09);
        fitWorkSleeve(Q[g], radial, axis, length, t, a, along / length, weight * detail, full);
        moved[g] = 1;
        continue;
      }
      const gather = 0.5 + 0.5 * Math.sin(6 * a + 2.1 * t + Math.sin(3 * a));
      const bend = (h - along) / length + 0.045 * Math.sin(a);
      const crease = Math.exp(-65 * bend * bend) * (0.5 + 0.5 * Math.cos(48 * bend));
      const weight = share * smooth((t - start) / 0.17) * smooth((0.88 - t) / 0.15);
      Q[g].addScaledVector(radial.normalize(), length * weight * (0.009 + 0.016 * gather + 0.014 * crease));
      moved[g] = 1;
    }
  }
}

// Carry work shirts, braces and waistcoats through the same curve so the
// layers stay in register. Above a sash or belt the loose shirt blouses
// over the fastening. Under a waistcoat it hangs a little straighter.
const WORK = /^(settler_1812|engage_1812|mahoney_patrick_1835|bardwell_otis_1835|anonymous_working_driver_1904|billings_august_1904_stable_helper)_(?:shirt_0|shirt_full_sleeves|shirt_calico|work_shirt|braces(?:_black)?|waistcoat_(?:0|brown|open))_lod\d+$/;
function blouseWaist(asset, Q, moved, fr) {
  const { O, U, L, F } = fr, radial = new THREE.Vector3();
  const sash = asset === 'engage_1812';
  const loose = sash || asset === 'billings_august_1904_stable_helper';
  const start = sash ? 0.15 : 0.125;
  for (let g = 0; g < Q.length; g++) {
    radial.subVectors(Q[g], O);
    const h = radial.dot(U);
    if (h <= start || h >= 0.34) continue;
    radial.addScaledVector(U, -h).addScaledVector(F, -0.045);
    const fullness = smooth((h - start) / 0.06) * smooth((0.34 - h) / 0.14);
    const a = Math.atan2(radial.dot(L), radial.dot(F));
    const give = loose ? 0.016 + 0.004 * Math.cos(8 * a + 5 * h) : 0.010;
    Q[g].addScaledVector(radial.normalize(), fullness * give);
    if (loose) Q[g].addScaledVector(U, -0.006 * fullness);
    moved[g] = 1;
  }
}

// The coachman's livery opens below the waist. Its two panels were cut
// with a slit all the way to the last fastening, showing skin between the
// coat and breeches. Lap the left front over the right at the top only.
const LIVERY = /_livery_coat_skirt_lod\d+$/;
function lapLivery(Q, moved, { O, U, L, F }) {
  const v = new THREE.Vector3();
  for (let g = 0; g < Q.length; g++) {
    v.subVectors(Q[g], O);
    const x = v.dot(L), y = v.dot(U);
    if (x <= 0 || x >= 0.065 || y <= -0.10 || v.dot(F) < 0.12) continue;
    const lap = smooth((0.065 - x) / 0.045) * smooth((y + 0.10) / 0.18);
    Q[g].addScaledVector(L, -0.013 * lap).addScaledVector(F, 0.004 * lap);
    moved[g] = 1;
  }
}

// The lady's wool jacket followed the hollow under the chest back to
// the skin. Bridge it from the lapels to the waist seam with a shallow
// curve. Carry the revers and under-collar along the very same arc.
const BASQUE = /_(?:lady_jacket_body|lady_jacket_revers|lady_shirtwaist_collar)_lod\d+$/;
function bridgeFront(Q, moved, { O, U, L, F }, scale) {
  const v = new THREE.Vector3();
  for (let g = 0; g < Q.length; g++) {
    v.subVectors(Q[g], O).divideScalar(scale);
    const y = v.dot(U), x = Math.abs(v.dot(L));
    const front = smooth((v.dot(F) - .055) / .070) * smooth((.17 - x) / .075);
    const drop = smooth((y - .17) / .10) * smooth((.43 - y) / .12);
    const ease = scale * front * drop * (.016 + .006 * smooth((.095 - x) / .08));
    if (ease < .00001) continue;
    Q[g].addScaledVector(F, ease);
    moved[g] = 1;
  }
}

// T-4543. One continuous fold field for the shell and its apron. Working in
// metres from the hips keeps the layers in register even with different UVs,
// vertex counts and hems. The waist stays sewn, the fall opens toward the foot.
const FALL = /_(?:petticoat|gown_skirt|gathered_ankle_skirt|walking_skirt|gored_skirt|(?:child_)?frock_skirt|(?:maid|cook)_(?:apron_)?skirt|pinafore_apron|separate_plain_apron|1812_apron)_lod\d+$/;
export function drapeFolds(root, year) {
  root.traverse(mesh => {
    if (!mesh.isSkinnedMesh || !mesh.skeleton || mesh.geometry.userData.fall) return;
    const work = WORK.exec(mesh.name), sleeves = LOOSE.test(mesh.name), basque = BASQUE.test(mesh.name);
    const livery = LIVERY.test(mesh.name);
    if (!work && !sleeves && !basque && !livery && !FALL.test(mesh.name)) return;
    const fr = frameOf(mesh);
    if (!fr) return;
    const { O, U, L, F, legs } = fr;
    const length = O.distanceTo(legs.l.A);
    if (length < 0.1) return;
    const S = survey(mesh), Q = S.first.map(i => S.P[i].clone()), moved = new Uint8Array(Q.length);
    if (work || sleeves || basque || livery) {
      if (livery) lapLivery(Q, moved, fr);
      if (basque) bridgeFront(Q, moved, fr, length / .85);
      if (work) blouseWaist(work[1], Q, moved, fr);
      if (sleeves) looseSleeves(mesh, S, Q, moved, fr, work);
      if (moved.some(Boolean)) commit(mesh, S, Q, moved);
      mesh.geometry.userData.fall = year;
      return;
    }
    const radial = new THREE.Vector3();
    // A tailored gored skirt falls in shallower folds than gathered linen.
    const amount = /_(walking|gored)_skirt_/.test(mesh.name) ? 0.018 : 0.028;
    for (let g = 0; g < Q.length; g++) {
      radial.subVectors(Q[g], O);
      const height = radial.dot(U), drop = -height / length;
      if (drop < -0.04) continue;
      radial.addScaledVector(U, -height);
      if (radial.lengthSq() < 1e-6) continue;
      const angle = Math.atan2(radial.dot(L), radial.dot(F));
      const phase = 9 * angle + 0.52 * Math.sin(3 * angle + 0.7 * drop);
      const ridge = 0.52 + 0.33 * Math.cos(phase) + 0.15 * Math.cos(13 * angle - 0.6 * drop);
      const give = smooth((drop + 0.04) / 0.60) * (0.7 + 0.3 * smooth(drop));
      Q[g].addScaledVector(radial.normalize(), length * amount * give * ridge);
      moved[g] = 1;
    }
    commit(mesh, S, Q, moved);
    mesh.geometry.userData.fall = year;
  });
}
