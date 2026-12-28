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

// ── A. the State Street crowd for 60 s ───────────────────────────────────────────────────
{
  const inside1871 = readJson('data/humans/inside_1871.json');
  const streets = ctx.streets.filter((r) => !Array.isArray(r) && r.width_m > 0);
  const kit = new Map(readJson('data/context/1871/kit.json').templates.map((t) => [t.id, t]));
  const CELL = 64, cells = new Map();
  const put = (r, e, n, rad) => {
    for (let i = Math.floor((e - rad) / CELL); i <= Math.floor((e + rad) / CELL); i++) for (let k = Math.floor((n - rad) / CELL); k <= Math.floor((n + rad) / CELL); k++) {
      const q = `${i},${k}`;
      if (!cells.has(q)) cells.set(q, []);
      cells.get(q).push(r);
    }
  };
  for (const b of ctx.buildings) {
    const r = new CityPlacement(b, kit.get(b.kit), b.e, b.n, b.width_m, b.depth_m, b.eave_m, b.base_m, b.bearing_deg ?? 0, b.id, b.district);
    put(r, r.e, r.n, r.radius);
  }
  for (const l of readJson('data/landmarks/1871.json').landmarks) {
    const es = l.pts.map((p) => p[0]), ns = l.pts.map((p) => p[1]);
    const e = (Math.min(...es) + Math.max(...es)) / 2, n = (Math.min(...ns) + Math.max(...ns)) / 2;
    put({ id: `landmark:${l.id}`, pts: l.pts, landmark: true }, e, n, Math.max(Math.max(...es) - e, Math.max(...ns) - n));
  }
  const doors = createStreetDoors({ near: (e, n) => cells.get(`${Math.floor(e / CELL)},${Math.floor(n / CELL)}`) ?? [], along: fc.alongChain });
  const CAM = { e: 828, n: -512 }, H = 15.5, DATE = '1871-10-01', DT = 0.05, SECONDS = 60, REACH = 110;
  const source = tc.createTownCrowd({ streets, hour: () => H, date: () => DATE, people: inside1871.people, tier: () => 'full', doors, parties: true });
  // No whole figures (no createActor): the crowd layer draws everyone, near ones too.
  const humans = { actors: [], shown: true, assets: { acquire() { return new Promise(() => {}); }, release() {} } };
  const dayStub = { outdoors: () => [], get when() { return { date: DATE, hour: H }; }, get handedBack() { return 0; } };
  const layer = crowdMod.createCrowd({ humans, days: dayStub, tier: 'full', scene: '1871', heightAt: () => 0 });
  const rowOf = new Map(source.outdoors(CAM, 200, Infinity).map((o) => [o.person, o]));
  layer.addSource({ outdoors: (v, within, limit) => source.outdoors(v, Math.min(within, 200), limit) });
  const camera = new THREE.PerspectiveCamera(55, 16 / 10, 0.1, 2000);
  camera.position.set(CAM.e, 1.6, -CAM.n); camera.lookAt(CAM.e + 2.8, 1.6, -(CAM.n + 40)); camera.updateMatrixWorld();
  let overlapS = 0, crossOverlapS = 0, packS = 0, biggest = 0, strayS = 0, frames = 0, people = 0, firstPack = null, crossS = 0;
  const pairsSeen = new Set(), was = new Map();
  for (let f = 0; f < SECONDS / DT; f++) {
    layer.update(DT, camera, { e: CAM.e, n: CAM.n });
    // (The first second, the cut: those laid inside a party there step back out of it.)
    if (f < 20) continue;
    frames++;
    const drawn = layer.sample(100000, { exact: true }).filter((p) => !p.gone && p.wm + p.wf > 0 && Math.hypot(p.e - CAM.e, p.n - CAM.n) < REACH);
    people += drawn.length;
    const unit = (p) => rowOf.get(p.key)?.party?.id ?? p.key;
    // Which way each is going (since the last frame), and whether two go the same way.
    for (const p of drawn) { const w = was.get(p.key); const de = w ? p.e - w[0] : 0, dn = w ? p.n - w[1] : 0, L = Math.hypot(de, dn); p.dir = L > 1e-3 ? [de / L, dn / L] : null; }
    const sameWay = (p, q) => !p.dir || !q.dir || p.dir[0] * q.dir[0] + p.dir[1] * q.dir[1] > 0.6;
    const grid = new Map();
    for (const p of drawn) { const k = `${Math.floor(p.e)},${Math.floor(p.n)}`; (grid.get(k) ?? grid.set(k, []).get(k)).push(p); }
    const near = (p, r, fn) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of grid.get(`${Math.floor(p.e) + i},${Math.floor(p.n) + j}`) ?? []) if (q !== p && Math.hypot(q.e - p.e, q.n - p.n) < r) fn(q); };
    // Strangers overlapping, going one way (walking through each other), or crossing (one going in
    // at a door across the walk, two at a corner: drawn whole near the eye, human-spacing.js steps
    // them round each other; not run here).
    for (const p of drawn) near(p, 0.6, (q) => {
      if (p.key < q.key && unit(p) !== unit(q)) {
        if (sameWay(p, q)) { overlapS += DT; pairsSeen.add(`${p.key}|${q.key}`); } else crossOverlapS += DT;
      }
    });
    // Packs: linked within 1.0 m going the same way, of two parties or more (and, apart, the same
    // where two cross: a party going in at a door across the walk, one crossing at a corner).
    for (const same of [true, false]) {
      const seen = new Set();
      let packNow = false;
      for (const p of drawn) {
        if (seen.has(p)) continue;
        const group = [p], units = new Set([unit(p)]);
        seen.add(p);
        for (let i = 0; i < group.length; i++) near(group[i], 1.0, (q) => { if (!seen.has(q) && (!same || unit(q) === unit(group[i]) || sameWay(group[i], q))) { seen.add(q); group.push(q); units.add(unit(q)); } });
        if (units.size >= 2 && group.length >= 5) {
          packNow = true;
          if (same) { biggest = Math.max(biggest, group.length); firstPack ??= { t: +(f * DT).toFixed(2), n: group.length, at: [+group[0].e.toFixed(1), +group[0].n.toFixed(1)] }; }
        }
      }
      if (packNow) { if (same) packS += DT; else crossS += DT; }
    }
    for (const p of drawn) was.set(p.key, [p.e, p.n]);
    // A party member strayed from the rest (more than 3 m from every other one drawn).
    const byParty = new Map();
    for (const p of drawn) { const o = rowOf.get(p.key); if (o?.party) (byParty.get(o.party.id) ?? byParty.set(o.party.id, []).get(o.party.id)).push(p); }
    for (const ms of byParty.values()) if (ms.length > 1) for (const p of ms) if (ms.every((q) => q === p || Math.hypot(q.e - p.e, q.n - p.n) > 3)) strayS += DT;
  }
  layer.dispose();
  console.log(`A. 1871 State Street at Madison, ${DATE} ${H} h, ${SECONDS} s, everyone drawn within ${REACH} m from 1 s on (about ${Math.round(people / frames)} a frame)${BASE ? ' [base]' : ''}: strangers going one way nearer than 0.6 m ${overlapS.toFixed(1)} pair-s (${pairsSeen.size} pairs), crossing ${crossOverlapS.toFixed(1)} pair-s; packs of two parties or more going one way (5+ linked within 1.0 m) ${packS.toFixed(1)} s, largest ${biggest}${firstPack ? ` (first at ${firstPack.t} s, ${firstPack.n} at ${firstPack.at.join(', ')})` : ''}, and with those crossing ${crossS.toFixed(1)} s; a party member more than 3 m from the rest ${strayS.toFixed(1)} person-s`);
  ok(people / frames > 150, `the street is full (${Math.round(people / frames)} a frame)`);
  ok(packS <= 2, `no pack of strangers walking through each other (${packS.toFixed(1)} s)`);
  ok(overlapS <= 8, `strangers going one way keep out of one another (${overlapS.toFixed(1)} pair-s)`);
  ok(strayS <= 30, `parties still walk together (${strayS.toFixed(1)} person-s strayed)`);
}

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
