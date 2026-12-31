#!/usr/bin/env node
/**
 * The generic 1871 fronts' two round forms are lit as curves (renderers/web/js/city-fronts.js).
 *
 * The owner, 2026-12-20: "anything that's supposed to be rounded and is faceted blocky, please
 * improve the fidelity of it". A round or segmental window head's hood was K flat pieces, each lit
 * on its own, and a rolled-up awning a box. Their corners now carry the curve's own normal, at no
 * triangle more (so on the phones' tier too). This builds real kit fronts and holds:
 *
 *   - where two pieces of a hood meet, the corner they share is lit midway between them (each was
 *     lit as its own flat face, 30 degrees apart on a round head of six);
 *   - a rolled awning's corners turn about its roller: the edge its front and its top share looks
 *     up and out along the roller's own radius (four corners a roll); a front with every awning
 *     down has no such corner.
 *
 * (The triangles: eight stone commercial_4 fronts drew 43,860 / 43,860 / 33,094 at full / balanced /
 * light before and after, measured 2026-12-24 against the file as it stood.)
 *
 *   node tools/test_fronts_round_shading_1871.mjs [--self-test]
 *
 * --self-test: the check must fire on a build whose normals are flattened to their faces' (exit 0
 * when it does).
 */
import { readFileSync } from 'node:fs';
import { register } from 'node:module';

