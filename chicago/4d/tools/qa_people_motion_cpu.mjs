// SPDX-License-Identifier: GPL-3.0-or-later
// T-4329 (People H44). Real walks, no renderer: each body set walking on the CPU as
// tools/qa_human_walk_contacts.mjs walks it (T-4290: LOD0, geometry only, natural pace,
// the same identity), but from standing, through the start, a few strides and the stop.
// Every frame records the body's gait, H04's shoe phases (shoeProbe) and every bone's
// local rotation, and tools/people_motion_classify.mjs sorts what it finds into
// deterministic errors and items for art review.
//
//   node tools/qa_people_motion_cpu.mjs --check            the ratchet (tools/check.sh runs it)
//   node tools/qa_people_motion_cpu.mjs --write-baseline   after an error is FIXED, to lower the bar
//   node tools/qa_people_motion_cpu.mjs --out DIR [--repeat 3] [asset ...]   evidence: traces + findings
//
// THE RATCHET. tools/people_motion_baseline.json holds each walk's error count per class
// as dev stood when this landed. --check fails when any class's errors rise above it,
// and when the same walk run three times gives three different results (a classifier or
// a walk that is not deterministic cannot gate anything). A count BELOW the baseline is
// printed as a note: lower the file with --write-baseline in the PR that fixed it, never
// raise it to make a red gate green. Review items are printed, never gated: they are for
// a person to watch at quarter speed (tools/human_walk_strip.html).
//
// CARRIED THINGS. A second set of walks gives the figure work first (humans.js setTask), so
// it walks with the tool or thing in its hand as the town draws it (task-props.js, placed
// on human-actions.js gripFrame). Every frame records two contacts for each thing held:
//   prop  the thing through its carrier: the deepest of its sample points (task-props.js
//         toolSamples, the points the skirt guard keepToolOut reads) inside the hanging
//         cloth (human-skirt.js depth: a dress's bell or a coat's skirts) or inside the
//         core of a leg or the trunk (a capsule along the posed bones whose radius is the
//         nearest tenth of that bone's own skin vertices, measured standing: a point inside
//         it is inside the body, not grazing it);
//   grip  the thing leaving the hand: how far the fist's grip point (gripFrame `pos`, read
//         after the whole frame is posed) lies from the nearest of the thing's mesh boxes.
// Both are measured after the whole frame (arms, tools, then the skirt and the joints), as
// the frame is drawn.
//
// What this cannot see: no page churn (Node draws no faces), no second body to touch, no
// tier handoff. Those classes are proved on fixtures (tools/test_people_motion_regression.mjs)
// and recorded in the browser by tools/qa_people_motion_t3553.mjs, which is not a gate.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { join } from 'node:path';
import { geometryOnly, gltfLoader } from './horse_walk_v2.mjs';
import { footSamples, isShoe, shoeProbe } from './human_walk_contacts.mjs';
import { classifyTrace, overBaseline, CLASSES } from './people_motion_classify.mjs';

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const value = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const CHECK = flag('--check'), WRITE = flag('--write-baseline');
const OUT = value('--out'), REPEAT = Number(value('--repeat')) || (CHECK || WRITE ? 3 : 1);
const picked = args.filter((a, i) => !a.startsWith('--') && !['--out', '--repeat'].includes(args[i - 1]));

// The walks: a man, a maid in a skirt, a child and a soldier; at 30 Hz (the motion
// audit's clock) and 120 Hz (T-4379's). Each starts standing, walks WALK_M and stops.
const BODIES = ['glessner_john_j_1904', 'reynolds_mary_1904_maid', 'child_girl_1812', 'private_first_infantry_1812'];
// The carried things (body, human-tasks.js kind): a pail by its bail and a scrubbing brush at
// the waist beside a skirt, an axe hanging beside a frock coat's skirts, a hoe at a soldier's
// side, a broom on a maid's shoulder.
const CARRIES = [['reynolds_mary_1904_maid', 'water'], ['reynolds_mary_1904_maid', 'scrub'], ['reynolds_mary_1904_maid', 'sweep'],
  ['glessner_john_j_1904', 'split'], ['private_first_infantry_1812', 'hoe']];
const RATES = [30, 120];
const WALK_M = 4, SECONDS = 5;
const BASELINE = new URL('people_motion_baseline.json', import.meta.url);

