// SPDX-License-Identifier: GPL-3.0-or-later
// T-4315 (People H30). Heel and toe over real ground, both ways, in Node (no GPU, no cloth).
//   node tools/qa_human_ground_trace.mjs [--out dir] [--hz 60] [--bodies a,b] [--fixtures slope,plank]
// Prints one row per body, fixture and direction: loaded shoe gap and penetration (p95 and max,
// mm), the worst stance and swing penetration, and the root's largest one-frame move.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { geometryOnly, gltfLoader } from './horse_walk_v2.mjs';
import { THREE, loadTerrain, prairieGround, doorWay, city1871Ground, steepestLine, plankEdge, traceWalk, summarize } from './human_ground_trace.mjs';

const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
const HZ = Number(arg('hz', 60));
const OUT = arg('out', null);
const BODIES = arg('bodies', 'glessner_john_j_1904,reynolds_mary_1904_maid,child_boy_1904,private_first_infantry_1812').split(',');
const root = new URL('../', import.meta.url);
const { parseVariationKit } = await import(new URL('renderers/web/js/human-variation.js', root));

const folder = new URL('assets/humans/web/', root);
const read = name => fs.readFileSync(new URL(name, folder));
const kitBin = read('hm08_variation_kit.bin');
const variation = {
  kit: parseVariationKit(JSON.parse(read('hm08_variation_kit.json')), kitBin.buffer.slice(kitBin.byteOffset, kitBin.byteOffset + kitBin.byteLength)),
  persons: JSON.parse(read('hm08_variation_persons.json')).persons,
};
const loader = await gltfLoader();

export function fixtures() {
  const out = [];
  // 1904: Kimball's front stoop (nine 0.16 m risers) up its way to the sill and back down.
  const t1904 = loadTerrain('e1871_postfire'), prairie = prairieGround(t1904);
  // The treads and the landing at their head, to half a metre past the top riser (not on into the hall).
  const full = doorWay(prairie, 'kimball_house_1801_prairie', 'kimball_house_1801_prairie:front');
  const top = full.findIndex(p => p.y != null && p.y >= Math.max(...full.map(q => q.y ?? -Infinity)) - 1e-6);
  const ue = full[top].e - full[0].e, un = full[top].n - full[0].n, ul = Math.hypot(ue, un);
  const way = [...full.slice(0, top + 1), { ...full[top], e: full[top].e + ue / ul * 0.5, n: full[top].n + un / ul * 0.5 }];
  const street = { e: way[0].e + (way[0].e - way[1].e) / Math.hypot(way[0].e - way[1].e, way[0].n - way[1].n) * 2, n: way[0].n, y: null };
  out.push({ id: 'treads-1904-kimball-stoop', heightAt: prairie.heightAt, up: [street, ...way], speed: null });
  // 1904: the Pullman groom's staged walk out of the stable yard (pullmans-other-son, stop "ship").
  out.push({ id: 'pullman-groom-1904', heightAt: prairie.heightAt, up: [{ e: 1459.4, n: -3180.4, y: null }, { e: 1458.6, n: -3187.6, y: null }], speed: 0.9 });
  // 1812: the steepest even ground (at most 20%) within 60 m of the fort's wharf on the river bank.
  const t1812 = loadTerrain('e1830_natural'), slope = steepestLine(t1812, 1120, 220);
  out.push({ id: `slope-1812-bank-${Math.round(slope.grade * 100)}pct`, heightAt: t1812.surfaceHeight, up: [{ ...slope.a, y: null }, { ...slope.b, y: null }], speed: null });
  // 1871: the highest plank-walk edge within 150 m of the Sherman House corner (Clark and Randolph).
  const t1871 = loadTerrain('e1871_prefire'), city = city1871Ground(t1871), plank = plankEdge(city, 120, 40);
  if (plank) out.push({ id: `plank-1871-${Math.round(plank.rise * 100)}cm`, heightAt: city.heightAt, up: plank.points, speed: null });
  return out;
}

const build = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const rows = [];
const ONLY = arg('fixtures', null)?.split(',');
const list = fixtures().filter(fx => !ONLY || ONLY.some(k => fx.id.startsWith(k)));
for (const asset of BODIES) {
  const gltf = await loader.parseAsync(geometryOnly(read(asset + '.lod0.glb')), '');
  const instance = { id: 'hi_ground_trace_' + asset, scene: '1904', appearance: { asset_id: asset }, lod: { policy: 'fixed', fixed: 0 },
    placement: { local_e: 0, local_n: 0, heading_deg: 90, anchor: 'terrain' }, animation: { clip: 'idle', loop: true, phase: 0 },
    behaviour: { state: 'standing' }, display: 'shown' };
  for (const fx of list) {
    for (const dir of ['up', 'down']) {
      const points = dir === 'up' ? fx.up : [...fx.up].reverse();
      const trace = traceWalk(gltf, variation, instance, { heightAt: fx.heightAt, points, speed: fx.speed, hz: HZ });
      const s = summarize(trace.frames);
      rows.push({ build, asset, fixture: fx.id, dir, hz: HZ, ...s });
      console.log([asset, fx.id, dir, s.loaded_samples, s.loaded_gap_p95_mm, s.loaded_gap_max_mm, s.loaded_penetration_p95_mm,
        s.loaded_penetration_max_mm, s.stance_penetration_max_mm, s.swing_penetration_max_mm, s.root_frame_drop_max_mm].join('\t'));
      if (OUT) { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(`${OUT}/${asset}-${fx.id}-${dir}.json`, JSON.stringify({ build, ...trace })); }
    }
  }
}
if (OUT) fs.writeFileSync(`${OUT}/summary.json`, JSON.stringify(rows, null, 1));
