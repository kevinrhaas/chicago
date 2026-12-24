// SPDX-License-Identifier: GPL-3.0-or-later
// T-4310 (People H25): hanging cloth with weight, measured on real bodies on the CPU, without a
// renderer. Every hanging garment a role wears (a skirt, an apron, a coat's skirts, a livery coat,
// tails, a breechcloth) is driven by renderers/web/js/human-skirt.js as the town drives it (every
// parse pass of humans.js applied first, as tools/test_human_skirt.mjs does), through 20 repeats
// of each of five scripted transitions, at 30, 60 and 120 Hz:
//
//   start-stop  stand, set off to 1.4 m/s in 0.4 s, walk, stop dead in 0.15 s, settle
//   turn        set off, turn 90 degrees in 0.5 s while walking (left and right in turn), stop
//   stairs      three steps up a 17 cm riser (then down on the next repeat), lead leg in turn
//   bench       sit on a 45 cm bench (state 'seated'), sit, stand up again
//   arms        raise both arms overhead and lower them, stepping in place under them
//
// The motion is the same at every rate: the legs, the root and the arms are written from the
// clock each frame (a closed-form stride, no gait layer, no clip), so only the cloth's own update
// differs between rates. It measures, per role and transition:
//
//   divergence  the hem's every vertex (pelvis frame) at the 30 Hz instants, 30 and 60 Hz against
//               120 Hz: p95 under DIVERGENCE_P95_M (the acceptance's 2 cm for the same motion)
//   penetration every leg vertex (skin and tubes) against every hanging garment where that garment
//               is, past what the asset as drawn already shows standing: none visible (over
//               VISIBLE_M) for SUSTAINED_S or longer
//   hovering    after each transition the hem back within SETTLE_M of the drawn rest in SETTLE_S,
//               and exactly the drawn rest (REST_EXACT_M) once settled: the authored drape kept
//   recovery    the hem's own speed against the pelvis never past what the legs' fastest point
//               moves in the same window, with RECOVERY_SLACK_MS to spare (no pop, no fling)
//
//   node tools/qa_human_cloth_weight.mjs --check [--repeats n] [asset ...]   the gate (tools/check.sh
//                                                    runs each role as its own step, 4 repeats)
//   node tools/qa_human_cloth_weight.mjs [--out FILE] [asset ...]   every gate role, 20 repeats, a JSON report
//   SKIRT_JS=<old human-skirt.js> measures another copy of the driver.
//   CLOTH_REPEATS=n, CLOTH_ONLY=stairs,bench, DEBUG_PEN=1, CLOTH_TRACE=1: to look into one case.
//
// What this cannot say: whether the motion reads as weight to an eye, on a device, at speed. The
// harness proves the numbers the acceptance names on CPU skinning; the matched before and after
// views in motion stay a human review (see the PR).
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { registerHooks } from 'node:module';

const args = process.argv.slice(2);
const CHECK = args.includes('--check');
const valueOf = (flag) => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : null; };
const OUT = valueOf('--out');
const picked = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--out' && args[i - 1] !== '--repeats');

export const GATE_BODIES = ['glessner_frances_m_1904', 'reynolds_mary_1904_maid', 'williamson_mattie_1904_cook_study',
  'nelson_charles_1904_coachman', 'glessner_john_j_1904', 'private_first_infantry_1812', 'potawatomi_man_1812'];
export const RATES = [30, 60, 120];
// The acceptance's 20 repeats a role (about 3 minutes a role on one core). The gate takes each role
// as its own step with --repeats 4 (stairs up and down on each lead leg, a turn each way, every
// transition and its tail at every rate), to keep a step under a minute; the motion repeats exactly,
// so the 20-repeat run (the PR's numbers) adds only what builds up over the repeats.
export const REPEATS = Number(valueOf('--repeats')) || Number(process.env.CLOTH_REPEATS) || 20;
export const DIVERGENCE_P95_M = 0.02;
export const VISIBLE_M = 0.01, SUSTAINED_S = 0.1;
export const SETTLE_M = 0.01, SETTLE_S = 1.5, REST_EXACT_M = 0.001, TAIL_S = 3;
export const RECOVERY_SLACK_MS = 3.5;
// Known and reported, not gated (as tools/test_human_skirt.mjs's KNOWN): none now. The Potawatomi
// man's breechcloth (a narrow flap front and back between the legs, under a blanket) was: a thigh
// raised onto a step or a bench came 4 to 5 cm through it at the knee for up to half a second. Since
// T-4310's second round (human-skirt.js reads the flap's own rest surface along its edges, takes the
// waist bone's turn into its solve and its opening speed) it is gated like every other garment.
export const KNOWN = Object.freeze({});
const known = (asset, mesh) => (KNOWN[asset] ?? []).some((re) => re.test(mesh.name));

