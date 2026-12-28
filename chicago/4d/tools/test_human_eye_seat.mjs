// SPDX-License-Identifier: GPL-3.0-or-later
// T-4298 (People H12): are the eyes seated in their lids? The shipped heads, built as the
// street builds them (HumanActor.build: the person's own varied face, hair, lashes, hat and
// spectacles, then fitEyePivots and fitBlinkTargets), posed on the CPU (no WebGL) and read
// as surfaces, not as morph weights ("blink weights alone cannot prove visual closure").
//
//   node tools/test_human_eye_seat.mjs            the gate (tools/check.sh runs it)
//   node tools/test_human_eye_seat.mjs --json F   the same, and every reading written to F
//   node tools/test_human_eye_seat.mjs asset ...  only these bodies (a quick look; never a gate)
//
// For every body that ships (assets/humans/web, read only) at each level it is drawn at, each
// eye is turned to nine targets at the life layer's own eye-in-head limits (human-life.js:
// yaw to the face's own fitted limits, human-skin.js fitEyeYaw, else -28..28 deg; pitch -18..18
// deg; its fitted iris axis and home correction), the lids
// set as humans.js sets them for that look (rest + lidFollow, composeBlink's -0.22..0.65
// clamp), half shut and fully shut, and every surface is posed through its morphs and skin:
//
//   seat      the globe's fitted centre is its eye bone (the pivot it turns about)
//   clip      how far any iris, pupil or front-of-globe vertex is outside the skin: a segment
//             from the globe's centre to each one, against the skin triangles round the eye
//   leak      a z-buffer of the eye's surroundings, drawn from nine viewpoints with the
//             street camera's 62 deg lens on a 1080-line screen, 2x2 samples a pixel, LOD0
//             at 1 m and 3 m, LOD1 at 8 m and 12 m (the nearest it is drawn): open, a sample
//             inside the opening shows the eye, never the head's inside (a back face) or
//             nothing; shut, no sample shows any of the eye; and how much of the eye is drawn
//             over the lid's own front (poke-through)
//   gap       the shut lids' remaining gap, across the whole opening (not three samples)
//   contact   how far the lid margin stands off the globe (and how far the globe's surface
//             is through it), open and shut
//   iris      the iris and pupil sit inside the globe's sphere (an iris proud of the sclera
//             is what pokes through a lid), the pupil in front of its iris
//   lashes    no lash vertex inside a globe, and each lash root stays on its lid at full shut
//             (no further from the skin round it than it stands open)
//   glasses   spectacles: wire and lens clear of the globe and of every lash, all looks
//   corner    T-4298, round 9: the white left between the iris and each end of the opening,
//             straight on, the lids open as set for the look, yaw swept to the face's limits
//   down      T-4298, round 12: looking down to the eyes' limit, the lids following, how much of the
//             level look's iris and pupil is still in sight straight on (LOD0, 1 m)
//   hats      no hat vertex inside a globe or within reach of a lash
//   retract   how far each globe draws back through a blink (human-skin.js eyeRetraction), so
//             a lid on its linear blink target stays outside it; the lids are posed through
//             actor.blinkFace, which moves the globes with them, as the street does
//
// What this cannot see, and stays open on T-4298: shading (the pupil in shade, the corneal
// highlight, tear line), catchlights tracking a moving light, and a person's review of
// matched views at 1 m and 3 m. Those need a GPU and eyes. This gate holds the geometry.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { registerHooks } from 'node:module';

const args = process.argv.slice(2);
const jsonAt = args.indexOf('--json'), JSON_OUT = jsonAt >= 0 ? args[jsonAt + 1] : null;
const picked = args.filter((a, i) => !a.startsWith('--') && (jsonAt < 0 || i !== jsonAt + 1));

const root = new URL('../', import.meta.url);
const web = new URL('renderers/web/', root);
const three = new URL('vendor/three-0.185.1/', web);
const hooks = registerHooks({ resolve(spec, ctx, next) {
  if (spec === 'three') return { url: new URL('three.module.js', three).href, shortCircuit: true };
  if (spec.startsWith('three/addons/')) return { url: new URL(spec.slice(6), three).href, shortCircuit: true };
  return next(spec, ctx);
} });
const THREE = await import(new URL('three.module.js', three));
const { HumanActor, LOD_BANDS_BY_TIER } = await import(new URL('js/humans.js', web));
const { parseVariationKit } = await import(new URL('js/human-variation.js', web));
const { restingLid, headFrame, lidEdges, restMatrix, openingGaps, GAZE_FIT } = await import(new URL('js/human-skin.js', web));
const { EYE_DOWN } = await import(new URL('js/human-life.js', web));
const { geometryOnly, gltfLoader } = await import(new URL('tools/horse_walk_v2.mjs', root));
hooks.deregister();

