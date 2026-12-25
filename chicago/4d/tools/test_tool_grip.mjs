#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * test_tool_grip.mjs — T-4307 (People H21, round 2): the hands on tools, baskets and the hoe,
 * held to the rein grip's palm-contact standard (tools/test_rein_grip.mjs), measured at 60 Hz
 * from taking the work up through letting it go.
 *
 *   node tools/test_tool_grip.mjs [--json FILE] [--strict]
 *
 * Fixture: the real humans.js figure (HumanActor, its arms, hands, gait and skirt: human-actions.js
 * power grip, gripShape) on two 1904 bodies with their own skin (a maid in a full skirt and a man
 * in a frock coat, as test_human_task_interrupts.mjs uses), at the nearest level, given each kind
 * of work whose tool has a handle (the hoe, the rake at hay, the broom, the axe, the pestle, the
 * ladle, the shovel, the hammer, the rug beater) and the pedlar's basket, 2.5 s at it, then let
 * go (setTask(null)) and 1.2 s more. Every frame the hands' skin is skinned on the CPU (three's
 * SkinnedMesh.getVertexPosition) and measured against the drawn tool's handle (task-props.js: each
 * handle a round stick along its part's +Y, its own radius; the basket's where its two arms meet,
 * at the fist). Held frames: the work's weight over a half (a long tool's, from the end of its
 * swing to the work, humans.js LINE_SWING).
 *
 * Gated:
 *   - no missed handoff: a hand the work puts on a tool (and both on a long tool's line) has a
 *     handle within 6 cm of its palm every held frame;
 *   - letting go: in the first LET_FIRST frames no wrist moves more than LET_FIRST_M a frame or
 *     LET_STROKE times the stroke's own fastest frame. humans.js taskHands read the work's hands
 *     at weight 0 the frame the work was let go while the body eased out (s.w), so both fists
 *     jumped to the carry or the hanging hand at once: 57 to 595 mm in a frame on every run.
 *
 * Measured and reported (the rein grip's standard, tools/test_rein_grip.mjs; not yet met by the
 * power grip, so gated only with --strict, and listed open on the ticket):
 *   - palm error: the palm's skin nearest the handle's axis, less its radius; p95 under 10 mm;
 *   - no inverted palm: the palm (human-actions.js's rule from the knuckles) faces the handle;
 *   - no open hand: every finger's middle or last bone's skin within 10 mm of the handle;
 *   - no knuckle or finger through the handle (skin inside its core, 1.5 mm vertex tolerance);
 *   - no finger joint turned more than 10 degrees a frame, at work or let go.
 *
 * Node only: CPU linear-blend skinning, nothing drawn; no visual review (PEOPLE-REALISM.md).
 */
import fs from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { geometryOnly, gltfLoader } from './horse_walk_v2.mjs';

const args = process.argv.slice(2);
const jsonOut = args.includes('--json') ? args[args.indexOf('--json') + 1] : null;
const strict = args.includes('--strict');
const root = new URL('../', import.meta.url);
const js = new URL('renderers/web/js/', root);
const three = new URL('renderers/web/vendor/three-0.185.1/', root);
const hooks = registerHooks({
  resolve(spec, ctx, next) {
    if (spec === 'three') return { url: new URL('three.module.js', three).href, shortCircuit: true };
    if (spec.startsWith('three/addons/')) return { url: new URL(spec.slice(6), three).href, shortCircuit: true };
    return next(spec, ctx);
  },
});
const THREE = await import(new URL('three.module.js', three));
const H = await import(new URL('humans.js', js));
const T = await import(new URL('human-tasks.js', js));
hooks.deregister();

const loader = await gltfLoader();
const folder = new URL('assets/humans/web/', root);
const FIGURES = [{ asset: 'reynolds_mary_1904_maid', skirt: true }, { asset: 'glessner_john_j_1904', skirt: false }];
const KINDS = ['hoe', 'hay', 'sweep', 'split', 'pound', 'cook', 'shovel', 'hammer', 'beat_rug', 'basket'];
const bytes = new Map();
for (const { asset } of FIGURES) for (const lod of [0, 1, 2, 3]) bytes.set(`${asset}:${lod}`, geometryOnly(await fs.readFile(new URL(`${asset}.lod${lod}.glb`, folder))));
const rafs = [];
globalThis.requestAnimationFrame = (fn) => { rafs.push(fn); return rafs.length; };
const drain = () => new Promise((r) => setImmediate(r));
async function settle() {
  for (let i = 0; i < 20000; i++) {
    await drain();
    if (rafs.length) { rafs.splice(0).forEach((f) => f()); continue; }
    if (!H.pendingBuilds()) { await drain(); if (!rafs.length && !H.pendingBuilds()) return; }
  }
  throw Error('builds never settled');
}
const assets = { async acquire(id, lod) { return loader.parseAsync(bytes.get(`${id}:${lod}`).slice(0), ''); }, release() {}, async variation() { return { persons: {} }; }, dispose() {} };

const HZ = 60, DT = 1 / HZ, HOLD_S = 2.5, LET_S = 1.2;
const MM = 0.001, DEG = Math.PI / 180;
const FINGERS = ['index', 'middle', 'ring', 'pinky'];
const BOUND = { palmP95: 10 * MM, open: 10 * MM, core: 1.5 * MM, near: 0.06, joint: 10 * DEG };
// Letting the work go: the first LET_FIRST frames, a wrist moves at most LET_FIRST_M a frame, or half
// as fast again as the stroke itself moved it at full weight (a pestle let go mid-stroke carries on).
// Before T-4307 round 2 the hands let go at once: 57 to 595 mm in a frame, every run over this.
const LET_FIRST = 3, LET_FIRST_M = 0.03, LET_STROKE = 1.5;
const camera = new THREE.PerspectiveCamera();
const NEAR = new THREE.Vector3(2.2, 1.6, -2.8);

/** Per skinned mesh: this hand's vertices by part (palm, each finger's and the thumb's 01/02/03). */
function regions(body, s) {
  const out = [];
  body.traverse((m) => {
    if (!m.isSkinnedMesh || /^(eyes|hair|headwear|teeth|footwear)/.test(m.material?.name ?? '')) return;
    const g = m.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, names = m.skeleton.bones.map((b) => b.name);
    const part = {};
    for (let i = 0; i < g.attributes.position.count; i++) {
      let best = -1, bw = 0, hand = 0;
      for (let k = 0; k < 4; k++) {
        const j = si.getComponent(i, k), w = sw.getComponent(i, k);
        if (names[j] === `hand_${s}`) hand += w;
        if (w > bw) { bw = w; best = j; }
      }
      const n = names[best] ?? '';
      const key = hand >= 0.5 ? 'palm' : bw >= 0.5 && new RegExp(`^(index|middle|ring|pinky|thumb)_0([123])_${s}$`).exec(n);
      if (!key) continue;
      (part[key === 'palm' ? 'palm' : `${key[1]}${key[2]}`] ??= []).push(i);
    }
    // A thing carried on the arm (an accessory: a market basket) is not the hand.
    if (Object.keys(part).length && !/^accessory__/.test(m.material?.name ?? '')) out.push({ m, part });
  });
  return out;
}
const skinned = (regs, keys) => {
  const pts = [], v = new THREE.Vector3();
  for (const { m, part } of regs) for (const k of keys) for (const i of part[k] ?? []) { m.getVertexPosition(i, v); pts.push(v.clone().applyMatrix4(m.matrixWorld)); }
  return pts;
};
const p95 = (a) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.min(b.length - 1, Math.floor(0.95 * b.length))] : NaN; };