const root = new URL('../', import.meta.url);
const web = new URL('renderers/web/', root);
const vendor = new URL('vendor/three-0.185.1/', web);
const threeURL = new URL('three.core.js', vendor).href;
const hooks = registerHooks({ resolve(spec, ctx, next) {
  if (spec === 'three') return { url: threeURL, shortCircuit: true };
  return next(spec, ctx);
} });
const THREE = await import(threeURL);
const { geometryOnly, gltfLoader } = await import(new URL('tools/horse_walk_v2.mjs', root));
const SkeletonUtils = await import(new URL('addons/utils/SkeletonUtils.js', vendor));
const js = (f) => import(new URL(`js/${f}`, web).href);
const skirtURL = process.env.SKIRT_JS ? new URL(process.env.SKIRT_JS, `file://${process.cwd()}/`).href : new URL('js/human-skirt.js', web).href;
const { createHumanSkirt, skirtMeshes } = await import(skirtURL);
const PASSES = [(await js('human-collar.js')).dressCollars, (await js('human-seat.js')).easeSeats, (await js('human-coat.js')).fitCoats,
  (await js('human-sleeve.js')).fitSleeves, (await js('human-tailor-1835.js')).tailor1835, (await js('human-regulars.js')).fitRegulars,
  (await js('human-frockcoat.js')).fitFrockCoat, (await js('human-gown.js')).fitGown, (await js('human-waist.js')).fitWaist,
  (await js('human-silver.js')).engraveSilver];
hooks.deregister();
const loader = await gltfLoader();

const DEG = Math.PI / 180, TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const ramp = (t, a, b) => smooth((t - a) / (b - a));
const UP = new THREE.Vector3(0, 1, 0);

// ---------------------------------------------------------------------------------------------
// The motion: closed-form functions of the clock, the same at every rate.
// A pose is { pos: [x, y, z], heading, speed, legs: { l: [thigh, knee], r: [...] }, arms, state }.
const STRIDE_M = 1.4; // ground per cycle
/** A stride at phase `phi` (cycles), its amplitude `w` (0 standing, 1 walking). */
function stride(phi, w) {
  const out = {};
  for (const [s, off] of [['l', 0], ['r', 0.5]]) {
    const a = TAU * (phi + off);
    const thigh = 24 * Math.sin(a) + 2;
    // The knee bends most as the leg swings through (the thigh moving forward), a little in stance.
    const knee = 6 + 52 * Math.max(0, Math.sin(a + 1.2)) ** 1.5;
    out[s] = [w * thigh, w * knee];
  }
  return out;
}
const REST_LEGS = { l: [0, 0], r: [0, 0] };

/**
 * A transition: its length (s) and its pose at local time `t` in repeat `rep`, from where the last
 * repeat left the figure (`at`: { x, z, y, heading, dist }). Returns the pose and, at its end, the
 * figure's new `at`.
 */
