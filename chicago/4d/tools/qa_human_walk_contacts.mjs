// SPDX-License-Identifier: GPL-3.0-or-later
// T-4290. Run from chicago/4d using Node 24 or newer, without a renderer.
// node tools/qa_human_walk_contacts.mjs /tmp/contacts [glessner_john_j_1904 reynolds_mary_1904_maid]
// python3 -m http.server 3444 --bind 127.0.0.1
// Open /tmp/contacts/review.html while that server serves the same checkout.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { join } from 'node:path';
import { geometryOnly, gltfLoader } from './horse_walk_v2.mjs';
import { footSamples, isShoe, shoeProbe, summarizeContacts, reviewWindows, replayURL } from './human_walk_contacts.mjs';

const [out, ...selected] = process.argv.slice(2);
if (!out) throw Error('Supply an output directory');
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
const files = await fs.readdir(folder);
const bodies = files.filter(f => f.endsWith('.lod0.glb') && !f.includes('fixture')).map(f => f.split('.')[0]).sort();
assert(bodies.every(name => /^[a-z0-9_]+$/i.test(name)), 'Unexpected asset name');
if (!bodies.length) throw Error('No exported bodies');
for (const name of selected) if (!bodies.includes(name)) throw Error('Unknown body ' + name);
await fs.mkdir(out, { recursive: true });
const read = name => fs.readFile(new URL(name, folder));
const { buffer, byteOffset, byteLength } = await read('hm08_variation_kit.bin');
const variation = {
  kit: parseVariationKit(JSON.parse(await read('hm08_variation_kit.json')), buffer.slice(byteOffset, byteOffset + byteLength)),
  persons: JSON.parse(await read('hm08_variation_persons.json')).persons,
};

// Use the walk strip's first matching identity and the same fixed LOD, start,
// path and natural pace. Omit textures and cloth fitting on this geometry pass.
async function instanceFor(asset) {
  const year = asset.match(/_(\d{4})(?:_|$)/)?.[1] ?? '1904';
  const directory = new URL('data/humans/instances/' + year + '/', root);
  const json = async id => JSON.parse(await fs.readFile(new URL(id + '.json', directory)));
  let record;
  for (const id of (await json('index')).instances) {
    const candidate = await json(id);
    if (candidate.appearance?.asset_id === asset) { record = candidate; break; }
  }
  return {
    id: record?.id ?? 'hi_walk_strip_' + asset, scene: year, person_id: record?.person_id,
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

function walk(gltf, instance, hz) {
  const actor = new HumanActor({ instance, assets: { release() {} } });
  actor.show(actor.build(gltf, 0, variation));
  const camera = new THREE.Vector3(-10, 2.6, 8);
  actor.update(0, camera);
  const points = footSamples(actor.body.meshes);
  const left = bind(actor, 'l', points.l), right = bind(actor, 'r', points.r), frames = [];
  actor.walkPath([{ e: -10, n: 0 }, { e: 10, n: 0 }], { speed: null });
  for (let i = 1; i <= 4 * hz; i++) {
    actor.update(1 / hz, camera);
    actor.root.updateMatrixWorld(true);
    const row = { t: i / hz, l: left(), r: right() };
    if (i >= hz) frames.push(row);
  }
  actor.dispose();
  const result = summarizeContacts(frames);
  for (const side of ['l', 'r']) assert(result.summary[side].loaded.measured, instance.id + ' missing support ' + side);
  return { asset: instance.appearance.asset_id, lod: 0, samples: frames.length, person: instance.person_id ?? null, hz, ...result, frames };
}

const build = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const reports = [];
for (const asset of selected.length ? new Set(selected) : bodies) {
  const instance = await instanceFor(asset);
  const gltf = await loader.parseAsync(geometryOnly(await read(asset + '.lod0.glb')), '');
  for (const hz of [30, 60, 120]) {
    const { frames, ...data } = walk(gltf, instance, hz);
    for (const event of data.review) event.replay = replayURL({ asset, ...event }, hz);
    await fs.writeFile(join(out, asset + '-' + hz + '.json'), JSON.stringify({ build, ...data, frames }));
    reports.push(data);
    console.log(asset, hz, data.review.length, 'segments to review');
  }
}

const phases = ['asset,hz,foot,phase,intervals,measured,p95_mm_per_interval,max_mm_per_interval'];
const mm = metres => metres === null ? '' : (1000 * metres).toFixed(6);
for (const { asset, hz, summary } of reports) {
  for (const [side, groups] of Object.entries(summary)) {
    for (const [key, g] of Object.entries(groups)) {
      phases.push([asset, hz, side, key, g.intervals, g.measured, mm(g.p95_step_m), mm(g.max_step_m)].join(','));
    }
  }
}
const events = ['window,asset,hz,foot,phase,start_s,end_s,total_mm,max_mm_per_interval,replay,visual_review'];
const windows = reviewWindows(reports);
const rows = windows.map((group, index) => {
  const { asset, side, start_s, end_s } = group;
  for (const e of group.events) {
    events.push([index + 1, asset, e.hz, side, e.phase, e.start_s, e.end_s, mm(e.total_m),
      mm(e.max_step_m), e.replay, 'pending'].join(','));
  }
  const links = [30, 60, 120].map(hz => {
    const n = group.events.filter(e => e.hz === hz).length;
    return n ? '<a href="' + replayURL(group, hz) + '">' + hz + ' Hz (' + n + ')</a>' : '';
  }).join(' ');
  const phases = [...new Set(group.events.map(e => e.phase))].join(', ');
  return '<tr><td>' + (index + 1) + '</td><td>' + asset + '</td><td>' + side.toUpperCase()
    + '</td><td>' + start_s.toFixed(3) + '–' + end_s.toFixed(3) + '</td><td>' + phases + '</td><td>' + links + '</td></tr>';
});
await fs.writeFile(join(out, 'phase-summary.csv'), phases.join('\n') + '\n');
await fs.writeFile(join(out, 'review.csv'), events.join('\n') + '\n');
await fs.writeFile(join(out, 'review.html'), `<!doctype html>
<meta charset="utf-8"><title>Walking contact review</title>
<style>
body{font:16px/1.45 system-ui;margin:2rem;color:#172d3a}table{border-collapse:collapse}
td,th{padding:.4rem .7rem;border-bottom:1px solid #cad8dd;text-align:left;font-variant-numeric:tabular-nums}
th{background:#eaf2f5;position:sticky;top:0}a{margin-right:.5rem}tr:hover{background:#f6f9fa}
</style>
<h1>Walking contact review · 0.25×</h1>
<p>${reports.length} CPU walks · ${events.length - 1} segments over 10 mm · ${windows.length} windows · all pending visual review</p>
<p>Serve chicago/4d at <code>127.0.0.1:3444</code> from build <code>${build}</code>.
Open each rate to review its flagged samples. The number in parentheses counts segments.</p>
<p>LOD0, straight walk at natural pace on Y = 0, seconds 1–4. CPU samples omit cloth fitting and textures.
The replay draws the complete actor. Check for visible slide before assigning a cause in a copy of
<a href="review.csv">review.csv</a>. See <a href="phase-summary.csv">phase statistics</a> for paired samples.</p>
<table><thead><tr><th>#</th><th>Body</th><th>Foot</th><th>Seconds</th><th>Phase</th><th>Replay</th></tr></thead>
<tbody>${rows.join('\n')}</tbody></table>`);
console.log(events.length - 1, 'pending segments in', windows.length, 'review windows');