const three = new URL('../renderers/web/vendor/three-0.185.1/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export function resolve(s, c, next) {
  return s === 'three' ? { url: '${three}', shortCircuit: true } : next(s, c);
}`), import.meta.url);
const F = await import('../renderers/web/js/city-fronts.js');
const SELF_TEST = process.argv.includes('--self-test');
const kit = JSON.parse(readFileSync(new URL('../data/context/1871/kit.json', import.meta.url)));
const value = (row, key, fallback) => row[key] ?? fallback;
const rings = { rings: [{ points: [[0, 0]] }], radius_m: { full: 200, balanced: 150, light: 100 } };
const materials = new Map([...Object.keys(kit.fronts.materials), 'sign0'].map((name) => [name, {}]));
const t = kit.templates.find((x) => x.id === 'commercial_4');
// a stone front: round heads (HEADS_OF.stone). The front faces +n: along = -x, out = -z, up = y.
const shop = (id) => ({ id, t, row: { facade: 'stone' }, wall: {}, e: 0, n: 0, w: t.width_m, h: t.eave_m, d: t.depth_m, base: 0, cos: 1, sin: 0 });

// The roll is 0.22 m square about its roller: the edge its front and top share stands 0.11 up and
// 0.07 out of the axis, so its normal is (0, 0.844, -0.537) on this front (out is -z).
const ROLL_EDGE = [0.11 / Math.hypot(0.11, 0.07), -0.07 / Math.hypot(0.11, 0.07)];
const isRollEdge = (nx, ny, nz) => Math.abs(nx) < 0.02 && Math.abs(ny - ROLL_EDGE[0]) < 0.012 && Math.abs(nz - ROLL_EDGE[1]) < 0.012;
const fails = [];
const need = (ok, msg) => { if (!ok) fails.push(msg); };
const report = [];
for (const detail of ['full', 'balanced', 'light']) {
  let joints = 0; let apart = 0; let rolled = 0; let rollCorners = 0; let strayRolls = 0; let fronts = 0;
  for (let i = 0; i < 120; i++) {
    const r = shop('parcel-' + i);
    const f = F.buildFronts({ rows: [r], rings, value, detail, fronts: kit.fronts, materials, signs: { plans: new Map() } });
    const mesh = f.meshes.find((m) => m.userData.part === 'parts');
    if (!mesh) continue;
    fronts++;
    const { position: p, normal: n } = mesh.geometry.attributes;
    if (SELF_TEST) { // every corner back to its own face's normal, as the fronts were lit
      const ix = mesh.geometry.index.array;
      for (let q = 0; q < ix.length; q += 3) {
        const [a, b, c] = [ix[q], ix[q + 1], ix[q + 2]];
        const ux = p.getX(b) - p.getX(a), uy = p.getY(b) - p.getY(a), uz = p.getZ(b) - p.getZ(a);
        const vx = p.getX(c) - p.getX(a), vy = p.getY(c) - p.getY(a), vz = p.getZ(c) - p.getZ(a);
        const f = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; const l = Math.hypot(...f) || 1;
        for (const k of [a, b, c]) n.setXYZ(k, f[0] / l, f[1] / l, f[2] / l);
      }
    }
    // An arch piece's corner: its normal turns in the wall's own plane (along and up), nothing out of
    // it. 2026-12-24 (the third round): the pieces share their corners, so a joint is one corner whose
    // normal must lie midway between the two pieces that meet there, at the near level.
    const ix = mesh.geometry.index.array, faces = new Map();
    for (let q = 0; q < mesh.userData.lod.near; q += 3) {
      const [a, b, c] = [ix[q], ix[q + 1], ix[q + 2]];
      // the front's own hoods (a side wall's turn in its own plane, with its brackets' scrolls)
      if (Math.abs(n.getZ(a)) > 0.05 || Math.abs(n.getY(a)) < 0.05 || p.getZ(a) > -t.depth_m / 2 - 0.04) continue;
      const u = [p.getX(b) - p.getX(a), p.getY(b) - p.getY(a), p.getZ(b) - p.getZ(a)], v = [p.getX(c) - p.getX(a), p.getY(c) - p.getY(a), p.getZ(c) - p.getZ(a)];
      const g = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...g) || 1, w = g.map((x) => x / l);
      for (const k of [a, b, c]) {
        if (!faces.has(k)) faces.set(k, []);
        if (!faces.get(k).some((o) => o[0] * w[0] + o[1] * w[1] + o[2] * w[2] > 0.9999)) faces.get(k).push(w);
      }
    }
    for (const [k, list] of faces) {
      if (list.length !== 2) continue; // an end of the arch has one piece
      joints++;
      const m = [0, 1, 2].map((i) => list[0][i] + list[1][i]), l = Math.hypot(...m);
      if ((n.getX(k) * m[0] + n.getY(k) * m[1] + n.getZ(k) * m[2]) / l < 0.998) apart++;
    }
    for (let k = 0; k < p.count; k++) if (isRollEdge(n.getX(k), n.getY(k), n.getZ(k))) rollCorners++;
    rolled += f.census.rolled;
    if (!f.census.rolled) for (let k = 0; k < p.count; k++) if (isRollEdge(n.getX(k), n.getY(k), n.getZ(k))) strayRolls++;
  }
  need(fronts === 120, `${detail}: ${fronts} of 120 fronts built`);
  need(joints > 100, `${detail}: only ${joints} joints between hood pieces found on 120 stone fronts`);
  need(apart === 0, `${detail}: ${apart} of ${joints} joints between hood pieces are lit as a corner`);
  need(rolled > 0, `${detail}: no rolled awning among 120 fronts`);
  need(rollCorners === rolled * 4, `${detail}: ${rolled} rolled awnings, ${rollCorners} corners turned about a roller`);
  need(strayRolls === 0, `${detail}: ${strayRolls} roll corners on fronts with no rolled awning`);
  report.push(`${detail}: ${joints} hood joints lit as one curve, ${rolled} rolled awnings (${rollCorners} corners turned about the roller)`);
}
if (SELF_TEST) {
  const fired = fails.some((f) => /lit as a corner|turned about a roller/.test(f));
  const hood = fails.find((f) => /lit as a corner/.test(f)); const roll = fails.find((f) => /turned about a roller/.test(f));
  if (hood) console.log(`  fires: flat-lit hoods: ${hood}`);
  if (roll) console.log(`  fires: flat-lit rolls: ${roll}`);
  if (!hood || !roll) console.error('FAIL: self-test: flat-lit hoods and rolls were not both caught');
  process.exit(hood && roll ? 0 : 1);
}
for (const line of report) console.log(line);
if (fails.length) { for (const f of fails.slice(0, 20)) console.error('FAIL ' + f); console.error(`fronts round shading 1871: FAIL (${fails.length})`); process.exit(1); }
console.log('fronts round shading 1871: PASS');
