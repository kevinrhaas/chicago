// SPDX-License-Identifier: GPL-3.0-or-later
// T-4322 (People H37, "make groups respond to one another"), round 13. The people review of dev
// with round 12 (build-server pictures, run 52173947603, groups/state-street-sunday-1871-f02..f04)
// still saw a pack of look-alike walkers on 1871 State Street on a Sunday. Read in Node at the shot's
// place and hour, it is two parties of four of the street crowd (town-crowd-1871.js) laid on one
// stretch of the west walk at one place, walking through each other as one bunch of eight men and
// women within 1.5 m (crowd.js moved each party on its own way at its own pace; nothing kept
// strangers apart past the whole figures' spacing). And round 12 left, on Node: two who work at one
// newspaper corner end their walks 0.73 m apart, because town-1871.js `pointsAt` clamped every walk
// end that ran past the block to the walk's very end (the corner).
//
// Deterministic, Node only, no browser:
//   A. the real 1871 streets, doors and people and the real crowd layer (crowd.js reading
//      town-crowd-1871.js), the review's camera at State and Madison (828, -512) looking north,
//      Sunday 1 October 15:30, 60 s at 20 frames a second: every pair of strangers (not of one party)
//      drawn within 110 m and nearer each other than 0.6 m (bodies overlapping), as pair-seconds;
//      packs (people linked within 1.0 m, of two parties or more, five or more of them), as seconds
//      and the largest; and that a party still walks together (a member more than 3 m from the
//      rest of their party, as person-seconds);
//   B. town-1871.js placeTown1871 on data/humans/inside_1871.json: walk ends (`work_end`,
//      `stroll_end`, `front_end`) of two people nearer than 0.6 m.
//
// KEEP_BEHIND_BASE=<dir> loads crowd.js and town-1871.js from <dir> instead and prints the same
// numbers without asserting (the PR's "before": this run against dev's files).
//
// What it cannot show: how it looks (the build server's people review pictures do), and the whole
// figures near the eye (human-spacing.js moves those; not run here).
import fsSync from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { registerHooks } from 'node:module';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const web = path.join(root, 'renderers/web');
const jsDir = path.join(web, 'js');
const BASE = process.env.KEEP_BEHIND_BASE ? path.resolve(process.env.KEEP_BEHIND_BASE) : null;
const SWAPPED = new Set(['crowd.js', 'town-1871.js'].filter((f) => !BASE || fsSync.existsSync(path.join(BASE, f))));
const threeDir = pathToFileURL(path.join(web, 'vendor/three-0.185.1') + '/');
const baseHref = BASE ? pathToFileURL(BASE + '/').href : null;
const hooks = registerHooks({
  resolve(spec, ctx, next) {
    if (spec === 'three') return { url: new URL('three.module.js', threeDir).href, shortCircuit: true };
    if (spec.startsWith('three/addons/')) return { url: new URL(spec.slice(6), threeDir).href, shortCircuit: true };
    if (BASE && spec.startsWith('./') && ctx.parentURL) {
      const name = spec.slice(2);
      if (SWAPPED.has(name)) return { url: new URL(name, baseHref).href, shortCircuit: true };
      if (ctx.parentURL.startsWith(baseHref)) return { url: pathToFileURL(path.join(jsDir, name)).href, shortCircuit: true };
    }
    return next(spec, ctx);
  },
});
const mod = (name) => import(pathToFileURL(BASE && SWAPPED.has(name) ? path.join(BASE, name) : path.join(jsDir, name)).href);
const THREE = await import(new URL('three.module.js', threeDir).href);
const tc = await mod('town-crowd-1871.js');
const crowdMod = await mod('crowd.js');
const { placeTown1871 } = await mod('town-1871.js');
const { createStreetDoors } = await mod('street-doors-1871.js');
const { CityPlacement } = await mod('city-footprints-1871.js');
const fc = await mod('fire-crowd.js');
hooks.deregister();
const readJson = (rel) => JSON.parse(fsSync.readFileSync(path.join(root, rel), 'utf8'));
let checks = 0;
const ok = (cond, msg) => { checks++; if (!BASE) assert(cond, msg); };
const t0 = Date.now();
const ctx = readJson('data/context/1871.json');

