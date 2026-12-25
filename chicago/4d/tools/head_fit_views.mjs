// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * head_fit_views.mjs — each fitted head's eyes, nose, mouth and chin against the views its
 * portrait record documents, in fractions of the head's own width (T-4295, People H09).
 *
 *   node tools/head_fit_views.mjs            write data/humans/studies/head_fit_views_h09.json
 *   node tools/head_fit_views.mjs --check    recompute; fail if the study is stale, if a fit file
 *                                            no longer reproduces from the shipped kit, if a head
 *                                            or view goes unreported, or if a measured feature
 *                                            got worse than the study records (a ratchet)
 *
 * What is measured. tools/fit_portrait_face.py fits the shared MakeHuman delta kit to the
 * marks a reader (or MediaPipe) put on a portrait, and writes the fitted axis values and camera
 * into data/humans/variation/fits/<person>.json. Here, in Node and without the fitter, the
 * fitted head is rebuilt from the shipped kit (assets/humans/web/hm08_variation_kit.*) the way
 * the fitter builds it (its face_base: the body's rest face, the ageing, the face_bias on
 * unfitted axes, the build and held axes, then the fitted values), every documented view is
 * projected with its own weak-perspective camera, and each mark's miss is divided by the head's
 * width (euryon to euryon on the fitted mesh, the ears left out). A view is:
 *   front    the portrait's own marks (every record has one; the camera is re-solved here from
 *            the fit's, which must land within REPRO_PX of the fit's own residual);
 *   left / right profile   a record's trace.profile (its turn says which side shows: a positive
 *            camera yaw shows the person's right). Its camera is the fit's side camera; only the
 *            shift is solved here, from the same eye, lips and silhouette pairs the fitter used,
 *            and the outline's mean miss must reproduce the fit's side_outline_miss_mm.
 * A profile mark from MediaPipe on a profile picture is itself uncertain; the silhouette miss
 * in each feature's height band is reported beside it.
 *
 * Hidden marks. A front mark the portrait record flags `hidden_by` (the mouth line under a moustache,
 * the chin under a full beard) is the reader's estimate of a landmark the picture does not show.
 * Its miss is reported under the feature's `hidden`, never held to the 3 % bar; a feature whose
 * every mark is hidden is not measurable (within_3pct null).
 *
 * Missing views. A front-only record says nothing about depth. For each missing profile the
 * study gives the 1-sigma uncertainty of each feature landmark in that view: the fit's prior on
 * every fitted axis, narrowed by what the front marks constrain (the linearised posterior), pushed
 * through the axes' displacement of the landmark as that profile would see it. A record with one
 * profile is mirrored for the other: the kit's axes are measured here for left-right symmetry
 * (kit_symmetry), and the person's own asymmetry on the undocumented side stays unmeasured.
 *
 * Reconstructed measurement, not a visual review: the drawn runtime face adds seeded draws on
 * unfitted axes and any traced deltas, which this study does not include (see `limits`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { registerHooks } from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VAR = path.join(ROOT, 'data/humans/variation');
const OUT = path.join(ROOT, 'data/humans/studies/head_fit_views_h09.json');
const KIT = path.join(ROOT, 'assets/humans/web/hm08_variation_kit.json');
const PREPARED = 'assets/authored/humans/makehuman_hm08/prepared.json';
export const LIMIT = 0.03;          // the acceptance: within 3 % of head width
export const REPRO_PX = 0.6;        // a fit file must reproduce its front rms within this (rounded record)
const PRIOR_WIDEN = 1 / 0.65;       // tools/fit_portrait_face.py PRIOR_WIDEN
const threeURL = pathToFileURL(path.join(ROOT, 'renderers/web/vendor/three-0.185.1/three.module.js')).href;
registerHooks({ resolve: (s, c, next) => (s === 'three' ? { url: threeURL, shortCircuit: true } : next(s, c)) });
const V = await import(pathToFileURL(path.join(ROOT, 'renderers/web/js/human-variation.js')).href);
const SIDE_EYE = [[33, 159, 145], [263, 386, 374]];

// ---- inputs -------------------------------------------------------------------------------
function readJSON(p) { return JSON.parse(fs.readFileSync(p, 'utf8')); }

/** prepared.json's source vertex of each kit row (the authored folder, or git's copy of it). */
function kitIndex() {
  const file = path.join(ROOT, PREPARED);
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch {
    const top = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: ROOT }).toString().trim();
    const rel = path.relative(top, file).split(path.sep).join('/');
    text = execFileSync('git', ['cat-file', 'blob', `HEAD:${rel}`], { cwd: ROOT, maxBuffer: 64 << 20 }).toString();
  }
  const src = JSON.parse(text).meshes[0].source_vertex_indices;
  const first = new Map();
  src.forEach((v, k) => { if (!first.has(v)) first.set(v, k); });
  return first;
}