const DEG = Math.PI / 180;
// The life layer's eye-in-head limits (human-life.js apply: clamp ±28°, 18° up) and its lid
// follow (lidFollow = clamp(-pitchSum * .35, -.07, .20)); the expression's lid clamp
// (human-expression.js composeBlink: -.22 .. .65). T-4298, round 11: down to EYE_DOWN.most_deg
// (32°), the lids following .4 of it to .36 (human-life.js EYE_DOWN; read from it, not copied);
// round 12: down to 22°, the lids following .3 of it to .18.
const EYE = Object.freeze({ yaw: 28, pitch: 18, down: EYE_DOWN.most_deg, follow: .35, follow_down: EYE_DOWN.lid, follow_lo: -.07, follow_hi: EYE_DOWN.lid_most, lid_lo: -.22, lid_hi: .65 });
// T-4298, round 9: each face's own sideways limits (human-skin.js GAZE_FIT, chiEyeYawLimits; the
// life layer holds both eyes back together, so the pair turns as far as its nearer limit allows).
// EYE_SEAT_YAW=28 reads every face at the old ±28° instead (the before).
const YAW_FIXED = Number(process.env.EYE_SEAT_YAW) || 0;
// The street camera (main.js: 62° vertical) on a 1080-line screen, 2×2 samples a pixel.
// LOD0 is read where it is drawn closest (1 m and 3 m); LOD1 from the nearest it is drawn
// (humans.js LOD_BANDS_BY_TIER: from 8 m, 12 m on the full tier), where an eye is a pixel or two.
const VIEW = Object.freeze({ fov: 62, lines: 1080, ss: 2, distances: { 0: [1, 3], 1: [8, 12] }, yaw: [-35, 0, 35], pitch: [-20, 0, 20] });
// Gates (metres, or samples summed over a look's views), from the shipped heads as measured
// with T-4298's lids (2026-12-22) and a little over: a ratchet on what is not yet fixed, an
// absolute where it is. `near` is LOD0 and LOD1, `far` LOD2 and LOD3 (no blink there).
const GATE = Object.freeze({
  near: {
    seat_m: .0004,            // fitted pivot to the posed globe's own centre (worst 0.01 mm)
    shut_eye: 0,              // not one sample of the eye shows between shut lids, any view
    shut_gap_m: .0002,        // the shut margins' remaining gap across the opening (0.09 mm)
    contact_shut_min_m: 0,    // a shut lid margin is outside its globe, not through it (+0.14 mm)
    contact_open_min_m: 0,    // T-4298: an open, half or wide margin too (+0.13 mm; was -0.78 mm)
    leak_shut: 0,             // see-through at shut: none (the folded lid's inner skin showed 9)
    leak_open: 4,             // the head's inside seen through an open eye: one pixel at 1 m, an
                              // oblique view from below at downward gaze, where the globe has drawn
                              // back 0.3 mm with the lid's follow (retractEyes; was 2 before it)
    iris_clip_m: .0001,       // no iris or pupil in front of the skin, any look or lid (0; was 0.77 mm)
    globe_clip_m: .0001,      // nor the globe (0; was 0.60 mm)
    poke_samples: 8,          // ratchet: eye drawn over the lid's front in one view at 1 m (7)
    retract_m: .0008,         // the globe's draw-back through a blink (0.6 mm at most; humans.js)
    iris_proud_m: .0002,      // iris within the globe's sphere (0.11 mm)
    lash_in_globe_m: 0,       // no lash vertex inside a globe
    lash_root_m: .0015,       // a lash root no further from its lid's skin shut than open (1.29 mm)
    glasses_min_m: .005,      // spectacles' nearest approach to a globe or a lash (10.8 mm)
    hat_min_m: .01,           // a hat's nearest approach to a globe (22.6 mm)
    pupil_hidden: 0,          // the pupil seen straight on at LOD0, open
    // T-4298, round 9: white between the iris and each end of the opening, straight on, open,
    // across the sweep (yaw lo..hi in fifths) to the face's own limits (at the old ±28 deg every
    // near face's iris went under its inner corner, to 4.04 mm; 4.66 mm looking down). Level (pitch 0): the fit keeps GAZE_FIT.corner_m
    // (0.5 mm) on its rest pose; posed (the lids' own small eye weights) at least 0.02 mm.
    corner_min_m: 0,
    // Ratchets. A face whose iris is under the corner even turned only to the floor (8 deg): the
    // small children's (burns_child_b, child_toddler_1904; -1.22 mm), an asset's matter. And
    // looking down 18 deg, where the upper lid follows the eye down over the iris's top (-1.95 mm).
    corner_floor_min_m: -.00125,
    corner_tilted_min_m: -.002,
    // T-4298, round 11: looking down to EYE_DOWN.most_deg (32 deg), the upper lid following the eye
    // to .36 of a blink covers the iris's top across the whole opening, as a lid does looking down;
    // read apart from looking up (above; now +0.45 mm at worst), a ratchet on the measured worst
    // (-4.73 mm, glessner_john_j/lod1 eye_l yaw -8.3). Round 12 (22 deg, .18 of a blink): -1.48 mm.
    corner_down_min_m: -.0016,
    // T-4298, round 12: looking down to EYE_DOWN.most_deg with the lids following, straight on from
    // 1 m at LOD0, the share of the level look's iris and pupil still in sight (the 3 m "open"
    // frame: "upper lids cover about half of each iris, no pupil"). Round 11: 0.36 of the iris
    // (rc_flynn_mary) and none of the pupil (bisson_mrs); round 12: 0.63 and 0.64 (rc_flynn_mary).
    down_iris_share_min: .6,
    down_pupil_share_min: .6,
  },
  // LOD2 and LOD3 lid margins are a few long edges; their sag is lifted only to BLINK.sag_cm (LOD3 1.05 mm, was 1.21).
  // T-4298, round 11: an eye 32 deg down (EYE_DOWN) stands 1.21 mm (iris) and 1.34 mm (globe) proud of
  // LOD3's few long lid edges (adams_george, yaw -8), drawn from 60 m (25 m on Light), where a pixel
  // is 1.4 cm or more: a ratchet, a tenth of a pixel (was 1.1 and 1.2 mm looking down 18 deg).
  // Round 12, 22 deg down: 1.00 mm (iris) and 1.15 mm (globe), gathering_1812_far_west_004/lod3.
  // Round 13, 16 deg down with the lids following less (EYE_DOWN.lid_most .12): 1.18 mm (iris),
  // adams_george/lod3 yaw -8: a twelfth of a 60 m pixel.
  far: { seat_m: .0004, iris_clip_m: .0012, globe_clip_m: .0012, contact_open_min_m: 0, iris_proud_m: .0002, lash_in_globe_m: 0, hat_min_m: .01 },
});

const loader = await gltfLoader();
const folder = new URL('assets/humans/web/', root);
const read = name => fs.readFile(new URL(name, folder));
const { buffer, byteOffset, byteLength } = await read('hm08_variation_kit.bin');
const variation = {
  kit: parseVariationKit(JSON.parse(await read('hm08_variation_kit.json')), buffer.slice(byteOffset, byteOffset + byteLength)),
  persons: JSON.parse(await read('hm08_variation_persons.json')).persons,
};

// ---------------------------------------------------------------- the people
/** The first record wearing each body (as qa_people_motion_cpu.mjs), else the bare body. */
async function firstWearer(asset) {
  const year = asset.match(/_(\d{4})(?:_|$)/)?.[1] ?? '1904';
  const dir = new URL(`data/humans/instances/${year}/`, root);
  const json = async id => JSON.parse(await fs.readFile(new URL(`${id}.json`, dir)));
  try {
    for (const id of (await json('index')).instances) {
      const c = await json(id);
      if (c.appearance?.asset_id === asset) return { year, person: c.person_id ?? null, id: c.id };
    }
  } catch { /* a year with no instance index */ }
  return { year, person: null, id: `hi_eye_seat_${asset}` };
}
const bodies = (await fs.readdir(folder)).filter(f => /\.lod0\.glb$/.test(f)).map(f => f.slice(0, -9)).sort();
// Two more wearers: spectacles on a face of its own (Glessner's likeness) and on a varied
// face with grown lashes (McKinlock, Men of Illinois 1902; human-spectacles.js).
const EXTRA = [['glessner_john_j_1904', 'pa1904_mckinlock_george_a'], ['glessner_john_j_1904', 'pa1904_walker_henry_h']];
const people = [];
for (const asset of bodies) if (!picked.length || picked.includes(asset)) people.push({ asset, ...(await firstWearer(asset)) });
for (const [asset, person] of EXTRA) if (!picked.length || picked.includes(asset)) people.push({ asset, year: '1904', person, id: `hi_eye_seat_${person}` });

// The levels a face is ever drawn at within the face distance (humans.js FACE_M 20 m: LOD0
// and LOD1 blink), and the far levels whose eyes stay open (seat, clip and iris only).
const EYE_SKIN_M = Number(process.env.EYE_SKIN_M) || .06;
const LODS = (process.env.EYE_SEAT_LODS ?? '0,1,2,3').split(',').map(Number);
const LOOKS_MAX = Number(process.env.EYE_SEAT_LOOKS) || Infinity;

