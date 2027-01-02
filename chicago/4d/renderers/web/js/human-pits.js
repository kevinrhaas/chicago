// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * human-pits.js — the cloth in the pit of the arm folds in under the arm (T-3553, round 7).
 *
 * Every body is modelled with its arms held out from its sides, and each point of its clothes
 * follows the bones it is weighted to. In the pit of the arm the cloth is weighted part to the
 * arm and part to the chest, and when the arm comes down to the side that band of cloth is
 * squeezed between the two: the sleeve's front and the side of the coat cross each other in
 * front of the arm, and the eye sees a torn, dark notch there (the 1904 coachman's livery coat
 * showed it most; Kevin, 2026-11-26: "Armpit is bad").
 *
 * Here every piece of clothing, and the body's skin under it, is posed where the figure holds
 * its arms (the body's own idle and walk, POSES points of each, averaged), and the cloth in each
 * pit (from PIT.from below the shoulder joint, within PIT.reach of it, on the chest's side of
 * the arm, PIT.outer) is tucked in towards the chest, level, by up to PIT.tuck where it is
 * weighted evenly to arm and chest and by less where it is weighted more to one: the sleeve and
 * the coat then meet in a fold under the arm, as cloth does, instead of crossing in front of it.
 * The tuck is carried back to the bind pose through each point's own blend of bones, so it
 * holds as the arm swings. Every layer is tucked by the same rule, so a shirt and the skin
 * under a sleeve go in with it, and a waistcoat under a coat's sleeve; a waistcoat with no
 * sleeve over it keeps its armholes as cut. Positions (and the normals round them) only; no point, face or
 * draw call is added, and weights are not changed.
 *
 * Then the skin over each shoulder is given its corrective under a close-cut coat (CAP, People H25;
 * kept on the geometry and laid on per person by sinkShoulders).
 *
 * And (T-3553 round 13, HEEL) the back of each shoe tucks in under the hem of trousers cut to a pattern.
 *
 * Runs once per loaded body at every level, after layOver and before bindLayers and cullHidden.
 * Returns { tucked: [{ mesh, points, max }], sunk?: [{ mesh, points, max }], heels?: [{ mesh, points, max }] }
 * on root.userData.chicagoPits.
 */
import { kit, layerRank, HIDEABLE } from './human-drape.js';
import { shapedAsWorn, patternCut } from './human-pattern.js';

/** Points along each clip the figure is posed at. */
export const POSES = 4;
/** The pit of the arm, for an adult (scaled by the shoulders' width): cloth from `from` below
 * the shoulder joint, fully by `full`, within `reach` of it and no further than `outer` out
 * from it on the arm's outer side, is tucked in by up to `tuck`. The pit and `rings` rings round it
 * take their shading normals from the posed cloth (poseNormals, T-4727), evened `soften` times over their neighbours (round 14's
 * pictures still drew the pit as a dark pocket with a lit edge). */
export const PIT = Object.freeze({ from: 0.02, full: 0.06, reach: 0.12, outer: 0.07, tuck: 0.05, rings: 2, soften: 3 });
const ADULT_SHOULDERS_M = 0.4;
/** The tuck let go (T-3553, the owner 2026-11-29: "armpits are still a problem", a man's coat and
 * a woman's dress pinched in front of the arm with the hands behind the back): a morph target
 * `name` on every tucked piece at the levels up to `lods`, at 0 as the figure stands, driven to 1
 * by human-actions.js while the hands go behind. */
export const PIT_OPEN = Object.freeze({ name: 'pit_open', lods: 1 });
const LOOK = /^(garment_(upper|lower|outer)|accessory|footwear)__/;
const ARM = /^(upperarm|lowerarm|hand)_([lr])$/, TORSO = /^(spine|clavicle|neck|pelvis)/;
const smooth = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };

// Ease a set-in sleeve in the same sampled pose used for its tuck.
// In the T-pose the underarm is already smooth, but a lowered arm turns
// the sudden change in skin weights into a sharp point. Relax that seam
// in the pose, then take its displacement back through the bone blend.
function easeSleeveSeam(W, moved, poses, si, sw, scale, THREE) {
  const points = new Map();
  const sample = g => {
    if (points.has(g)) return points.get(g);
    const i = W.members[g][0][1], M = new THREE.Matrix4();
    M.elements.fill(0);
    for (let q = 0; q < 4; q++) {
      const w = sw.getComponent(i, q) / poses.length;
      if (!w) continue;
      const b = si.getComponent(i, q);
      for (const pose of poses) for (let k = 0; k < 16; k++) M.elements[k] += pose[b][k] * w;
    }
    if (Math.abs(M.determinant()) < 1e-6) M.identity();
    const p = new THREE.Vector3().fromArray(W.P, 3 * g).applyMatrix4(M);
    const point = { p, old: p.clone(), next: p.clone(), back: M.invert() };
    points.set(g, point);
    return point;
  };
  const seam = moved.filter(g => W.nb[g].length);
  for (let pass = 0; pass < 10; pass++) {
    for (const g of seam) {
      const { p, old, next } = sample(g);
      next.set(0, 0, 0);
      for (const h of W.nb[g]) next.add(sample(h).p);
      next.multiplyScalar(1 / W.nb[g].length).lerp(p, .42)
        .sub(old).clampLength(0, .018 * scale).add(old);
    }
    for (const g of seam) sample(g).p.copy(sample(g).next);
  }
  // Never take the relaxation inward through the shoulder. Keep the
  // existing clearance, and preserve the tuck's morph back to bind.
  const normals = kit.graphNormals(W.P, W.tris, W.G);
  const normal = new THREE.Vector3(), before = new THREE.Vector3();
  for (const g of seam) {
    const { p, back } = sample(g);
    normal.fromArray(normals, 3 * g);
    before.fromArray(W.P, 3 * g);
    p.applyMatrix4(back).sub(before);
    p.addScaledVector(normal, -Math.min(0, p.dot(normal))).add(before).toArray(W.P, 3 * g);
  }
}

/** T-4542: a shirt's sleeve where it comes out of a working waistcoat's armhole (human-trim.js
 * cutWaistcoat). The tuck above is for a sleeve that hides the pit behind it; here the armhole
 * shows it, and the tucked cloth stood there in a dark crumpled pocket, like a hole. So a shirt
 * under such a waistcoat is not tucked. Its cloth under the waistcoat stays as it is, the sleeve
 * below `out` past the joint stays too, and what lies between, in front of the arm, under it and
 * behind it, is drawn smooth from the one to the other as the figure stands: first its weights,
 * which passed from chest to arm within a face or two, then its points, then its shading (each
 * point's normal is the smoothed cloth's own there, carried back through its bones). */