export function loadKit() {
  const header = readJSON(KIT);
  const blob = fs.readFileSync(path.join(path.dirname(KIT), header.bin));
  const n = header.vertex_count;
  const i16 = (off, count) => new Int16Array(blob.buffer.slice(blob.byteOffset + off, blob.byteOffset + off + count * 2));
  const u16 = (off, count) => new Uint16Array(blob.buffer.slice(blob.byteOffset + off, blob.byteOffset + off + count * 2));
  const refs = Float64Array.from(i16(header.refs.offset, n * 3), (v) => v * header.ref_unit_m);
  const half = (h) => h ? { idx: u16(h.index, h.count), d: Float64Array.from(i16(h.delta, h.count * 3), (v) => v * header.delta_unit_m) } : null;
  const axes = {};
  for (const a of header.axes) axes[a.id] = { ...a, posD: half(a.pos), negD: half(a.neg), optsD: (a.options ?? []).map(half) };
  return { header, refs, axes, n };
}

/** A body's skin at rest in the kit's vertex order (the unoptimised GLB under assets/humans/). */
export function bodyRest(asset) {
  const blob = fs.readFileSync(path.join(ROOT, 'assets/humans', `${asset}.lod0.glb`));
  const n = blob.readUInt32LE(12), gltf = JSON.parse(blob.subarray(20, 20 + n)), bin = blob.subarray(28 + n);
  const mesh = gltf.meshes.find((m) => m.name.includes('_body_'));
  const acc = gltf.accessors[mesh.primitives[0].attributes.POSITION], view = gltf.bufferViews[acc.bufferView];
  const off = (view.byteOffset ?? 0) + (acc.byteOffset ?? 0);
  return Float64Array.from(new Float32Array(bin.buffer.slice(bin.byteOffset + off, bin.byteOffset + off + acc.count * 12)));
}

/** Add `w` times an axis half to X (all rows). */
function addHalf(X, h, w) {
  if (!h || !w) return;
  for (let j = 0; j < h.idx.length; j++) { const r = 3 * h.idx[j]; X[r] += w * h.d[3 * j]; X[r + 1] += w * h.d[3 * j + 1]; X[r + 2] += w * h.d[3 * j + 2]; }
}
/** The half an axis uses at `value` and its weight (tools/fit_portrait_face.py delta_at). */
function halfAt(a, value, option = 0) {
  if (!value) return [null, 0];
  if (a.kind === 'one_of') return [a.optsD[option], value];
  if (value > 0 || !a.negD) return [a.posD, value];
  return [a.negD, -value];
}
const clip = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/** The face the fitted values move: tools/fit_portrait_face.py face_base, on every row. */
export function faceBase(kit, portrait) {
  const { header, refs, axes } = kit;
  const body = portrait.base_body ? header.assets[portrait.base_body] ?? {} : {};
  const X = portrait.base_body ? bodyRest(portrait.base_body) : Float64Array.from(refs);
  const age = portrait.age_at_picture_years, assetAge = body.base_age_years ?? 35, sex = portrait.sex ?? 'male';
  for (const a of header.axes) {
    if (a.drive !== 'age' || (a.sex ?? 'male') !== sex) continue;
    const v = a.kind === 'age_macro' ? clip((age - assetAge) * header.age.per_year, -0.5, 1)
      : clip(age >= assetAge ? (age - assetAge) / (90 - assetAge) : (age - assetAge) / (assetAge - 25), -0.5, 1);
    addHalf(X, ...halfAt({ ...axes[a.id], kind: 'signed' }, v));
  }
  const fitted = header.axes.filter((a) => !a.drive && portrait.axes.includes(a.id)).map((a) => a.id);
  const eye = portrait.read_by_eye?.values ?? {};
  const prior = { ...(body.face_bias ?? {}), ...eye };
  for (const [k, b] of Object.entries(body.face_bias ?? {})) if (!fitted.includes(k) && axes[k]) addHalf(X, ...halfAt(axes[k], clip(b, -header.limit, header.limit)));
  const build = portrait.likeness?.build ?? {};
  for (const a of header.axes) {
    const k = a.draw_as ?? a.id;
    if (['weight', 'muscle', 'belly', 'neck_width', 'double_chin'].includes(k) && Number.isFinite(build[k]) && (a.sex ?? sex) === sex && !a.drive)
      addHalf(X, ...halfAt(axes[a.id], clip(build[k], -header.limit, header.limit)));
  }
  const held = {};
  for (const k of portrait.read_by_eye?.hold ?? []) { held[k] = clip(eye[k], -1, 1); addHalf(X, ...halfAt(axes[k], held[k])); fitted.splice(fitted.indexOf(k), 1); }
  return { X, fitted, prior, held, body };
}

/** The fitted head: the base plus the fit file's values on its fitted axes. */
export function fittedHead(kit, portrait, fit) {
  const b = faceBase(kit, portrait), X = Float64Array.from(b.X), option = fit.values['head_shape.option'] ?? 0;
  for (const id of b.fitted) addHalf(X, ...halfAt(kit.axes[id], fit.values[id] ?? 0, option));
  return { ...b, X, option };
}

