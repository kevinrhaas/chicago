#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * test_human_task_interrupts.mjs — T-4317 (People H32, "connect work, idle and locomotion").
 *
 *   node tools/test_human_task_interrupts.mjs [--json FILE] [--quick]
 *
 * The audit (2026-12-15): "Repeat interruption mid-action ten times ... no instant reset, sliding
 * kneel, duplicated basket or tool persisting after release." This runs the real humans.js figure
 * (HumanActor, its gait, life, arms and skirt, on real 1904 bodies with their geometry, as
 * test_human_stalls.mjs does) at each kind of work the audit names: kneeling at a bed (weed), a long
 * tool on the ground (sweep, hay), a block and an axe (split), a haul off and onto piles (wood), a
 * pail (water), a pedlar's basket (basket) and the smith's tongs at the trough (quench). Each is
 * interrupted ten times part way through its stroke or its stoop, each time a different way the
 * day engine (human-days.js) interrupts work: a talk (the work taken off where they stand), a call
 * away (taken off, a walk off and back), indoors and out again, the camera leaving the figure to
 * the crowd and coming back (the figure promoted again), a level change, and other work given and
 * taken back. Every frame it holds:
 *
 *   - attachment: every tool, ground thing, pile and carried thing in the layer is the figure's own,
 *     one of each, and a held one is drawn only when the figure is (never in the air without it);
 *   - support: kneeling at the bed a knee is down; at standing work both feet are, with no step
 *     taken at the work (the feet shuffling at every stroke);
 *   - no instant reset: the work's weight eases no faster than TASK_EASE_S and the pelvis never jumps;
 *   - no sliding kneel: down at the work, the figure does not move over the ground;
 *   - the hand on the tool: a short tool's grip at the hand, a long tool's handle through it;
 *   - no tool flip: between the carry and the work a long tool turns in the hand that carries it,
 *     never round in a frame, and its handle does not slip through that fist toward its head;
 *   - a haul is conserved: what is on the piles and in the hands neither doubles nor vanishes;
 *   - release: the work over and the figure indoors, nothing of it is left in the layer.
 *
 * Node only: the bones and the scene graph are real, nothing is drawn. It reads no pixels, so it
 * says nothing of how the work looks; that is left to review in motion (the PR lists it).
 */
import fs from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { geometryOnly, gltfLoader } from './horse_walk_v2.mjs';

const args = process.argv.slice(2);
const jsonOut = args.includes('--json') ? args[args.indexOf('--json') + 1] : null;
const quick = args.includes('--quick');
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
const { LONG_TOOLS } = await import(new URL('task-props.js', js));
hooks.deregister();

const loader = await gltfLoader();
const folder = new URL('assets/humans/web/', root);
// A maid in a full skirt (every tool is carried and worked clear of it) and a man in a frock coat.
const FIGURES = [{ asset: 'reynolds_mary_1904_maid', skirt: true }, { asset: 'glessner_john_j_1904', skirt: false }];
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

const DT = 1 / 30;
const KINDS = quick ? ['weed', 'wood', 'basket'] : ['weed', 'sweep', 'split', 'wood', 'water', 'basket', 'hay', 'quench'];
// Ten interruptions, each a way human-days.js takes work off a figure, in turn.
const WAYS = ['talk', 'call', 'indoors', 'crowd', 'level', 'other', 'talk', 'call', 'crowd', 'indoors'];
const OTHER = (kind) => (kind === 'sweep' ? 'split' : 'sweep');
// Bounds. Per frame at 30 fps: a walk covers ~0.05 m, the slowest ease into a kneel ~0.04 m.
const PELVIS_JUMP_M = 0.12;
const SLIDE_M = 0.005;
const KNEE_DOWN_M = 0.16;
// The ankle bone stands ~0.09 m up; a foot planted is under FOOT_DOWN_M. A closing step (human-gait.js
// stepPose) lifts it ~0.06-0.11 m more, and STEP_LIFT_M is over that: a foot carried up by the work's
// pose in the middle of a step went to 0.28-0.32 m.
const FOOT_DOWN_M = 0.2;
const STEP_LIFT_M = 0.24;
const GRIP_M = 0.2;
const LINE_GRIP_M = 0.16;
// A long tool between the carry and the work: its handle's turn in a frame (30 Hz), and how far the
// carrying hand may be off it on the way.
const TOOL_TURN_DEG = 30;
const SWING_GRIP_M = 0.16;
// And on that way the fist keeps its place on the handle or slides between the two it has (carried,
// at work): never further toward the head than both, the handle's end let through the hand and
// out behind the figure (20 cm of a rake's, on dev).
const SWING_SLIP_M = 0.08;
// And what a film of it on real hardware showed where every measure above passed (2026-12-24): on
// that way the tool is never under the ground (a rake's head 15 cm down), its handle never in the
// figure's head (through a man's as he shouldered a broom: the middle of the head no nearer the
// handle than this), its head turns about the handle no further than this in a frame (a rake's
// teeth 38 degrees in one as the handle passed upright), and the fist that carries it goes no
// further than this in a frame beside the hips (the hand asked for two holds at once went from the
// one to the other, 12 to 17 cm).
const SWING_UNDER_M = 0.06;
const SWING_HEAD_M = 0.13;
const SWING_ROLL_DEG = 25;
const SWING_FIST_M = 0.08;

