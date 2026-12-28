// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * human-hem.js — skirts taken up to the year's hem, a cloth pass (the owner, 2026-12-18:
 * "the people walking around in 1933 are not in 1933 period clothing").
 *
 * The visitors of A Century of Progress walk on the portable bodies of 1904, whose skirts
 * sweep the ground. A woman's day dress of 1933 stopped at mid-calf, a girl's frock at the
 * knee (docs/RESEARCH/worlds-fairs/1933/VISITORS.md, "What people wore"). In a scene of HEM.from or later, each long skirt
 * (and the apron over it) is cut level at that height, in the body's own frame at bind: the
 * knee and ankle joints of its skeleton, so a short woman's hem is as high on her leg as a
 * tall one's. The cloth below is cut away (human-cut.js, shared edges, no crack); the leg
 * under it is the body's own and is drawn, because this pass runs before cullHiddenSteps
 * removes the skin that cloth covers. Earlier scenes are untouched.
 *
 * The men's frock coat goes the same way: from HEM.from every man wears the sack coat
 * (human-menswear.js), so the frock coat's skirts are cut here, in place, to the sack coat's
 * length (SACK.length of their drop, as cutSackSkirts cuts its copy). The crowd's middle bodies
 * draw a piece by its material, which the skirts share with the coat, so only a cut made in
 * the cloth itself shows the short coat at every distance.
 *
 * And a 1904 lady's plumes are put away: a woman of the year wears a small hat of her own
 * (human-wear-1933.js), and the crowd's middle bodies, which cannot change a hat's shape, draw
 * the picture hat's crown and brim in her hat's colour without the ostrich feathers of 1904.
 *
 * Runs in humans.js createHumanAssets dress() and human-cloth-worker.js dress() alike, after
 * the waist and gown passes and before the outer-cloth passes, so the skirt's swing
 * (human-skirt.js) hangs from the new hem. A reconstructed length (liberty L-1933-fair-people-dress).
 */
import * as THREE from 'three';
import { cutGeometry, compactGeometry } from './human-cut.js';
import { frameOf } from './human-frockcoat.js';
import { sceneYear } from './human-regulars.js';
import { SACK } from './human-menswear.js';
import { drapeFolds } from './human-ease.js';
import { fitBodices } from './human-bodice-fit.js';
import { fitTrouserPanels } from './human-trouser-panels.js';
import { bridgeFronts } from './human-seat.js';
import { shape1893, shapePeriod } from './human-shape-1893.js';

export { compactGeometry };

/** From `from`, a skirt's hem `calf` of the way from the knee joint down to the ankle; a girl's
 * frock `kneeUp` above the knee joint; an apron `apronUp` above the skirt it covers (metres per
 * 0.85 m of leg). */
export const HEM = Object.freeze({ from: 1920, calf: 0.42, kneeUp: 0.02, apronUp: 0.05 });
const SKIRTS = /(^|_)(gored_skirt|walking_skirt|maid_skirt|cook_skirt|child_frock_skirt)$/;
const APRONS = /(^|_)(maid_apron_skirt|cook_apron_skirt)$/;
const GIRLS = /(^|_)child_frock_skirt$/;
const PLUMES = /(^|_)lady_hat_plumes$/;
/** Scenes whose women set the plumes aside and keep their skirts' length (T-4415). */
export const PLUMES_ONLY = Object.freeze([1893]);
const ADULT_LEG_M = 0.85;
const pieceOf = (o) => String(o.name ?? '').replace(/_lod\d*$/, '');

/** T-4390: the legs' skin inside a skirt is not drawn from `top` over the hips down to `keep` over the
 * hem (metres per 0.85 m of leg). Nobody sees it, and at the crease of a seated hip, where the cloth
 * shares the pelvis and the thigh, it came out through the skirt (a visitor on Time-Fortune's terrace). */
export const UNDER = Object.freeze({ top: 0.08, keep: 0.16 });
const LEG_BONES = /^(pelvis|thigh|calf)/;
/** T-4718: on the coarse levels (from `from`) a skirt's leg skin is not drawn where a triangle of it reaches
 * higher than `keep` over the hem and lies wholly above `floor` (metres per 0.85 m of leg). */
