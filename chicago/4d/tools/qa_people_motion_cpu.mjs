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
// What this cannot see: no page churn (Node draws no faces), no second body to touch, no
// prop, no tier handoff. Those classes are proved on fixtures
// (tools/test_people_motion_regression.mjs) and recorded in the browser by
// tools/qa_people_motion_t3553.mjs, which is not a gate.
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

function walk(gltf, instance, hz) {
  const actor = new HumanActor({ instance, assets: { release() {} } });
  actor.show(actor.build(gltf, 0, variation));
  const camera = new THREE.Vector3(-10, 2.6, 8);
  actor.update(0, camera);
  actor.root.updateMatrixWorld(true);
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
    actor.root.updateMatrixWorld(true);
    const p = actor.root.position, g = actor.gait;
    const pose = {};
    for (const b of bones) pose[b.name] = [r6(b.quaternion.x), r6(b.quaternion.y), r6(b.quaternion.z), r6(b.quaternion.w)];
    const foot = (s) => { const x = feet[s](); return { interval: x.interval, travel_m: x.travel_m == null ? null : r6(x.travel_m), min_m: r6(x.min_m) }; };
    frames.push({ f: i, t: r6(i / hz), people: [{ id: instance.id, on: true, w: 1, d: r6(camera.distanceTo(p)), e: r6(p.x), n: r6(-p.z),
      tier: 'figure', look, state: actor.state ?? null,
      gait: g ? { mode: g.mode, phase: r6(g.phase), weight: r6(g.weight), run: r6(g.run) } : null,
      feet: { l: foot('l'), r: foot('r') }, pose }] });
  }
  actor.dispose();
  return { hz, source: `cpu walk ${instance.appearance.asset_id} @${hz} Hz, ${WALK_M} m from standing, ${SECONDS} s`, frames };
}

const bodies = picked.length ? picked : BODIES;
const results = {};
const brief = (r) => Object.entries(r.counts.errors).filter(([, n]) => n).map(([k, n]) => `${k} ${n}`).join(', ') || 'none';
for (const asset of bodies) {
  const instance = await instanceFor(asset);
  const gltf = await loader.parseAsync(geometryOnly(await read(`${asset}.lod0.glb`)), '');
  for (const hz of RATES) {
    const key = `${asset}@${hz}`;
    // The first walk is repeated: three runs that disagree prove nothing.
    const runs = asset === bodies[0] && hz === RATES[0] ? REPEAT : 1;
    let result = null, trace = null;
    for (let k = 0; k < runs; k++) {
      trace = walk(gltf, instance, hz);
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
      await fs.writeFile(join(OUT, `${key.replace('@', '-')}-trace.json`), JSON.stringify(trace));
      await fs.writeFile(join(OUT, `${key.replace('@', '-')}-findings.json`), JSON.stringify(result, null, 1));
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
  console.log(`T-4329 people motion ratchet: ${Object.keys(results).length} CPU walks at or under baseline; first walk deterministic over ${REPEAT} runs: PASS`);
}