// ---------------------------------------------------------------- geometry helpers
const v3 = () => new THREE.Vector3();
/** Posed world positions of `ids` (or all) of a mesh's vertices: morphs, then skin. */
function posed(mesh, ids = null) {
  const n = ids ? ids.length : mesh.geometry.attributes.position.count, out = new Float32Array(3 * n), v = v3();
  for (let k = 0; k < n; k++) mesh.getVertexPosition(ids ? ids[k] : k, v).applyMatrix4(mesh.matrixWorld).toArray(out, 3 * k);
  return out;
}
/** Least-squares sphere through points (Float32Array xyz): { c, r, spread }. */
function sphereFit(P, keep = () => true) {
  const A = Array.from({ length: 4 }, () => new Float64Array(5)), pts = [];
  for (let i = 0; i < P.length; i += 3) {
    if (!keep(i / 3)) continue;
    const x = P[i] * 100, y = P[i + 1] * 100, z = P[i + 2] * 100, row = [2 * x, 2 * y, 2 * z, 1], b = x * x + y * y + z * z;
    pts.push([x, y, z]);
    for (let j = 0; j < 4; j++) { for (let k = 0; k < 4; k++) A[j][k] += row[j] * row[k]; A[j][4] += row[j] * b; }
  }
  for (let j = 0; j < 4; j++) {
    let best = j;
    for (let k = j + 1; k < 4; k++) if (Math.abs(A[k][j]) > Math.abs(A[best][j])) best = k;
    [A[j], A[best]] = [A[best], A[j]];
    const d = A[j][j]; for (let k = j; k < 5; k++) A[j][k] /= d;
    for (let l = 0; l < 4; l++) if (l !== j) { const w = A[l][j]; for (let k = j; k < 5; k++) A[l][k] -= w * A[j][k]; }
  }
  const c = [A[0][4], A[1][4], A[2][4]], r = Math.sqrt(A[3][4] + c[0] ** 2 + c[1] ** 2 + c[2] ** 2);
  const spread = Math.max(...pts.map(p => Math.abs(Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) - r)));
  return { c: new THREE.Vector3(...c).multiplyScalar(.01), r: r / 100, spread: spread / 100, n: pts.length };
}
/** Segment o→p against triangle (a,b,c): the fraction t along it, or Infinity. */
function segTri(o, d, a, b, c) {
  const e1x = b[0] - a[0], e1y = b[1] - a[1], e1z = b[2] - a[2], e2x = c[0] - a[0], e2y = c[1] - a[1], e2z = c[2] - a[2];
  const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x;
  const det = e1x * px + e1y * py + e1z * pz;
  if (Math.abs(det) < 1e-18) return Infinity;
  const inv = 1 / det, tx = o[0] - a[0], ty = o[1] - a[1], tz = o[2] - a[2];
  const u = (tx * px + ty * py + tz * pz) * inv;
  if (u < 0 || u > 1) return Infinity;
  const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
  const w = (d[0] * qx + d[1] * qy + d[2] * qz) * inv;
  if (w < 0 || u + w > 1) return Infinity;
  const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
  return t > 0 && t < 1 ? t : Infinity;
}
const at3 = (P, i) => [P[3 * i], P[3 * i + 1], P[3 * i + 2]];
/** Distance from point p to triangle abc (arrays), Ericson's closest point. */
function triDist(p, a, b, c) {
  const sub = (u, v) => [u[0] - v[0], u[1] - v[1], u[2] - v[2]], dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap);
  const at = (q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), on = (u, s, v) => [u[0] + s * v[0], u[1] + s * v[1], u[2] + s * v[2]];
  if (d1 <= 0 && d2 <= 0) return at(a);
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return at(b);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return at(on(a, d1 / (d1 - d3), ab));
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return at(c);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return at(on(a, d2 / (d2 - d6), ac));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return at(on(b, (d4 - d3) / ((d4 - d3) + (d5 - d6)), sub(c, b)));
  const den = 1 / (va + vb + vc), v = vb * den, w = vc * den;
  return at([a[0] + ab[0] * v + ac[0] * w, a[1] + ab[1] * v + ac[1] * w, a[2] + ab[2] * v + ac[2] * w]);
}
/** A lash root's distance to the skin: over the triangles found for it (`T`, skin slots). */
const skinDist = (K, p, T) => { let d = Infinity; for (let k = 0; k < T.length; k += 3) { const t = triDist(p, at3(K, T[k]), at3(K, T[k + 1]), at3(K, T[k + 2])); if (t < d) d = t; } return d; };

// ---------------------------------------------------------------- one figure, one level
function buildFigure(gltf, who, lod) {
  const instance = {
    id: who.id, scene: who.year, person_id: who.person ?? undefined, appearance: { asset_id: who.asset },
    lod: { policy: 'fixed', fixed: lod }, placement: { local_e: 0, local_n: 0, heading_deg: 0, anchor: 'terrain' },
    animation: { clip: 'idle', loop: true, phase: 0 }, behaviour: { state: 'standing' }, display: 'shown',
  };
  const actor = new HumanActor({ instance, assets: { release() {} } });
  actor.show(actor.build(gltf, lod, variation));
  actor.update(0, new THREE.Vector3(0, 1.6, 2));
  actor.root.updateMatrixWorld(true);
  return actor;
}

/** Everything the readings need, from the built figure at rest. */
function bindEyes(actor) {
  // T-4298: the globes draw back with their lids' blink weight (human-skin.js retractEyes); the
  // frame is read with the lids open (weight 0, no retraction), and every look sets its own.
  if (actor.body.faces?.length) { actor.blinkFace(0); actor.body.scene.updateMatrixWorld(true); }
  const scene = actor.body.scene, meshes = [];
  scene.traverse(o => { if (o.isMesh) meshes.push(o); });
  const named = re => meshes.filter(m => re.test([m.material].flat()[0]?.name ?? ''));
  const skin = named(/^skin$|^skin__/).filter(m => m.isSkinnedMesh && m.name !== 'teeth')
    .sort((a, b) => b.geometry.attributes.position.count - a.geometry.attributes.position.count)[0];
  const parts = { sclera: named(/^eyes__sclera$|^eyes$/), iris: named(/^eyes__iris$/), pupil: named(/^eyes__pupil$/) };
  const hats = meshes.filter(m => /^headwear__|^hat/.test([m.material].flat()[0]?.name ?? '') || /hat|headwear|bonnet|cap_/.test(m.name));
  const glasses = meshes.filter(m => /^spectacles_/.test(m.name));
  const lashMesh = actor.body.hair?.face ?? null, card = lashMesh?.geometry?.attributes?.chiCard;
  const lashes = [], lashRoots = [];
  if (card) for (let i = 0; i < card.count; i++) if (Math.abs(card.getW(i) + 1.3) < 1e-3) { lashes.push(i); if (card.getY(i) === 0) lashRoots.push(i); }
  const f = headFrame(skin, scene);
  // T-4560. Even at time zero the person can rest on one leg. headFrame
  // and lidEdges use the bind pose. Carry their measuring frame with the
  // head so the plane separating left and right still bisects the face.
  // Leave the posed geometry, eye pivots and limits untouched.
  const R = restMatrix(skin, scene);
  const sk = skin.skeleton, h = sk.bones.findIndex(b => b.name === 'head');
  const faceWorld = sk.bones[h].matrixWorld.clone().multiply(sk.boneInverses[h])
    .multiply(skin.bindMatrix).multiply(R.clone().invert());
  const bones = Object.fromEntries(['eye_l', 'eye_r', 'head'].map(n => [n, scene.getObjectByName(n)]));
  // The life layer's frame (human-life.js bind): up, right from the left hip to the right.
  const sceneInv = scene.getWorldQuaternion(new THREE.Quaternion()).invert(), sceneInvM = scene.matrixWorld.clone().invert();
  const atB = n => scene.getObjectByName(n).getWorldPosition(v3()).applyMatrix4(sceneInvM);
  const up = new THREE.Vector3(0, 1, 0), right = atB('thigh_r').sub(atB('thigh_l')).projectOnPlane(up).normalize();
  const eyes = {};
  for (const [name, side] of [['eye_l', 1], ['eye_r', -1]]) {
    const b = bones[name];
    if (!b) continue;
    const q = sceneInv.clone().multiply(b.getWorldQuaternion(new THREE.Quaternion())).invert();
    const fw = scene.userData.chiEyeForward?.[name];
    const d = fw ? new THREE.Vector3(...fw).transformDirection(scene.matrix) : null;
    // The fitted iris axis, carried in the bone's own frame so it turns with the globe.
    const local = fw ? new THREE.Vector3(...fw).transformDirection(faceWorld).applyQuaternion(b.getWorldQuaternion(new THREE.Quaternion()).invert()) : null;
    eyes[name] = { side, bone: b, base: b.quaternion.clone(), up: up.clone().applyQuaternion(q), right: right.clone().applyQuaternion(q),
      home: d ? { yaw: Math.atan2(d.x, d.z), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)) } : null, local };
  }
  // The skin round the eyes: triangles with a corner within 3.5 cm of either eye bone.
  const centres = Object.values(eyes).map(e => e.bone.getWorldPosition(v3()));
  if (centres.length === 2) {
    const midpoint = centres[0].clone().lerp(centres[1], .5);
    assert(midpoint.distanceTo(f.o.clone().applyMatrix4(faceWorld)) < .0001,
      'T-4560: the measuring frame follows the eye midpoint within 0.1 mm');
  }
  const sp = posed(skin), I = skin.geometry.index.array, near = [], used = new Set();
  for (let t = 0; t < I.length; t += 3) {
    const tri = [I[t], I[t + 1], I[t + 2]];
    if (tri.some(i => centres.some(c => c.distanceTo(v3().fromArray(sp, 3 * i)) < EYE_SKIN_M))) { near.push(...tri); tri.forEach(i => used.add(i)); }
  }
  const skinIds = [...used].sort((a, b) => a - b), slot = new Map(skinIds.map((v, k) => [v, k]));
  const skinTris = Uint32Array.from(near, i => slot.get(i));
  // The lids' margins (lidEdges, in the metric bind pose), as skin slots.
  const P = new Float32Array(skin.geometry.attributes.position.count * 3);
  for (let i = 0; i < P.length / 3; i++) v3().fromBufferAttribute(skin.geometry.attributes.position, i).applyMatrix4(R).toArray(P, 3 * i);
  const rims = f ? lidEdges({ P, index: I, count: P.length / 3 }, f).filter(e => slot.has(e.a) && slot.has(e.b)) : [];
  // The rest lid as humans.js composes it.
  const rest = actor.variation?.photoFace?.eyes?.lid_rest ?? restingLid(actor.variation?.age);
  const faces = actor.body.faces;
  const blinks = faces.some(m => m.morphTargetDictionary?.eyeBlinkLeft !== undefined);
  return { faceWorld, inv: faceWorld.clone().invert(), scene, skin, skinIds, slot, skinTris, rims, parts, hats, glasses, lashMesh, lashes, lashRoots, eyes, f, rest, blinks, frame: f };
}