export const ARMHOLE = Object.freeze({ lay: 0.6, leave: 0.03, under: [0.003, 0.012, 0.003, 0.003], above: 0.035, below: 0.02, out: [0.07, 0.15], weigh: [30, 16, 6, 1], ease: [36, 20, 8, 1] });
function easeArmholes(W, mesh, vest, poses, lod, scale, THREE) {
  const sk = mesh.skeleton, bindAt = (n) => new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[sk.bones.findIndex((b) => b.name === n)].clone().invert());
  const jl = bindAt('upperarm_l'), jr = bindAt('upperarm_r'), { P, G, nb } = W, span = (jl.x - jr.x) / 2, jy = (jl.y + jr.y) / 2;
  const V = kit.weldMeshes([vest], 'surface'), cast = kit.triangleGrid(V.P, V.tris, 0.03), N0 = kit.graphNormals(P, W.tris, G);
  // How far each point is free to move: not under the waistcoat, not over the shoulder, not down the sleeve.
  const free = new Float64Array(G), under = new Float64Array(G), list = [];
  for (let g = 0; g < G; g++) {
    const x = Math.abs(P[g * 3]), y = P[g * 3 + 1] - jy; if (x < 0.5 * span || x > span + ARMHOLE.out[1] * scale || y < -0.25 * scale) continue;
    const a = (1 - smooth((y / scale + ARMHOLE.below) / (ARMHOLE.above + ARMHOLE.below))) * (1 - smooth(((x - span) / scale - ARMHOLE.out[0]) / (ARMHOLE.out[1] - ARMHOLE.out[0])));
    if (!(a > 0.01)) continue;
    const n = [N0[g * 3], N0[g * 3 + 1], N0[g * 3 + 2]];
    if (Number.isFinite(cast(P[g * 3] - n[0] * 0.01, P[g * 3 + 1] - n[1] * 0.01, P[g * 3 + 2] - n[2] * 0.01, ...n, 0.05))) { under[g] = a; continue; }
    free[g] = a; list.push(g);
  }
  // (and it leaves the waistcoat's edge as it lay under it, or a long face of it came out over that edge)
  const edge = kit.distanceFrom(W, Array.from({ length: G }, (_, g) => g).filter((g) => !(free[g] > 0) && nb[g].some((h) => free[h] > 0) && under[g]));
  for (const g of list) free[g] *= Math.max(0.02, smooth(edge[g] / (ARMHOLE.leave * scale)));
  if (!list.length) return { moved: [], max: 0 };
  mesh.userData.sleeveFrom = ARMHOLE.lay;   // (fabric.js armOf: a check on it runs down the arm from under the waistcoat)
  // The bones' shares, evened.
  const si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight, near = new Map();
  // (and two points' depth of what lies round them: the first is shaded with them, by the second)
  let rim = list, ring = list; for (const k of [0, 1, 2]) { const next = []; for (const g of rim) for (const h of k ? nb[g] : [g]) if (!near.has(h)) { near.set(h, near.size); next.push(h); } if (k === 1) ring = next; rim = next; }
  const ids = [...near.keys()], used = new Map(), row = (g) => { const i = W.members[g][0][1], o = []; for (let q = 0; q < 4; q++) { const w = sw.getComponent(i, q); if (w > 0) o.push([si.getComponent(i, q), w]); } return o; };
  for (const g of ids) for (const [b] of row(g)) if (!used.has(b)) used.set(b, used.size);
  const K = used.size, names = [...used.keys()]; let D = new Float64Array(ids.length * K);
  ids.forEach((g, a) => { for (const [b, w] of row(g)) D[a * K + used.get(b)] = w; });
  const own = list.map((g) => near.get(g)), nbs = list.map((g) => Array.from(nb[g], (h) => near.get(h)));
  const even = (A, k, passes, pull) => { for (let it = 0; it < passes; it++) { const Q = Float64Array.from(A); for (let a = 0; a < own.length; a++) { const f = pull * free[list[a]], m = f / nbs[a].length; for (let c = 0; c < k; c++) { let t = 0; for (const j of nbs[a]) t += Q[j * k + c]; A[own[a] * k + c] = (1 - f) * Q[own[a] * k + c] + m * t; } } } };
  even(D, K, ARMHOLE.weigh[lod], 0.6);
  const full = sw.normalized ? (sw.array.BYTES_PER_ELEMENT === 2 ? 65535 : 255) : 0;
  for (const g of list) {
    const a = near.get(g) * K, heavy = names.map((b, k) => [b, D[a + k]]).sort((p, q) => q[1] - p[1]).slice(0, 4).filter((e) => e[1] > 1e-4), sum = heavy.reduce((t, e) => t + e[1], 0);
    for (let k = 0; k < K; k++) D[a + k] = 0;
    let rest = 1; heavy.forEach(([b, w], k) => { let s = w / sum; if (full) s = Math.round(s * full) / full; if (k) { rest -= s; D[a + used.get(b)] = s; } }); D[a + used.get(heavy[0][0])] = rest;
    for (const [part, i] of W.members[g]) if (part.mesh === mesh) for (let q = 0; q < 4; q++) { const b = heavy[q]?.[0] ?? 0, w = heavy[q] ? D[a + used.get(b)] : 0; si.setComponent(i, q, b); if (full) sw.array[i * sw.itemSize + q] = Math.round(w * full); else sw.setComponent(i, q, w); }
  }
  si.needsUpdate = sw.needsUpdate = true;
  // The points, as the figure stands (its idle and walk, averaged), and back.
  const mean = names.map((b) => { const M = new Float64Array(16); for (const B of poses) for (let k = 0; k < 16; k++) M[k] += B[b][k] / poses.length; return M; });
  const mats = ids.map((_, a) => { const m = new THREE.Matrix4(); m.elements.fill(0); for (let k = 0; k < K; k++) { const w = D[a * K + k]; if (w) for (let e = 0; e < 16; e++) m.elements[e] += w * mean[k][e]; } return m; });
  const A = new Float64Array(ids.length * 3), v = new THREE.Vector3();
  ids.forEach((g, a) => v.fromArray(P, g * 3).applyMatrix4(mats[a]).toArray(A, a * 3));
  even(A, 3, ARMHOLE.ease[lod], 0.6);
  let max = 0;
  const posed = P.slice(); ids.forEach((g, a) => posed.set(A.subarray(a * 3, a * 3 + 3), g * 3));
  const faces = []; for (let t = 0; t < W.tris.length; t += 3) if (near.has(W.tris[t]) && near.has(W.tris[t + 1]) && near.has(W.tris[t + 2])) faces.push(W.tris[t], W.tris[t + 1], W.tris[t + 2]);
  const Np = kit.graphNormals(posed, faces, G), turned = new Map(), m3 = new THREE.Matrix3();
  const shade = (g, back) => turned.set(g, v.fromArray(Np, g * 3).applyMatrix3(m3.setFromMatrix4(back)).normalize().toArray());
  list.forEach((g, k) => {
    const back = mats[own[k]].clone().invert(); v.fromArray(A, own[k] * 3).applyMatrix4(back);
    max = Math.max(max, Math.hypot(v.x - P[g * 3], v.y - P[g * 3 + 1], v.z - P[g * 3 + 2])); v.toArray(P, g * 3);
    shade(g, back);
  });
  for (const g of ring) shade(g, mats[near.get(g)].clone().invert());
  // Under the waistcoat it lies a little deeper, or its faces cut the armhole's lower corner at the coarser levels.
  const inset = kit.distanceFrom(W, list), set = [];
  for (let g = 0; g < G; g++) {
    const d = under[g] && ARMHOLE.under[lod] * scale * under[g] * smooth(inset[g] / (0.02 * scale)) * smooth((0.1 * scale - inset[g]) / (0.05 * scale)) * smooth((jy - 0.075 * scale - P[g * 3 + 1]) / (0.03 * scale)); if (!(d > 1e-5)) continue;
    for (let k = 0; k < 3; k++) P[g * 3 + k] -= N0[g * 3 + k] * d;
    if (!turned.has(g)) turned.set(g, [N0[g * 3], N0[g * 3 + 1], N0[g * 3 + 2]]); set.push(g);   // (shaded as it was: the edge of it shows)
  }
  return { moved: [...new Set([...list, ...ring, ...set])], max, normals: turned };
}

/** The points of a welded mesh's largest connected piece (1) against the rest (0). */
function largestPiece(W) {
  const id = new Int32Array(W.G).fill(-1), size = []; let best = 0;
  for (let g0 = 0; g0 < W.G; g0++) {
    if (id[g0] >= 0) continue;
    const k = size.length, stack = [g0]; id[g0] = k; let n = 0;
    while (stack.length) { const g = stack.pop(); n++; for (const h of W.nb[g]) if (id[h] < 0) { id[h] = k; stack.push(h); } }
    size.push(n); if (n > size[best]) best = k;
  }
  const out = new Uint8Array(W.G); for (let g = 0; g < W.G; g++) out[g] = id[g] === best ? 1 : 0;
  return out;
}