/**
 * The drawn tools' handles, world: each a segment a..b and its radius (task-props.js `handle`: a
 * round stick along its part's +Y, scaled 2r across), or the basket's grip point.
 */
function handlesOf(actor) {
  const out = [], s = actor.taskState;
  for (const [side, g] of Object.entries(s?.tools ?? {})) {
    if (!g) continue;
    g.updateMatrixWorld(true);
    const kind = (g.name ?? '').replace(/^task-tool:/, '');
    if (kind === 'basket') {
      // Its two arms meet at the fist (the grip frame's origin), a cane 12 mm thick.
      const p = new THREE.Vector3().setFromMatrixPosition(g.matrixWorld);
      out.push({ side, kind, a: p, b: p.clone(), r: 0.006 * g.getWorldScale(new THREE.Vector3()).x });
      continue;
    }
    g.traverse((m) => {
      // A stick: a closed round prism (task-props.js `cyl6`, six or eight sides by tier), round, upright
      // in its part and long (a pestle's head, a kettle, a pail's body are not handles).
      const G = m.isMesh && m.geometry?.type === 'CylinderGeometry' ? m.geometry.parameters : null;
      if (!G || G.openEnded || G.radiusTop !== G.radiusBottom || G.radialSegments > 8) return;
      if (Math.abs(m.scale.x - m.scale.z) > 1e-6 || m.rotation.x || m.rotation.z || m.scale.y < 4 * m.scale.x) return;
      const half = new THREE.Vector3(0, 0.5 * m.geometry.parameters.height, 0);
      const a = half.clone().negate().applyMatrix4(m.matrixWorld), b = half.applyMatrix4(m.matrixWorld);
      const sx = new THREE.Vector3().setFromMatrixColumn(m.matrixWorld, 0).length();
      out.push({ side, kind, a, b, r: sx * m.geometry.parameters.radiusTop });
    });
  }
  return out;
}
const closest = (p, a, b) => {
  const ab = b.clone().sub(a), L2 = ab.lengthSq();
  const t = L2 > 1e-12 ? THREE.MathUtils.clamp(p.clone().sub(a).dot(ab) / L2, 0, 1) : 0;
  return a.clone().addScaledVector(ab, t);
};
const axisDist = (p, h) => closest(p, h.a, h.b).distanceTo(p);

