// SPDX-License-Identifier: GPL-3.0-or-later
// T-4315 (People H30). Heel and toe over real ground, both ways, in Node (no GPU, no cloth).
//   node tools/qa_human_ground_trace.mjs [--out dir] [--hz 60] [--bodies a,b] [--fixtures slope,plank] [--ids 0,1,7] [--deck]
// Prints one row per body, fixture and direction: loaded shoe gap and penetration (p95 and max,
// mm), the worst stance and swing penetration, the root's largest one-frame move, and (T-4315
// round 2) the frames stood at rest at the end with both shoes' largest gap and penetration.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { geometryOnly, gltfLoader } from './horse_walk_v2.mjs';
import { THREE, loadTerrain, prairieGround, doorWay, city1871Ground, steepestLine, plankEdge, traceWalk, summarize, traceDeck } from './human_ground_trace.mjs';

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
  out.push({ id: 'pullman-groom-1904', heightAt: prairie.heightAt, up: [{ e: 1472.1, n: -3192.5, y: null }, { e: 1472.1, n: -3196.6, y: null }, { e: 1467.5, n: -3197.0, y: null }], speed: 0.9 });
  // 1812: the steepest even ground (at most 20%) within 60 m of the fort's wharf on the river bank.
  const t1812 = loadTerrain('e1830_natural'), slope = steepestLine(t1812, 1120, 220);
  out.push({ id: `slope-1812-bank-${Math.round(slope.grade * 100)}pct`, heightAt: t1812.surfaceHeight, up: [{ ...slope.a, y: null }, { ...slope.b, y: null }], speed: null });
  // T-4315 (round 2): and across that bank, along its contour, stopping on it (the feet rolled to
  // the fall across them, and a stander's feet each on its own side of it).
  {
    const de = slope.b.e - slope.a.e, dn = slope.b.n - slope.a.n, L = Math.hypot(de, dn);
    const me = (slope.a.e + slope.b.e) / 2, mn = (slope.a.n + slope.b.n) / 2;
    out.push({ id: `cross-1812-bank-${Math.round(slope.grade * 100)}pct`, heightAt: t1812.surfaceHeight,
      up: [{ e: me + dn / L * 3, n: mn - de / L * 3, y: null }, { e: me - dn / L * 3, n: mn + de / L * 3, y: null }], speed: null });
  }
  // 1871: the highest plank-walk edge within 150 m of the Sherman House corner (Clark and Randolph).
  const t1871 = loadTerrain('e1871_prefire'), city = city1871Ground(t1871), plank = plankEdge(city, 120, 40);
  if (plank) out.push({ id: `plank-1871-${Math.round(plank.rise * 100)}cm`, heightAt: city.heightAt, up: plank.points, speed: null });
  return out;
}

const build = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
/**
 * T-4315 (round 2), --deck: a hand standing on a deck, as fleet-helm.js stands him. `under-way`:
 * heeled 0.05 rad, heaving 5 cm, at 3 m/s after a second and turning 2 deg/s, over a river bed
 * 4 m down that falls 5% (his ground query; the deck is not in it); `moored`: the same heeled
 * deck at rest, in his ground query (a deck at her berth is). One row each: the frames, the gait's
 * steps, a foot's drift over the deck, and the shoes' largest gap and penetration over it.
 */