/** Shading normals for the tucked pit and a couple of rings round it, taken from the cloth as it is drawn: in each pose the
 *  posed faces' normals are summed round each point, carried back through that point's blend (the transpose of its 3x3) and
 *  averaged over the poses. The bind-pose graph normals of the tucked cloth face up or out once it is skinned and show as a
 *  light nick in the armhole (T-4727). */
function poseNormals(W, region, poses, si, sw, THREE) {
  const inR = new Uint8Array(W.G); for (const g of region) inR[g] = 1;
  const tris = []; for (let t = 0; t < W.tris.length; t += 3) if (inR[W.tris[t]] || inR[W.tris[t + 1]] || inR[W.tris[t + 2]]) tris.push(W.tris[t], W.tris[t + 1], W.tris[t + 2]);
  const need = new Set([...tris, ...region]), blend = new Map();
  for (const g of need) {
    const i = W.members[g][0][1], per = [];
    for (const B of poses) { const M = new Float64Array(12); for (let q = 0; q < 4; q++) { const w = sw.getComponent(i, q); if (!(w > 0)) continue; const e = B[si.getComponent(i, q)]; for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) M[c * 3 + r] += w * e[c * 4 + r]; } per.push(M); }
    blend.set(g, per);
  }
  const acc = new Map([...region].map((g) => [g, [0, 0, 0]])), Q = new Map(), m3 = new THREE.Matrix3(), v = new THREE.Vector3();
  for (let k = 0; k < poses.length; k++) {
    for (const g of need) { const M = blend.get(g)[k], x = W.P[g * 3], y = W.P[g * 3 + 1], z = W.P[g * 3 + 2]; Q.set(g, [M[0] * x + M[3] * y + M[6] * z + M[9], M[1] * x + M[4] * y + M[7] * z + M[10], M[2] * x + M[5] * y + M[8] * z + M[11]]); }
    const N = new Map([...region].map((g) => [g, [0, 0, 0]]));
    for (let t = 0; t < tris.length; t += 3) {
      const a = Q.get(tris[t]), b = Q.get(tris[t + 1]), c = Q.get(tris[t + 2]);
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
      const n = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx];
      for (let q = 0; q < 3; q++) { const o = N.get(tris[t + q]); if (o) { o[0] += n[0]; o[1] += n[1]; o[2] += n[2]; } }
    }
    for (const g of region) {
      const M = blend.get(g)[k], n = N.get(g); if (!(Math.hypot(...n) > 0)) continue;
      // a normal goes back to bind by the transpose of the blend (it went out by its inverse transpose)
      m3.set(M[0], M[3], M[6], M[1], M[4], M[7], M[2], M[5], M[8]).transpose();
      v.set(n[0], n[1], n[2]).normalize().applyMatrix3(m3).normalize();
      const o = acc.get(g); o[0] += v.x; o[1] += v.y; o[2] += v.z;
    }
  }
  const out = new Map(); for (const [g, o] of acc) { const l = Math.hypot(...o); if (!(l > 0)) continue; out.set(g, [o[0] / l, o[1] / l, o[2] / l]); }
  return out;
}

/** Normals (a map of point to unit normal) evened `passes` times over their neighbours, those outside the map held at `outer`'s. */
function softened(W, N, passes, outer = () => null) {
  const O = new Map();
  for (const g of N.keys()) for (const h of W.nb[g]) if (!N.has(h) && !O.has(h)) O.set(h, outer(h));
  for (let it = 0; it < passes; it++) {
    const T = new Map();
    for (const [g, n] of N) { let x = n[0], y = n[1], z = n[2]; for (const h of W.nb[g]) { const m = N.get(h) ?? O.get(h); if (m) { x += m[0]; y += m[1]; z += m[2]; } } const l = Math.hypot(x, y, z); T.set(g, l > 0 ? [x / l, y / l, z / l] : n); }
    for (const [g, n] of T) N.set(g, n);
  }
  return N;
}

/** T-3553 round 13 (HEEL): the shoe under the hem of trousers cut to a pattern (human-pattern.js,
 * #3403). Mid-stride the foot rolls and the shoe's back, rigid on the foot and hidden under the trouser
 * leg standing, swings out through the back of the leg above the hem, which hangs from the calf: a small
 * dark nick at the heel (the far levels most, whose leg has two rows between the calf and the hem;
 * tools/qa_human_heel_hems.mjs). Every shoe point hidden under the leg at bind (a level ray out from the
 * leg's axis through it meets the leg's cloth within `hidden`) is posed through the walk at `phases`
 * points, the idle and the ankle turned through `ankle` (the gait's range, round 13 pictures); wherever
 * it comes within `margin` of the cloth or out past it, it moves in toward
 * the leg's axis that far, carried back through its own bones, by at most `most`. Only points the cloth
 * covers at bind move, so the shoe as seen below the hem keeps its shape; the cloth that rides the foot
 * (the hem at the instep, the 1835 straps) is not counted, so the shoe is never taken in under them. */
export const HEEL = Object.freeze({ phases: 16, margin: 0.004, most: 0.03, hidden: 0.08, rounds: 2,
  // The ankle turned as far as the town turns it, about the standing pose: [pitch, turn, roll]
  // degrees. The gait (human-gait.js) strikes toes-up and rolls over the ball, turns the leg over a
  // planted foot and toes out; a figure walking in place holds its feet to the ground over the clip.
  ankle: Object.freeze([-35, -20, 20, 35].flatMap((p) => [[0, 0], [15, 12], [-15, -12], [15, -12], [-15, 12]].map(([t, r]) => Object.freeze([p, t, r])))
    .concat([[0, 20, 0], [0, -20, 0], [0, 0, 15], [0, 0, -15]].map(Object.freeze))) });