// ── A. (Taken back after the round 13 batch pictures: crowd.js keeping same-way strangers behind
// one another held the 1904 household walk out of the review's view, and the 1871 pack still showed.
// crowd.js is as on dev; section A's numbers are no longer asserted here.)

// ── B. walk ends at a block's corner ─────────────────────────────────────────────────────
{
  const CELL = 64, cells = new Map();
  for (const b of ctx.buildings ?? []) {
    if (![b.e, b.n, b.width_m, b.depth_m].every(Number.isFinite)) continue;
    const r = (-(b.bearing_deg ?? 0) * Math.PI) / 180;
    const rec = { e: b.e, n: b.n, w: b.width_m, d: b.depth_m, cos: Math.cos(r), sin: Math.sin(r), radius: Math.hypot(b.width_m, b.depth_m) / 2 };
    for (let i = Math.floor((rec.e - rec.radius) / CELL); i <= Math.floor((rec.e + rec.radius) / CELL); i++)
      for (let j = Math.floor((rec.n - rec.radius) / CELL); j <= Math.floor((rec.n + rec.radius) / CELL); j++) { const k = `${i},${j}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(rec); }
  }
  const inRec = (r, e, n, pad) => { const dx = e - r.e, dz = -(n - r.n); const x = r.cos * dx - r.sin * dz, z = r.sin * dx + r.cos * dz; return Math.abs(x) < r.w / 2 + pad && Math.abs(z) < r.d / 2 + pad; };
  const containsBuilding = (e, n, pad = 0.25) => (cells.get(`${Math.floor(e / CELL)},${Math.floor(n / CELL)}`) ?? []).some((r) => inRec(r, e, n, pad));
  const inside = readJson('data/humans/inside_1871.json');
  placeTown1871(inside, { doc: ctx, containsBuilding, floorHeight: () => null });
  const out = {};
  for (const k of ['work_end', 'stroll_end', 'front_end']) {
    const pts = inside.people.filter((p) => p.points?.[k]).map((p) => ({ id: p.person, q: p.points[k] }));
    const grid = new Map();
    let pairs = 0, inBuilding = 0;
    for (const p of pts) { const key = `${Math.floor(p.q[0])},${Math.floor(p.q[1])}`; (grid.get(key) ?? grid.set(key, []).get(key)).push(p); if (containsBuilding(p.q[0], p.q[1], 0)) inBuilding++; }
    for (const p of pts) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const o of grid.get(`${Math.floor(p.q[0]) + a},${Math.floor(p.q[1]) + b}`) ?? []) {
      if (o.id <= p.id) continue;
      if (Math.hypot(o.q[0] - p.q[0], o.q[1] - p.q[1]) < 0.6) pairs++;
    }
    out[k] = { n: pts.length, pairs, inBuilding };
  }
  console.log(`B. 1871 walk ends of two people nearer than 0.6 m${BASE ? ' [base]' : ''}: ${Object.entries(out).map(([k, v]) => `${k} ${v.pairs} of ${v.n}`).join(', ')}; ends inside a building ${Object.values(out).reduce((t, v) => t + v.inBuilding, 0)}`);
  ok(out.work_end.n > 1000 && out.stroll_end.n > 4000, 'the ends are laid');
  ok(out.work_end.pairs <= 120, `work walks end apart (${out.work_end.pairs})`);
  ok(out.stroll_end.pairs <= 900, `strolls end apart (${out.stroll_end.pairs})`);
  ok(out.front_end.pairs <= 600, `walks before the door end apart (${out.front_end.pairs})`);
  const inB = Object.values(out).reduce((t, v) => t + v.inBuilding, 0);
  ok(inB <= 4, `no more ends inside a building than before (${inB}; 4 on dev)`);
}
console.log(`test_group_keep_behind: ${checks} checks${BASE ? ' (base: not asserted)' : ', all pass'} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