const root = new URL('../', import.meta.url);
const web = new URL('renderers/web/', root);
const three = new URL('vendor/three-0.185.1/', web);
const hooks = registerHooks({ resolve(spec, ctx, next) {
  if (spec === 'three') return { url: new URL('three.module.js', three).href, shortCircuit: true };
  if (spec.startsWith('three/addons/')) return { url: new URL(spec.slice(6), three).href, shortCircuit: true };
  return next(spec, ctx);
} });
const THREE = await import(new URL('three.module.js', three));
const { HumanActor } = await import(new URL('js/humans.js', web));
const { GAIT } = await import(new URL('js/human-gait.js', web));
const { parseVariationKit } = await import(new URL('js/human-variation.js', web));
const { TASKS } = await import(new URL('js/human-tasks.js', web));
const { toolSamples } = await import(new URL('js/task-props.js', web));
hooks.deregister();
const loader = await gltfLoader();
const folder = new URL('assets/humans/web/', root);
const read = (name) => fs.readFile(new URL(name, folder));
const { buffer, byteOffset, byteLength } = await read('hm08_variation_kit.bin');
const variation = {
  kit: parseVariationKit(JSON.parse(await read('hm08_variation_kit.json')), buffer.slice(byteOffset, byteOffset + byteLength)),
  persons: JSON.parse(await read('hm08_variation_persons.json')).persons,
};

/** qa_human_walk_contacts.mjs's instance: the first record wearing the body, fixed LOD0. */
async function instanceFor(asset) {
  const year = asset.match(/_(\d{4})(?:_|$)/)?.[1] ?? '1904';
  const directory = new URL(`data/humans/instances/${year}/`, root);
  const json = async (id) => JSON.parse(await fs.readFile(new URL(`${id}.json`, directory)));
  let record;
  for (const id of (await json('index')).instances) {
    const candidate = await json(id);
    if (candidate.appearance?.asset_id === asset) { record = candidate; break; }
  }
  return {
    id: record?.id ?? `hi_motion_qa_${asset}`, scene: year, person_id: record?.person_id,
    appearance: { asset_id: asset }, lod: { policy: 'fixed', fixed: 0 },
    placement: { local_e: -10, local_n: 0, heading_deg: 90, anchor: 'terrain' },
    animation: { clip: record?.animation?.clip ?? 'idle', loop: true, phase: record?.animation?.phase ?? 0 },
    behaviour: { state: 'standing' }, display: 'shown',
  };
}

/** One shoe's probe over the strip's sampled footwear points (qa_human_walk_contacts.mjs). */
function bind(actor, side, vertices) {
  const verts = vertices.filter(isShoe);
  const sample = shoeProbe(verts, side, GAIT), v = new THREE.Vector3();
  let cur = new Float32Array(3 * verts.length), prev = null;
  return () => {
    const next = prev ?? new Float32Array(cur.length);
    verts.forEach(([mesh, i], j) => mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).toArray(next, 3 * j));
    const out = sample(next, prev ? cur : null, actor.gait);
    prev = cur; cur = next;
    return out;
  };
}

const r6 = (x) => (Number.isFinite(x) ? +x.toFixed(6) : null);

// The body's core: a capsule per leg bone and one for the trunk, along the posed bones.
const CORES = { thigh_l: ['thigh_l', 'calf_l', ['thigh_l']], calf_l: ['calf_l', 'foot_l', ['calf_l']],
  thigh_r: ['thigh_r', 'calf_r', ['thigh_r']], calf_r: ['calf_r', 'foot_r', ['calf_r']],
  trunk: ['pelvis', 'spine_03', ['pelvis', 'spine_01', 'spine_02', 'spine_03']] };
const CORE_SHARE = 0.1;   // the radius: the nearest tenth of the bone's own skin vertices
const V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3(), V4 = new THREE.Vector3();
const INV = new THREE.Matrix4();
const ANCHORS = new WeakMap();   // each carried thing's grip point in its own frame, as first drawn
const toSegment = (p, a, b) => {
  const ab = V3.copy(b).sub(a), l2 = ab.lengthSq() || 1;
  const u = Math.max(0, Math.min(1, V4.copy(p).sub(a).dot(ab) / l2));
  return V4.copy(a).addScaledVector(ab, u).distanceTo(p);
};