const TRANSITIONS = {
  // Set off, walk, stop dead.
  'start-stop': {
    length: 2.4, settle: 1.45,
    pose(t, rep, at) {
      // Distance covered: the integral of a speed that ramps 0 -> V over [0.3, 0.7], holds to 1.3, ramps to 0 by 1.45.
      const V = 1.4, d = distance(t, [[0.3, 0.7, 0, V], [0.7, 1.3, V, V], [1.3, 1.45, V, 0]]);
      const speed = speedAt(t, [[0.3, 0.7, 0, V], [0.7, 1.3, V, V], [1.3, 1.45, V, 0]]);
      // The legs come to rest with the body: the stride's amplitude follows the speed, then settles by 1.6.
      const w = t < 1.3 ? clamp(speed / V, 0, 1) ** 0.7 : 1 - ramp(t, 1.3, 1.6);
      return walkPose(at, d, at.heading, w, speed);
    },
  },
  // Turn 90 degrees mid-walk, left on even repeats, right on odd.
  turn: {
    length: 2.4, settle: 1.7,
    pose(t, rep, at) {
      const V = 1.2, prof = [[0, 0.3, 0, V], [0.3, 1.4, V, V], [1.4, 1.7, V, 0]];
      const d = distance(t, prof), speed = speedAt(t, prof);
      const turn = (rep % 2 ? -1 : 1) * 90 * DEG * ramp(t, 0.6, 1.1);
      // Walk along the turning heading: integrate position over the turn in closed steps.
      const w = t < 1.4 ? clamp(speed / V, 0, 1) ** 0.7 : 1 - ramp(t, 1.4, 1.75);
      const p = turnedPath(t, prof, at, rep);
      return { ...walkPose(at, d, at.heading + turn, w, speed), pos: p };
    },
  },
  // Three steps up a stair (riser 17 cm, tread 28 cm) on even repeats, down on odd; lead leg in turn.
  stairs: {
    length: 2.6, settle: 1.95,
    pose(t, rep, at) {
      const up = rep % 2 === 0, lead0 = (rep >> 1) % 2 ? 'r' : 'l', STEP = 0.55, T0 = 0.3;
      const legs = { l: [0, 0], r: [0, 0] };
      let rise = 0, fwd = 0;
      for (let k = 0; k < 3; k++) {
        const u = clamp((t - T0 - k * STEP) / STEP, 0, 1), lead = (k % 2 === 0) === (lead0 === 'l') ? 'l' : 'r', trail = lead === 'l' ? 'r' : 'l';
        if (t < T0 + k * STEP) break;
        // The lead leg lifts onto the step and straightens as the body comes up over it; the trailing
        // leg pushes off behind (its knee bends as it leaves the lower step).
        const lift = Math.sin(Math.PI * clamp(u / 0.75, 0, 1)), carry = smooth((u - 0.35) / 0.65), push = 4 * carry * (1 - carry);
        if (u < 1) {
          legs[lead] = up ? [55 * lift, 85 * lift] : [28 * lift, 30 * lift];
          legs[trail] = up ? [-12 * push, 35 * push] : [10 * push, 60 * push];
        }
        rise += (up ? 0.17 : -0.17) * carry; fwd += 0.28 * smooth(u);
      }
      const settle = 1 - ramp(t, T0 + 3 * STEP, T0 + 3 * STEP + 0.1);
      for (const s of ['l', 'r']) legs[s] = [legs[s][0] * settle, legs[s][1] * settle];
      const f = forward(at.heading);
      return { pos: [at.x + f.x * fwd, at.y + rise, at.z + f.z * fwd], heading: at.heading, legs, arms: 0, state: 'walking' };
    },
  },
  // Sit on a bench and stand up.
  bench: {
    length: 3.0, settle: 2.3,
    pose(t, rep, at) {
      const down = ramp(t, 0.3, 1.0) - ramp(t, 1.6, 2.3);
      const f = forward(at.heading);
      const back = -0.12 * down;
      const legs = { l: [88 * down, 90 * down], r: [88 * down, 90 * down] };
      const state = t >= 1.0 && t < 1.6 ? 'seated' : 'standing';
      return { pos: [at.x + f.x * back, at.y - 0.42 * down, at.z + f.z * back], heading: at.heading, legs, arms: 0, state };
    },
  },
  // Raise both arms overhead and lower them, stepping in place.
  arms: {
    length: 2.4, settle: 2.1,
    pose(t, rep, at) {
      const arms = ramp(t, 0.3, 0.9) - ramp(t, 1.5, 2.1);
      const w = ramp(t, 0.3, 0.6) * (1 - ramp(t, 1.6, 2.0));
      const legs = stride((t - 0.3) / 1.1, 0.5 * w);
      return { pos: [at.x, at.y, at.z], heading: at.heading, legs, arms, state: 'standing' };
    },
  },
};
const forward = (h) => new THREE.Vector3(Math.sin(h), 0, Math.cos(h));
/** The distance covered by `t` under a piecewise-linear speed profile [[t0, t1, v0, v1], ...]. */
function distance(t, prof) {
  let d = 0;
  for (const [t0, t1, v0, v1] of prof) {
    if (t <= t0) break;
    const u = Math.min(t, t1) - t0, a = (v1 - v0) / (t1 - t0);
    d += v0 * u + 0.5 * a * u * u;
  }
  return d;
}
function speedAt(t, prof) {
  for (const [t0, t1, v0, v1] of prof) if (t >= t0 && t < t1) return v0 + (v1 - v0) * (t - t0) / (t1 - t0);
  return 0;
}
/** The turn's path: the heading turns while walking, the position integrated in 1 ms steps (the same at every rate). */
function turnedPath(t, prof, at, rep) {
  const h = 0.001, n = Math.round(t / h);
  let x = at.x, z = at.z;
  for (let i = 0; i < n; i++) {
    const tm = (i + 0.5) * h, v = speedAt(tm, prof), hd = at.heading + (rep % 2 ? -1 : 1) * 90 * DEG * ramp(tm, 0.6, 1.1);
    x += Math.sin(hd) * v * h; z += Math.cos(hd) * v * h;
  }
  const rest = t - n * h, v = speedAt(t, prof), hd = at.heading + (rep % 2 ? -1 : 1) * 90 * DEG * ramp(t, 0.6, 1.1);
  return [x + Math.sin(hd) * v * rest, at.y, z + Math.cos(hd) * v * rest];
}
function walkPose(at, d, heading, w, speed) {
  const f = forward(at.heading);
  // A walk's bob: the pelvis lowest at double support, twice a cycle.
  const phi = d / STRIDE_M, bob = -0.02 * w * (0.5 + 0.5 * Math.cos(2 * TAU * phi));
  return { pos: [at.x + f.x * d, at.y + bob, at.z + f.z * d], heading, legs: stride(phi, w), arms: 0, state: speed > 0.05 ? 'walking' : 'standing', speed };
}