const FOOT = /^(foot|ball)_([lr])$/, SHANK = /^(calf|thigh|foot|ball)_([lr])$/;
function tuckHeels(root, sk, clips, THREE) {
  const legs = [], shoes = [];
  root.traverse((o) => {
    if (!o.isSkinnedMesh || !o.geometry?.index || !o.geometry.attributes.skinWeight || o.skeleton?.bones.some((b, i) => sk.bones[i] !== b)) return;
    const n = o.material?.name ?? '';
    if (patternCut(o) && /^garment_lower__/.test(n)) legs.push(o); else if (/^footwear__/.test(n)) shoes.push(o);
  });
  if (!legs.length || !shoes.length) return null;
  const bones = sk.bones, names = bones.map((b) => b.name), at = (n) => names.indexOf(n);
  const ix = { l: [at('calf_l'), at('foot_l')], r: [at('calf_r'), at('foot_r')] };
  if (Object.values(ix).flat().some((i) => i < 0)) return null;
  const keep = bones.map((b) => [b.position.clone(), b.quaternion.clone(), b.scale.clone()]);
  const restore = () => { bones.forEach((b, i) => { b.position.copy(keep[i][0]); b.quaternion.copy(keep[i][1]); b.scale.copy(keep[i][2]); }); root.updateMatrixWorld(true); };
  const byName = new Map(bones.map((b) => [b.name, b])), poses = [];
  const joint = (i) => new THREE.Vector3().setFromMatrixPosition(bones[i].matrixWorld);
  const snap = (side = null) => poses.push({ side, mats: bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, sk.boneInverses[i]).elements.slice()),
    axis: { l: ix.l.map(joint), r: ix.r.map(joint) } });
  for (const clip of clips) {
    const walk = /(^|_)walk/i.test(clip.name); if (!walk && !/(^|_)idle/i.test(clip.name)) continue;
    const tracks = clip.tracks.map((t) => { const dot = t.name.lastIndexOf('.'), bone = byName.get(t.name.slice(0, dot)), prop = t.name.slice(dot + 1); return bone && /^(position|quaternion|scale)$/.test(prop) ? { bone, prop, it: t.createInterpolant() } : null; }).filter(Boolean);
    if (!tracks.length) continue;
    const n = walk ? HEEL.phases : 1;
    for (let k = 0; k < n; k++) {
      restore();
      for (const { bone, prop, it } of tracks) bone[prop].fromArray(it.evaluate(k / n * clip.duration));
      root.updateMatrixWorld(true);
      snap();
    }
  }
  if (!poses.length) return null;
  // And the ankle turned through HEEL.ankle on each side, about the rest pose (the gait's own range, which
  // the baked clip's flat-foot shuffle never reaches): the foot about its own joint, in the world's frame.
  restore();
  const across = joint(ix.l[1]).sub(joint(ix.r[1])).normalize(), DEG = Math.PI / 180;
  for (const side of ['l', 'r']) {
    const foot = bones[ix[side][1]], down = joint(ix[side][1]).sub(joint(ix[side][0])).normalize();
    const fwd = new THREE.Vector3().crossVectors(across, down).normalize(), qa = new THREE.Quaternion(), qp = new THREE.Quaternion();
    for (const [pitch, turn, roll] of HEEL.ankle) {
      restore();
      const qw = new THREE.Quaternion().setFromAxisAngle(across, pitch * DEG).multiply(qa.setFromAxisAngle(down, turn * DEG)).multiply(new THREE.Quaternion().setFromAxisAngle(fwd, roll * DEG));
      foot.parent.getWorldQuaternion(qp);
      foot.quaternion.premultiply(qp.clone().invert().multiply(qw).multiply(qp));
      root.updateMatrixWorld(true);
      snap(side);
    }
  }
  restore();
  const bindJoint = (i) => new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[i].clone().invert());
  const bindAxis = { l: ix.l.map(bindJoint), r: ix.r.map(bindJoint) };
  const L = kit.weldMeshes(legs), S = kit.weldMeshes(shoes);
  // Each welded point's bones (its first member's), and its side (the leg bone it is weighted to most).
  const skin = (W) => Array.from({ length: W.G }, (_, g) => {
    const [part, i] = W.members[g][0], si = part.mesh.geometry.attributes.skinIndex, sw = part.mesh.geometry.attributes.skinWeight, b = [], w = [];
    let foot = 0, lw = 0, rw = 0;
    for (let q = 0; q < 4; q++) { const x = sw.getComponent(i, q); if (!(x > 0)) continue; const j = si.getComponent(i, q), m = SHANK.exec(names[j]); b.push(j); w.push(x); if (FOOT.test(names[j])) foot += x; if (m) { if (m[2] === 'l') lw += x; else rw += x; } }
    return { b, w, foot, side: lw > rw && lw > 0.3 ? 'l' : rw > lw && rw > 0.3 ? 'r' : null };
  });
  const LS = skin(L), SS = skin(S);
  // The leg's cloth that does not ride the foot (the hem at the instep and the straps do).
  const tris = []; for (let t = 0; t < L.tris.length; t += 3) if (![0, 1, 2].every((k) => LS[L.tris[t + k]].foot > 0.95)) tris.push(L.tris[t], L.tris[t + 1], L.tris[t + 2]);
  const T = Int32Array.from(tris); if (!T.length) return null;
  // (a pose that turns one ankle is cast against that leg alone: the other's points are not posed in it)
  const TS = Object.fromEntries(['l', 'r'].map((sd) => { const o = []; for (let t = 0; t < T.length; t += 3) if ([0, 1, 2].every((k) => (LS[T[t + k]].side ?? sd) === sd)) o.push(T[t], T[t + 1], T[t + 2]); return [sd, Int32Array.from(o)]; }));
  const blend = (sk1, M) => { M.fill(0); for (let q = 0; q < sk1.b.length; q++) { const e = sk1.mats[sk1.b[q]], f = sk1.w[q]; for (let k = 0; k < 16; k++) M[k] += f * e[k]; } return M; };
  const apply = (M, x, y, z, o) => { o[0] = M[0] * x + M[4] * y + M[8] * z + M[12]; o[1] = M[1] * x + M[5] * y + M[9] * z + M[13]; o[2] = M[2] * x + M[6] * y + M[10] * z + M[14]; return o; };
  // Where on its leg's axis a point lies, and the level way out from there through it.
  const radial = (A, p) => {
    const ax = A[1].clone().sub(A[0]), len = ax.length(); ax.divideScalar(len);
    const t = Math.min(1.3 * len, Math.max(0, p.clone().sub(A[0]).dot(ax))), c = A[0].clone().addScaledVector(ax, t), r = p.clone().sub(c);
    return { c, r, d: r.length() };
  };
  const bindCast = kit.triangleGrid(L.P, T, 0.03), p = new THREE.Vector3();
  const hidden = [];
  for (let g = 0; g < S.G; g++) {
    const side = SS[g].side; if (!side) continue;
    p.fromArray(S.P, g * 3); const q = radial(bindAxis[side], p); if (!(q.d > 1e-4)) continue;
    const u = q.r.clone().divideScalar(q.d);
    if (Number.isFinite(bindCast(p.x, p.y, p.z, u.x, u.y, u.z, HEEL.hidden))) hidden.push(g);
  }
  if (!hidden.length) return null;
  const M = new Float64Array(16), o = [0, 0, 0], m4 = new THREE.Matrix4(), m3 = new THREE.Matrix3(), moved = new Map();
  const PL = new Float64Array(L.P.length);
  for (let round = 0; round < HEEL.rounds; round++) {
    const want = new Map();
    for (const pose of poses) {
      for (let g = 0; g < L.G; g++) { if (pose.side && LS[g].side && LS[g].side !== pose.side) continue; blend({ ...LS[g], mats: pose.mats }, M); apply(M, L.P[g * 3], L.P[g * 3 + 1], L.P[g * 3 + 2], o); PL[g * 3] = o[0]; PL[g * 3 + 1] = o[1]; PL[g * 3 + 2] = o[2]; }
      const cast = kit.triangleGrid(PL, pose.side ? TS[pose.side] : T, 0.03);
      for (const g of hidden) {
        const sg = SS[g]; if (pose.side && sg.side !== pose.side) continue; blend({ ...sg, mats: pose.mats }, M);
        apply(M, S.P[g * 3], S.P[g * 3 + 1], S.P[g * 3 + 2], o); p.set(o[0], o[1], o[2]);
        const q = radial(pose.axis[sg.side], p); if (!(q.d > 1e-4)) continue;
        const u = q.r.clone().divideScalar(q.d), dt = cast(q.c.x, q.c.y, q.c.z, u.x, u.y, u.z, q.d + 0.1);
        if (!Number.isFinite(dt)) continue;
        const excess = q.d - (dt - HEEL.margin); if (!(excess > 0)) continue;
        // Carried back to bind through the point's own blend of bones.
        m4.fromArray(M); m4.elements[3] = m4.elements[7] = m4.elements[11] = 0; m4.elements[15] = 1;
        m3.setFromMatrix4(m4).invert();
        const back = u.multiplyScalar(-Math.min(excess, 0.6 * q.d)).applyMatrix3(m3);
        if (!(back.length() <= (want.get(g)?.length() ?? 0))) want.set(g, back);
      }
    }
    if (!want.size) break;
    for (const [g, v] of want) {
      const total = (moved.get(g) ?? new THREE.Vector3()).clone().add(v);
      if (total.length() > HEEL.most) total.setLength(HEEL.most);
      const before = moved.get(g) ?? new THREE.Vector3();
      S.P[g * 3] += total.x - before.x; S.P[g * 3 + 1] += total.y - before.y; S.P[g * 3 + 2] += total.z - before.z;
      moved.set(g, total);
    }
  }
  if (!moved.size) return null;
  // Write back, with normals from the shoe round them.
  const N = kit.graphNormals(S.P, S.tris, S.G), out = [];
  const v = new THREE.Vector3();
  for (const mesh of shoes) {
    const pos = mesh.geometry.attributes.position, nrm = mesh.geometry.attributes.normal;
    const Binv = mesh.bindMatrix.clone().invert(), nBack = new THREE.Matrix3().getNormalMatrix(Binv);
    const clampN = pos.normalized ? (x) => Math.max(-1, Math.min(1, x)) : (x) => x;
    let n = 0, max = 0;
    for (const [g, d] of moved) for (const [part, i] of S.members[g]) {
      if (part.mesh !== mesh) continue;
      v.set(S.P[g * 3], S.P[g * 3 + 1], S.P[g * 3 + 2]).applyMatrix4(Binv); pos.setXYZ(i, clampN(v.x), clampN(v.y), clampN(v.z));
      if (nrm) { v.set(N[g * 3], N[g * 3 + 1], N[g * 3 + 2]).applyMatrix3(nBack).normalize(); nrm.setXYZ(i, v.x, v.y, v.z); }
      n++; max = Math.max(max, d.length());
    }
    if (!n) continue;
    pos.needsUpdate = true; if (nrm) nrm.needsUpdate = true;
    mesh.geometry.computeBoundingSphere(); mesh.geometry.computeBoundingBox();
    out.push({ mesh: mesh.name, points: n, max: +max.toFixed(4) });
  }
  return out.length ? out : null;
}