/** The core capsules, measured on the skin as it stands now: { part: { a, b, r } } (bones and metres). */
function cores(meshes) {
  const skin = meshes.find((m) => m.skeleton && /^skin/.test(m.material?.name ?? ''));
  if (!skin) return {};
  const bone = (name) => skin.skeleton.bones.find((b) => b.name === name);
  const { skinIndex, skinWeight } = skin.geometry.attributes;
  const out = {};
  for (const [part, [from, to, own]] of Object.entries(CORES)) {
    const a = bone(from), b = bone(to);
    if (!a || !b) continue;
    a.getWorldPosition(V1); b.getWorldPosition(V2);
    const pa = V1.clone(), pb = V2.clone(), d = [];
    for (let i = 0; i < skinIndex.count; i++) {
      let best = 0, name = null;
      for (let k = 0; k < 4; k++) { const w = skinWeight.getComponent(i, k); if (w > best) { best = w; name = skin.skeleton.bones[skinIndex.getComponent(i, k)]?.name; } }
      if (!own.includes(name)) continue;
      skin.getVertexPosition(i, V1).applyMatrix4(skin.matrixWorld);
      d.push(toSegment(V1, pa, pb));
    }
    if (d.length < 10) continue;
    d.sort((x, y) => x - y);
    out[part] = { a, b, r: d[Math.floor(d.length * CORE_SHARE)] };
  }
  return out;
}

/** How far the world point `p` lies from the nearest of `g`'s mesh boxes (0 inside one). */
function offThing(g, p) {
  let best = Infinity;
  g.traverse((o) => {
    if (!o.isMesh) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    V1.copy(p).applyMatrix4(INV.copy(o.matrixWorld).invert());
    o.geometry.boundingBox.clampPoint(V1, V2).applyMatrix4(o.matrixWorld);
    best = Math.min(best, V2.distanceTo(p));
  });
  return best;
}

/** The two contacts of each thing `actor` carries this frame (prop through the body, grip). */
function carried(actor, id, core) {
  const s = actor.taskState, T = s?.kind ? TASKS[s.kind] : null;
  if (!T) return [];
  const out = [];
  for (const side of ['r', 'l']) {
    const g = s.tools?.[side];
    if (!g || !g.visible) continue;
    const kind = (actor.dressed && T.skirt?.tool?.[side]) || T.tool?.[side];
    const thing = `${id}/${kind}`;
    g.updateMatrixWorld(true);
    // Through the body: the deepest sample point, in the cloth or a core capsule.
    const pts = toolSamples(kind);
    let gap = Infinity, part = null;
    const ends = Object.fromEntries(Object.entries(core).map(([k, c]) => [k, [c.a.getWorldPosition(new THREE.Vector3()), c.b.getWorldPosition(new THREE.Vector3())]]));
    for (let i = 0; pts && i < pts.length; i += 3) {
      V1.set(pts[i], pts[i + 1], pts[i + 2]).applyMatrix4(g.matrixWorld);
      const d = actor.skirt?.bound ? actor.skirt.depth(V1, null) : null;
      if (d !== null && d !== undefined && -d < gap) { gap = -d; part = actor.dressed ? 'skirt' : 'coat_skirts'; }
      for (const [k, [a, b]] of Object.entries(ends)) {
        const q = V1.clone(), x = toSegment(q, a, b) - core[k].r;
        if (x < gap) { gap = x; part = k; }
      }
    }
    if (Number.isFinite(gap)) out.push({ a: id, b: thing, kind: 'prop', part, gap_m: r6(gap) });
    // Out of the hand: the fist that holds it, as the frame was drawn, against the thing's mesh
    // boxes (a thing gone from the hand altogether) and against where on the thing the fist was
    // when it was first drawn there (`anchor`, in the thing's own frame: a bulky thing such as a
    // pail, whose box the fist is inside, sliding off the hand that holds its bail).
    const f = actor.actions?.gripFrame?.(side);
    if (f) {
      if (!ANCHORS.has(g)) ANCHORS.set(g, g.worldToLocal(f.pos.clone()));
      const anchor = ANCHORS.get(g);
      const drift = g.localToWorld(V1.copy(anchor)).distanceTo(f.pos);
      out.push({ a: id, b: thing, kind: 'grip', part: side, off_m: r6(Math.max(offThing(g, f.pos), drift)) });
    }
  }
  return out;
}