export const UNDER_SEATED = Object.freeze({ from: 2, keep: 0.1, floor: 0.05 });
/** The same under a man's trousers, seat to over the knee: a waiter bent to a low table showed the skin of his hips through them. */
const TROUSERS = /(^|_)trousers(_\d+)?$/;

/** Leave the leg skin a skirt (or trousers, to the knee) with its hem at `hem` hides out of `mesh`'s triangles (only the index
 * is cut: the leg's girth is still measured from its points, human-skirt.js). Returns the count. */
function dropLegSkin(mesh, hem, coarse = false) {
  const fr = frameOf(mesh.skeleton), g = mesh.geometry;
  if (!fr) return 0;
  const pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, v = new THREE.Vector3();
  const leg = mesh.skeleton.bones.map((b) => LEG_BONES.test(b.name)), under = new Uint8Array(pos.count);
  const Y = coarse ? new Float32Array(pos.count).fill(-Infinity) : null;
  for (let i = 0; i < pos.count; i++) {
    let w = 0, all = 0;
    for (let k = 0; k < 4; k++) { const x = sw.getComponent(i, k); all += x; if (leg[si.getComponent(i, k)]) w += x; }
    if (w < 0.6 * all) continue;   // a hand hanging by the hip is not under the skirt
    const y = v.fromBufferAttribute(pos, i).applyMatrix4(mesh.bindMatrix).sub(fr.O).dot(fr.U);
    under[i] = y < UNDER.top * fr.scale && y > hem + UNDER.keep * fr.scale ? 1 : 0;
    if (Y && y < UNDER.top * fr.scale) Y[i] = (y - hem) / fr.scale;
  }
  // T-4718 (UNDER_SEATED): on a coarse level a skirt's leg triangles are few and long, and one reaching
  // from the shin to over the knee was kept (not all of it over UNDER.keep): seated, it came out through
  // the skirt over the knee. There a leg triangle goes once it reaches over UNDER_SEATED.keep and lies
  // wholly over UNDER_SEATED.floor (the hem's own triangles, near it, are kept).
  const C = UNDER_SEATED;
  const gone3 = (a, b, c) => (under[a] && under[b] && under[c]) || (Y && Math.max(Y[a], Y[b], Y[c]) > C.keep && Math.min(Y[a], Y[b], Y[c]) > C.floor);
  const old = g.index.array, out = [];
  for (let t = 0; t < old.length; t += 3) if (!gone3(old[t], old[t + 1], old[t + 2])) out.push(old[t], old[t + 1], old[t + 2]);
  const gone = (old.length - out.length) / 3;
  if (gone) g.setIndex(new THREE.BufferAttribute(new old.constructor(out), 1));
  return gone;
}

/** The hem's height above the hips (negative: below them), in the body frame, for a piece. */
export function hemHeight(fr, piece) {
  const foot = -ADULT_LEG_M * fr.scale;
  if (GIRLS.test(piece)) return fr.knee + HEM.kneeUp * fr.scale;
  const hem = fr.knee + HEM.calf * (foot - fr.knee);
  return APRONS.test(piece) ? hem + HEM.apronUp * fr.scale : hem;
}

/**
 * Take up every long skirt under `root` to the year of `sceneId`. Returns a report
 * ({ piece: vertices added }) or null where the scene is earlier or nothing was long.
 */