export function decks() {
  const spot = new THREE.Vector3(2, 1.4, 0.8);
  const heel = new THREE.Quaternion();
  const pose = (t, m, moving) => {
    const go = moving ? Math.max(0, t - 1) : 0, bearing = moving ? 2 * Math.PI / 180 * go : 0, s = 3 * go;
    heel.setFromEuler(new THREE.Euler(0.05, bearing, 0));
    return m.compose(new THREE.Vector3(s * Math.cos(bearing), moving ? 0.05 * Math.sin(t * 1.5) : 0, -s * Math.sin(bearing)), heel, new THREE.Vector3(1, 1, 1));
  };
  const still = pose(0, new THREE.Matrix4(), false), inv = still.clone().invert(), p = new THREE.Vector3();
  // The moored deck's floor (her frame's y = spot.y) at world (x, z): local y is linear in world y.
  const floor = (e, n) => {
    const a = p.set(e, 0, -n).applyMatrix4(inv).y, b = p.set(e, 1, -n).applyMatrix4(inv).y;
    return (spot.y - a) / (b - a);
  };
  return [
    { id: 'deck-under-way', heightAt: (e) => -4 + 0.05 * e, deckAt: (t, m) => pose(t, m, true), spot },
    { id: 'deck-moored-heeled', heightAt: floor, deckAt: (t, m) => pose(t, m, false), spot },
  ];
}
if (argv.includes('--deck')) {
  for (const asset of BODIES) {
    const gltf = await loader.parseAsync(geometryOnly(read(asset + '.lod0.glb')), '');
    const instance = { id: 'hi_ground_deck_' + asset, scene: '1871', appearance: { asset_id: asset }, lod: { policy: 'fixed', fixed: 0 },
      placement: { local_e: 0, local_n: 0, heading_deg: 0, anchor: 'terrain' }, animation: { clip: 'idle', loop: true, phase: 0 },
      behaviour: { state: 'standing' }, display: 'shown' };
    for (const d of decks()) {
      const r = traceDeck(gltf, variation, instance, { heightAt: d.heightAt, deckAt: d.deckAt, spot: d.spot, hz: HZ });
      console.log([asset, d.id, 'deck', r.frames.length, r.steps, r.drift_mm, r.gap_max_mm, r.penetration_max_mm].join('\t'));
    }
  }
  process.exit(0);
}
const rows = [];
// --ids 0,1,7: the same body walked under these numbers (a person's own step, stride and phase
// come from their id, so where the feet fall on a stair's treads differs from one to the next).
const IDS = arg('ids', null)?.split(',').map(Number) ?? [null];
const ONLY = arg('fixtures', null)?.split(',');
const list = fixtures().filter(fx => !ONLY || ONLY.some(k => fx.id.startsWith(k)));
for (const asset of BODIES) {
  const gltf = await loader.parseAsync(geometryOnly(read(asset + '.lod0.glb')), '');
  for (const nth of IDS) {
  const tag = nth === null ? asset : `${asset}#${nth}`;
  const instance = { id: 'hi_ground_trace_' + tag, scene: '1904', appearance: { asset_id: asset }, lod: { policy: 'fixed', fixed: 0 },
    placement: { local_e: 0, local_n: 0, heading_deg: 90, anchor: 'terrain' }, animation: { clip: 'idle', loop: true, phase: 0 },
    behaviour: { state: 'standing' }, display: 'shown' };
  for (const fx of list) {
    for (const dir of ['up', 'down']) {
      const points = dir === 'up' ? fx.up : [...fx.up].reverse();
      // (Stood 3 s at the end: the closing steps, then a second and more at rest, T-4315 round 2.)
      const trace = traceWalk(gltf, variation, instance, { heightAt: fx.heightAt, points, speed: fx.speed, hz: HZ, standS: 3 });
      const s = summarize(trace.frames);
      rows.push({ build, asset: tag, fixture: fx.id, dir, hz: HZ, ...s });
      console.log([tag, fx.id, dir, s.loaded_samples, s.loaded_gap_p95_mm, s.loaded_gap_max_mm, s.loaded_penetration_p95_mm,
        s.loaded_penetration_max_mm, s.stance_penetration_max_mm, s.swing_penetration_max_mm, s.root_frame_drop_max_mm,
        s.stand_samples, s.stand_gap_max_mm, s.stand_penetration_max_mm].join('\t'));
      if (OUT) { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(`${OUT}/${tag}-${fx.id}-${dir}.json`, JSON.stringify({ build, ...trace })); }
    }
  }
  }
}
if (OUT) fs.writeFileSync(`${OUT}/summary.json`, JSON.stringify(rows, null, 1));