// ---------------------------------------------------------------------------------------------
// The figure: a SkeletonUtils clone of the parsed GLTF under a root, posed by hand.
const gltfs = new Map();
async function gltfOf(asset) {
  if (!gltfs.has(asset)) {
    const bytes = await fs.readFile(new URL(`assets/humans/web/${asset}.lod0.glb`, root));
    const gltf = await loader.parseAsync(geometryOnly(bytes), '');
    gltf.scene.updateMatrixWorld(true);
    for (const f of PASSES) f(gltf.scene);
    gltfs.set(asset, gltf);
  }
  return gltfs.get(asset);
}
async function rig(asset) {
  const gltf = await gltfOf(asset);
  const scene = SkeletonUtils.clone(gltf.scene);
  const rootG = new THREE.Group(); rootG.add(scene);
  const mixer = new THREE.AnimationMixer(scene);
  mixer.clipAction(gltf.animations.find((a) => a.name === 'idle')).play();
  mixer.update(0); rootG.updateMatrixWorld(true);
  const bones = {};
  scene.traverse((o) => { if (o.isBone) bones[o.name] = o; });
  const rest = new Map();
  for (const n of ['pelvis', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'upperarm_l', 'upperarm_r']) rest.set(n, bones[n].quaternion.clone());
  return { root: rootG, scene, bones, rest };
}
function turnWorld(bone, axis, angle) {
  bone.parent.updateWorldMatrix(true, false);
  const pq = bone.parent.getWorldQuaternion(new THREE.Quaternion());
  const wq = pq.clone().multiply(bone.quaternion);
  bone.quaternion.copy(pq.invert().multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle).multiply(wq)));
}
const L = new THREE.Vector3();
function setPose(r, p) {
  r.root.position.set(p.pos[0], p.pos[1], p.pos[2]);
  r.root.rotation.set(0, p.heading, 0);
  r.root.updateMatrixWorld(true);
  for (const [n, q] of r.rest) r.bones[n].quaternion.copy(q);
  L.set(1, 0, 0).applyAxisAngle(UP, p.heading);
  for (const s of ['l', 'r']) {
    const [thigh, knee] = p.legs[s];
    turnWorld(r.bones[`thigh_${s}`], L, -thigh * DEG);
    turnWorld(r.bones[`calf_${s}`], L, knee * DEG);
  }
  // Arms: each upper arm swung forward and up about the figure's left axis, 160 degrees at full.
  if (p.arms) for (const s of ['l', 'r']) turnWorld(r.bones[`upperarm_${s}`], L, -160 * DEG * p.arms);
  r.root.updateMatrixWorld(true);
}