const fail = [];
const rows = [];
const camera = new THREE.PerspectiveCamera();
const NEAR = new THREE.Vector3(2.2, 1.6, -2.8);   // ~3.5 m off: the nearest level
const V = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3(), Q = new THREE.Quaternion();
const bone = (a, name) => a.body?.scene.getObjectByName(name) ?? null;
const worldY = (o) => (o ? o.getWorldPosition(V).y : NaN);
const shownInWorld = (o) => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; };

async function runOne(layer, fig, kind, tier) {
  const id = `hi_h32_${fig.asset}_${kind}_${tier}`;
  const label = `${tier} ${fig.asset.split('_')[0]} ${kind}`;
  const at = { e: 0, n: 0 };
  camera.position.copy(NEAR);
  layer.add({ id, person_id: null, scene: '1904', appearance: { asset_id: fig.asset },
    placement: { local_e: at.e, local_n: at.n, heading_deg: 0 }, animation: { clip: 'idle', loop: true }, behaviour: { state: 'standing' },
    display: 'shown', interaction: { selectable: true, opens: 'none', radius_m: 2 } });
  layer.update(0, camera); await settle();
  const a = layer.actors.find((x) => x.id === id);
  const row = { figure: fig.asset, kind, tier, interruptions: 0, frames: 0, ways: [], pelvisJumpMax: 0, wStepMax: 0, kneeLowest: null,
    footHighest: 0, stepsAtWork: 0, gripMax: 0, lineGripMax: 0, toolTurnMax: 0, swingGripMax: 0, swingSlipMax: 0, swingUnderMax: 0, swingHeadMin: Infinity, swingRollMax: 0, swingFistMax: 0, things: 0, piles: 0 };
  const said = new Set();
  const once = (key, msg) => { if (!said.has(key)) { said.add(key); fail.push(`${label}: ${msg}`); } };
  if (!a?.body) { once('build', 'the figure never built'); return row; }

  // Standing, the pelvis's height: a kneel is well under it.
  for (let i = 0; i < 20; i++) { layer.update(DT, camera); await settle(); }
  const standY = worldY(bone(a, 'pelvis'));
  let prev = null, haulTotal = null;
  const ease = DT / H.TASK_EASE_S;

  /** Every task thing in the layer: the figure's own, one of each, held ones drawn only with it. */
  function attachments() {
    const s = a.taskState;
    const own = new Set([...Object.values(s?.tools ?? {}), ...(s?.props ?? []), s?.item, s?.rope, ...(s?.piles ?? []).map((p) => p.pile.group)].filter(Boolean));
    const names = new Map();
    let n = 0;
    for (const o of layer.group.children) {
      if (!/^task-/.test(o.name) && !own.has(o)) continue;
      n++;
      if (!own.has(o)) once(`orphan:${o.name}`, `${o.name} is in the layer and no task of the figure's holds it (left behind)`);
      if (/^task-tool:/.test(o.name)) {
        names.set(o.name, (names.get(o.name) ?? 0) + 1);
        if (shownInWorld(o) && !a.root.visible) once(`air:${o.name}`, `${o.name} drawn while the figure is not (a tool persisting after release)`);
      }
    }
    for (const [name, c] of names) if (c > 1) once(`dup:${name}`, `${c} of ${name} at once (attached twice)`);
    row.things = Math.max(row.things, n);
    row.piles = Math.max(row.piles, s?.piles?.length ?? 0);
  }

  async function frame(n = 1, { cam = null } = {}) {
    for (let i = 0; i < n; i++) {
      if (cam) camera.position.copy(cam);
      // A level built meanwhile is shown between frames, and posed by the next update before it is drawn.
      await settle(); layer.update(DT, camera);
      row.frames++;
      const s = a.taskState;
      attachments();
      const drawn = a.root.visible && !!a.body && !a.indoors;
      const pelvis = bone(a, 'pelvis');
      const now = { body: a.body, w: s?.w ?? 0, p: drawn && pelvis ? pelvis.getWorldPosition(new THREE.Vector3()) : null, e: a.e, n: a.n };
      if (prev && s?.kind) {
        const dw = Math.abs(now.w - prev.w);
        row.wStepMax = Math.max(row.wStepMax, dw);
        if (dw > ease + 1e-6) once('w', `the work's weight stepped ${dw.toFixed(3)} in a frame (an instant reset; at most ${ease.toFixed(3)})`);
      }
      if (prev?.p && now.p && prev.body === now.body) {
        const jump = now.p.distanceTo(prev.p);
        row.pelvisJumpMax = Math.max(row.pelvisJumpMax, jump);
        if (jump > PELVIS_JUMP_M) once('jump', `the pelvis jumped ${jump.toFixed(3)} m in a frame (an instant reset)`);
        // Down at the work (the pelvis well under its standing height) the figure stays put.
        const low = now.p.y < 0.75 * standY && prev.p.y < 0.75 * standY;
        const slid = Math.hypot(now.e - prev.e, now.n - prev.n);
        if (low && slid > SLIDE_M) once('slide', `slid ${slid.toFixed(3)} m over the ground while down at the work (a sliding kneel)`);
      }
      if (drawn && s?.kind && a.atTask && s.w > 0.999 && a.task === kind) {
        // Support: at the bed a knee is down, at standing work both feet.
        if (kind === 'weed') {
          const knee = Math.min(worldY(bone(a, 'calf_l')), worldY(bone(a, 'calf_r')));
          row.kneeLowest = Math.max(row.kneeLowest ?? -Infinity, knee);
          if (knee > KNEE_DOWN_M) once('knee', `kneeling at the bed with no knee down (lowest ${knee.toFixed(3)} m)`);
        } else {
          const foot = Math.max(worldY(bone(a, 'foot_l')), worldY(bone(a, 'foot_r')));
          row.footHighest = Math.max(row.footHighest, foot);
          const stepping = !!a.gait?.stepping;
          // At the work the feet are set: no shuffle step at every stroke (human-gait.js `posed`).
          if (stepping) { row.stepsAtWork++; once('shuffle', 'took a step while at the work (the feet shuffling as it works)'); }
          if (foot > (stepping ? STEP_LIFT_M : FOOT_DOWN_M)) once('foot', `${stepping ? 'in a step at the work' : 'standing at the work'} with a foot ${foot.toFixed(3)} m up (no support)`);
        }
        // The hand on the tool.
        const g = s.tools?.r, hand = bone(a, 'hand_r');
        const tk = (fig.skirt && T.TASKS[kind].skirt?.tool?.r) || T.TASKS[kind].tool?.r;
        if (g && hand && shownInWorld(g) && !T.TASKS[kind].haul) {
          hand.getWorldPosition(V);
          g.getWorldPosition(V2);
          if (LONG_TOOLS[tk]) {
            // The handle's line, from the head up through the hands.
            const up = V3.set(0, 1, 0).applyQuaternion(g.getWorldQuaternion(Q));
            const t = Math.max(0, Math.min(1.6, V.clone().sub(V2).dot(up)));
            const d = V.distanceTo(V2.clone().addScaledVector(up, t));
            row.lineGripMax = Math.max(row.lineGripMax, d);
            if (d > LINE_GRIP_M) once('line', `the hand ${d.toFixed(3)} m off the ${tk}'s handle`);
          } else {
            const d = V.distanceTo(V2);
            row.gripMax = Math.max(row.gripMax, d);
            if (d > GRIP_M) once('grip', `the ${tk} ${d.toFixed(3)} m from the hand that holds it`);
          }
        }
      }
      // No tool flip: a long tool's handle turns with the arm that holds it, in the work, on the walk
      // and between the two (off a skirted figure's shoulder to the ground and back), never round
      // in a frame; and through that swing it is in the hand that carries it.
      const lg = s?.tools?.r, lk = s?.kind ? (fig.skirt && T.TASKS[s.kind].skirt?.tool?.r) || T.TASKS[s.kind].tool?.r : null;
      if (drawn && lg && LONG_TOOLS[lk] && shownInWorld(lg)) {
        now.g = lg;
        now.up = new THREE.Vector3(0, 1, 0).applyQuaternion(lg.getWorldQuaternion(Q));
        if (prev?.g === lg && prev.body === now.body) {
          const turn = prev.up.angleTo(now.up) * 180 / Math.PI;
          row.toolTurnMax = Math.max(row.toolTurnMax, turn);
          if (turn > TOOL_TURN_DEG) once('flip', `the ${lk}'s handle turned ${turn.toFixed(0)} degrees in a frame (the tool flipped)`);
        }
        const hand = bone(a, 'hand_r');
        if (hand && s.w > 0.001 && s.w < 0.999) {
          hand.getWorldPosition(V);
          lg.getWorldPosition(V2);
          const t = Math.max(0, Math.min(1.6, V.clone().sub(V2).dot(now.up)));
          const d = V.distanceTo(V2.clone().addScaledVector(now.up, t));
          row.swingGripMax = Math.max(row.swingGripMax, d);
          if (d > SWING_GRIP_M) once('swing', `the hand ${d.toFixed(3)} m off the ${lk}'s handle as it is taken up or put by`);
        }
        const fistAt = a.actions?.gripFrame?.('r')?.pos;
        if (s.w > 0.001 && s.w < 0.999) {
          const o = lg.getWorldPosition(new THREE.Vector3()), end = o.clone().addScaledVector(now.up, LONG_TOOLS[lk].end);
          const under = (a.root?.position.y ?? 0) - Math.min(o.y, end.y);
          row.swingUnderMax = Math.max(row.swingUnderMax, under);
          if (under > SWING_UNDER_M) once('under', `the ${lk} ${under.toFixed(3)} m under the ground on its way`);
          const head = bone(a, 'head');
          if (head) {
            const c = head.getWorldPosition(new THREE.Vector3()); c.y += 0.08;
            const ab = end.clone().sub(o), u = Math.max(0, Math.min(1, c.clone().sub(o).dot(ab) / ab.lengthSq()));
            const off = o.clone().addScaledVector(ab, u).distanceTo(c);
            row.swingHeadMin = Math.min(row.swingHeadMin, off);
            if (off < SWING_HEAD_M) once('head', `the ${lk}'s handle ${off.toFixed(3)} m from the middle of the head on its way (through the head)`);
          }
          now.x = new THREE.Vector3(1, 0, 0).applyQuaternion(lg.getWorldQuaternion(Q));
          // (In the figure's own frame: a figure turning to walk off takes its hands round with it.)
          if (fistAt && a.body?.scene) now.fist = a.body.scene.worldToLocal(fistAt.clone()).multiplyScalar(V.setFromMatrixColumn(a.body.scene.matrixWorld, 0).length() || 1);
          if (prev?.g === lg && prev.body === now.body && prev.x) {
            const roll = prev.x.clone().applyQuaternion(new THREE.Quaternion().setFromUnitVectors(prev.up, now.up)).angleTo(now.x) * 180 / Math.PI;
            row.swingRollMax = Math.max(row.swingRollMax, roll);
            if (roll > SWING_ROLL_DEG) once('roll', `the ${lk}'s head turned ${roll.toFixed(0)} degrees about its handle in a frame on its way`);
            if (prev.fist && now.fist) {
              const went = prev.fist.distanceTo(now.fist);
              row.swingFistMax = Math.max(row.swingFistMax, went);
              if (went > SWING_FIST_M) once('fist', `the fist that carries the ${lk} went ${went.toFixed(3)} m in a frame on its way`);
            }
          }
        }
        if (fistAt) {
          // Once it has been seen both carried and at work (the first taking up starts with neither).
          const on = fistAt.clone().sub(lg.getWorldPosition(V2)).dot(now.up), seen = ((row.fistAt ??= {})[lk] ??= {});
          if (s.w <= 0.001) seen.carried = Math.min(seen.carried ?? Infinity, on);
          else if (s.w >= 0.999) seen.worked = Math.min(seen.worked ?? Infinity, on);
          else if (seen.carried !== undefined && seen.worked !== undefined) {
            const slip = Math.min(seen.carried, seen.worked) - on;
            row.swingSlipMax = Math.max(row.swingSlipMax, slip);
            if (slip > SWING_SLIP_M) once('slip', `the ${lk}'s handle ${slip.toFixed(3)} m through the fist on its way (held nearer its head than carried or at work)`);
          }
        }
      }
      // A haul neither doubles nor loses what it carries: on the piles and in the hands, the same.
      const h = s?.haul;
      if (s?.kind === kind && T.TASKS[kind].haul && T.TASKS[kind].haul !== 'pail' && s.piles?.length) {
        const total = s.piles.reduce((k, p) => k + p.pile.count, 0) + (h?.load ? 1 : 0);
        haulTotal ??= total;
        if (total !== haulTotal) once('haul', `the haul went from ${haulTotal} to ${total} things (doubled or lost)`);
        if (s.item && shownInWorld(s.item) && !h?.load && !h?.phase) once('item', 'a hauled thing drawn in the hands with none taken up (a duplicate)');
      }
      prev = now;
    }
  }

  const walkTo = async (to) => {
    a.walkPath([{ e: a.e, n: a.n }, to]);
    for (let i = 0; i < 400 && !(a.path?.arrived); i++) await frame();
    if (!a.path?.arrived) once('walk', 'a walk never arrived');
  };
  const back = { e: at.e, n: at.n }, away = { e: at.e + 2.4, n: at.n };
  // Mid-action: at a share `u` of the stroke (or, for a haul, of the stoop at a new place).
  const midway = async (u) => {
    if (T.TASKS[kind].haul) {
      // A stoop is made on arrival at a place: with the load, to the other place to set it down; with
      // empty hands, to the pile that has something on it (by way of the other place, if it is here).
      const s = a.taskState, h = s?.haul;
      const near = (p, q) => Math.hypot(p.e - q.e, p.n - q.n);
      const here = near(a, away) < 0.5 ? away : back, other = here === away ? back : away;
      const full = h?.load ? null : (s?.piles ?? []).find((p) => p.pile.count > 0);
      const to = full ? (near(full, back) < near(full, away) ? back : away) : other;
      if (to === here) await walkTo(other);
      await walkTo(to);
      a.setState('working');
      for (let i = 0; i < 300; i++) {
        await frame();
        const ph = a.taskState?.haul?.phase;
        if (ph && ph.t / ph.len >= u) return true;
      }
      return false;
    }
    for (let i = 0; i < 300; i++) {
      await frame();
      const s = a.taskState;
      if (s?.w > 0.999 && s.pose && s.pose.u >= u && s.pose.u < u + 0.12) return true;
    }
    return false;
  };

  a.setState('working'); a.setTask(kind);
  await frame(45);
  if (!a.taskState?.kind) { once('take', 'never took up the work'); return row; }
  for (let i = 0; i < WAYS.length; i++) {
    const way = WAYS[i], u = (i + 0.5) / WAYS.length;
    if (!(await midway(u))) once(`mid:${i}`, `interruption ${i + 1} (${way}): never reached ${u.toFixed(2)} of the action`);
    row.ways.push(way);
    row.interruptions++;
    if (way === 'talk') {
      // human-days.js syncTasks: a talk takes the work off where they stand; it comes back after.
      a.setTask(null); a.setState('talking');
      await frame(45);
      a.setState('working'); a.setTask(kind);
    } else if (way === 'call') {
      // Called to the visitor: the work off, a walk there and back (up off the ground first).
      a.setTask(null);
      const here = { e: a.e, n: a.n };
      await walkTo({ e: here.e + 1.6, n: here.n + 1.2 });
      await frame(15);
      await walkTo(here);
      a.setState('working'); a.setTask(kind);
    } else if (way === 'indoors') {
      a.setTask(null);
      await frame(30);
      a.setIndoors(true);
      await frame(30);
      a.setIndoors(false); a.setState('working'); a.setTask(kind);
    } else if (way === 'crowd') {
      // Out of drawing range (the crowd draws them) and back: the figure promoted again.
      await frame(30, { cam: new THREE.Vector3(220, 1.6, -40) });
      camera.position.copy(NEAR);
    } else if (way === 'level') {
      await frame(30, { cam: new THREE.Vector3(16, 1.6, -9) });
      camera.position.copy(NEAR);
    } else if (way === 'other') {
      a.setTask(OTHER(kind));
      await frame(45);
      a.setTask(kind);
    }
    await frame(30);
    // The haul's count starts again only where its piles were put away (indoors).
    if (!a.taskState?.piles?.length) haulTotal = null;
  }
  await frame(30);
  // Released: the work over, in at the door, and nothing of it left in the layer.
  a.setTask(null);
  await frame(45);
  a.setIndoors(true);
  await frame(10);
  const left = layer.group.children.filter((o) => /^task-/.test(o.name) || (a.taskState?.piles ?? []).some((p) => p.pile.group === o));
  if (left.length) once('left', `${left.map((o) => o.name).join(', ')} left in the layer after the work was over and the figure went in`);
  layer.remove(id);
  return row;
}