// ---- geometry -----------------------------------------------------------------------------
const rad = (d) => d * Math.PI / 180;
/** Rz @ Rx @ Ry (tools/fit_portrait_face.py rot). */
export function rot(yaw, pitch, roll) {
  const [cy, sy, cp, sp, cr, sr] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)];
  const Ry = [[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]], Rx = [[1, 0, 0], [0, cp, -sp], [0, sp, cp]], Rz = [[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]];
  const mul = (A, B) => A.map((r) => [0, 1, 2].map((j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
  return mul(mul(Rz, Rx), Ry);
}
/** Weak perspective: image x right, y down; cam = [yaw, pitch, roll, scale, tx, ty] about the origin. */
function project(p, cam) {
  const R = rot(cam[0], cam[1], cam[2]);
  return [cam[4] + cam[3] * (R[0][0] * p[0] + R[0][1] * p[1] + R[0][2] * p[2]), cam[5] - cam[3] * (R[1][0] * p[0] + R[1][1] * p[1] + R[1][2] * p[2])];
}
const at = (X, r) => [X[3 * r], X[3 * r + 1], X[3 * r + 2]];
const meanOf = (X, rows) => { const m = [0, 0, 0]; for (const r of rows) for (let d = 0; d < 3; d++) m[d] += X[3 * r + d] / rows.length; return m; };

/** The shift that best places weighted marks (closed form): rows of [px, py, obs x, obs y, wx, wy]. */
function bestShift(rows) {
  let sx = 0, wx = 0, sy = 0, wy = 0;
  for (const [px, py, ox, oy, ax, ay] of rows) { sx += ax * (ox - px); wx += ax; sy += ay * (oy - py); wy += ay; }
  return [sx / wx, sy / wy];
}

/** Small dense linear algebra (Gauss-Jordan; matrices here are at most ~40 x 40). */
function solve(A, b) {
  const n = A.length, M = A.map((r, i) => [...r, ...(Array.isArray(b[0]) ? b[i] : [b[i]])]), m = M[0].length;
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    const d = M[c][c]; if (Math.abs(d) < 1e-300) throw new Error('singular system');
    for (let j = c; j < m; j++) M[c][j] /= d;
    for (let r = 0; r < n; r++) if (r !== c && M[r][c]) { const f = M[r][c]; for (let j = c; j < m; j++) M[r][j] -= f * M[c][j]; }
  }
  return M.map((r) => r.slice(n));
}

/** Re-solve a camera on marks (Levenberg-Marquardt, numeric Jacobian, from the fit's camera). */
function refitCamera(points, obs, sig, cam0) {
  let cam = [...cam0];
  const res = (c) => points.flatMap((p, k) => { const q = project(p, c); return [(q[0] - obs[k][0]) / sig[k], (q[1] - obs[k][1]) / sig[k]]; });
  const cost = (c) => res(c).reduce((s, v) => s + v * v, 0);
  let lambda = 1e-3, f = cost(cam);
  for (let it = 0; it < 200; it++) {
    const r0 = res(cam), steps = [1e-6, 1e-6, 1e-6, cam[3] * 1e-6, 1e-3, 1e-3];
    const J = steps.map((h, j) => { const c = [...cam]; c[j] += h; return res(c).map((v, i) => (v - r0[i]) / h); });
    const JtJ = J.map((a) => J.map((b) => a.reduce((s, v, i) => s + v * b[i], 0)));
    const Jtr = J.map((a) => a.reduce((s, v, i) => s + v * r0[i], 0));
    let improved = false;
    for (let t = 0; t < 12 && !improved; t++) {
      const A = JtJ.map((row, i) => row.map((v, j) => v + (i === j ? lambda * (JtJ[i][i] || 1) : 0)));
      const d = solve(A, Jtr.map((v) => -v)).map((r) => r[0]);
      const next = cam.map((v, j) => v + d[j]), fn = cost(next);
      if (fn < f) { cam = next; improved = fn > f - 1e-12 * (1 + f) ? 'flat' : true; f = fn; lambda = Math.max(lambda / 3, 1e-9); }
      else lambda *= 4;
    }
    if (!improved || improved === 'flat') break;
  }
  return cam;
}

/** Rows the ear's own axes move: left out of the head's width. */
function earRows(kit) {
  const s = new Set();
  for (const id of ['ear_size', 'ear_flap', 'ear_lobe']) for (const h of [kit.axes[id]?.posD, kit.axes[id]?.negD]) if (h) for (const i of h.idx) s.add(i);
  return s;
}
/** Euryon to euryon: the widest left-right span of the skull above the chin, ears excluded. */
function headWidth(X, chinY, vertexY, ears) {
  let lo = Infinity, hi = -Infinity;
  for (let r = 0; r < X.length / 3; r++) {
    const y = X[3 * r + 1];
    if (y < chinY || y > vertexY + 0.01 || ears.has(r) || X[3 * r + 2] < -0.25) continue;
    lo = Math.min(lo, X[3 * r]); hi = Math.max(hi, X[3 * r]);
  }
  return hi - lo;
}

// ---- features -----------------------------------------------------------------------------
// The landmarks each feature is held to, by name (named marks, MediaPipe `mp_<i>` and its
// face-outline `mpo_<i>`). A head is measured on the ones its record has.
export const FEATURES = Object.freeze({
  eyes: ['pupil_r', 'pupil_l', 'eye_inner_r', 'eye_outer_r', 'eye_inner_l', 'eye_outer_l', 'mp_33', 'mp_133', 'mp_263', 'mp_362', 'mp_159', 'mp_145', 'mp_386', 'mp_374'],
  nose: ['nasion', 'nose_tip', 'subnasale', 'mp_168', 'mp_6', 'mp_4', 'mp_1', 'mp_2', 'mp_98', 'mp_327'],
  mouth: ['stomion', 'mp_13', 'mp_14', 'mp_61', 'mp_291', 'mp_0', 'mp_17'],
  chin: ['menton', 'mpo_152', 'mp_175', 'mp_199'],
  ears: ['ear_top_r', 'ear_lobe_r', 'ear_top_l', 'ear_lobe_l'],
});
const HELD = ['eyes', 'nose', 'mouth', 'chin'];
const pct = (x) => Math.round(x * 1e4) / 100;      // fraction -> percent, 2 dp
const r2 = (x) => Math.round(x * 100) / 100;

// ---- the study ----------------------------------------------------------------------------
export function study({ only = null } = {}) {
  const kit = loadKit(), kidx = kitIndex(), ears = earRows(kit);
  const kbin = fs.readFileSync(path.join(path.dirname(KIT), kit.header.bin));
  const runtimeKit = V.parseVariationKit(kit.header, kbin.buffer.slice(kbin.byteOffset, kbin.byteOffset + kbin.byteLength));
  const persons = readJSON(path.join(ROOT, 'assets/humans/web/hm08_variation_persons.json')).persons;
  const spec = Object.fromEntries(readJSON(path.join(VAR, 'axes.json')).axes.map((a) => [a.id, a]));
  const mp = readJSON(path.join(VAR, 'mediapipe_hm08_landmarks.json')).bodies;
  const people = fs.readdirSync(path.join(VAR, 'fits')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort()
    .filter((p) => !only || only.includes(p));
  const heads = [], problems = [];
  for (const person of people) {
    const fit = readJSON(path.join(VAR, 'fits', `${person}.json`));
    const portrait = readJSON(path.join(VAR, 'portraits', `${person}.json`));
    const head = fittedHead(kit, portrait, fit);
    const { X } = head;
    const lv = fit.fit.landmark_vertices;
    const rowsOf = (name) => (Array.isArray(lv[name]) ? lv[name] : [lv[name]]).map((v) => kidx.get(v));
    const pointOf = (name) => meanOf(X, rowsOf(name));
    const chinY = pointOf(lv.menton !== undefined ? 'menton' : 'pupil_r')[1] - (lv.menton !== undefined ? 0 : 0.12);
    const topY = Math.max(...Array.from({ length: X.length / 3 }, (_, r) => (Math.abs(X[3 * r]) < 0.2 && X[3 * r + 1] > chinY ? X[3 * r + 1] : -Infinity)));
    const width = headWidth(X, chinY, topY, ears);
    const rec = { person, grade: fit.grade, stand_in: !!portrait.stand_in, base_body: portrait.base_body ?? null, head_width_m: Math.round(width * 1e4) / 1e4, views: {} };

    // Front: every mark of the portrait, the camera re-solved from the fit's.
    const names = portrait.marks.map((m) => m.landmark);
    const hiddenBy = Object.fromEntries(portrait.marks.filter((m) => m.hidden_by).map((m) => [m.landmark, m.hidden_by]));
    const obs = portrait.marks.map((m) => [m.x, m.y]), sig = portrait.marks.map((m) => m.sigma_px);
    const pts = names.map(pointOf), c = fit.fit.camera;
    const proj0 = pts.map((p) => project(p, [rad(c.yaw_deg), rad(c.pitch_deg), rad(c.roll_deg), c.px_per_m, 0, 0]));
    const sh = bestShift(proj0.map((q, k) => [...q, ...obs[k], 1 / sig[k] ** 2, 1 / sig[k] ** 2]));
    const cam = refitCamera(pts, obs, sig, [rad(c.yaw_deg), rad(c.pitch_deg), rad(c.roll_deg), c.px_per_m, ...sh]);
    const miss = pts.map((p, k) => { const q = project(p, cam); return Math.hypot(q[0] - obs[k][0], q[1] - obs[k][1]); });
    const rms = Math.sqrt(miss.reduce((s, v) => s + v * v, 0) / miss.length);
    const recordRms = fit.fit.views?.fronts_rms_px?.[0] ?? fit.fit.rms_px;
    if (Math.abs(rms - recordRms) > REPRO_PX) problems.push(`${person}: the front does not reproduce from the shipped kit (${r2(rms)} px here, ${recordRms} px in the fit file)`);
    const front = { documented: true, marks: names.length, px_per_m: Math.round(cam[3] * 10) / 10, rms_px: r2(rms), fit_rms_px: recordRms,
      rms_pct: pct(rms / cam[3] / width), features: {} };
    for (const [feat, keys] of Object.entries(FEATURES)) {
      const all = keys.filter((k) => names.includes(k));
      if (!all.length) { front.features[feat] = { documented: false }; continue; }
      // A mark under a beard or moustache is the reader's estimate of a landmark the picture does
      // not show: its miss is reported beside the feature, never held to the 3 % bar.
      const ks = all.filter((k) => !hiddenBy[k]);
      const hidden = all.filter((k) => hiddenBy[k]).map((k) => ({ landmark: k, miss_pct: pct(miss[names.indexOf(k)] / cam[3] / width), hidden_by: hiddenBy[k] }));
      if (!ks.length) { front.features[feat] = { landmarks: 0, hidden, ...(HELD.includes(feat) ? { within_3pct: null } : {}) }; continue; }
      const worst = ks.reduce((a, k) => (miss[names.indexOf(k)] > miss[names.indexOf(a)] ? k : a), ks[0]);
      const frac = miss[names.indexOf(worst)] / cam[3] / width;
      front.features[feat] = { landmarks: ks.length, worst: worst, max_pct: pct(frac),
        ...(HELD.includes(feat) ? { within_3pct: frac <= LIMIT } : {}), ...(hidden.length ? { hidden } : {}) };
    }
    // As drawn: the walk's own face for this person (human-variation.js personVariation and
    // denseDelta on their body's rest), measured against the same marks, camera re-solved.
    const assetId = portrait.card?.body ?? portrait.base_body;
    const row = persons[person];
    if (assetId && row) {
      const variation = V.personVariation({ kit: runtimeKit, key: person, record: row, assetId, sceneYear: Number(portrait.scene) });
      const D = V.denseDelta(runtimeKit, variation, 'full'), Xd = bodyRest(assetId);
      for (let i = 0; i < Xd.length; i++) Xd[i] += D[i];
      const dp = names.map((nm) => meanOf(Xd, rowsOf(nm)));
      const dcam = refitCamera(dp, obs, sig, cam);
      const dmiss = dp.map((p, k) => { const q = project(p, dcam); return Math.hypot(q[0] - obs[k][0], q[1] - obs[k][1]); });
      const drms = Math.sqrt(dmiss.reduce((acc, v) => acc + v * v, 0) / dmiss.length);
      const features = {};
      for (const feat of HELD) {
        const ks = FEATURES[feat].filter((k) => names.includes(k) && !hiddenBy[k]);
        if (ks.length) features[feat] = pct(Math.max(...ks.map((k) => dmiss[names.indexOf(k)])) / dcam[3] / width);
      }
      // How far the drawn landmarks stand from the fitted ones, after the best rigid placement.
      front.as_drawn = { body: assetId, rms_px: r2(drms), rms_pct: pct(drms / dcam[3] / width), features_max_pct: features,
        within_3pct: Object.values(features).every((v) => v <= LIMIT * 100) };
    } else front.as_drawn = { body: assetId ?? null, reason: row ? 'no body named' : 'no person row in hm08_variation_persons.json' };
    rec.views.front = front;

    // Profiles.
    const prof = portrait.trace?.profile, fv = portrait.fit_views;
    let documentedSide = null;
    if (prof && fv?.profile && fit.fit.views?.side_camera) {
      const sc = fit.fit.views.side_camera;
      documentedSide = sc.yaw_deg > 0 ? 'right' : 'left';
      rec.views[`${documentedSide}_profile`] = profileView({ person, portrait, fit, X, kidx, mp, width, problems });
    }
    for (const side of ['left', 'right']) {
      const key = `${side}_profile`;
      if (rec.views[key]) continue;
      rec.views[key] = documentedSide
        ? { documented: false, mirrored_from: `${documentedSide}_profile`,
          uncertainty: 'The midline nose, mouth and chin are the same vertices seen from the other side, and the kit\'s axes are left-right symmetric (kit_symmetry); the person\'s own asymmetry on this side is unmeasured.' }
        : { documented: false, ...missingProfile({ kit, spec, portrait, head, names, sig, cam, rowsOf, width, side }) };
    }
    heads.push(rec);
  }
  return { heads, problems, kit_symmetry: kitSymmetry(kit) };
}

/** The documented profile: the fit's side camera, its shift re-solved on the fitter's own pairs. */
function profileView({ person, portrait, fit, X, kidx, mp, width, problems }) {
  const prof = portrait.trace.profile, pv = portrait.fit_views.profile, sc = fit.fit.views.side_camera;
  const table = mp[portrait.base_body], ring0 = table.outline.reduce((a, o) => (Math.abs(o.solved_yaw_deg) < Math.abs(a.solved_yaw_deg) ? o : a));
  const vtx = (i) => table.points[`mp_${i}`]?.vertex ?? ring0.points[`mpo_${i}`]?.vertex;
  const mk = Object.fromEntries(Object.entries(prof.marks_px).map(([k, v]) => [+k, v]));
  const span = (e) => Math.hypot(mk[e[0]][0] - mk[{ 33: 133, 263: 362 }[e[0]]][0], mk[e[0]][1] - mk[{ 33: 133, 263: 362 }[e[0]]][1]);
  const eye = span(SIDE_EYE[0]) >= span(SIDE_EYE[1]) ? SIDE_EYE[0] : SIDE_EYE[1];
  // The silhouette as the fitter filtered it, and its normals (7 nearest points' least spread).
  const facing = mk[4][0] < prof.tragus_px[0] ? -1 : 1;
  const ymin = mk[10][1] - 5, ymax = pv.to === 'nose' ? mk[4][1] + (mk[13][1] - mk[4][1]) * 0.45 : Math.max(...prof.silhouette_px.map((p) => p[1]));
  const sil = prof.silhouette_px.filter((p) => p[1] > ymin && p[1] < ymax && (p[0] - prof.tragus_px[0]) * facing > 0);
  const normals = sil.map((q) => {
    const near = sil.map((p, i) => [Math.hypot(p[0] - q[0], p[1] - q[1]), i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, 7).map(([, i]) => sil[i]);
    const m = [near.reduce((s, p) => s + p[0], 0) / 7, near.reduce((s, p) => s + p[1], 0) / 7];
    let a = 0, b = 0, c = 0;
    for (const p of near) { const dx = p[0] - m[0], dy = p[1] - m[1]; a += dx * dx; b += dx * dy; c += dy * dy; }
    const l = (a + c) / 2 - Math.sqrt(((a - c) / 2) ** 2 + b * b);     // the smaller eigenvalue
    let n = Math.abs(b) > 1e-12 ? [l - c, b] : (a < c ? [1, 0] : [0, 1]);
    const len = Math.hypot(...n); n = [n[0] / len, n[1] / len];
    return n[0] * facing >= 0 ? n : [-n[0], -n[1]];
  });
  const cam = [rad(sc.yaw_deg), rad(sc.pitch_deg), rad(sc.nod_deg), sc.px_per_m, 0, 0];
  // Marks: the visible eye's corner and lids, and the lips' meeting (only its height under a moustache).
  const markPts = [...eye.map((i) => at(X, kidx.get(vtx(i)))), meanOf(X, [kidx.get(vtx(13))])];
  const markObs = [...eye.map((i) => mk[i]), [(mk[13][0] + mk[14][0]) / 2, (mk[13][1] + mk[14][1]) / 2]];
  const es = pv.eye_sigma_px ?? 3, ls = [pv.lips === 'height' ? 40 : 2.5, 2.5];
  const markSig = [...eye.map(() => [es, es]), ls];
  const pairs = (fv) => fv.side_outline.map(([row, j]) => ({ row, s: sil[j], n: normals[j] }));
  const pr = pairs(portrait.fit_views), w = 150 / pr.length, ss = pv.silhouette_sigma_px ?? 2;
  // Linear least squares for the shift over marks and the outline's normal misses.
  const A = [[0, 0], [0, 0]], bb = [0, 0];
  markPts.forEach((p, k) => {
    const q = project(p, cam);
    for (const d of [0, 1]) { const wt = 1 / markSig[k][d] ** 2; A[d][d] += wt; bb[d] += wt * (markObs[k][d] - q[d]); }
  });
  for (const { row, s, n } of pr) {
    const q = project(at(X, row), cam), wt = w / ss ** 2, r = (s[0] - q[0]) * n[0] + (s[1] - q[1]) * n[1];
    A[0][0] += wt * n[0] * n[0]; A[0][1] += wt * n[0] * n[1]; A[1][0] += wt * n[1] * n[0]; A[1][1] += wt * n[1] * n[1];
    bb[0] += wt * n[0] * r; bb[1] += wt * n[1] * r;
  }
  const t = solve(A, bb).map((r) => r[0]); cam[4] = t[0]; cam[5] = t[1];
  const outline = pr.map(({ row, s, n }) => { const q = project(at(X, row), cam); return { y: s[1], miss: (q[0] - s[0]) * n[0] + (q[1] - s[1]) * n[1] }; });
  const meanMissMm = outline.reduce((s, o) => s + Math.abs(o.miss), 0) / outline.length / cam[3] * 1000;
  const fitMiss = fit.fit.views.side_outline_miss_mm;
  if (Math.abs(meanMissMm - fitMiss) > 0.25) problems.push(`${person}: the profile outline does not reproduce (${r2(meanMissMm)} mm here, ${fitMiss} mm in the fit file)`);
  // Features: the profile's own marks, and the silhouette's miss in each feature's height band.
  const markOf = (i) => { const q = project(at(X, kidx.get(vtx(i))), cam); return Math.hypot(q[0] - mk[i][0], q[1] - mk[i][1]); };
  const byHeight = { eye: (mk[eye[1]][1] + mk[eye[2]][1]) / 2, nose: mk[4][1], lips: (mk[13][1] + mk[14][1]) / 2, chin: mk[152][1] };
  const bands = {
    nose: [(byHeight.eye + byHeight.nose) / 2, (byHeight.nose + byHeight.lips) / 2],
    mouth: [(byHeight.nose + byHeight.lips) / 2, (byHeight.lips + byHeight.chin) / 2],
    chin: [(byHeight.lips + byHeight.chin) / 2, byHeight.chin + 0.1 * (byHeight.chin - byHeight.nose)],
  };
  const unit = cam[3] * width;
  const features = {};
  const toNose = pv.to === 'nose';
  const feature = (name, marks, band) => {
    const shown = marks.filter((i) => !(toNose && name !== 'eyes' && name !== 'nose'));
    const out = {};
    if (shown.length) {
      const worst = shown.reduce((a, i) => (markOf(i) > markOf(a) ? i : a), shown[0]);
      out.marks = shown.map((i) => `mp_${i}`); out.worst = `mp_${worst}`; out.max_pct = pct(markOf(worst) / unit);
    }
    if (band) {
      const inBand = outline.filter((o) => o.y >= band[0] && o.y < band[1]);
      if (inBand.length) out.outline = { pairs: inBand.length, mean_pct: pct(inBand.reduce((acc, o) => acc + Math.abs(o.miss), 0) / inBand.length / unit),
        max_pct: pct(Math.max(...inBand.map((o) => Math.abs(o.miss))) / unit) };
    }
    if (!out.marks && !out.outline) return { documented: false, reason: toNose ? 'the record fits the side only down to the nose (a moustache or beard hides the lips and chin)' : 'no mark' };
    if (out.marks) out.marks_within_3pct = out.max_pct <= LIMIT * 100;
    if (out.outline) out.outline.within_3pct = out.outline.max_pct <= LIMIT * 100;
    return { ...out, within_3pct: (out.marks_within_3pct ?? true) && (out.outline?.within_3pct ?? true) };
  };
  features.eyes = feature('eyes', eye, null);
  features.nose = feature('nose', [4], bands.nose);
  features.mouth = feature('mouth', [13, 14], toNose ? null : bands.mouth);
  features.chin = feature('chin', [152], toNose ? null : bands.chin);
  return { documented: true, view: prof.view, px_per_m: sc.px_per_m, outline_miss_mm: r2(meanMissMm), fit_outline_miss_mm: fitMiss,
    outline_pairs: pr.length, features };
}

/** A missing profile: each feature landmark's 1-sigma in that view from the front-only posterior. */
function missingProfile({ kit, spec, portrait, head, names, sig, cam, rowsOf, width, side }) {
  const ids = head.fitted.filter((id) => kit.axes[id].kind !== 'one_of');
  const R = rot(cam[0], cam[1], cam[2]), s = cam[3];
  // d(landmark)/d(axis): the active half's displacement, averaged over the landmark's rows.
  const dOf = (rows, id) => {
    const a = kit.axes[id];
    const value = (readFit(portrait.person_id).values[id] ?? 0);
    const h = value >= 0 || !a.negD ? a.posD : a.negD, sign = value >= 0 || !a.negD ? 1 : -1;
    const out = [0, 0, 0];
    if (!h) return out;
    for (const r of rows) { const j = h.idx.indexOf(r); if (j >= 0) for (let d = 0; d < 3; d++) out[d] += sign * h.d[3 * j + d] / rows.length; }
    return out;
  };
  // Front information: J (2 rows per mark) over the fitted signed axes; prior 1/spread^2.
  const J = [];
  names.forEach((nm, k) => {
    const rows = rowsOf(nm), ds = ids.map((id) => dOf(rows, id));
    J.push(ds.map((d) => s * (R[0][0] * d[0] + R[0][1] * d[1] + R[0][2] * d[2]) / sig[k]));
    J.push(ds.map((d) => -s * (R[1][0] * d[0] + R[1][1] * d[1] + R[1][2] * d[2]) / sig[k]));
  });
  const sp = ids.map((id) => (spec[id]?.spread || 0.1) * PRIOR_WIDEN * (portrait.prior_widen ?? 1));
  const H = ids.map((_, i) => ids.map((__, j) => J.reduce((acc, row) => acc + row[i] * row[j], 0) + (i === j ? 1 / sp[i] ** 2 : 0)));
  const I = ids.map((_, i) => ids.map((__, j) => (i === j ? 1 : 0)));
  const C = solve(H, I);
  // The profile's image axes: depth (toward the face's front) and height.
  const P = rot(rad(side === 'right' ? 90 : -90), 0, 0);
  const sigmaOf = (name) => {
    const rows = rowsOf(name), D = ids.map((id) => dOf(rows, id));
    const g = [0, 1].map((r) => D.map((d) => P[r][0] * d[0] + P[r][1] * d[1] + P[r][2] * d[2]));
    const v = g.map((gr) => gr.reduce((acc, gi, i) => acc + gi * gr.reduce((a2, gj, j) => a2 + C[i][j] * gj, 0), 0));
    return Math.sqrt(v[0] + v[1]);
  };
  const lv = readFit(portrait.person_id).fit.landmark_vertices;
  const pick = { eyes: side === 'right' ? ['pupil_r', 'eye_outer_r'] : ['pupil_l', 'eye_outer_l'], nose: ['nose_tip', 'subnasale'], mouth: ['stomion'], chin: ['menton'] };
  const features = {};
  for (const [feat, list] of Object.entries(pick)) {
    const have = list.filter((n) => lv[n] !== undefined);
    if (!have.length) { features[feat] = { sigma_pct: null, reason: 'no landmark vertex in the fit' }; continue; }
    const sg = Math.max(...have.map(sigmaOf)) / width;
    features[feat] = { landmarks: have, sigma_pct: pct(sg), confirmable: 2 * sg <= LIMIT };
  }
  return { uncertainty: 'No picture of this side: 1-sigma of each landmark in that view from the fit prior narrowed by the front marks (linearised), camera held.', features };
}
const fitCache = new Map();
function readFit(person) {
  if (!fitCache.has(person)) fitCache.set(person, readJSON(path.join(VAR, 'fits', `${person}.json`)));
  return fitCache.get(person);
}

/** Left-right symmetry of the kit's face axes: each axis's displacement against its mirror's. */
export function kitSymmetry(kit) {
  const { refs, n } = kit;
  // The mirror of each face row (x -> -x), nearest reference vertex within 0.5 mm.
  const face = [];
  for (let r = 0; r < n; r++) if (refs[3 * r + 1] > 1.45 && refs[3 * r + 2] > 0.0) face.push(r);
  const cell = 0.002, grid = new Map(), key = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
  for (const r of face) { const k = key(refs[3 * r], refs[3 * r + 1], refs[3 * r + 2]); (grid.get(k) ?? grid.set(k, []).get(k)).push(r); }
  const mirror = new Map();
  for (const r of face) {
    const q = [-refs[3 * r], refs[3 * r + 1], refs[3 * r + 2]];
    let best = -1, bd = 0.0005;
    const c = q.map((v) => Math.floor(v / cell));
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++)
      for (const s of grid.get(`${c[0] + dx},${c[1] + dy},${c[2] + dz}`) ?? []) {
        const d = Math.hypot(refs[3 * s] - q[0], refs[3 * s + 1] - q[1], refs[3 * s + 2] - q[2]);
        if (d < bd) { bd = d; best = s; }
      }
    if (best >= 0) mirror.set(r, best);
  }
  const out = { face_rows: face.length, mirrored_rows: mirror.size, axes: {} };
  for (const a of kit.header.axes) {
    if (a.scope !== 'face' || a.drive) continue;
    let worst = 0;
    for (const h of [kit.axes[a.id].posD, kit.axes[a.id].negD]) {
      if (!h) continue;
      const D = new Map(); for (let j = 0; j < h.idx.length; j++) D.set(h.idx[j], [h.d[3 * j], h.d[3 * j + 1], h.d[3 * j + 2]]);
      for (const [r, m] of mirror) {
        const p = D.get(r) ?? [0, 0, 0], q = D.get(m) ?? [0, 0, 0];
        worst = Math.max(worst, Math.hypot(p[0] + q[0], p[1] - q[1], p[2] - q[2]));
      }
    }
    out.axes[a.id] = Math.round(worst * 1e5) / 100;     // mm at the slider's full value
  }
  out.worst_mm = Math.max(...Object.values(out.axes));
  return out;
}

// ---- the report ---------------------------------------------------------------------------
export function summarise(heads) {
  const s = { heads: heads.length, front: { documented: 0, within_3pct: 0, features_hidden: 0 }, left_profile: { documented: 0, within_3pct: 0 }, right_profile: { documented: 0, within_3pct: 0 },
    both_profiles: 0, front_only: 0 };
  for (const h of heads) {
    for (const v of ['front', 'left_profile', 'right_profile']) {
      const view = h.views[v];
      if (!view.documented) continue;
      s[v].documented++;
      if (HELD.every((f) => view.features[f]?.within_3pct !== false)) s[v].within_3pct++;
      if (v === 'front') s.front.features_hidden += HELD.filter((f) => view.features[f]?.within_3pct === null).length;
    }
    if (h.views.left_profile.documented && h.views.right_profile.documented) s.both_profiles++;
    if (!h.views.left_profile.documented && !h.views.right_profile.documented) s.front_only++;
  }
  return s;
}

function build(only) {
  const { heads, problems, kit_symmetry } = study({ only });
  return {
    report: {
      format: 'chicago4d_head_fit_views_v1', ticket: 'T-4295', generated_by: 'tools/head_fit_views.mjs',
      _doc: 'Regenerate with node tools/head_fit_views.mjs; never edit by hand. Percentages are of each fitted head\'s own width (euryon to euryon, ears excluded). A reconstructed measurement of the fitted shape against the documented views, not a visual review.',
      limit_pct: LIMIT * 100,
      summary: summarise(heads),
      kit_symmetry,
      limits: [
        'Measured on the fitted shape the fitter defines (body rest, ageing, face_bias, build, held and fitted axes); the drawn face adds seeded draws on unfitted axes and traced deltas, not included.',
        'Profile marks are MediaPipe points on a profile picture, unreliable at a full turn; the silhouette band misses are the firmer reading.',
        'Front residuals mix the reader\'s or detector\'s mark error with the face\'s; the marks\' own sigma is 2 to 8 px.',
        'A mark the portrait record flags hidden_by (a mouth under a moustache, a chin under a beard) is an estimate of a landmark the picture does not show: its miss is listed under the feature\'s `hidden` and never held to the bar; a feature with only hidden marks reads within_3pct null, not measurable, and the summary counts those as features_hidden.',
        'Missing-view uncertainty is a linearised posterior with the camera held; it covers the kit\'s axes only, not a real face outside them.',
      ],
      heads,
    },
    problems,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  const { report, problems } = build(null);
  if (!check) {
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(OUT, JSON.stringify(report, null, 1) + '\n');
    console.log(`wrote ${path.relative(ROOT, OUT)}`);
  }
  console.log(JSON.stringify(report.summary));
  if (check) {
    const want = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '', got = JSON.stringify(report, null, 1) + '\n';
    if (want !== got) problems.push(`${path.relative(ROOT, OUT)} is stale or missing: run node tools/head_fit_views.mjs`);
  }
  if (problems.length) { for (const p of problems) console.error(`FAIL ${p}`); process.exit(1); }
  if (check) console.log(`PASS head fit views: ${report.heads.length} fitted heads reproduce their front fits and documented profiles from the shipped kit; study current (T-4295)`);
}