// ---------------------------------------------------------------------------------------------
// The measures.
const v3 = new THREE.Vector3(), inv = new THREE.Matrix4();
/** Skinned positions of `idx` of `mesh` in the pelvis's frame, into `out`. */
function skinIn(mesh, idx, frame, out) {
  for (let k = 0; k < idx.length; k++) { mesh.getVertexPosition(idx[k], v3); v3.applyMatrix4(mesh.matrixWorld).applyMatrix4(frame); out[k * 3] = v3.x; out[k * 3 + 1] = v3.y; out[k * 3 + 2] = v3.z; }
  return out;
}
const legBones = (mesh) => new Set(mesh.skeleton.bones.map((b, i) => (/^(thigh|calf)_[lr]$/.test(b?.name) ? i : -1)).filter((i) => i >= 0));
/** The leg vertices of a mesh (weighted at least half to a thigh or calf), one in `every`. */
function legVerts(mesh, every) {
  const si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight, legs = legBones(mesh), out = [];
  for (let i = 0, k = 0; i < si.count; i++) {
    let w = 0; for (let c = 0; c < 4; c++) if (legs.has(si.getComponent(i, c))) w += sw.getComponent(i, c);
    if (w >= 0.5 && k++ % every === 0) out.push(i);
  }
  return out;
}

const BINS = 90, WIN = 5 * DEG, DY = 0.02;
/**
 * The figure frame of the hips (at rest), in which garments and legs are compared: X left, Y up,
 * Z front, origin between the hips. Each frame the hips' frame follows the pelvis.
 */
function hipFrame(r) {
  r.bones.pelvis.updateWorldMatrix(true, false);
  const hl = r.bones.thigh_l.getWorldPosition(new THREE.Vector3()), hr = r.bones.thigh_r.getWorldPosition(new THREE.Vector3());
  const m = new THREE.Matrix4().makeRotationY(r.root.rotation.y).setPosition(hl.add(hr).multiplyScalar(0.5));
  return m.invert();
}
/** Cloth bins: per angle bin, [y, radius, angle] triples of a garment's skinned vertices. */
function clothBins(F, n) {
  const bins = Array.from({ length: BINS }, () => []);
  for (let i = 0; i < n; i++) {
    const X = F[i * 3], Y = F[i * 3 + 1], Z = F[i * 3 + 2], th = Math.atan2(X, Z);
    bins[((Math.floor((th / TAU) * BINS) % BINS) + BINS) % BINS].push(Y, Math.hypot(X, Z), th);
  }
  return bins;
}
/** How far each leg vertex is outside a garment on its ray, where the garment is (NaN where it is not). */
function outside(G, legF, nLeg, out) {
  for (let i = 0; i < nLeg; i++) {
    const X = legF[i * 3], Y = legF[i * 3 + 1], Z = legF[i * 3 + 2], th = Math.atan2(X, Z), rl = Math.hypot(X, Z);
    const b0 = Math.floor((th / TAU) * BINS);
    let rs = Infinity, hem = Infinity;
    for (let d = -2; d <= 2; d++) {
      const list = G[(((b0 + d) % BINS) + BINS) % BINS];
      for (let m = 0; m < list.length; m += 3) {
        let dth = Math.abs(list[m + 2] - th); if (dth > Math.PI) dth = TAU - dth;
        if (dth > WIN) continue;
        if (list[m] < hem) hem = list[m];
        if (Math.abs(list[m] - Y) < DY && list[m + 1] < rs) rs = list[m + 1];
      }
    }
    // Below the hem a shoe shows as it should; above the hips (Y > -0.1) is the body's own.
    out[i] = Y > -0.1 || Y < hem + 0.03 || rs === Infinity ? NaN : rl - rs;
  }
  return out;
}