/** Turn each eye as human-life.js does: yaw, then pitch less home pitch, then less home yaw. */
function aim(E, yaw, pitch) {
  const qa = new THREE.Quaternion();
  for (const e of Object.values(E.eyes)) {
    e.bone.quaternion.copy(e.base);
    e.bone.quaternion.multiply(qa.setFromAxisAngle(e.up, yaw * DEG));
    e.bone.quaternion.multiply(qa.setFromAxisAngle(e.right, pitch * DEG - (e.home?.pitch ?? 0)));
    if (e.home) e.bone.quaternion.multiply(qa.setFromAxisAngle(e.up, -e.home.yaw));
  }
  E.scene.updateMatrixWorld(true);
  return pitch < 0 ? Math.min(EYE.follow_hi, -2 * pitch * DEG * EYE.follow_down) : Math.max(EYE.follow_lo, -2 * pitch * DEG * EYE.follow);
}
const composed = (natural, rest) => {
  const at = Math.min(EYE.lid_hi, Math.max(EYE.lid_lo, rest));
  return natural + (1 - natural) * at;
};

/** Pose every surface the readings use, once per look. */
function snapshot(E) {
  const S = { skin: posed(E.skin, E.skinIds), eyes: {} };
  for (const [k, list] of Object.entries(E.parts)) {
    S[k] = list.map(m => ({ m, P: posed(m), I: m.geometry.index?.array ?? Uint32Array.from({ length: m.geometry.attributes.position.count }, (_, i) => i) }));
  }
  for (const [name, e] of Object.entries(E.eyes)) {
    const c = e.bone.getWorldPosition(v3()), axis = e.local ? e.local.clone().applyQuaternion(e.bone.getWorldQuaternion(new THREE.Quaternion())).normalize() : null;
    S.eyes[name] = { c, axis, side: e.side };
  }
  // Each eye's own skin: triangles with a corner within 3.5 cm of its centre, posed.
  for (const eye of Object.values(S.eyes)) {
    const T = E.skinTris, K = S.skin, c = eye.c, own = [];
    for (let k = 0; k < T.length; k += 3) {
      for (let j = 0; j < 3; j++) {
        const i = 3 * T[k + j];
        if ((K[i] - c.x) ** 2 + (K[i + 1] - c.y) ** 2 + (K[i + 2] - c.z) ** 2 < EYE_SKIN_M ** 2) { own.push(T[k], T[k + 1], T[k + 2]); break; }
      }
    }
    eye.tris = Uint32Array.from(own);
  }
  S.lash = E.lashes.length ? posed(E.lashMesh, E.lashes) : null;
  S.lashRoot = E.lashRoots.length ? posed(E.lashMesh, E.lashRoots) : null;
  S.glasses = E.glasses.map(m => posed(m));
  S.hats = E.hats.map(m => posed(m));
  return S;
}

/** Which side of the face a world point is on: +1 the body's left eye, -1 its right. */
const sideOf = (E, p) => {
  const M = E.inv.elements, x = p[0], y = p[1], z = p[2];
  const lx = M[0] * x + M[4] * y + M[8] * z + M[12] - E.f.o.x, ly = M[1] * x + M[5] * y + M[9] * z + M[13] - E.f.o.y, lz = M[2] * x + M[6] * y + M[10] * z + M[14] - E.f.o.z;
  return Math.sign(lx * E.f.x.x + ly * E.f.x.y + lz * E.f.x.z) || 1;
};

function globeOf(E, S, name) {
  S.globes ??= {};
  if (S.globes[name]) return S.globes[name];
  const side = S.eyes[name].side;
  const P = Float32Array.from(S.sclera.flatMap(s => Array.from(s.P)));
  return (S.globes[name] = sphereFit(P, i => sideOf(E, [P[3 * i], P[3 * i + 1], P[3 * i + 2]]) === side));
}