/** Bone matrices (bone world × bone inverse) in each sampled pose, and each bone's mean place. */
function posesOf(root, skeleton, clips, THREE) {
  const mats = [], joints = new Map(), v = new THREE.Vector3();
  const bones = skeleton.bones, keep = bones.map((b) => [b.position.clone(), b.quaternion.clone(), b.scale.clone()]);
  const restore = () => { bones.forEach((b, i) => { b.position.copy(keep[i][0]); b.quaternion.copy(keep[i][1]); b.scale.copy(keep[i][2]); }); root.updateMatrixWorld(true); };
  const byName = new Map(bones.map((b) => [b.name, b]));
  for (const clip of clips) {
    if (!/(^|_)(idle|walk)/i.test(clip.name)) continue;
    const tracks = clip.tracks.map((t) => {
      const dot = t.name.lastIndexOf('.'), bone = byName.get(t.name.slice(0, dot)), prop = t.name.slice(dot + 1);
      return bone && /^(position|quaternion|scale)$/.test(prop) ? { bone, prop, it: t.createInterpolant() } : null;
    }).filter(Boolean);
    if (!tracks.length) continue;
    for (let k = 0; k < POSES; k++) {
      restore();
      for (const { bone, prop, it } of tracks) bone[prop].fromArray(it.evaluate((k + 0.5) / POSES * clip.duration));
      root.updateMatrixWorld(true);
      mats.push(bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, skeleton.boneInverses[i]).elements.slice()));
      for (const b of bones) (joints.get(b.name) ?? joints.set(b.name, new THREE.Vector3()).get(b.name)).add(v.setFromMatrixPosition(b.matrixWorld));
    }
  }
  restore();
  for (const j of joints.values()) j.divideScalar(Math.max(1, mats.length));
  return { mats, joints };
}

/** People H22 round 13 (T-4308): a lapel's silk facing shaded as the figure wears it. Drawn in Node
 * with the stage's sun and sky, the top of John Glessner's facing showed the pale wedge the round 12
 * review saw (collars/john-turn-f03, f05) with no shadow and no cloth texture. At bind (the T pose)
 * its shading normals lie within 7 degrees of its own surface (p50, top third); in every pose, even
 * standing, 21 (p95 27 to 31): toward the gorge the facing carries the coat's weights under it, its
 * outer edge a third the upper arm's and a fifth the neck's, so with the arms down the strip turns
 * across while each point's normal turns with its own blend of bones only. Evening the weights
 * across instead took the coat out through the facing (up to 10 mm). So the points and weights stay,
 * and each point's normal is set, in each sampled pose (posesOf), to its bind normal carried by the
 * turn of the facing's own surface there, then carried back to bind through that point's own blend of
 * bones, averaged over the poses: the normal the page skins is then the bind one, turned as the
 * cloth under it turned. (geometry.userData.chicagoFacing, human-trim.js cutLapels.) */