/** One role through one transition, REPEATS times, at one rate. */
async function run(asset, name, hz) {
  const r = await rig(asset);
  const sk = createHumanSkirt({ id: asset, scene: r.scene });
  assert(sk, `${asset}: no hanging cloth bound`);
  const found = skirtMeshes(r.scene);
  const T = TRANSITIONS[name];
  // Standing as drawn: the rest the cloth must come back to.
  const at0 = { x: 0, y: 0, z: 0, heading: 0.4 };
  setPose(r, T.pose(0, 0, at0)); sk.apply(0, { state: 'standing' }); r.root.updateMatrixWorld(true);
  const frame0 = hipFrame(r);
  const hangs = found.hanging, legsM = [found.body, ...found.tubes].filter(Boolean);
  const hemIdx = hangs.map((m) => {
    const all = [...Array(m.geometry.attributes.position.count).keys()];
    const F = skinIn(m, all, frame0, new Float64Array(all.length * 3));
    let low = Infinity; for (let i = 0; i < all.length; i++) low = Math.min(low, F[i * 3 + 1]);
    return all.filter((i) => F[i * 3 + 1] < low + 0.03);
  });
  const clothIdx = hangs.map((m) => [...Array(m.geometry.attributes.position.count).keys()]);
  const legIdx = legsM.map((m) => legVerts(m, m === found.body ? 4 : 2));
  const nLeg = legIdx.reduce((s, a) => s + a.length, 0);
  const pelvisInv = () => inv.copy(r.bones.pelvis.matrixWorld).invert();
  const hemRest = hangs.map((m, g) => skinIn(m, hemIdx[g], pelvisInv(), new Float64Array(hemIdx[g].length * 3)));
  const legF = new Float64Array(nLeg * 3), out = new Float64Array(nLeg);
  const skinLegs = (frame) => { let o = 0; for (let k = 0; k < legsM.length; k++) { const a = skinIn(legsM[k], legIdx[k], frame, new Float64Array(legIdx[k].length * 3)); legF.set(a, o); o += a.length; } };
  // The asset as drawn, standing: what each leg vertex already shows past each garment.
  skinLegs(frame0);
  const restOut = hangs.map((m, g) => Float64Array.from(outside(clothBins(skinIn(m, clothIdx[g], frame0, new Float64Array(clothIdx[g].length * 3)), clothIdx[g].length), legF, nLeg, out)));

  const dt = 1 / hz, perRep = Math.round(T.length * hz), every = hz / 30;
  const hemTrace = [];          // at the 30 Hz instants: every hem vertex, pelvis frame
  const isKnown = hangs.map((m) => known(asset, m));
  let knownRun = 0;
  const res = { known: { sustained: 0, worst: 0 }, worstVisible: 0, sustained: 0, sustainedRuns: [], settle: 0, restErr: 0, recovery: 0, recoveryAt: null, peakPen: 0, hemOverLegs: 0, repEnd: 0, lastDev: 0 };
  let at = { ...at0 }, frameN = 0;
  const hemPrev = hemRest.map((a) => a.slice()), hemNow = hemRest.map((a) => a.slice());
  const legN = legIdx.reduce((n, a) => n + a.filter((_, j) => j % 3 === 0).length, 0);
  const legPrev = new Float64Array(legN * 3), legNow = new Float64Array(legN * 3);
  const legScratch = legIdx.map((a) => new Float64Array(a.filter((_, j) => j % 3 === 0).length * 3));
  const clothScratch = clothIdx.map((a) => new Float64Array(a.length * 3));
  let legSpeedWin = [], visibleRun = 0, lastAbove = 0;
  const legStep = 3; // the legs' speed from one in three of the measured leg vertices
  /** One frame at clock `t` (s since the repeat began; past T.length in the tail), pose `p`. */
  function frame(p, t, rep, f) {
    setPose(r, p);
    sk.apply(dt, { state: p.state, root: r.root });
    r.root.updateMatrixWorld(true);
    frameN++;
    if (process.env.CLOTH_TRACE && hz === 30 && rep === REPEATS) { const sn = sk.snapshot(); console.log(`  trace t=${t.toFixed(3)} hem_open ${sn.hem_open_m} sway ${sn.sway_deg.map((x) => x.toFixed(2))} pace ${sn.pace_ms.toFixed(3)}`); }
    const P = pelvisInv();
    let hemDev = 0, hemSpeed = 0;
    for (let g = 0; g < hangs.length; g++) {
      skinIn(hangs[g], hemIdx[g], P, hemNow[g]);
      const a = hemNow[g], b = hemPrev[g], rest = hemRest[g];
      for (let i = 0; i < a.length; i += 3) {
        hemDev = Math.max(hemDev, Math.hypot(a[i] - rest[i], a[i + 1] - rest[i + 1], a[i + 2] - rest[i + 2]));
        hemSpeed = Math.max(hemSpeed, Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1], a[i + 2] - b[i + 2]) / dt);
      }
      b.set(a);
    }
    // The legs' fastest point against the pelvis, over the last 0.1 s.
    { let o = 0; for (let k = 0; k < legsM.length; k++) { const a = skinIn(legsM[k], legIdx[k].filter((_, j) => j % legStep === 0), P, legScratch[k]); legNow.set(a, o); o += a.length; } }
    let legSpeed = 0;
    if (frameN > 1) for (let i = 0; i < legN * 3; i += 3) legSpeed = Math.max(legSpeed, Math.hypot(legNow[i] - legPrev[i], legNow[i + 1] - legPrev[i + 1], legNow[i + 2] - legPrev[i + 2]) / dt);
    legPrev.set(legNow);
    legSpeedWin.push(legSpeed); if (legSpeedWin.length > Math.max(1, Math.round(0.1 * hz))) legSpeedWin.shift();
    if (frameN > 1) {
      const legs = Math.max(...legSpeedWin), over = hemSpeed - (legs + RECOVERY_SLACK_MS);
      if (hemSpeed - legs > res.hemOverLegs) res.hemOverLegs = hemSpeed - legs;
      if (over > res.recovery) { res.recovery = over; res.recoveryAt = { rep, t: +t.toFixed(3), hem_ms: +hemSpeed.toFixed(2), legs_ms: +legs.toFixed(2) }; }
    }
    if (hemDev > SETTLE_M) lastAbove = t;
    if (f === perRep) res.repEnd = Math.max(res.repEnd, hemDev);
    res.lastDev = hemDev;
    if (f % every !== 0) return;
    hemTrace.push(hemNow.map((a) => a.slice()));
    // Penetration at the 30 Hz instants, in the bell only: seated, and while the weights go over to the
    // lap or back (BLEND_S), the cloth lies on the thighs, not round the body, and a ray from the body's
    // axis no longer says what is inside it (the seated fit is H26's).
    if (!(sk.mode === 'bell' && sk.snapshot().blend === 0)) { visibleRun = knownRun = 0; return; }
    const H = hipFrame(r);
    skinLegs(H);
    let worst = 0, worstK = 0;
    for (let g = 0; g < hangs.length; g++) {
      outside(clothBins(skinIn(hangs[g], clothIdx[g], H, clothScratch[g]), clothIdx[g].length), legF, nLeg, out);
      const ro = restOut[g];
      for (let i = 0; i < nLeg; i++) if (out[i] > 0) {
        const e = out[i] - Math.max(0, Number.isNaN(ro[i]) ? 0 : ro[i]);
        if (isKnown[g]) { worstK = Math.max(worstK, e); continue; }
        if (e > worst) { worst = e; if (e > res.peakPen) res.where = { rep, t: +t.toFixed(3), garment: hangs[g].name, at: [legF[i * 3], legF[i * 3 + 1], legF[i * 3 + 2]].map((x) => +x.toFixed(3)), legs: p.legs }; }
      }
    }
    res.peakPen = Math.max(res.peakPen, worst);
    if (worstK > VISIBLE_M) { if (++knownRun === Math.round(SUSTAINED_S * 30)) res.known.sustained++; res.known.worst = Math.max(res.known.worst, worstK); } else knownRun = 0;
    if (worst > VISIBLE_M) { visibleRun++; res.worstVisible = Math.max(res.worstVisible, worst); } else visibleRun = 0;
    if (visibleRun === Math.round(SUSTAINED_S * 30)) { res.sustained++; res.sustainedRuns.push({ rep, t: +t.toFixed(3), m: +worst.toFixed(3) }); }
  }
  for (let rep = 0; rep < REPEATS; rep++) {
    for (let f = 1; f <= perRep; f++) { const t = f * dt; frame(T.pose(t, rep, at), t, rep, f); }
    // Where this repeat left the figure.
    if (rep === REPEATS - 1) break;
    const end = T.pose(T.length, rep, at);
    at = { x: end.pos[0], y: end.pos[1], z: end.pos[2], heading: end.heading };
  }
  // Standing still after the last repeat: the hem comes back to the drape as drawn, and stays.
  const end = T.pose(T.length, REPEATS - 1, at), still = { pos: end.pos, heading: end.heading, legs: REST_LEGS, arms: 0, state: 'standing' };
  for (let f = 1; f <= Math.round(TAIL_S * hz); f++) frame(still, T.length + f * dt, REPEATS, -1);
  res.settle = Math.max(0, lastAbove - T.settle);
  res.restErr = res.lastDev;
  sk.dispose();
  return { hemTrace, res };
}