/** clip: the deepest any eye vertex of `kind` stands outside the skin (metres), front half only. */
function clipDepth(E, S, name, kind, globe) {
  const eye = S.eyes[name], c = [eye.c.x, eye.c.y, eye.c.z], fw = eye.axis ?? E.f.z;
  let worst = 0, count = 0;
  // Only skin within reach of a segment from the centre can be crossed by one.
  const K = S.skin, reach = (globe.r * 1.6) ** 2, T = [];
  for (let k = 0; k < eye.tris.length; k += 3) {
    const tri = [eye.tris[k], eye.tris[k + 1], eye.tris[k + 2]].map(i => at3(K, i));
    if (tri.some(q => (q[0] - c[0]) ** 2 + (q[1] - c[1]) ** 2 + (q[2] - c[2]) ** 2 < reach)) T.push(tri);
  }
  for (const { P } of S[kind]) for (let i = 0; i < P.length; i += 3) {
    const p = [P[i], P[i + 1], P[i + 2]], d = [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
    const len = Math.hypot(...d);
    if (len > globe.r * 1.6 || (d[0] * fw.x + d[1] * fw.y + d[2] * fw.z) <= 0) continue;   // the other eye, or the back half
    let t = Infinity;
    for (const [a, b, q] of T) {
      const h = segTri(c, d, a, b, q);
      if (h < t) t = h;
    }
    if (t < Infinity) { worst = Math.max(worst, (1 - t) * len); count++; }
  }
  return { worst, count };
}

/** A z-buffer of one eye and the skin round it, seen from `cam`; returns the sample tallies. */
function raster(E, S, name, cam, open) {
  const eye = S.eyes[name], target = eye.c, fwd = target.clone().sub(cam).normalize();
  const rightV = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize(), upV = new THREE.Vector3().crossVectors(rightV, fwd);
  const px = 2 * Math.tan(VIEW.fov / 2 * DEG) / VIEW.lines / VIEW.ss;   // a sample's pitch, in tangent units
  const proj = p => { const dx = p[0] - cam.x, dy = p[1] - cam.y, dz = p[2] - cam.z, z = dx * fwd.x + dy * fwd.y + dz * fwd.z;
    return [(dx * rightV.x + dy * rightV.y + dz * rightV.z) / z / px, (dx * upV.x + dy * upV.y + dz * upV.z) / z / px, z]; };
  // The region: this eye's lid margin, projected, and 3 pixels round it.
  const rim = E.rims.filter(e => (e.side > 0) === (eye.side > 0)).flatMap(e => [E.slot.get(e.a), E.slot.get(e.b)]);
  const slots = [...new Set(rim)].filter(s => s !== undefined), R2 = slots.map(s => proj(at3(S.skin, s)));
  if (R2.length < 6) return null;
  const pad = 3 * VIEW.ss, x0 = Math.floor(Math.min(...R2.map(q => q[0]))) - pad, x1 = Math.ceil(Math.max(...R2.map(q => q[0]))) + pad;
  const y0 = Math.floor(Math.min(...R2.map(q => q[1]))) - pad, y1 = Math.ceil(Math.max(...R2.map(q => q[1]))) + pad;
  const W = x1 - x0 + 1, H = y1 - y0 + 1, depth = new Float64Array(W * H).fill(Infinity), kind = new Uint8Array(W * H);
  // The nearest skin alone, to tell an eye drawn over the lid's front from one seen through the opening.
  const skinDepth = new Float64Array(W * H).fill(Infinity), skinKind = new Uint8Array(W * H);
  // 1 skin front, 2 skin back, 3 sclera, 4 iris, 5 pupil.
  const draw = (a, b, c, k, faceTest) => {
    const A = proj(a), B = proj(b), C = proj(c);
    if (A[2] <= 0 || B[2] <= 0 || C[2] <= 0) return;
    const area = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]);
    if (Math.abs(area) < 1e-12) return;
    let id = k;
    if (faceTest) {   // front: counter-clockwise on screen (y up), as three draws FrontSide
      id = area > 0 ? 1 : 2;
    }
    const sx0 = Math.max(x0, Math.ceil(Math.min(A[0], B[0], C[0]) - .5)), sx1 = Math.min(x1, Math.floor(Math.max(A[0], B[0], C[0]) + .5));
    const sy0 = Math.max(y0, Math.ceil(Math.min(A[1], B[1], C[1]) - .5)), sy1 = Math.min(y1, Math.floor(Math.max(A[1], B[1], C[1]) + .5));
    for (let y = sy0; y <= sy1; y++) for (let x = sx0; x <= sx1; x++) {
      const qx = x + .5, qy = y + .5;
      const w0 = ((B[0] - qx) * (C[1] - qy) - (C[0] - qx) * (B[1] - qy)) / area;
      const w1 = ((C[0] - qx) * (A[1] - qy) - (A[0] - qx) * (C[1] - qy)) / area;
      const w2 = 1 - w0 - w1;
      if (w0 < 0 || w1 < 0 || w2 < 0) continue;
      const z = 1 / (w0 / A[2] + w1 / B[2] + w2 / C[2]), at = (y - y0) * W + (x - x0);
      if (z < depth[at]) { depth[at] = z; kind[at] = id; }
      if (faceTest && z < skinDepth[at]) { skinDepth[at] = z; skinKind[at] = id; }
    }
  };
  const T = eye.tris, K = S.skin;
  for (let k = 0; k < T.length; k += 3) draw(at3(K, T[k]), at3(K, T[k + 1]), at3(K, T[k + 2]), 1, true);
  const mine = p => (sideOf(E, p) > 0) === (eye.side > 0);
  for (const [kname, id] of [['sclera', 3], ['iris', 4], ['pupil', 5]]) for (const { P, I } of S[kname]) {
    for (let t = 0; t < I.length; t += 3) {
      const a = at3(P, I[t]), b = at3(P, I[t + 1]), c = at3(P, I[t + 2]);
      if (!mine(a)) continue;
      draw(a, b, c, id, false);
    }
  }
  // Inside the opening: the margin polygon (ordered round its centre), in samples.
  const cx = R2.reduce((s, q) => s + q[0], 0) / R2.length, cy = R2.reduce((s, q) => s + q[1], 0) / R2.length;
  const poly = R2.map(q => [q[0], q[1], Math.atan2(q[1] - cy, q[0] - cx)]).sort((a, b) => a[2] - b[2]);
  const inside = (x, y) => { let s = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) s = !s; } return s; };
  if (process.env.EYE_SEAT_MAP && raster.want?.(cam) && raster.maps-- > 0) {
    const ch = ' .#sip';
    for (let y = H - 1; y >= 0; y -= 2) { let line = ''; for (let x = 0; x < W; x++) line += inside(x + x0 + .5, y + y0 + .5) && !kind[y * W + x] ? '?' : ch[kind[y * W + x]]; console.log(line); }
  }
  const tally = { eye: 0, back: 0, empty: 0, pupil: 0, iris: 0, opening: 0, over: 0 };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = kind[y * W + x];
    if (k >= 3) tally.eye++;
    if (k === 5) tally.pupil++;
    if (k === 4) tally.iris++;
    // Poke-through: the eye drawn in front of the lid's own outer skin, within 3 mm of it (the
    // socket's skin behind an open eye lies further back than that).
    if (k >= 3 && skinKind[y * W + x] === 1 && skinDepth[y * W + x] - depth[y * W + x] < .003) tally.over++;
    // See-through is read inside the lid margin only: outside it the candidate skin (6 cm
    // round each eye) is cut off, and a ray past its edge proves nothing about the eye.
    if (inside(x + x0 + .5, y + y0 + .5)) { tally.opening++; if (k === 0) tally.empty++; if (k === 2) tally.back++; }
  }
  return tally;
}

raster.maps = Number(process.env.EYE_SEAT_MAP) || 0;

/** A posed point in the face's frame, less its origin: [x, y] (x to the body's left). */
function faceXY(E, P, i) {
  const M = E.inv.elements, x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2];
  const lx = M[0] * x + M[4] * y + M[8] * z + M[12] - E.f.o.x, ly = M[1] * x + M[5] * y + M[9] * z + M[13] - E.f.o.y, lz = M[2] * x + M[6] * y + M[10] * z + M[14] - E.f.o.z;
  return [lx * E.f.x.x + ly * E.f.x.y + lz * E.f.x.z, lx * E.f.y.x + ly * E.f.y.y + lz * E.f.y.z];
}
/**
 * T-4298, round 9: the white left between the iris and each end of the opening, straight on
 * (human-skin.js openingGaps), the lids open as humans.js sets them for the look, across a sweep
 * to the face's limits: yaw lo..hi in fifths, pitch -32 (EYE.down), 0, 18. Returns the least (metres); the
 * figure gets the least at each end, nasal (towards the nose) and temporal, and where.
 */
function cornerSweep(E, actor, lo, hi, fig) {
  let least = Infinity;
  fig.corner_mm = { nasal: Infinity, temporal: Infinity, nasal_tilted: Infinity, temporal_tilted: Infinity };
  for (let k = 0; k <= 5; k++) for (const pitch of [-EYE.down, 0, EYE.pitch]) {
    const yaw = lo + (hi - lo) * k / 5, follow = aim(E, yaw, pitch);
    if (E.blinks) actor.blinkFace(composed(0, E.rest + follow));
    E.scene.updateMatrixWorld(true);
    const S = snapshot(E);
    for (const [name, eye] of Object.entries(S.eyes)) {
      const iris = [];
      for (const { P } of S.iris) for (let i = 0; i < P.length / 3; i++) if ((sideOf(E, at3(P, i)) > 0) === (eye.side > 0)) iris.push(faceXY(E, P, i));
      const rim = E.rims.filter(e => (e.side > 0) === (eye.side > 0)).map(e => [faceXY(E, S.skin, E.slot.get(e.a)), faceXY(E, S.skin, E.slot.get(e.b))]);
      const c = faceXY(E, [eye.c.x, eye.c.y, eye.c.z], 0), g = openingGaps(iris, rim, c[0], c[1]);
      if (!g) continue;
      // The nose is towards -x for the body's left eye, +x for its right.
      const nasal = eye.side > 0 ? g.minus : g.plus, temporal = eye.side > 0 ? g.plus : g.minus;
      const tag = `${name} yaw ${yaw.toFixed(1)} pitch ${pitch}`;
      // Level (pitch 0) is the corner itself; looking down, the lid follows the eye down
      // (lidFollow) and covers the iris's top towards the corner too, which is read apart.
      const level = pitch === 0, at = `${fig.person ?? fig.asset}/lod${fig.lod} ${tag}`;
      for (const [end, w] of [['nasal', nasal], ['temporal', temporal]]) {
        if (w === null) continue;
        const key = level ? end : `${end}_tilted`;
        if (w < fig.corner_mm[key]) { fig.corner_mm[key] = w; fig.corner_mm[`${key}_at`] = tag; }
        if (level) { note(`corner_${end}_m`, w, at, Math.min); least = Math.min(least, w); }
        else note(pitch > 0 ? 'corner_tilted_m' : 'corner_down_m', w, at, Math.min);
      }
    }
  }
  for (const end of ['nasal', 'temporal', 'nasal_tilted', 'temporal_tilted']) fig.corner_mm[end] = Number.isFinite(fig.corner_mm[end]) ? +(fig.corner_mm[end] * 1e3).toFixed(2) : null;
  return least;
}
// ---------------------------------------------------------------- the readings
const report = { ticket: 'T-4298', gates: GATE, eye_limits: EYE, view: VIEW, figures: [] };
const fresh = () => ({ retract_m: 0, seat_m: 0, iris_clip_m: 0, globe_clip_m: 0, leak_open: 0, leak_shut: 0, shut_eye: 0, poke_samples: 0, shut_gap_m: 0, lash_in_globe_m: 0, lash_root_m: 0,
  glasses_m: Infinity, hat_globe_m: Infinity, contact_open_m: [Infinity, -Infinity], contact_shut_m: [Infinity, -Infinity], iris_proud_m: -Infinity,
  pupil_behind_m: -Infinity, pupil_hidden: 0, corner_m: Infinity, corner_nasal_m: Infinity, corner_temporal_m: Infinity, corner_tilted_m: Infinity, corner_down_m: Infinity, corner_floor_m: Infinity, down_iris_share: Infinity, down_pupil_share: Infinity });