/** The palm normal of hand `s` now, by human-actions.js's rule (along x across the knuckles). */
function palmNormal(actor, s) {
  const bone = (n) => actor.body.scene.getObjectByName(n);
  const hand = bone(`hand_${s}`), k = bone(`middle_01_${s}`), i = bone(`index_01_${s}`), p = bone(`pinky_01_${s}`);
  if (!hand || !k || !i || !p) return null;
  const along = k.position.clone().normalize(), across = p.position.clone().sub(i.position);
  const n = s === 'r' ? along.clone().cross(across) : across.cross(along);
  n.addScaledVector(along, -n.dot(along)).normalize();
  return n.transformDirection(hand.matrixWorld);
}

/** One hand on one handle this frame. */
function measure(actor, regs, s, h) {
  const palm = skinned(regs, ['palm']);
  let near = Infinity, at = null;
  for (const v of palm) { const d = axisDist(v, h); if (d < near) { near = d; at = v; } }
  const palmErr = near - h.r;
  const gaps = {};
  for (const f of FINGERS) gaps[f] = Math.min(...skinned(regs, [`${f}2`, `${f}3`]).map((v) => axisDist(v, h))) - h.r;
  let core = 0, deepest = 0;
  for (const v of skinned(regs, [...FINGERS.flatMap((f) => [`${f}1`, `${f}2`, `${f}3`]), 'thumb2', 'thumb3', 'palm'])) {
    const d = axisDist(v, h);
    if (d < h.r - BOUND.core) { core++; deepest = Math.max(deepest, h.r - d); }
  }
  const n = palmNormal(actor, s), toward = at ? closest(at, h.a, h.b).sub(at) : null;
  // Facing: the palm normal against the way from the palm's skin to the handle (a hand round the
  // handle has it on its palm side; the back of the hand against it reads below zero).
  const centre = palm.reduce((c, v) => c.add(v), new THREE.Vector3()).multiplyScalar(1 / Math.max(1, palm.length));
  const facing = n ? closest(centre, h.a, h.b).sub(centre).normalize().dot(n) : NaN;
  return { palmErr, gaps, core, deepest, facing, inverted: !(facing > 0), contact: toward?.length() ?? Infinity };
}

const fail = [];
const rows = [];
const once = new Set();
const check = (cond, key, msg) => { if (!cond && !once.has(key)) { once.add(key); fail.push(msg); } };