/** p95 of the hem's distance between two traces taken at the same instants. */
function divergence(A, B) {
  const d = [];
  for (let k = 0; k < Math.min(A.length, B.length); k++) for (let g = 0; g < A[k].length; g++) {
    const a = A[k][g], b = B[k][g];
    for (let i = 0; i < a.length; i += 3) d.push(Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1], a[i + 2] - b[i + 2]));
  }
  d.sort((p, q) => p - q);
  return { p95: d[Math.floor(0.95 * (d.length - 1))] ?? 0, max: d[d.length - 1] ?? 0 };
}

const cm = (m) => (100 * m).toFixed(2);
const bodies = picked.length ? picked : GATE_BODIES;
const failures = [], report = [];
for (const asset of bodies) {
  for (const name of Object.keys(TRANSITIONS).filter((n) => !process.env.CLOTH_ONLY || process.env.CLOTH_ONLY.split(',').includes(n))) {
    const runs = {};
    for (const hz of RATES) runs[hz] = await run(asset, name, hz);
    const div = RATES.filter((hz) => hz !== 120).map((hz) => ({ hz, ...divergence(runs[hz].hemTrace, runs[120].hemTrace) }));
    const worstDiv = div.reduce((a, b) => (b.p95 > a.p95 ? b : a));
    const key = `${asset} ${name}`;
    const row = { asset, transition: name, repeats: REPEATS, divergence: div.map((d) => ({ hz: d.hz, p95_m: +d.p95.toFixed(4), max_m: +d.max.toFixed(4) })), rates: {} };
    for (const hz of RATES) {
      const { res } = runs[hz];
      row.rates[hz] = { sustained_penetrations: res.sustained, worst_visible_m: +res.worstVisible.toFixed(4), peak_penetration_m: +res.peakPen.toFixed(4),
        settle_s: +res.settle.toFixed(3), rest_error_m: +res.restErr.toFixed(5), repeat_end_m: +res.repEnd.toFixed(4),
        known_sustained: res.known.sustained, known_worst_m: +res.known.worst.toFixed(4), hem_over_legs_ms: +res.hemOverLegs.toFixed(3), recovery_at: res.recoveryAt, first_sustained: res.sustainedRuns[0] ?? null, worst_at: res.where ?? null };
      if (process.env.DEBUG_PEN && res.where) console.log(`  ${key} @${hz}: worst at ${JSON.stringify(res.where)}`);
      if (res.sustained) failures.push(`${key} @${hz} Hz: ${res.sustained} sustained penetrations (worst ${cm(res.worstVisible)} cm; first ${JSON.stringify(res.sustainedRuns[0])})`);
      if (!(res.settle <= SETTLE_S)) failures.push(`${key} @${hz} Hz: the hem stands off ${res.settle.toFixed(2)} s after the motion ends before it is within ${cm(SETTLE_M)} cm of rest`);
      if (res.restErr > REST_EXACT_M) failures.push(`${key} @${hz} Hz: ${TAIL_S} s after the last repeat the hem is ${cm(res.restErr)} cm off the drape as drawn`);
      if (res.recovery > 0) failures.push(`${key} @${hz} Hz: the hem outruns the legs by ${(res.recovery + RECOVERY_SLACK_MS).toFixed(2)} m/s at ${JSON.stringify(res.recoveryAt)}`);
    }
    if (worstDiv.p95 > DIVERGENCE_P95_M) failures.push(`${key}: hem divergence p95 ${cm(worstDiv.p95)} cm at ${worstDiv.hz} Hz against 120 Hz`);
    console.log(`${key}: divergence p95 ${div.map((d) => `${d.hz} Hz ${cm(d.p95)} cm (max ${cm(d.max)})`).join(', ')}; `
      + RATES.map((hz) => { const x = row.rates[hz]; return `${hz} Hz: sustained ${x.sustained_penetrations}${KNOWN[asset] ? ` (known, not gated: ${x.known_sustained}, worst ${cm(x.known_worst_m)} cm)` : ''}, peak ${cm(x.peak_penetration_m)} cm, settle ${x.settle_s} s, rest ${cm(x.rest_error_m)} cm, hem over legs ${x.hem_over_legs_ms} m/s`; }).join('; '));
    report.push(row);
  }
}
if (OUT) { await fs.writeFile(OUT, JSON.stringify({ limits: { DIVERGENCE_P95_M, VISIBLE_M, SUSTAINED_S, SETTLE_M, SETTLE_S, REST_EXACT_M, TAIL_S, RECOVERY_SLACK_MS }, rates: RATES, repeats: REPEATS, report }, null, 1)); console.log(`wrote ${OUT}`); }
if (failures.length) for (const f of failures) console.log(`FAIL ${f}`);
if (CHECK) {
  if (failures.length) process.exit(1);
  console.log(`T-4310 hanging cloth: ${bodies.length} roles x ${Object.keys(TRANSITIONS).length} transitions x ${REPEATS} repeats at ${RATES.join(', ')} Hz: hem p95 divergence under ${cm(DIVERGENCE_P95_M)} cm, no sustained penetration, back within ${cm(SETTLE_M)} cm of rest in ${SETTLE_S} s and on the drape as drawn, the hem never ${RECOVERY_SLACK_MS} m/s faster than the legs: PASS`);
}