export function hemSkirts(root, { sceneId = null } = {}) {
  const year = sceneYear(sceneId);
  if (root?.traverse && year) {
    drapeFolds(root, year);
    fitBodices(root);
    fitTrouserPanels(root);
    bridgeFronts(root);
    shapePeriod(root, { sceneId });
  }
  // T-4415: at the 1893 fair the 1904 picture hat's ostrich plumes are put away too (a woman of
  // 1893 wears a small hat of her own, human-wear-1893.js); her skirt keeps its length.
  const plumesOnly = PLUMES_ONLY.includes(year);
  if (!(year >= HEM.from || plumesOnly) || !root?.traverse) return null;
  const meshes = [];
  root.traverse((o) => {
    if (!o.isSkinnedMesh || !o.skeleton || !o.geometry?.index || Array.isArray(o.material)) return;
    const piece = pieceOf(o);
    if (SKIRTS.test(piece) || APRONS.test(piece)) meshes.push(o);
  });
  const report = {}, hems = new Map(), skirtHems = new Set();
  const v = new THREE.Vector3();
  root.traverse((o) => {
    if (!o.isMesh || !PLUMES.test(pieceOf(o)) || Array.isArray(o.material) || !o.material || o.material.visible === false) return;
    o.material.visible = false;
    report[pieceOf(o)] = 0;
  });
  // T-4430: and the 1893 fair's sleeves full at the shoulder and the bell skirt (human-shape-1893.js).
  if (plumesOnly) { Object.assign(report, shape1893(root) ?? {}); return Object.keys(report).length ? report : null; }
  root.traverse((o) => {
    if (!o.isSkinnedMesh || !SACK.skirts.test(o.name ?? '') || !o.geometry?.index || Array.isArray(o.material) || o.userData.hem) return;
    const pos = o.geometry.attributes.position;
    let top = -Infinity, bot = Infinity;
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); if (y > top) top = y; if (y < bot) bot = y; }
    if (!(top > bot)) return;
    const hem = top - SACK.length * (top - bot), n = pos.count;
    const cut = cutGeometry(o.geometry, (i) => (i < n ? pos.getY(i) - hem : 1));
    if (!cut) return;
    compactGeometry(o.geometry);
    o.geometry.computeBoundingBox(); o.geometry.computeBoundingSphere();
    o.userData.hem = { year, sack: true };
    report[pieceOf(o)] = cut.added;
  });
  for (const mesh of meshes) {
    const fr = frameOf(mesh.skeleton);
    if (!fr) continue;
    const piece = pieceOf(mesh), hem = hemHeight(fr, piece);
    if (SKIRTS.test(piece)) { hems.set(/_lod(\d+)$/.exec(mesh.name)?.[1] ?? '', hem); skirtHems.add(/_lod(\d+)$/.exec(mesh.name)?.[1] ?? ''); }
    const pos = mesh.geometry.attributes.position, Y = new Float64Array(pos.count);
    let low = Infinity;
    for (let i = 0; i < pos.count; i++) {
      Y[i] = v.fromBufferAttribute(pos, i).applyMatrix4(mesh.bindMatrix).sub(fr.O).dot(fr.U);
      if (Y[i] < low) low = Y[i];
    }
    if (!(low < hem - 0.005 * fr.scale)) continue;
    const cut = cutGeometry(mesh.geometry, (i) => (i < Y.length ? Y[i] - hem : 1));
    if (!cut) continue;
    compactGeometry(mesh.geometry);
    mesh.geometry.computeBoundingBox(); mesh.geometry.computeBoundingSphere();
    mesh.userData.hem = { year, above_hips_m: Math.round(hem * 1000) / 1000 };
    report[piece] = cut.added;
  }
  if (!hems.size) root.traverse((o) => {
    if (!o.isSkinnedMesh || !TROUSERS.test(pieceOf(o))) return;
    const fr = frameOf(o.skeleton);
    if (fr) hems.set(/_lod(\d+)$/.exec(o.name)?.[1] ?? '', fr.knee);
  });
  if (hems.size) root.traverse((o) => {
    if (!o.isSkinnedMesh || !o.skeleton || o.material?.name !== 'skin' || !o.geometry?.index) return;
    const hem = hems.get(/_lod(\d+)$/.exec(o.name)?.[1] ?? '') ?? (hems.size === 1 ? [...hems.values()][0] : null);
    const lod = Number(/_lod(\d+)$/.exec(o.name)?.[1] ?? 0), skirt = skirtHems.has(/_lod(\d+)$/.exec(o.name)?.[1] ?? '');
    if (hem !== null && dropLegSkin(o, hem, skirt && lod >= UNDER_SEATED.from)) o.userData.hem = { year, under: true };
  });
  return Object.keys(report).length ? report : null;
}
