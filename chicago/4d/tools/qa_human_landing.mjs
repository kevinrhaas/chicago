// SPDX-License-Identifier: GPL-3.0-or-later
// T-4313 (People H28). Landing and release on real bodies, on the CPU, without a renderer.
// The walk is tools/qa_human_walk_contacts.mjs's (T-4290: LOD0, geometry only, the walk
// strip's identity, natural pace on Y = 0, seconds 1-4) plus a 90 degree corner, so a fix
// cannot buy a clean landing by breaking a world-space turn. tools/human_landing_metrics.mjs
// splits each step into landing sweep, stance drift and release sweep, the penetration
// distribution per foot, and sorts the old 8 mm window's flags into confirmed defects and
// false positives.
//
//   node tools/qa_human_landing.mjs --check                 the gate (tools/check.sh runs it)
//   node tools/qa_human_landing.mjs --all --out DIR         every exported body: evidence
//   node tools/qa_human_landing.mjs [--out DIR] asset ...   chosen bodies
//
// --check walks GATE_BODIES at 30, 60 and 120 Hz, straight and round a corner. Either walk
// fails when any step is over LIMITS: stance drift over 10 mm, p95 penetration over 5 mm (the
// acceptance), or a landing or release sweep over 10 mm (proposed). The straight walk also
// proves that the cadence and the step lengths stay what the gait asks for (round the corner H29
// slows into the turn and gathers pace after it, so its steps are not a stride apart). Whether a landing looks swept in
// slow replay is still a human call: --out writes replay links for tools/human_walk_strip.html.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { join } from 'node:path';
import { geometryOnly, gltfLoader } from './horse_walk_v2.mjs';
import { footSamples, isShoe, shoeProbe, summarizeContacts, replayURL } from './human_walk_contacts.mjs';
import { landingReport, LIMITS } from './human_landing_metrics.mjs';

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const value = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const CHECK = flag('--check'), ALL = flag('--all'), OUT = value('--out');
const picked = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--out');

// The H04 handoff's case (potawatomi_man_1812's right heel), a man, a maid in a skirt, a woman
// of 56 in a skirt, a child and a soldier.
export const GATE_BODIES = ['potawatomi_man_1812', 'glessner_john_j_1904', 'reynolds_mary_1904_maid',
  'glessner_frances_m_1904', 'child_girl_1812', 'private_first_infantry_1812'];
const RATES = [30, 60, 120];
const ROUTES = {
  straight: { points: [{ e: -10, n: 0 }, { e: 10, n: 0 }], seconds: 4, gated: true },
  // A 90 degree corner, gated since H28's second part. Its stance drift (100-190 mm when the gait
  // read the body's sideways walk into a turn as a push) went with H29 (T-4314: planted feet
  // carried by the walked way, not the facing). What was left was the landing: the spot a swing
  // closes on was forecast in the body's frame and swung round with the body as it turned, so
  // the heel slid 30-60 mm through the band before it struck (John Glessner, 30-120 Hz; the
  // child 33-36 mm), and a maid gathering pace out of the turn skimmed 12 mm down the glide's
  // floor. The gait now holds that spot and the shoe's heading in the world over the end of the
  // swing, and comes down onto it more steeply (LANDING.glide 0.42).
  corner: { points: [{ e: -10, n: 0 }, { e: -7.5, n: 0 }, { e: -7.5, n: 6 }], seconds: 5, gated: true },
};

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
    id: record?.id ?? `hi_walk_strip_${asset}`, scene: year, person_id: record?.person_id,
    appearance: { asset_id: asset }, lod: { policy: 'fixed', fixed: 0 },
    placement: { local_e: -10, local_n: 0, heading_deg: 90, anchor: 'terrain' },
    animation: { clip: record?.animation?.clip ?? 'idle', loop: true, phase: record?.animation?.phase ?? 0 },
    behaviour: { state: 'standing' }, display: 'shown',
  };
}

function bind(actor, side, vertices) {
  const verts = vertices.filter(isShoe);
  const sample = shoeProbe(verts, side, GAIT), v = new THREE.Vector3();
  let cur = new Float32Array(3 * verts.length), prev = cur.slice();
  return () => {
    [cur, prev] = [prev, cur];
    verts.forEach(([mesh, i], j) => mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).toArray(cur, 3 * j));
    return sample(cur, prev, actor.gait);
  };
}

function walk(gltf, instance, hz, route) {
  const actor = new HumanActor({ instance, assets: { release() {} } });
  actor.show(actor.build(gltf, 0, variation));
  const camera = new THREE.Vector3(-10, 2.6, 8);
  actor.update(0, camera);
  const points = footSamples(actor.body.meshes);
  const left = bind(actor, 'l', points.l), right = bind(actor, 'r', points.r), frames = [];
  actor.walkPath(route.points, { speed: null });
  let phase0 = null, ground = 0;
  const last = actor.root.position.clone();
  for (let i = 1; i <= route.seconds * hz; i++) {
    actor.update(1 / hz, camera);
    actor.root.updateMatrixWorld(true);
    const row = { t: i / hz, l: left(), r: right() };
    if (i >= hz) {
      frames.push(row);
      // Cadence: cycles per metre of ground the root covered (the phase is distance).
      const g = actor.gait;
      if (g?.mode === 'walk' && g.weight >= 0.999) {
        const ds = Math.hypot(actor.root.position.x - last.x, actor.root.position.z - last.z);
        if (phase0 === null) phase0 = { phase: g.phase, unwrapped: 0, stride: g.strideNow };
        else {
          let d = g.phase - phase0.phase; if (d < -0.5) d += 1;
          phase0.unwrapped += d; phase0.phase = g.phase; ground += ds;
        }
      }
    }
    last.copy(actor.root.position);
  }
  const stride = actor.gait?.strideNow ?? null;
  actor.dispose();
  return { frames, cycles: phase0?.unwrapped ?? 0, ground, stride };
}