function walk(gltf, instance, hz, task = null, probe = false) {
  const actor = new HumanActor({ instance, assets: { release() {} } });
  // The town's layer group: a task's tools are laid in the figure's parent (humans.js placeTaskThings).
  const world = new THREE.Group();
  world.add(actor.root);
  actor.show(actor.build(gltf, 0, variation));
  const camera = new THREE.Vector3(-10, 2.6, 8);
  if (task) assert(actor.setTask(task) && actor.task === task, `${task}: not a task`);
  actor.update(0, camera);
  world.updateMatrixWorld(true);
  const core = task ? cores(actor.body.meshes) : null;
  const points = footSamples(actor.body.meshes);
  const feet = { l: bind(actor, 'l', points.l), r: bind(actor, 'r', points.r) };
  const skinned = actor.body.meshes.find((m) => m.skeleton?.bones?.length);
  assert(skinned, `${instance.appearance.asset_id}: no skeleton`);
  const bones = skinned.skeleton.bones.filter((b) => b.name).sort((a, b) => a.name.localeCompare(b.name));
  actor.walkPath([{ e: -10, n: 0 }, { e: -10 + WALK_M, n: 0 }], { speed: null });
  const frames = [];
  const look = `${instance.appearance.asset_id}.lod0`;
  for (let i = 1; i <= SECONDS * hz; i++) {
    actor.update(1 / hz, camera);
    world.updateMatrixWorld(true);
    const p = actor.root.position, g = actor.gait;
    const pose = {};
    for (const b of bones) pose[b.name] = [r6(b.quaternion.x), r6(b.quaternion.y), r6(b.quaternion.z), r6(b.quaternion.w)];
    const foot = (s) => { const x = feet[s](); return { interval: x.interval, travel_m: x.travel_m == null ? null : r6(x.travel_m), min_m: r6(x.min_m) }; };
    frames.push({ f: i, t: r6(i / hz), people: [{ id: instance.id, on: true, w: 1, d: r6(camera.distanceTo(p)), e: r6(p.x), n: r6(-p.z),
      tier: 'figure', look, state: actor.state ?? null,
      gait: g ? { mode: g.mode, phase: r6(g.phase), weight: r6(g.weight), run: r6(g.run) } : null,
      feet: { l: foot('l'), r: foot('r') }, pose }],
      ...(task ? { contacts: carried(actor, instance.id, core) } : {}) });
    // Every frame of a carrying walk measures the thing both ways (a measure that silently stops
    // would pass the ratchet with nothing in it).
    if (task) for (const kind of ['prop', 'grip']) assert(frames.at(-1).contacts.some((c) => c.kind === kind), `${task} f${i}: no ${kind} contact`);
  }
  if (probe && task) {
    // The measures, proved on the real body at the walk's end: the thing moved 10 cm off the
    // fist reads as out of the hand, and laid through the trunk reads as through the body.
    const g = Object.values(actor.taskState.tools).find((x) => x?.visible);
    const grip = () => carried(actor, instance.id, core).find((c) => c.kind === 'grip');
    const prop = () => carried(actor, instance.id, core).find((c) => c.kind === 'prop');
    assert(grip().off_m < 0.01 && prop().gap_m > 0, `${task}: the walk did not end with the thing in hand and clear`);
    g.position.x += 0.1 / (g.parent.scale.x || 1); world.updateMatrixWorld(true);
    assert(grip().off_m > 0.08, `${task}: a thing 10 cm off the fist read ${grip().off_m} m off`);
    const pelvis = actor.body.meshes.find((m) => m.skeleton)?.skeleton.bones.find((b) => b.name === 'spine_01');
    g.parent.worldToLocal(pelvis.getWorldPosition(g.position)); world.updateMatrixWorld(true);
    assert(prop().gap_m < -0.05, `${task}: a thing through the trunk read a gap of ${prop().gap_m} m`);
  }
  actor.dispose();
  return { hz, source: `cpu walk ${instance.appearance.asset_id}${task ? ` carrying (${task})` : ''} @${hz} Hz, ${WALK_M} m from standing, ${SECONDS} s`, frames };
}