function poseFacings(root, poses, THREE) {
  const out = [];
  root.traverse((o) => {
    const f = o.isSkinnedMesh ? o.geometry?.userData?.chicagoFacing : null;
    const g = o.geometry, nrm = g?.attributes.normal, idx = g?.index?.array;
    if (!f || !nrm || !idx || !poses.length) return;
    const { first, count } = f, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
    if (!(count > 0) || first + count > pos.count) return;
    const B = o.bindMatrix, nB = new THREE.Matrix3().getNormalMatrix(B), nBack = new THREE.Matrix3().getNormalMatrix(B.clone().invert()), v = new THREE.Vector3();
    const P = new Float64Array(count * 3), N = new Float64Array(count * 3);
    for (let i = 0; i < count; i++) {
      v.fromBufferAttribute(pos, first + i).applyMatrix4(B); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z;
      v.fromBufferAttribute(nrm, first + i).applyMatrix3(nB).normalize(); N[i * 3] = v.x; N[i * 3 + 1] = v.y; N[i * 3 + 2] = v.z;
    }
    const tris = [];
    for (let t = 0; t + 2 < idx.length; t += 3) {
      const a = idx[t] - first, b = idx[t + 1] - first, c = idx[t + 2] - first;
      if (a >= 0 && b >= 0 && c >= 0 && a < count && b < count && c < count) tris.push(a, b, c);
    }
    const normals = (Q) => {
      const G = new Float64Array(count * 3);
      for (let t = 0; t < tris.length; t += 3) {
        const a = tris[t] * 3, b = tris[t + 1] * 3, c = tris[t + 2] * 3;
        const ux = Q[b] - Q[a], uy = Q[b + 1] - Q[a + 1], uz = Q[b + 2] - Q[a + 2], wx = Q[c] - Q[a], wy = Q[c + 1] - Q[a + 1], wz = Q[c + 2] - Q[a + 2];
        const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
        for (const k of [a, b, c]) { G[k] += nx; G[k + 1] += ny; G[k + 2] += nz; }
      }
      for (let i = 0; i < count; i++) { const l = Math.hypot(G[i * 3], G[i * 3 + 1], G[i * 3 + 2]) || 1; G[i * 3] /= l; G[i * 3 + 1] /= l; G[i * 3 + 2] /= l; }
      return G;
    };
    const Gb = normals(P), acc = new Float64Array(count * 3), M = new Float64Array(12 * count), Q = new Float64Array(count * 3);
    const m3 = new THREE.Matrix3(), q = new THREE.Quaternion(), a = new THREE.Vector3(), b = new THREE.Vector3();
    for (const Bm of poses) {
      M.fill(0);
      for (let i = 0; i < count; i++) {
        for (let k = 0; k < 4; k++) {
          const w = sw.getComponent(first + i, k); if (!(w > 0)) continue;
          const e = Bm[si.getComponent(first + i, k)];
          for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) M[i * 12 + c * 3 + r] += w * e[c * 4 + r];
        }
        const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], o12 = i * 12;
        for (let r = 0; r < 3; r++) Q[i * 3 + r] = M[o12 + r] * x + M[o12 + 3 + r] * y + M[o12 + 6 + r] * z + M[o12 + 9 + r];
      }
      const Gp = normals(Q);
      for (let i = 0; i < count; i++) {
        q.setFromUnitVectors(a.set(Gb[i * 3], Gb[i * 3 + 1], Gb[i * 3 + 2]), b.set(Gp[i * 3], Gp[i * 3 + 1], Gp[i * 3 + 2]));
        v.set(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]).applyQuaternion(q);
        const o12 = i * 12;
        m3.set(M[o12], M[o12 + 3], M[o12 + 6], M[o12 + 1], M[o12 + 4], M[o12 + 7], M[o12 + 2], M[o12 + 5], M[o12 + 8]);
        if (Math.abs(m3.determinant()) < 1e-9) { acc[i * 3] += N[i * 3]; acc[i * 3 + 1] += N[i * 3 + 1]; acc[i * 3 + 2] += N[i * 3 + 2]; continue; }
        v.applyMatrix3(m3.invert()).normalize();
        acc[i * 3] += v.x; acc[i * 3 + 1] += v.y; acc[i * 3 + 2] += v.z;
      }
    }
    // The turn evened over the facing as its shading was (`passes`, human-trim.js evenFacing): each
    // point's own surface normal, posed and at bind, carries the grid's small steps, and unevened they
    // kinked the shading row to row.
    const D = new Float64Array(count * 3), nb = Array.from({ length: count }, () => new Set());
    for (let t = 0; t < tris.length; t += 3) for (let k = 0; k < 3; k++) { nb[tris[t + k]].add(tris[t + (k + 1) % 3]); nb[tris[t + (k + 1) % 3]].add(tris[t + k]); }
    for (let i = 0; i < count; i++) { v.set(acc[i * 3], acc[i * 3 + 1], acc[i * 3 + 2]).normalize(); D[i * 3] = v.x - N[i * 3]; D[i * 3 + 1] = v.y - N[i * 3 + 1]; D[i * 3 + 2] = v.z - N[i * 3 + 2]; }
    for (let it = 0; it < (f.passes ?? 0); it++) {
      const E = Float64Array.from(D);
      for (let i = 0; i < count; i++) {
        if (!nb[i].size) continue;
        let x = 0, y = 0, z = 0; for (const j of nb[i]) { x += E[j * 3]; y += E[j * 3 + 1]; z += E[j * 3 + 2]; }
        const k = nb[i].size; D[i * 3] = 0.5 * E[i * 3] + 0.5 * x / k; D[i * 3 + 1] = 0.5 * E[i * 3 + 1] + 0.5 * y / k; D[i * 3 + 2] = 0.5 * E[i * 3 + 2] + 0.5 * z / k;
      }
    }
    let turned = 0;
    for (let i = 0; i < count; i++) {
      v.set(N[i * 3] + D[i * 3], N[i * 3 + 1] + D[i * 3 + 1], N[i * 3 + 2] + D[i * 3 + 2]).normalize();
      turned = Math.max(turned, Math.acos(Math.max(-1, Math.min(1, v.x * N[i * 3] + v.y * N[i * 3 + 1] + v.z * N[i * 3 + 2]))) * 180 / Math.PI);
      v.applyMatrix3(nBack).normalize(); nrm.setXYZ(first + i, v.x, v.y, v.z);
    }
    nrm.needsUpdate = true;
    out.push({ mesh: o.name, points: count, turned: +turned.toFixed(1) });
  });
  return out;
}

/** People H25 (T-4310): the skin over the shoulder sinks in under a sleeved coat. With the arms
 * raised out to the side the shoulder's linear blend draws the coat's shoulder in faster than the
 * top of the upper arm, and the body's skin, 4 to 5 cm under the coat at bind with nearly the
 * coat's own weights, came out through it behind the arm (tools/qa_human_underarm_raise.mjs: up to
 * 236 mm2 on the 1904 coachman at 45 degrees with the elbow bent, 108 mm2 at LOD1). What a skinned
 * asset would carry as a corrective shape is worked out here once per parse: every point of skin
 * within `reach` of a shoulder joint (scaled by the shoulders' width) that has some of its weight on
 * the arm (`arm`) and whose normal meets the coat within `cover` is to move in along its normal by
 * `sink`, fully to `reach` and fading to nothing by `reach` + `fade`, and never past `axis` of its
 * distance to the upper arm's bone (so the arm under the sleeve never turns inside out). Only skin
 * the coat covers at bind moves, so nothing a visitor sees at rest changes: the neck, the hands and
 * the cuffs keep their places.
 *
 * The parse's own positions are NOT moved: each person's build is fitted from the body as drawn
 * (human-variation.js maps the body onto its kit, and carries every garment by the skin under it,
 * by position), and skin moved before that fit dented the coat's shoulder over it. So the offsets
 * are kept on the skin's geometry (userData.chicagoShoulderSink: vertex indices and local offsets,
 * plain numbers so the cloth worker's delta carries them), and sinkShoulders() lays them onto a
 * person's own varied body once its fit is made (humans.js, after vary). A body no build varies
 * keeps its skin as drawn. */
export const CAP = Object.freeze({ reach: 0.12, fade: 0.04, arm: 0.02, cover: 0.12, sink: 0.04, axis: 0.6 });
/** The coats it is made for: the coachman's livery coat and the 1812 regulars' coats, cut close
 * over a padded shoulder. A frock coat or a tailcoat (Glessner, Peck, the 1812 trader) is cut
 * with its sleeve set lower, and sinking the skin under it let more of what is under the coat show
 * where its sleeve parts from the body on a forward reach (the same tool, 328 to 460 mm2 on the
 * trader at LOD1), so they keep their skin as drawn. */
export const CAP_COATS = /_(livery_)?coat_body_lod\d+$/;
const NOT_CAP = /frock_coat/;
/** The near levels only, where the pit is seen at all: at LOD2 the private's coarser coat came
 * through his collar on a reach once the skin under it lay deeper (tools/test_human_neckwear_motion.mjs). */
export const CAP_LODS = 1;