// The levels a face is read closely at (LOD0, LOD1) and the far ones, each its own worst; the
// CI fixture body (c4d_fixture: no shipped person wears it) is read and reported, never gated.
const WORST = { near: fresh(), far: fresh(), fixture: fresh() }, WHERE = { near: {}, far: {}, fixture: {} };
let worst = WORST.near, where = WHERE.near;
const note = (key, value, label, better = Math.max) => { const was = worst[key]; worst[key] = better(was, value); if (worst[key] !== was) where[key] = label; };
const started = performance.now();
const gltfs = new Map();
for (const who of people) {
  for (const lod of LODS) {
    const file = `${who.asset}.lod${lod}.glb`;
    const gltf = await loader.parseAsync(geometryOnly(await read(file)), '');
    const actor = buildFigure(gltf, who, lod), E = bindEyes(actor);
    const label = `${who.person ?? who.asset}/lod${lod}`;
    if (!E.skin || !E.parts.sclera.length || !Object.keys(E.eyes).length) { actor.dispose(); continue; }
    const band = /fixture/.test(who.asset) ? 'fixture' : lod <= 1 ? 'near' : 'far';
    worst = WORST[band]; where = WHERE[band];
    const fig = { asset: who.asset, band, person: who.person, lod, lashes: E.lashes.length, spectacles: E.glasses.length > 0, hats: E.hats.length, blinks: E.blinks, looks: [] };
    report.figures.push(fig);
    // T-4298: the lids' lines the eye's shade is fitted to (human-skin.js fitLidShade), read off this face.
    fig.lid_lines = (() => { let l = null; actor.root.traverse(o => { l ??= o.userData?.chiEyeLidLines ?? null; }); return l; })();
    // T-4298: the open lid seated outside its globe (human-skin.js seatOpenLids) and how far the
    // globe draws back through a blink (eyeRetraction), read off this face.
    fig.lid_seat = E.skin.geometry.userData.chiLidSeat ?? null;
    fig.retract_mm = actor.body.retract ? +(Math.max(...actor.body.retract.eyes.flatMap(e => Array.from(e.table))) * 1e3).toFixed(3) : 0;
    note('retract_m', fig.retract_mm / 1e3, label);
    // The looks: nine targets; at each the open lid, half shut and full shut where it blinks;
    // and the widest lid (surprise) straight ahead.
    const looks = [];
    const fitted = (() => { let l = null; actor.root.traverse(o => { l ??= o.userData?.chiEyeYawLimits ?? null; }); return l; })();
    const lims = Object.values(fitted ?? {});
    const lo = YAW_FIXED ? -YAW_FIXED : lims.length ? Math.max(...lims.map(l => l[0])) / DEG : -EYE.yaw;
    const hi = YAW_FIXED ? YAW_FIXED : lims.length ? Math.min(...lims.map(l => l[1])) / DEG : EYE.yaw;
    fig.yaw_limits_deg = [+lo.toFixed(2), +hi.toFixed(2)];
    fig.eye_yaw_limits_deg = fitted ? Object.fromEntries(Object.entries(fitted).map(([k, l]) => [k, l.map(x => +(x / DEG).toFixed(2))])) : null;
    if (lod <= 1) {
      const floored = !YAW_FIXED && Math.min(-lo, hi) <= GAZE_FIT.floor_deg + 1e-3;
      note(floored ? 'corner_floor_m' : 'corner_m', cornerSweep(E, actor, lo, hi, fig), label, Math.min);
    }
    for (const yaw of [lo, 0, hi]) for (const pitch of [-EYE.down, 0, EYE.pitch]) {
      looks.push({ yaw, pitch, lid: 'open' });
      if (E.blinks) looks.push({ yaw, pitch, lid: 'half' }, { yaw, pitch, lid: 'shut' });
    }
    if (E.blinks) looks.push({ yaw: 0, pitch: 0, lid: 'wide' });
    // Lash roots' lid skin: the skin triangles within 1 cm of each root, open and straight
    // ahead, and the root's distance to that surface; at full shut it should be no further.
    let rootSkin = null;
    for (const look of looks.slice(0, LOOKS_MAX)) {
      const t0 = performance.now();
      const follow = aim(E, look.yaw, look.pitch);
      const openW = composed(0, E.rest + follow);
      const w = look.lid === 'open' ? openW : look.lid === 'half' ? composed(.5, E.rest + follow) : look.lid === 'shut' ? 1 : EYE.lid_lo;
      if (E.blinks) actor.blinkFace(w);
      E.scene.updateMatrixWorld(true);
      const S = snapshot(E), row = { ...look, w: +w.toFixed(3), eyes: {} };
      const tag = `${label} ${look.lid} yaw ${look.yaw} pitch ${look.pitch}`;
      if (S.lashRoot && !rootSkin && look.lid === 'open' && look.yaw === 0 && look.pitch === 0) {
        rootSkin = [];
        const all = Object.values(S.eyes).flatMap(e => Array.from(e.tris));
        for (let r = 0; r < S.lashRoot.length; r += 3) {
          const p = at3(S.lashRoot, r / 3), T = [];
          for (let k = 0; k < all.length; k += 3) if ([0, 1, 2].some(j => Math.hypot(...at3(S.skin, all[k + j]).map((x, i) => x - p[i])) < .01)) T.push(all[k], all[k + 1], all[k + 2]);
          rootSkin.push([T, skinDist(S.skin, p, T)]);
        }
      }
      for (const name of Object.keys(E.eyes)) {
        const globe = globeOf(E, S, name), eye = S.eyes[name];
        const r = { r_mm: +(globe.r * 1e3).toFixed(2), seat_mm: +(globe.c.distanceTo(eye.c) * 1e3).toFixed(3) };
        note('seat_m', globe.c.distanceTo(eye.c), `${tag} ${name}`);
        // Clipping through the skin.
        const ic = ['iris', 'pupil'].map(k => clipDepth(E, S, name, k, globe)), gc = clipDepth(E, S, name, 'sclera', globe);
        r.iris_clip_mm = +(Math.max(ic[0].worst, ic[1].worst) * 1e3).toFixed(3); r.globe_clip_mm = +(gc.worst * 1e3).toFixed(3);
        note('iris_clip_m', Math.max(ic[0].worst, ic[1].worst), `${tag} ${name}`);
        note('globe_clip_m', gc.worst, `${tag} ${name}`);
        // Iris and pupil within the globe's sphere; the pupil in front of its iris.
        if (look.lid === 'open' && look.yaw === 0 && look.pitch === 0) {
          const radial = kind => S[kind].flatMap(({ P }) => { const out = []; for (let i = 0; i < P.length; i += 3) { const p = v3().fromArray(P, i); if ((sideOf(E, [P[i], P[i + 1], P[i + 2]]) > 0) === (eye.side > 0)) out.push(p.distanceTo(globe.c) - globe.r); } return out; });
          const ir = radial('iris'), pr = radial('pupil');
          const axis = eye.axis ?? E.f.z, along = kind => S[kind].flatMap(({ P }) => { const out = []; for (let i = 0; i < P.length; i += 3) { if ((sideOf(E, [P[i], P[i + 1], P[i + 2]]) > 0) === (eye.side > 0)) out.push(v3().fromArray(P, i).sub(globe.c).dot(axis)); } return out; });
          const ia = along('iris'), pa = along('pupil');
          if (ir.length) { r.iris_proud_mm = +(Math.max(...ir) * 1e3).toFixed(3); note('iris_proud_m', Math.max(...ir), `${tag} ${name}`); r.iris_depth_mm = +((globe.r - Math.max(...ia)) * 1e3).toFixed(3); }
          if (pa.length && ia.length) {
            // The pupil's centre against the iris's innermost ring: positive = the pupil behind it.
            const pupilFront = Math.max(...pa), irisInner = ia.slice().sort((a, b) => b - a)[0];
            r.pupil_ahead_mm = +((pupilFront - irisInner) * 1e3).toFixed(3);
            note('pupil_behind_m', irisInner - pupilFront, `${tag} ${name}`);
          }
          if (pr.length) r.pupil_proud_mm = +(Math.max(...pr) * 1e3).toFixed(3);
        }
        // Lid margin against the globe: + standing off, - the globe through it.
        const rimSlots = [...new Set(E.rims.filter(e => (e.side > 0) === (eye.side > 0) && e.across > .1 && e.across < .9).flatMap(e => [e.a, e.b]))].map(a => E.slot.get(a));
        if (rimSlots.length) {
          const off = rimSlots.map(s => v3().fromArray(S.skin, 3 * s).distanceTo(globe.c) - globe.r);
          const lo = Math.min(...off), hi = Math.max(...off);
          r.contact_mm = [+(lo * 1e3).toFixed(3), +(hi * 1e3).toFixed(3)];
          const key = look.lid === 'shut' ? 'contact_shut_m' : 'contact_open_m';
          worst[key] = [Math.min(worst[key][0], lo), Math.max(worst[key][1], hi)];
        }
        // The shut lids' remaining gap across the opening.
        if (look.lid === 'shut') {
          const fy = E.f.y.clone().transformDirection(E.faceWorld), fx = E.f.x.clone().transformDirection(E.faceWorld), o = E.f.o.clone().applyMatrix4(E.faceWorld);
          const line = upper => E.rims.filter(e => (e.side > 0) === (eye.side > 0) && e.upper === upper).flatMap(e => [e.a, e.b])
            .map(a => { const p = v3().fromArray(S.skin, 3 * E.slot.get(a)).sub(o); return [Math.abs(p.dot(fx)), p.dot(fy)]; }).sort((a, b) => a[0] - b[0]);
          const U = line(true), D = line(false);
          if (U.length > 3 && D.length > 3) {
            const lo = Math.max(U[0][0], D[0][0]), hi = Math.min(U.at(-1)[0], D.at(-1)[0]);
            const y = (L, x) => { for (let i = 1; i < L.length; i++) if (x <= L[i][0]) { const t = (x - L[i - 1][0]) / Math.max(1e-9, L[i][0] - L[i - 1][0]); return L[i - 1][1] + t * (L[i][1] - L[i - 1][1]); } return L.at(-1)[1]; };
            let gap = 0;
            for (let k = 1; k < 20; k++) { const x = lo + k / 20 * (hi - lo); gap = Math.max(gap, y(U, x) - y(D, x)); }
            r.shut_gap_mm = +(gap * 1e3).toFixed(3);
            note('shut_gap_m', gap, `${tag} ${name}`);
          }
        }
        // Leaks, from nine viewpoints at each level's own distances (VIEW.distances).
        if (lod <= 1 && (look.lid === 'open' || look.lid === 'shut' || look.lid === 'wide')) {
          const mid = Object.values(S.eyes).reduce((a, e) => a.add(e.c), v3()).multiplyScalar(1 / Object.keys(S.eyes).length);
          const fz = E.f.z.clone().transformDirection(E.faceWorld), fy = E.f.y.clone().transformDirection(E.faceWorld);
          const leaks = { open: 0, shut: 0, over: 0, pupil_min: Infinity, kinds: { eye: 0, back: 0, empty: 0 }, worstView: null, worstN: 0 };
          for (const dist of VIEW.distances[lod]) for (const vy of VIEW.yaw) for (const vp of VIEW.pitch) {
            const dir = fz.clone().applyAxisAngle(fy, vy * DEG);
            dir.applyAxisAngle(new THREE.Vector3().crossVectors(fy, dir).normalize(), -vp * DEG);
            const cam = mid.clone().addScaledVector(dir, dist);
            raster.want = () => process.env.EYE_SEAT_FOCUS === `${look.lid},${look.yaw},${look.pitch},${dist},${vy},${vp},${name}`;
            const t = raster(E, S, name, cam, look.lid !== 'shut');
            if (!t) continue;
            const n = look.lid === 'shut' ? t.eye + t.back + t.empty : t.back + t.empty;
            if (look.lid === 'shut') { leaks.shut += n; leaks.kinds.eye += t.eye; } else leaks.open += n;
            leaks.kinds.back += t.back; leaks.kinds.empty += t.empty; leaks.over = Math.max(leaks.over, t.over);
            if (n > leaks.worstN) { leaks.worstN = n; leaks.worstView = `${dist} m, view ${vy}/${vp}`; }
            if (look.lid === 'open' && vy === 0 && vp === 0 && look.yaw === 0 && look.pitch === 0) leaks.pupil_min = Math.min(leaks.pupil_min, t.pupil);
            // T-4298, round 12: straight on from the nearest distance, how much of the iris and pupil
            // the open lids leave in sight, level and looking down (read against each other below).
            if (look.lid === 'open' && vy === 0 && vp === 0 && look.yaw === 0 && dist === VIEW.distances[lod][0]) r.front = { iris: t.iris, pupil: t.pupil };
          }
          r.leak_samples = look.lid === 'shut' ? leaks.shut : leaks.open;
          r.poke_samples = leaks.over;   // the most in any one view
          note('poke_samples', leaks.over, `${tag} ${name}`);
          if (r.leak_samples) r.leak_kinds = { ...leaks.kinds, view: leaks.worstView };
          note(look.lid === 'shut' ? 'leak_shut' : 'leak_open', r.leak_samples, `${tag} ${name}`);
          if (look.lid === 'shut') note('shut_eye', leaks.kinds.eye, `${tag} ${name}`);
          if (lod === 0 && Number.isFinite(leaks.pupil_min)) {   // at LOD1's 8 m a pupil is under a pixel
            r.pupil_samples_front = leaks.pupil_min; if (leaks.pupil_min === 0) worst.pupil_hidden++; }
        }
        row.eyes[name] = r;
      }
      // Lashes: never inside a globe; roots stay on their lid.
      if (S.lash) {
        let deepest = 0;
        for (const name of Object.keys(E.eyes)) {
          const globe = globeOf(E, S, name);
          for (let i = 0; i < S.lash.length; i += 3) deepest = Math.max(deepest, globe.r - v3().fromArray(S.lash, i).distanceTo(globe.c));
        }
        row.lash_in_globe_mm = +(deepest * 1e3).toFixed(3);
        note('lash_in_globe_m', deepest, tag);
        if (rootSkin && look.lid === 'shut') {
          let drift = 0;
          rootSkin.forEach(([T, d0], k) => { if (T.length) drift = Math.max(drift, skinDist(S.skin, at3(S.lashRoot, k), T) - d0); });
          row.lash_root_drift_mm = +(drift * 1e3).toFixed(3);
          note('lash_root_m', drift, tag);
        }
      }
      // Spectacles: clear of the globes and of every lash.
      if (S.glasses.length) {
        let near = Infinity;
        for (const name of Object.keys(E.eyes)) {
          const globe = globeOf(E, S, name);
          for (const G of S.glasses) for (let i = 0; i < G.length; i += 3) near = Math.min(near, v3().fromArray(G, i).distanceTo(globe.c) - globe.r);
        }
        if (S.lash) for (const G of S.glasses) for (let i = 0; i < G.length; i += 3) for (let j = 0; j < S.lash.length; j += 3)
          near = Math.min(near, Math.hypot(G[i] - S.lash[j], G[i + 1] - S.lash[j + 1], G[i + 2] - S.lash[j + 2]));
        row.glasses_clear_mm = +(near * 1e3).toFixed(3);
        note('glasses_m', near, tag, Math.min);
      }
      // Hats: nothing inside a globe.
      if (S.hats.length) {
        let near = Infinity;
        for (const name of Object.keys(E.eyes)) {
          const globe = globeOf(E, S, name);
          for (const G of S.hats) for (let i = 0; i < G.length; i += 3) near = Math.min(near, v3().fromArray(G, i).distanceTo(globe.c) - globe.r);
        }
        row.hat_clear_mm = +(near * 1e3).toFixed(3);
        note('hat_globe_m', near, tag, Math.min);
      }
      fig.looks.push(row);
      if (process.env.EYE_SEAT_DEBUG) console.log(tag, (performance.now() - t0).toFixed(0), 'ms', JSON.stringify(row));
    }
    // T-4298, round 12: looking down to EYE.down with the lids following (lidFollow), the share of
    // the level look's iris and pupil still in sight straight on (LOD0, 1 m). Round 11's lid
    // follow (.4 of the eyes' pitch, to .36 of a blink) left about half of each iris and no pupil.
    if (lod === 0) {
      const at = pitch => fig.looks.find(l => l.lid === 'open' && l.yaw === 0 && l.pitch === pitch);
      const level = at(0), down = at(-EYE.down);
      if (level && down) for (const name of Object.keys(level.eyes)) {
        const a = level.eyes[name]?.front, b = down.eyes[name]?.front;
        if (!a?.iris || !b) continue;
        const iris = b.iris / a.iris, pupil = a.pupil ? b.pupil / a.pupil : 1;
        (fig.down_share ??= {})[name] = { iris: +iris.toFixed(3), pupil: +pupil.toFixed(3) };
        note('down_iris_share', iris, `${label} ${name}`, Math.min);
        note('down_pupil_share', pupil, `${label} ${name}`, Math.min);
      }
    }
    actor.dispose();
    console.log(`${label}: ${fig.looks.length} looks, lashes ${E.lashes.length}, spectacles ${fig.spectacles}, hats ${E.hats.length}, blinks ${E.blinks}`);
  }
}
const mm = x => Array.isArray(x) ? x.map(mm) : +(x * 1e3).toFixed(3);
const shown = w => Object.fromEntries(Object.entries(w).map(([k, v]) => [k, /_m$/.test(k) ? mm(v) : v]));
report.worst = Object.fromEntries(Object.entries(WORST).map(([b, w]) => [b, shown(w)]));
report.where = WHERE;
report.seconds = +((performance.now() - started) / 1e3).toFixed(1);
console.log(JSON.stringify({ worst: report.worst, where: WHERE }, null, 1));
if (JSON_OUT) await fs.writeFile(JSON_OUT, JSON.stringify(report, null, 1));