const bodies = picked.length ? picked : BODIES;
// Walks: [asset, task|null]; a picked asset walks bare and with each thing it carries here.
const walks = [...bodies.map((a) => [a, null]), ...CARRIES.filter(([a]) => bodies.includes(a))];
const results = {};
const brief = (r) => Object.entries(r.counts.errors).filter(([, n]) => n).map(([k, n]) => `${k} ${n}`).join(', ') || 'none';
const gltfs = new Map();
for (const [asset, task] of walks) {
  const instance = await instanceFor(asset);
  if (!gltfs.has(asset)) gltfs.set(asset, await loader.parseAsync(geometryOnly(await read(`${asset}.lod0.glb`)), ''));
  const gltf = gltfs.get(asset);
  for (const hz of RATES) {
    const key = `${asset}${task ? `+${task}` : ''}@${hz}`;
    // The first walk of each kind (bare, carrying) is repeated: three runs that disagree prove nothing.
    const first = walks.find(([, t]) => !task === !t);
    const runs = first[0] === asset && first[1] === task && hz === RATES[0] ? REPEAT : 1;
    let result = null, trace = null;
    for (let k = 0; k < runs; k++) {
      trace = walk(gltf, instance, hz, task, k === 0 && runs > 1);
      const r = classifyTrace(trace);
      if (result) assert.equal(r.digest, result.digest, `${key}: repeat ${k + 1} disagrees with the first run (${r.digest} vs ${result.digest})`);
      result = r;
    }
    results[key] = result;
    const review = Object.entries(result.counts.review).filter(([, n]) => n).map(([k, n]) => `${k} ${n}`).join(', ') || 'none';
    console.log(`${key}: ${result.frames} frames${runs > 1 ? `, ${runs} runs agree (${result.digest})` : ''}; errors ${brief(result)}; review ${review}`);
    for (const x of result.errors) console.log(`  error ${x.class} f${x.f} ${x.rule}`);
    if (OUT) {
      await fs.mkdir(OUT, { recursive: true });
      await fs.writeFile(join(OUT, `${key.replace('@', '-').replace('+', '_')}-trace.json`), JSON.stringify(trace));
      await fs.writeFile(join(OUT, `${key.replace('@', '-').replace('+', '_')}-findings.json`), JSON.stringify(result, null, 1));
    }
  }
}

const baseline = JSON.parse(await fs.readFile(BASELINE, 'utf8').catch(() => '{}'));
if (WRITE) {
  const cases = Object.fromEntries(Object.entries(results).map(([k, r]) => [k, { errors: r.counts.errors, review: r.counts.review, digest: r.digest }]));
  const next = { about: baseline.about, written: new Date().toISOString().slice(0, 10), cases: { ...(baseline.cases ?? {}), ...cases } };
  // One walk a line, so a PR that lowers a count shows as one changed line.
  const lines = Object.keys(next.cases).sort().map((k) => `  ${JSON.stringify(k)}: ${JSON.stringify(next.cases[k])}`);
  await fs.writeFile(BASELINE, `{\n "about": ${JSON.stringify(next.about)},\n "written": ${JSON.stringify(next.written)},\n "cases": {\n${lines.join(',\n')}\n }\n}\n`);
  console.log(`wrote ${BASELINE.pathname}`);
}
if (CHECK) {
  const broke = [];
  for (const [key, r] of Object.entries(results)) {
    const was = baseline.cases?.[key];
    for (const line of overBaseline(r.counts.errors, was?.errors)) broke.push(`${key} ${line}`);
    for (const c of CLASSES) {
      if ((r.counts.errors[c] ?? 0) < (was?.errors?.[c] ?? 0)) console.log(`note: ${key} ${c} errors ${r.counts.errors[c]}, baseline ${was.errors[c]}: lower it with --write-baseline`);
    }
  }
  if (broke.length) {
    for (const line of broke) console.log(`FAIL ${line}`);
    console.log('A motion error class rose above tools/people_motion_baseline.json. Read the errors above; fix the motion, do not raise the baseline.');
    process.exit(1);
  }
  console.log(`T-4329 people motion ratchet: ${Object.keys(results).length} CPU walks (bare and carrying) at or under baseline; the first of each deterministic over ${REPEAT} runs: PASS`);
}