async function runOne(layer, fig, kind) {
  const id = `h21_tool_${fig.asset}_${kind}`, label = `${fig.asset.split('_')[0]} ${kind}`;
  camera.position.copy(NEAR);
  layer.add({ id, person_id: null, scene: '1904', appearance: { asset_id: fig.asset },
    placement: { local_e: 0, local_n: 0, heading_deg: 0 }, animation: { clip: 'idle', loop: true }, behaviour: { state: 'standing' },
    display: 'shown', interaction: { selectable: true, opens: 'none', radius_m: 2 } });
  layer.update(0, camera); await settle();
  const a = layer.actors.find((x) => x.id === id);
  const row = { figure: fig.asset, kind, frames: 0, held: 0, palm: [], open: 0, inverted: 0, missed: 0, core: 0, deepest: 0,
    minFacing: Infinity, worstGap: 0, hands: [], wrist: { take: 0, work: 0, let: 0, letFirst: 0 }, joint: { work: 0, let: 0 } };
  if (!a?.body) { check(false, `${label}:build`, `${label}: the figure never built`); return row; }
  for (let i = 0; i < 20; i++) { layer.update(DT, camera); await settle(); }
  const regs = { l: regions(a.body.scene, 'l'), r: regions(a.body.scene, 'r') };
  const T0 = T.TASKS[kind];
  const toolSides = Object.keys((fig.skirt && T0.skirt?.tool) || T0.tool || {});
  const fingerJoints = ['l', 'r'].flatMap((s) => [...FINGERS, 'thumb'].flatMap((f) => ['01', '02', '03'].map((k) => `${f}_${k}_${s}`)));
  const bone = (n) => a.body.scene.getObjectByName(n);
  const handsUsed = new Set();
  const release = Math.round(HOLD_S * HZ), total = Math.round((HOLD_S + LET_S) * HZ);
  const step = (now, was) => Math.max(...now.map((x, j) => (x && was?.[j] ? (x.isQuaternion ? x.angleTo(was[j]) : x.distanceTo(was[j])) : 0)));
  let lastQ = null, lastW = null;
  a.setState('working'); a.setTask(kind);
  for (let i = 0; i < total; i++) {
    if (i === release) a.setTask(null);
    await settle(); layer.update(DT, camera); row.frames++;
    a.root.updateMatrixWorld(true);
    const s = a.taskState, letting = i >= release;
    // How far each wrist and finger joint moved this frame: taking the work up (its weight under
    // one), at it (full weight: the stroke itself), its first frames let go, and the whole let-go.
    const q = fingerJoints.map((n) => bone(n)?.quaternion.clone() ?? null);
    const wr = ['l', 'r'].map((n) => bone(`hand_${n}`).getWorldPosition(new THREE.Vector3()));
    if (i > 0) {
      const dw = step(wr, lastW), dq = step(q, lastQ), W = row.wrist;
      if (letting) { W.let = Math.max(W.let, dw); row.joint.let = Math.max(row.joint.let, dq); if (i < release + LET_FIRST) W.letFirst = Math.max(W.letFirst, dw); }
      else { row.joint.work = Math.max(row.joint.work, dq); if ((s?.w ?? 0) < 1) W.take = Math.max(W.take, dw); else W.work = Math.max(W.work, dw); }
    }
    lastQ = q; lastW = wr;
    // T-4317 (H32): a long tool is brought from its carry to the work over LINE_SWING of the ease
    // (off a skirted figure's shoulder, a half turn), the second hand closing on it as it comes:
    // its hands are held to the handle from the swing's end (test_human_task_interrupts.mjs holds
    // the carrying hand to it through the swing).
    const line = a.actions?.taskLine;
    if (letting || !s?.kind || (s.w ?? 0) < (line ? Math.max(0.5, H.LINE_SWING) : 0.5)) continue;
    const handles = handlesOf(a);
    for (const side of ['l', 'r']) {
      // The hand the work puts on a tool, and on a long tool's handle both (human-actions.js taskLine).
      const on = toolSides.includes(side) || (line && (line.top === side || line.low === side));
      let best = null;
      for (const h of handles) { const m = measure(a, regs[side], side, h); if (!best || m.contact < best.contact) best = m; }
      const near = best && best.contact < BOUND.near;
      if (!on && !near) continue;
      handsUsed.add(side);
      row.held++;
      if (!near) { row.missed++; continue; }
      row.palm.push(Math.abs(best.palmErr));
      const worst = Math.max(...Object.values(best.gaps));
      if (worst > BOUND.open) row.open++;
      row.worstGap = Math.max(row.worstGap, worst);
      if (best.inverted) row.inverted++;
      row.minFacing = Math.min(row.minFacing, best.facing);
      row.core += best.core; row.deepest = Math.max(row.deepest, best.deepest);
    }
  }
  row.hands = [...handsUsed];
  layer.remove(id);
  // Gated (this PR): a hand the work puts on a tool finds its handle every held frame, and letting
  // the work go the hands come off it as the work's weight eases (no faster in its first frames
  // than LET_STROKE times the stroke's own fastest frame, or LET_FIRST_M).
  check(row.held > 0, `${label}:held`, `${label}: no hand ever held the tool`);
  check(row.missed === 0, `${label}:miss`, `${label}: ${row.missed} hand-frames off the handle the work put the hand on (missed handoff)`);
  const firstBound = Math.max(LET_FIRST_M, LET_STROKE * row.wrist.work);
  check(row.wrist.letFirst <= firstBound, `${label}:let`, `${label}: let go, a wrist jumped ${(row.wrist.letFirst / MM).toFixed(0)} mm in a frame (the stroke ${(row.wrist.work / MM).toFixed(0)}, at most ${(firstBound / MM).toFixed(0)})`);
  // The rein grip's standard on palm contact (tools/test_rein_grip.mjs): measured and reported, not
  // yet met by human-actions.js's power grip (PR, "Acceptance still open"); gated with --strict.
  if (strict) {
    const P = p95(row.palm);
    check(P < BOUND.palmP95, `${label}:palm`, `${label}: palm-to-handle p95 ${(P / MM).toFixed(1)} mm (under ${BOUND.palmP95 / MM})`);
    check(row.open === 0, `${label}:open`, `${label}: ${row.open} hand-frames with a finger off the handle (worst ${(row.worstGap / MM).toFixed(1)} mm)`);
    check(row.inverted === 0, `${label}:inv`, `${label}: ${row.inverted} inverted palms (least facing ${row.minFacing.toFixed(2)})`);
    check(row.core === 0, `${label}:core`, `${label}: ${row.core} hand vertices inside the handle (deepest ${(row.deepest / MM).toFixed(1)} mm)`);
    check(row.joint.work <= BOUND.joint && row.joint.let <= BOUND.joint, `${label}:joint`, `${label}: a finger joint turned ${(Math.max(row.joint.work, row.joint.let) / DEG).toFixed(0)} deg in a frame`);
  }
  return row;
}