// The gate.
const fail = [];
for (const [band, gate] of Object.entries(GATE)) {
  const w = WORST[band], at = key => WHERE[band][key] ?? '-';
  if (!report.figures.some(f => f.band === band)) continue;
  const most = (key, limit = gate[key]) => { if (limit !== undefined && w[key] > limit + 1e-9) fail.push(`${band} ${key} ${w[key]} > ${limit} (${at(key)})`); };
  for (const key of ['seat_m', 'shut_eye', 'shut_gap_m', 'leak_shut', 'leak_open', 'iris_clip_m', 'globe_clip_m', 'poke_samples', 'iris_proud_m', 'lash_in_globe_m', 'lash_root_m', 'pupil_hidden', 'retract_m']) most(key);
  if (gate.contact_shut_min_m !== undefined && Number.isFinite(w.contact_shut_m[0]) && w.contact_shut_m[0] < gate.contact_shut_min_m)
    fail.push(`${band} shut lid margin ${mm(w.contact_shut_m[0])} mm inside its globe`);
  if (gate.contact_open_min_m !== undefined && Number.isFinite(w.contact_open_m[0]) && w.contact_open_m[0] < gate.contact_open_min_m)
    fail.push(`${band} open lid margin ${mm(w.contact_open_m[0])} mm inside its globe`);
  for (const [key, limit, what] of [['corner_m', gate.corner_min_m, 'level'], ['corner_floor_m', gate.corner_floor_min_m, 'level, at the floor'], ['corner_tilted_m', gate.corner_tilted_min_m, 'looking up'], ['corner_down_m', gate.corner_down_min_m, 'looking down']]) {
    if (limit !== undefined && Number.isFinite(w[key]) && w[key] < limit - 1e-9)
      fail.push(`${band} corner white ${mm(w[key])} mm < ${mm(limit)} (${what}; ${at(key)}; nasal ${at('corner_nasal_m')}, temporal ${at('corner_temporal_m')})`);
  }
  for (const [key, limit] of [['down_iris_share', gate.down_iris_share_min], ['down_pupil_share', gate.down_pupil_share_min]])
    if (limit !== undefined && Number.isFinite(w[key]) && w[key] < limit - 1e-9) fail.push(`${band} looking down ${EYE.down} deg: ${key} ${w[key].toFixed(3)} < ${limit} (${at(key)})`);
  if (gate.glasses_min_m !== undefined && w.glasses_m < gate.glasses_min_m) fail.push(`${band} spectacles ${mm(w.glasses_m)} mm from an eye or lash (${at('glasses_m')})`);
  if (gate.hat_min_m !== undefined && w.hat_globe_m < gate.hat_min_m) fail.push(`${band} a hat ${mm(w.hat_globe_m)} mm from a globe (${at('hat_globe_m')})`);
}
// What the gate covers must be there: blinking faces, lashes, spectacles and hats.
if (!picked.length) {
  const near = report.figures.filter(f => f.band === 'near');
  assert(near.filter(f => f.blinks).length >= 60, `blinking faces read at LOD0 and LOD1: ${near.filter(f => f.blinks).length}`);
  assert(near.some(f => f.lashes) && near.some(f => f.spectacles) && near.some(f => f.hats), 'lashes, spectacles and hats are all read');
  assert(near.filter(f => f.down_share).length >= 30, `the look down read straight on at LOD0: ${near.filter(f => f.down_share).length} faces`);
  const lined = near.filter(f => f.lid_lines);
  assert(lined.length >= near.length * .9, `the lids' lines are read on the near faces: ${lined.length} of ${near.length}`);
  for (const f of lined) assert(f.lid_lines.upper >= .22 && f.lid_lines.upper <= .62 && f.lid_lines.lower <= -.2 && f.lid_lines.lower >= -.62 && f.lid_lines.upper - f.lid_lines.lower > .5,
    `${f.person ?? f.asset}/lod${f.lod}: lid lines ${JSON.stringify(f.lid_lines)}`);
  report.lid_lines = { upper: [Math.min(...lined.map(f => f.lid_lines.upper)), Math.max(...lined.map(f => f.lid_lines.upper))], lower: [Math.min(...lined.map(f => f.lid_lines.lower)), Math.max(...lined.map(f => f.lid_lines.lower))] };
  console.log(`T-4298 lid lines on ${lined.length} near faces: upper ${report.lid_lines.upper.map(v => v.toFixed(2)).join('..')}, lower ${report.lid_lines.lower.map(v => v.toFixed(2)).join('..')} of the globe's radius`);
}
assert.deepEqual(fail, [], `T-4298 eye seat:\n  ${fail.join('\n  ')}`);
console.log(`T-4298 eyes seated in their lids: ${report.figures.length} figures (${new Set(report.figures.map(f => f.asset)).size} bodies, LOD ${LODS.join('/')}), ` +
  `shut lids show no eye, gap ${mm(WORST.near.shut_gap_m)} mm, no lash in a globe, spectacles and hats clear, ${report.seconds} s: PASS`);