function sinkShoulderSkin(body, coats, armOf, THREE, through = 0) {   // `through`: skin standing out of the cloth by this much sinks too
  const sk = body.skeleton, at = (n) => { const k = sk.bones.findIndex((b) => b.name === n); return k < 0 ? null : new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[k].clone().invert()); };
  const S = { l: [at('upperarm_l'), at('lowerarm_l')], r: [at('upperarm_r'), at('lowerarm_r')] };
  if (!S.l[0] || !S.l[1] || !S.r[0] || !S.r[1]) return { points: 0, max: 0 };
  const scale = S.l[0].distanceTo(S.r[0]) / ADULT_SHOULDERS_M, reach = CAP.reach * scale, fade = CAP.fade * scale;
  const casts = coats.map((c) => kit.triangleGrid(kit.bindPositions(c), Int32Array.from(c.geometry.index.array), 0.03));
  const W = kit.weldMeshes([body]), N = kit.graphNormals(W.P, W.tris, W.G), P0 = W.P.slice();
  const si = body.geometry.attributes.skinIndex, sw = body.geometry.attributes.skinWeight;
  const p = new THREE.Vector3(), q = new THREE.Vector3(), line = new THREE.Line3();
  let points = 0, max = 0;
  const moved = [];
  for (let g = 0; g < W.G; g++) {
    p.fromArray(W.P, g * 3);
    const side = p.distanceToSquared(S.l[0]) < p.distanceToSquared(S.r[0]) ? 'l' : 'r', far = p.distanceTo(S[side][0]);
    if (far >= reach + fade) continue;
    const i = W.members[g][0][1];
    let arm = 0; for (let k = 0; k < 4; k++) if (armOf[si.getComponent(i, k)]) arm += sw.getComponent(i, k);
    if (!(arm > CAP.arm) && !through) continue;
    const nx = N[g * 3], ny = N[g * 3 + 1], nz = N[g * 3 + 2];
    const from = through ? -through : 6e-4; if (!casts.some((cast) => Number.isFinite(cast(p.x + nx * from, p.y + ny * from, p.z + nz * from, nx, ny, nz, CAP.cover)))) continue;
    line.set(S[side][0], S[side][1]).closestPointToPoint(p, true, q);
    const d = Math.min(CAP.sink * scale * (1 - smooth((far - reach) / fade)), CAP.axis * p.distanceTo(q));
    if (!(d > 1e-4)) continue;
    W.P[g * 3] -= nx * d; W.P[g * 3 + 1] -= ny * d; W.P[g * 3 + 2] -= nz * d;
    moved.push(g); points++; max = Math.max(max, d);
  }
  if (!points) return { points, max };
  // Each moved point's offset in the geometry's own units (the bind matrix's inverse, as a direction).
  const Binv = new THREE.Matrix3().setFromMatrix4(body.bindMatrix.clone().invert()), index = [], offset = [];
  for (const g of moved) {
    q.set(W.P[g * 3] - P0[g * 3], W.P[g * 3 + 1] - P0[g * 3 + 1], W.P[g * 3 + 2] - P0[g * 3 + 2]).applyMatrix3(Binv);
    for (const [, i] of W.members[g]) { index.push(i); offset.push(+q.x.toPrecision(5), +q.y.toPrecision(5), +q.z.toPrecision(5)); }
  }
  body.geometry.userData.chicagoShoulderSink = { index, offset };
  return { points, max: +max.toFixed(4) };
}

const sunkAttributes = new WeakSet();
/** Lay the shoulder corrective (sinkShoulderSkin) onto a person's own body: each skin mesh of
 * `scene` whose geometry is not `sources.get(mesh)` (the parse's, before the person's build) but
 * a varied copy of it takes the source's offsets, once per copy (copies are shared by everyone of
 * the same person). Returns the count of meshes changed. */
export function sinkShoulders(scene, sources) {
  let n = 0;
  scene.traverse((m) => {
    if (!m.isSkinnedMesh || m.material?.name !== 'skin') return;
    const src = sources.get(m), sink = src?.userData?.chicagoShoulderSink, pos = m.geometry?.attributes?.position;
    if (!sink || !pos || m.geometry === src || pos === src.attributes.position || sunkAttributes.has(pos) || pos.count !== src.attributes.position.count) return;
    for (let k = 0; k < sink.index.length; k++) {
      const i = sink.index[k];
      pos.setXYZ(i, pos.getX(i) + sink.offset[k * 3], pos.getY(i) + sink.offset[k * 3 + 1], pos.getZ(i) + sink.offset[k * 3 + 2]);
    }
    pos.needsUpdate = true; sunkAttributes.add(pos); n++;
  });
  return n;
}