/** Where each step landed: the heel's lowest point on the first stance frame. Step length is between successive landings. */
function landings(frames, side) {
  const out = [];
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1][side], b = frames[i][side];
    if (b.phase === 'impact' && a.phase !== 'impact') out.push({ t: frames[i].t, x: b.lowest.heel.x, z: b.lowest.heel.z });
  }
  return out;
}

const mm = (m) => (m === null || m === undefined ? '-' : (1000 * m).toFixed(1));
const bodies = picked.length ? picked : ALL ? (await fs.readdir(folder)).filter((f) => f.endsWith('.lod0.glb') && !f.includes('fixture')).map((f) => f.split('.')[0]).sort() : GATE_BODIES;
const results = [];
const failures = [];
for (const asset of bodies) {
  const instance = await instanceFor(asset);
  const gltf = await loader.parseAsync(geometryOnly(await read(`${asset}.lod0.glb`)), '');
  for (const [routeName, route] of Object.entries(ROUTES)) {
    for (const hz of RATES) {
      const { frames, cycles, ground, stride } = walk(gltf, instance, hz, route);
      const contacts = summarizeContacts(frames);
      const report = landingReport(frames, contacts.review);
      const steps = { l: landings(frames, 'l'), r: landings(frames, 'r') };
      const stepLengths = Object.values(steps).flatMap((list) => list.slice(1).map((p, k) => Math.hypot(p.x - list[k].x, p.z - list[k].z)));
      const cadence = ground > 0 ? cycles / ground : null; // cycles per metre: 1/stride
      const key = `${asset}@${hz} ${routeName}`;
      const { worst, flags } = report;
      console.log(`${key}${route.gated ? '' : ' (report only)'}: ${report.steps.length} stances; worst landing sweep ${mm(worst.landing_m)} mm (in band ${mm(worst.landing_band_m)}), `
        + `drift ${mm(worst.drift_m)} mm, release sweep ${mm(worst.release_m)} mm (in band ${mm(worst.release_band_m)}), `
        + `penetration p95 ${mm(worst.penetration_p95_m)} max ${mm(worst.penetration_max_m)} mm; `
        + `old 8 mm flags ${flags.total} (confirmed ${flags.confirmed}, false positive ${flags.false_positive})`);
      // The stride the walk covered against the stride the gait reports: the phase is distance,
      // so they agree unless a fix stretched the step.
      if (routeName === 'straight' && cadence && stride) {
        const err = Math.abs(1 / cadence - stride) / stride;
        if (err > 0.01) failures.push(`${key}: ground per cycle ${(1 / cadence).toFixed(4)} m vs stride ${stride.toFixed(4)} m`);
        const strideSteps = stepLengths.filter((d) => d > 0.3 * stride);
        for (const d of strideSteps) if (Math.abs(d - stride) / stride > 0.03) failures.push(`${key}: a step landed ${d.toFixed(4)} m from the last, stride ${stride.toFixed(4)} m`);
      }
      if (route.gated) for (const f of report.failures) failures.push(`${key}: ${f}`);
      results.push({ asset, hz, route: routeName, stride, cadence_cycles_per_m: cadence, step_lengths_m: stepLengths, ...report,
        flags: { ...flags, list: flags.list.map((f) => ({ ...f, replay: replayURL({ asset, ...f }, hz) })) } });
    }
  }
}

const sum = (pred) => results.reduce((n, r) => n + r.flags.list.filter(pred).length, 0);
console.log(`old 8 mm window: ${sum(() => true)} flagged segments; ${sum((f) => f.verdict === 'confirmed')} confirmed defects, `
  + `${sum((f) => f.verdict === 'false_positive')} false positives`);
const causes = {};
for (const r of results) for (const f of r.flags.list) causes[f.cause] = (causes[f.cause] ?? 0) + 1;
console.log('  by cause: ' + (Object.entries(causes).map(([k, n]) => `${k} ${n}`).join(', ') || 'none'));
if (OUT) {
  await fs.mkdir(OUT, { recursive: true });
  await fs.writeFile(join(OUT, 'landing-report.json'), JSON.stringify({ limits: LIMITS, results }, null, 1));
  console.log(`wrote ${join(OUT, 'landing-report.json')}`);
}
if (CHECK) {
  assert(results.length, 'no walks');
  if (failures.length) {
    for (const f of failures) console.log(`FAIL ${f}`);
    process.exit(1);
  }
  const walks = (name) => results.filter((r) => r.route === name).length;
  console.log(`T-4313 landing and release: ${walks('straight')} straight and ${walks('corner')} corner CPU walks, every stance within ${mm(LIMITS.stance_drift_m)} mm drift, `
    + `p95 penetration within ${mm(LIMITS.penetration_p95_m)} mm, landing and release sweeps within ${mm(LIMITS.landing_sweep_m)} mm; cadence and steps kept: PASS`);
}