const layer = H.createHumanLayer({ assets, tier: 'full' });
const scene = new THREE.Scene();
scene.add(layer.group);
for (const fig of FIGURES) for (const kind of KINDS) rows.push(await runOne(layer, fig, kind));
layer.dispose();
await settle();

const all = { palm: [], open: 0, inverted: 0, missed: 0, core: 0, held: 0, frames: 0, letFirst: 0, joint: 0 };
for (const r of rows) {
  const P = p95(r.palm), W = r.wrist;
  console.log(`  ${r.figure.padEnd(24)} ${r.kind.padEnd(8)} hands ${r.hands.join('') || '-'}, ${r.held} held: palm p95 ${(P / MM).toFixed(1)} mm (max ${(Math.max(0, ...r.palm) / MM).toFixed(1)}), `
    + `open ${r.open} (worst finger ${(r.worstGap / MM).toFixed(1)} mm), inverted ${r.inverted} (least facing ${r.minFacing.toFixed(2)}), missed ${r.missed}, core ${r.core} (deepest ${(r.deepest / MM).toFixed(1)} mm); `
    + `wrist mm/frame: taking up ${(W.take / MM).toFixed(0)}, stroke ${(W.work / MM).toFixed(0)}, let go first ${(W.letFirst / MM).toFixed(0)} (all ${(W.let / MM).toFixed(0)}); finger joints deg/frame ${(r.joint.work / DEG).toFixed(0)} at work, ${(r.joint.let / DEG).toFixed(0)} let go`);
  all.palm.push(...r.palm); all.open += r.open; all.inverted += r.inverted; all.missed += r.missed; all.core += r.core; all.held += r.held; all.frames += r.frames;
  all.letFirst = Math.max(all.letFirst, W.letFirst); all.joint = Math.max(all.joint, r.joint.work, r.joint.let);
}
if (jsonOut) await fs.writeFile(jsonOut, JSON.stringify({ ticket: 'T-4307', hz: HZ, bounds: BOUND, rows }, null, 1));
console.log(`tool grip (T-4307): ${rows.length} runs, ${all.frames} frames at ${HZ} Hz, ${all.held} held hand-frames, missed ${all.missed}; let go, wrists at most ${(all.letFirst / MM).toFixed(0)} mm/frame in the first ${LET_FIRST} frames. `
  + `Not yet met${strict ? '' : ' (reported)'}: palm p95 ${(p95(all.palm) / MM).toFixed(1)} mm, open ${all.open}, inverted ${all.inverted}, core ${all.core}, finger joints up to ${(all.joint / DEG).toFixed(0)} deg/frame: ${fail.length ? 'FAIL' : 'PASS'}`);
for (const f of fail) console.log(`  FAIL ${f}`);
process.exit(fail.length ? 1 : 0);