export function* tuckPitsSteps(root, clips = [], THREE = null) {
  clips ??= [];
  const report = { tucked: [] };
  if (!root || !THREE || !clips.length) return report;
  const meshes = [];
  root.traverse((o) => {
    if (!o.isSkinnedMesh || shapedAsWorn(o) || !o.geometry?.index || !o.geometry.attributes.skinWeight) return;
    if (o.material?.name === 'skin' || (LOOK.test(o.material?.name ?? '') && layerRank(o) >= 1)) meshes.push(o);
  });
  if (!meshes.length) return report;
  const sk = meshes[0].skeleton;
  const { mats: poses, joints } = posesOf(root, sk, clips, THREE);
  const J = (n) => joints.get(n);
  const spine = J('spine_03'), neck = J('neck_01'), pelvis = J('pelvis'), shoulders = { l: J('upperarm_l'), r: J('upperarm_r') };
  const faced = poseFacings(root, poses, THREE); if (faced.length) report.faced = faced;
  if (!poses.length || !spine || !neck || !pelvis || !shoulders.l || !shoulders.r) return report;
  const up = neck.clone().sub(pelvis).normalize(), scale = shoulders.l.distanceTo(shoulders.r) / ADULT_SHOULDERS_M;
  // level, from each shoulder joint in towards the spine
  const level = (x, y, z) => { const h = x * up.x + y * up.y + z * up.z; return [x - h * up.x, y - h * up.y, z - h * up.z]; };
  const inward = {};
  for (const s of ['l', 'r']) { const d = level(spine.x - shoulders[s].x, spine.y - shoulders[s].y, spine.z - shoulders[s].z), L = Math.hypot(...d) || 1; inward[s] = d.map((x) => x / L); }
  const armOf = sk.bones.map((b) => ARM.exec(b.name)?.[2] ?? null), torso = sk.bones.map((b) => TORSO.test(b.name));
  const m3 = new THREE.Matrix3(), v = new THREE.Vector3();
  // A piece with sleeves (some point all on the arm) is tucked; a piece without (a waistcoat) only
  // when a sleeved piece is worn over it, which takes it in with it; the skin always.
  const sleeved = (m) => {
    const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight;
    for (let i = 0; i < sw.count; i++) { let a = 0; for (let q = 0; q < 4; q++) if (armOf[si.getComponent(i, q)]) a += sw.getComponent(i, q); if (a > 0.97) return true; }
    return false;
  };
  const sleeves = new Map(meshes.map((m) => [m, m.material?.name !== 'skin' && sleeved(m)]));
  const vests = meshes.filter((m) => m.geometry.userData.vestCut);
  const outerSleeve = Math.max(-1, ...meshes.filter((m) => sleeves.get(m)).map((m) => layerRank(m)));
  yield;
  for (const mesh of meshes) {
    if (mesh.skeleton.bones.some((b, i) => sk.bones[i] !== b)) continue;
    if (mesh.material?.name !== 'skin' && !sleeves.get(mesh) && !(layerRank(mesh) < outerSleeve)) continue;
    const si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight;
    // T-4545. A full sleeve set into a fitted bodice already rolls in
    // at its seam. A coat-depth tuck pinches it through the chest.
    // T-3553 round 9: and a piece worn over such a bodice (the Potawatomi woman's trade blanket over
    // her calico shirt) is tucked no deeper than the bodice under it, or the full tuck took the
    // blanket in through the shirt in front of the arm (tools/test_human_fit_layers.mjs).
    const overFitted = meshes.some((m) => m !== mesh && m.geometry.userData.bodiceFit && layerRank(m) < layerRank(mesh));
    const tuck = PIT.tuck * (mesh.geometry.userData.bodiceFit || overFitted ? .26 : 1);
    const W = kit.weldMeshes([mesh]), G = W.G; let moved = [], max = 0, turned = null;
    const lod = +((/_lod(\d+)$/.exec(mesh.name) ?? [0, 0])[1]), vest = sleeves.get(mesh) ? vests.find((m) => layerRank(mesh) < layerRank(m)) : null;
    yield;
    if (vest) { ({ moved, max, normals: turned } = easeArmholes(W, mesh, vest, poses, lod, scale, THREE)); yield; }
    else for (let g = 0; g < G; g++) {
      if ((g & 2047) === 2047) yield;
      const i = W.members[g][0][1];
      let arm = 0, tot = 0, side = null;
      for (let q = 0; q < 4; q++) {
        const w = sw.getComponent(i, q), b = si.getComponent(i, q);
        if (!(w > 0)) continue;
        if (armOf[b]) { arm += w; tot += w; side = armOf[b]; } else if (torso[b]) tot += w;
      }
      if (!side) continue;
      const share = arm / tot; if (!(share > 0.05 && share < 0.95)) continue;
      // where the figure holds the point: its own blend of bones, averaged over the poses
      const M = new Float64Array(12);
      for (const B of poses) for (let q = 0; q < 4; q++) {
        const w = sw.getComponent(i, q); if (!(w > 0)) continue;
        const e = B[si.getComponent(i, q)], f = w / poses.length;
        for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) M[c * 3 + r] += f * e[c * 4 + r];
      }
      const x = W.P[g * 3], y = W.P[g * 3 + 1], z = W.P[g * 3 + 2];
      const qx = M[0] * x + M[3] * y + M[6] * z + M[9], qy = M[1] * x + M[4] * y + M[7] * z + M[10], qz = M[2] * x + M[5] * y + M[8] * z + M[11];
      const jt = shoulders[side], dx = qx - jt.x, dy = qy - jt.y, dz = qz - jt.z, n = inward[side];
      const below = -(dx * up.x + dy * up.y + dz * up.z), far = Math.hypot(dx, dy, dz), inn = dx * n[0] + dy * n[1] + dz * n[2];
      const k = 4 * share * (1 - share)
        * smooth((below - PIT.from * scale) / ((PIT.full - PIT.from) * scale))
        * (1 - smooth((far - PIT.reach * scale) / (0.04 * scale)))
        * smooth((inn + PIT.outer * scale) / (PIT.outer * scale));
      if (!(k > 1e-3)) continue;
      const d = tuck * scale * k;
      m3.set(M[0], M[3], M[6], M[1], M[4], M[7], M[2], M[5], M[8]).invert();
      v.set(qx + n[0] * d - M[9], qy + n[1] * d - M[10], qz + n[2] * d - M[11]).applyMatrix3(m3);
      W.P[g * 3] = v.x; W.P[g * 3 + 1] = v.y; W.P[g * 3 + 2] = v.z;
      moved.push(g); max = Math.max(max, d);
    }
    if (!moved.length) continue;
    // A coat's outer sleeve is eased too (T-4727: a sharp step at its armhole folded the pit into a nick), but only its
    // cloth, the largest piece of the mesh: strips laid on it (its seams, human-trim.js) keep their own taper.
    if (mesh.geometry.userData.bodiceFit) easeSleeveSeam(W, moved, poses, si, sw, scale, THREE);
    else if (!vest && sleeves.get(mesh) && layerRank(mesh) === outerSleeve) { const main = largestPiece(W); easeSleeveSeam(W, moved.filter((g) => main[g]), poses, si, sw, scale, THREE); }
    // write the moved points back, with normals from the cloth round them
    const pos = mesh.geometry.attributes.position, nrm = mesh.geometry.attributes.normal;
    const Binv = mesh.bindMatrix.clone().invert(), nBack = new THREE.Matrix3().getNormalMatrix(Binv); const nFwd = new THREE.Matrix3().getNormalMatrix(mesh.bindMatrix);
    const clampN = pos.normalized ? (x) => Math.max(-1, Math.min(1, x)) : (x) => x;
    const N = kit.graphNormals(W.P, W.tris, G);
    if (turned) for (const [g, n] of turned) N.set(n, g * 3);
    // At the near levels the tuck can be let go again (a morph target that carries each point
    // back where it was drawn, PIT_OPEN): human-actions.js lets it go while the hands are held
    // behind the back, where the arm goes back and the tucked cloth caved in in front of it.
    // (A shirt eased under a working waistcoat has no tuck to let go, and lies well there as it is.)
    const open = lod <= PIT_OPEN.lods && !vest ? new Float32Array(pos.count * 3) : null;
    // easeArmholes already supplied the normals for the shirt under a waistcoat.
    const PN = !vest && PIT.rings > 0 ? (() => { let r = new Set(moved); for (let ring = 0; ring < PIT.rings; ring++) { const r2 = new Set(r); for (const g of r) for (const h of W.nb[g]) r2.add(h); r = r2; } return { region: r, n: softened(W, poseNormals(W, r, poses, si, sw, THREE), PIT.soften, (g) => { if (!nrm) return null; v.fromBufferAttribute(nrm, W.members[g][0][1]).applyMatrix3(nFwd).normalize(); return [v.x, v.y, v.z]; }) }; })() : null;
    if (PN && nrm) for (const [g, n] of PN.n) for (const [, i] of W.members[g]) { v.set(n[0], n[1], n[2]).applyMatrix3(nBack).normalize(); nrm.setXYZ(i, v.x, v.y, v.z); }
    for (const g of moved) for (const [, i] of W.members[g]) {
      if (open) { open[i * 3] = pos.getX(i); open[i * 3 + 1] = pos.getY(i); open[i * 3 + 2] = pos.getZ(i); }
      v.set(W.P[g * 3], W.P[g * 3 + 1], W.P[g * 3 + 2]).applyMatrix4(Binv); pos.setXYZ(i, clampN(v.x), clampN(v.y), clampN(v.z));
      if (open) { open[i * 3] -= pos.getX(i); open[i * 3 + 1] -= pos.getY(i); open[i * 3 + 2] -= pos.getZ(i); }
      if (nrm && !PN) { v.set(N[g * 3], N[g * 3 + 1], N[g * 3 + 2]).applyMatrix3(nBack).normalize(); nrm.setXYZ(i, v.x, v.y, v.z); }
    }
    pos.needsUpdate = true; if (nrm) nrm.needsUpdate = true;
    if (open && !Object.keys(mesh.geometry.morphAttributes ?? {}).length) {
      mesh.geometry.morphAttributes.position = [Object.assign(new THREE.BufferAttribute(open, 3), { name: PIT_OPEN.name })];
      mesh.geometry.morphTargetsRelative = true;
      mesh.morphTargetInfluences = [0]; mesh.morphTargetDictionary = { [PIT_OPEN.name]: 0 };
    }
    mesh.geometry.computeBoundingSphere(); mesh.geometry.computeBoundingBox();
    report.tucked.push({ mesh: mesh.name, points: moved.length, max: +max.toFixed(4) });
    yield;
  }
  const body = meshes.find((m) => m.material?.name === 'skin');
  const coats = meshes.filter((m) => m !== body && sleeves.get(m) && layerRank(m) === 4 && CAP_COATS.test(m.name ?? '') && !NOT_CAP.test(m.name ?? '') && !HIDEABLE.test(m.name ?? '')
    && !m.material?.transparent && !(m.material?.alphaTest > 0) && m.material?.opacity !== 0);
  // T-4542: and under a shirt's sleeve below a working waistcoat, at every level: a corner of the arm's
  // skin came through the sleeve at the armhole's edge.
  const shirts = vests.length ? meshes.filter((m) => m !== body && sleeves.get(m) && layerRank(m) === 1) : [];
  if (body && shirts.length && !body.skeleton.bones.some((b, i) => sk.bones[i] !== b)) {
    yield;
    const sunk = sinkShoulderSkin(body, shirts, armOf, THREE, 0.02);
    if (sunk.points) report.sunk = [{ mesh: body.name, ...sunk }];
  } else if (body && coats.length && +(/_lod(\d+)$/.exec(body.name ?? '')?.[1] ?? 0) <= CAP_LODS && !body.skeleton.bones.some((b, i) => sk.bones[i] !== b)) {
    yield;
    const sunk = sinkShoulderSkin(body, coats, armOf, THREE);
    if (sunk.points) report.sunk = [{ mesh: body.name, ...sunk }];
  }
  yield;
  const heels = tuckHeels(root, sk, clips, THREE);
  if (heels) report.heels = heels;
  root.userData.chicagoPits = report;
  return report;
}

export const tuckPits = (root, clips, THREE) => { const s = tuckPitsSteps(root, clips, THREE); for (;;) { const n = s.next(); if (n.done) return n.value; } };