for (const tier of quick ? ['full'] : ['full', 'light']) {
  const layer = H.createHumanLayer({ assets, tier });
  const scene = new THREE.Scene();
  scene.add(layer.group);
  const kinds = tier === 'full' ? KINDS : KINDS.filter((k) => ['weed', 'sweep', 'wood', 'basket'].includes(k));
  for (const fig of FIGURES) for (const kind of kinds) rows.push(await runOne(layer, fig, kind, tier));
  layer.dispose();
  await settle();
}

const total = rows.reduce((k, r) => k + r.interruptions, 0);
for (const r of rows) {
  console.log(`  ${r.tier.padEnd(5)} ${r.figure.padEnd(24)} ${r.kind.padEnd(7)} ${r.interruptions} interruptions, ${r.frames} frames; pelvis step <= ${r.pelvisJumpMax.toFixed(3)} m, weight step <= ${r.wStepMax.toFixed(3)}`
    + `${r.kind === 'weed' ? `, knee <= ${(r.kneeLowest ?? NaN).toFixed(3)} m` : `, feet <= ${r.footHighest.toFixed(3)} m`}`
    + `${r.gripMax ? `, grip <= ${r.gripMax.toFixed(3)} m` : ''}${r.lineGripMax ? `, handle <= ${r.lineGripMax.toFixed(3)} m` : ''}${r.toolTurnMax ? `, tool turn <= ${r.toolTurnMax.toFixed(0)} deg/frame, in the swing hand <= ${r.swingGripMax.toFixed(3)} m, slipped <= ${Math.max(0, r.swingSlipMax).toFixed(3)} m, under the ground <= ${Math.max(0, r.swingUnderMax).toFixed(3)} m, off the head >= ${r.swingHeadMin.toFixed(2)} m, head roll <= ${r.swingRollMax.toFixed(0)} deg/frame, fist <= ${r.swingFistMax.toFixed(3)} m/frame` : ''}, ${r.things} things${r.piles ? ` (${r.piles} piles)` : ''}`);
}
if (jsonOut) await fs.writeFile(jsonOut, JSON.stringify({ ticket: 'T-4317', dt: DT, ways: WAYS, bounds: { PELVIS_JUMP_M, SLIDE_M, KNEE_DOWN_M, FOOT_DOWN_M, STEP_LIFT_M, GRIP_M, LINE_GRIP_M, TOOL_TURN_DEG, SWING_GRIP_M, SWING_SLIP_M , SWING_UNDER_M, SWING_HEAD_M, SWING_ROLL_DEG, SWING_FIST_M}, rows, fail }, null, 1));
console.log(`human task interruptions: ${rows.length} runs, ${total} interruptions mid-action (${[...new Set(WAYS)].join(', ')}): ${fail.length ? 'FAIL' : 'PASS'}`);
for (const f of fail) console.log(`  FAIL ${f}`);
process.exit(fail.length ? 1 : 0);
